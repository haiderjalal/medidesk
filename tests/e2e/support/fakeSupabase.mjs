/**
 * Stands in for Supabase in the browser tests: the project's real migrations, permissions
 * and functions in an in-process PostgreSQL, behind the few web addresses the app calls.
 * It proves nothing about Supabase itself: Auth, Storage, email and two people acting at
 * the same instant still need the checks in docs/RUNBOOKS.md against a real test project.
 */
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { readdir, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";

import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

import { PASSWORD, seed } from "./seed.mjs";

const PORT = Number(process.env.FAKE_SUPABASE_PORT ?? 3212);
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
/** Every authenticator accepts this. */
const CODE = "123456";
const root = new URL("../../../", import.meta.url);

// Next.js keeps answers between runs, but every run has new record IDs.
await rm(new URL(".next/cache/fetch-cache", root), { recursive: true, force: true });

const db = await PGlite.create({ extensions: { btree_gist, pg_trgm } });
await db.exec(await readFile(new URL("tests/support/supabaseStub.sql", root), "utf8"));
const migrations = new URL("supabase/migrations/", root);
for (const file of (await readdir(migrations)).sort()) await db.exec(await readFile(new URL(file, migrations), "utf8"));

const admin = async (sql, params = []) => (await db.query(sql, params)).rows;
const withRole = (role, claims, sql, params = []) => db.transaction(async (tx) => {
  await tx.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)", [claims.sub ?? "", JSON.stringify({ role, ...claims })]);
  await tx.exec(`set local role ${role}`);
  return (await tx.query(sql, params)).rows;
});

let users = {};
const seedAs = async (id, sql, params) => {
  const [session] = await admin("select id from auth.sessions where user_id = $1 limit 1", [id]);
  return withRole("authenticated", { sub: id, aal: "aal1", session_id: session.id }, sql, params);
};
const seeded = await seed({ admin, as: seedAs });
users = seeded.users;
await admin("delete from auth.sessions");

// --- Tokens -----------------------------------------------------------------------
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "test", alg: "ES256", use: "sig", key_ops: ["verify"] };
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

async function describeUser(user) {
  const factors = await admin("select id, status from auth.mfa_factors where user_id = $1", [user.id]);
  return {
    id: user.id, aud: "authenticated", role: "authenticated", email: user.email, app_metadata: {}, user_metadata: {}, created_at: "2026-12-01T00:00:00Z",
    factors: factors.map(({ id, status }) => ({ id, factor_type: "totp", friendly_name: "Test", status, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z" })),
  };
}

async function issueSession(user, sessionId, aal) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600 * 12;
  const body = `${encode({ alg: "ES256", typ: "JWT", kid: "test" })}.${encode({ sub: user.id, aal, exp: expiresAt, role: "authenticated", session_id: sessionId })}`;
  const signature = sign("sha256", Buffer.from(body), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return { access_token: `${body}.${signature}`, refresh_token: randomUUID(), token_type: "bearer", expires_in: 3600 * 12, expires_at: expiresAt, user: await describeUser(user) };
}

function readClaims(request) {
  try {
    const claims = JSON.parse(Buffer.from(request.headers.authorization.split(".")[1], "base64url").toString());
    return users && Object.values(users).some(({ id }) => id === claims.sub) ? claims : null;
  } catch {
    return null;
  }
}

async function handleAuth(path, { claims, body, search, reply, request }) {
  if (path === ".well-known/jwks.json") return reply(200, { keys: [jwk] });
  if (path === "token" && search.get("grant_type") === "password") {
    const user = Object.values(users).find(({ email }) => email === body.email.toLowerCase());
    if (!user || body.password !== (user.password ?? PASSWORD)) return reply(400, { code: "invalid_credentials", message: "Invalid login credentials" });
    const [session] = await admin("insert into auth.sessions (user_id, user_agent) values ($1, $2) returning id", [user.id, request.headers["user-agent"] ?? null]);
    return reply(200, await issueSession(user, session.id, "aal1"));
  }
  if (path === "admin/users" && request.method === "POST" && request.headers.apikey === SECRET_KEY) {
    const user = { id: randomUUID(), email: body.email.toLowerCase(), password: body.password };
    await admin("insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())", [user.id, user.email]);
    users[user.id] = user;
    return reply(200, await describeUser(user));
  }
  const user = claims && Object.values(users).find(({ id }) => id === claims.sub);
  if (!user || (await admin("select 1 from auth.sessions where id = $1", [claims.session_id])).length === 0) return reply(401, { code: "session_not_found", message: "No session" });
  if (path === "user") return reply(200, await describeUser(user));
  if (path === "logout") {
    await admin("delete from auth.sessions where id = $1", [claims.session_id]);
    return reply(204);
  }
  if (path.endsWith("/challenge")) return reply(200, { id: randomUUID(), type: "totp", expires_at: Math.floor(Date.now() / 1000) + 300 });
  if (path.endsWith("/verify")) {
    if (body.code !== CODE) return reply(422, { code: "mfa_verification_failed", message: "Invalid TOTP code entered" });
    return reply(200, await issueSession(user, claims.session_id, "aal2"));
  }
  return reply(404, { code: "not_found", message: `The stand-in has no auth/${path}` });
}

// --- Tables: only the query shapes the app uses ---------------------------------------
const foreignKeys = (await admin(`
  select c.conrelid::regclass::text as source, c.confrelid::regclass::text as target, c.conname as name,
    (select array_agg(a.attname order by k.i) from unnest(c.conkey) with ordinality k (n, i) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n) as columns,
    (select array_agg(a.attname order by k.i) from unnest(c.confkey) with ordinality k (n, i) join pg_attribute a on a.attrelid = c.confrelid and a.attnum = k.n) as target_columns
  from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace`))
  .map((key) => ({ ...key, source: key.source.replace(/^public\./, ""), target: key.target.replace(/^public\./, "") }));

function splitTopLevel(text) {
  const parts = [];
  let depth = 0, current = "";
  for (const character of text) {
    if (character === "," && depth === 0) { parts.push(current); current = ""; continue; }
    if (character === "(") depth += 1;
    if (character === ")") depth -= 1;
    current += character;
  }
  return current ? [...parts, current] : parts;
}

let aliasCount = 0;
/** Turns `id, doctor:profiles!x_fkey(full_name)` into one JSON object. */
function selectJson(table, alias, select) {
  const fields = splitTopLevel(select).map((field) => {
    const relation = /^(?:(\w+):)?(\w+)(?:!(\w+))?\((.*)\)$/.exec(field);
    if (!relation) return `'${field}', ${alias}."${field}"`;
    const [, label, target, hint, inner] = relation;
    const fits = (key) => !hint || hint === "inner" || key.name === hint || key.columns.includes(hint);
    const up = foreignKeys.find((key) => key.source === table && key.target === target && fits(key));
    const down = up ? undefined : foreignKeys.find((key) => key.source === target && key.target === table && fits(key));
    const key = up ?? down;
    if (!key) throw new Error(`The stand-in knows no link between ${table} and ${target}`);
    const other = `e${aliasCount += 1}`;
    const on = key.columns.map((column, i) => up ? `${other}."${key.target_columns[i]}" = ${alias}."${column}"` : `${other}."${column}" = ${alias}."${key.target_columns[i]}"`).join(" and ");
    const json = selectJson(target, other, inner);
    return `'${label ?? target}', (select ${up ? json : `coalesce(jsonb_agg(${json}), '[]')`} from public.${target} ${other} where ${on}${up ? " limit 1" : ""})`;
  });
  return `jsonb_build_object(${fields.join(", ")})`;
}

const RESERVED = new Set(["select", "order", "limit", "offset", "columns", "on_conflict"]);
const OPERATORS = { eq: "=", neq: "<>", gte: ">=", gt: ">", lte: "<=", lt: "<" };
function condition(table, column, expression, params) {
  const [, not, operator, operand] = /^(not\.)?(\w+)\.([\s\S]*)$/.exec(expression);
  const [relation, embedded] = column.includes(".") ? column.split(".") : [null, column];
  let left = `t."${column}"`;
  if (relation) {
    const key = foreignKeys.find((item) => item.source === relation && item.target === table) ?? foreignKeys.find((item) => item.source === table && item.target === relation);
    const isChild = key.source === relation;
    const on = key.columns.map((name, i) => isChild ? `r."${name}" = t."${key.target_columns[i]}"` : `r."${key.target_columns[i]}" = t."${name}"`).join(" and ");
    params.push(operand);
    // An embedded filter narrows the embedded rows. The app also asks for them with "!inner" where the parent must match.
    return `(exists (select 1 from public.${relation} r where ${on} and r."${embedded}"::text ${OPERATORS[operator]} $${params.length}) or true)`;
  }
  let sql;
  if (operator === "is") sql = `${left} is ${operand}`;
  else if (operator === "in") {
    params.push(operand.slice(1, -1).split(",").map((item) => item.replace(/^"|"$/g, "")));
    sql = `${left}::text = any ($${params.length}::text[])`;
  } else {
    params.push(operand);
    sql = `${left} ${OPERATORS[operator]} $${params.length}`;
  }
  return not ? `not (${sql})` : sql;
}

function whereClause(table, search, params) {
  const conditions = [...search].filter(([name]) => !RESERVED.has(name)).map(([name, expression]) => {
    if (name !== "or") return condition(table, name, expression, params);
    const options = splitTopLevel(expression.slice(1, -1)).map((option) => {
      const [, column, rest] = /^(\w+)\.(.*)$/.exec(option);
      return condition(table, column, rest, params);
    });
    return `(${options.join(" or ")})`;
  });
  return conditions.length ? ` where ${conditions.join(" and ")}` : "";
}

async function callFunction(name, args, run, reply) {
  const [meta] = await admin(`select p.proretset as is_set, p.prorettype::regtype::text as returns, p.proargtypes::regtype[]::text[] as types, p.proargnames as names
    from pg_proc p where p.proname = $1 and p.pronamespace = 'public'::regnamespace`, [name]);
  if (!meta) return reply(404, { code: "PGRST202", message: `No function ${name}` });
  const typeOf = (key) => meta.types[meta.names.indexOf(key)];
  const keys = Object.keys(args);
  const params = keys.map((key) => typeOf(key).startsWith("json") ? JSON.stringify(args[key]) : args[key]);
  const call = `public.${name}(${keys.map((key, i) => `${key} => $${i + 1}::${typeOf(key)}`).join(", ")})`;
  const rows = await run(meta.is_set ? `select to_jsonb(r) as v from ${call} r` : `select ${call} as v`, params);
  if (meta.is_set) return reply(200, rows.map(({ v }) => v));
  return reply(200, meta.returns === "void" ? null : rows[0].v);
}

async function handleRest(path, { method, claims, body, search, reply, request }) {
  const isServer = request.headers.apikey === SECRET_KEY && !claims;
  const run = (sql, params) => withRole(claims ? "authenticated" : isServer ? "service_role" : "anon", claims ?? {}, sql, params);
  if (path.startsWith("rpc/")) return callFunction(path.slice(4), body ?? {}, run, reply);
  const params = [];
  const select = (search.get("select") ?? "").replace(/\s+/g, "");
  if (method === "POST") {
    const columns = Object.keys(body);
    await run(`insert into public.${path} (${columns.map((column) => `"${column}"`)}) values (${columns.map((_, i) => `$${i + 1}`)})`, Object.values(body));
    return reply(201);
  }
  if (method === "PATCH") {
    const changes = Object.entries(body).map(([column, value]) => { params.push(value); return `"${column}" = $${params.length}`; });
    const where = whereClause(path, search, params);
    const rows = await run(`update public.${path} t set ${changes}${where} returning ${select ? select.split(",").map((column) => `t."${column}"`) : "1"}`, params);
    return reply(200, rows);
  }
  const from = `from public.${path} t${whereClause(path, search, params)}`;
  const offset = Number(search.get("offset") ?? 0);
  const [{ total }] = await run(`select count(*)::int as total ${from}`, params);
  if (offset > 0 && offset >= total) return reply(416, { code: "PGRST103", message: "Requested range not satisfiable" });
  const order = (search.get("order") ?? "").split(",").filter((item) => item && !item.includes("(")).map((item) => `t."${item.split(".")[0]}" ${item.includes(".desc") ? "desc" : "asc"}`);
  const rows = (await run(`select ${selectJson(path, "t", select)} as v ${from}${order.length ? ` order by ${order}` : ""} limit ${Number(search.get("limit") ?? 1000)} offset ${offset}`, params)).map(({ v }) => v);
  if ((request.headers.accept ?? "").includes("pgrst.object")) return rows.length ? reply(200, rows[0]) : reply(406, { code: "PGRST116", details: "The result contains 0 rows", message: "No rows" });
  return reply(200, rows, { "content-range": `${offset}-${offset + rows.length - 1}/${total}` });
}

createServer(async (request, response) => {
  const reply = (status, value, headers = {}) => {
    response.writeHead(status, { "content-type": "application/json", "x-supabase-api-version": "2024-01-01", ...headers });
    response.end(status === 204 ? undefined : JSON.stringify(value ?? null));
  };
  const url = new URL(request.url, "http://localhost");
  try {
    if (url.pathname === "/ids") return reply(200, seeded.ids);
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const context = { request, reply, method: request.method, search: url.searchParams, claims: readClaims(request), body: chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null };
    if (url.pathname.startsWith("/auth/v1/")) return await handleAuth(url.pathname.slice(9), context);
    if (url.pathname.startsWith("/rest/v1/")) return await handleRest(url.pathname.slice(9), context);
    return reply(404, { message: "The stand-in does not have this" });
  } catch (error) {
    if (error.code !== "P0001") process.stdout.write(`stand-in: ${url.pathname} ${error.code ?? ""} ${error.message}\n`);
    return reply(400, { code: error.code ?? "XX000", message: error.message });
  }
}).listen(PORT, "127.0.0.1", () => process.stdout.write("stand-in ready\n"));
