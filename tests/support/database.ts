import { createHash, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { PGlite, type Transaction } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

const extensions = { btree_gist, pg_trgm };

const MIGRATIONS_DIR = process.env.MEDIDESK_MIGRATIONS_DIR ?? join(process.cwd(), "supabase", "migrations");

export async function buildMigratedSnapshot(): Promise<Uint8Array> {
  const db = await PGlite.create({ extensions });
  await db.exec(await readFile(new URL("./supabaseStub.sql", import.meta.url), "utf8"));
  const files = (await readdir(MIGRATIONS_DIR)).filter((name) => name.endsWith(".sql")).sort();
  for (const file of files) {
    await db.exec(await readFile(join(MIGRATIONS_DIR, file), "utf8"));
  }
  const dump = await db.dumpDataDir("none");
  await db.close();
  return new Uint8Array(await dump.arrayBuffer());
}

export type Row = Record<string, unknown>;

/** Each file uses one database at a time. Unclosed ones exhaust memory. */
let openDatabase: PGlite | undefined;

export class TestDatabase {
  /** Users whose session has completed the second sign-in step. */
  readonly secondStepDone = new Set<string>();

  /** The session each user's token belongs to. */
  readonly sessionIds = new Map<string, string>();

  private constructor(readonly db: PGlite) {}

  static async create(): Promise<TestDatabase> {
    const snapshot = process.env.MEDIDESK_TEST_SNAPSHOT;
    if (!snapshot) throw new Error("Run database tests through Vitest, which prepares the snapshot.");
    await openDatabase?.close();
    const db = await PGlite.create({ extensions, loadDataDir: new Blob([await readFile(snapshot)]) });
    openDatabase = db;
    return new TestDatabase(db);
  }

  /** Runs SQL as the database owner, bypassing RLS. For setup and inspection. */
  async admin<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await this.db.query<T>(sql, params)).rows;
  }

  private async withRole<T extends Row>(role: string, sub: string, sql: string, params: unknown[]): Promise<T[]> {
    return this.db.transaction(async (tx: Transaction) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [sub]);
      const aal = this.secondStepDone.has(sub) ? "aal2" : "aal1";
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub, role, aal, session_id: this.sessionIds.get(sub) })]);
      await tx.exec(`set local role ${role}`);
      return (await tx.query<T>(sql, params)).rows;
    });
  }

  /** Runs SQL exactly as a signed-in user calling the Supabase Data API would. */
  as<T extends Row = Row>(userId: string, sql: string, params: unknown[] = []): Promise<T[]> {
    return this.withRole<T>("authenticated", userId, sql, params);
  }

  anon(sql: string, params: unknown[] = []): Promise<Row[]> {
    return this.withRole("anon", "", sql, params);
  }

  service(sql: string, params: unknown[] = []): Promise<Row[]> {
    return this.withRole("service_role", "", sql, params);
  }

  async createUser(email: string, confirmed = true): Promise<string> {
    const id = randomUUID();
    await this.admin("insert into auth.users (id, email, email_confirmed_at) values ($1, $2, $3)", [
      id,
      email,
      confirmed ? new Date().toISOString() : null,
    ]);
    await this.startSession(id);
    return id;
  }

  /** Signs in again and returns the new session, which the user's next queries use. */
  async startSession(userId: string, userAgent: string | null = null): Promise<string> {
    const [row] = await this.admin<{ id: string }>(
      "insert into auth.sessions (user_id, user_agent) values ($1, $2) returning id",
      [userId, userAgent],
    );
    this.sessionIds.set(userId, row!.id);
    return row!.id;
  }

  async createClinic(ownerId: string, slug: string, isDoctor = false): Promise<string> {
    const [row] = await this.as<{ id: string }>(
      ownerId,
      "select public.create_clinic($1, $2, null, null, $3) as id",
      [`Clinic ${slug}`, slug, isDoctor],
    );
    return row!.id;
  }

  async roleId(key: string): Promise<string> {
    const [row] = await this.admin<{ id: string }>(
      "select id from public.roles where key = $1 and clinic_id is null",
      [key],
    );
    return row!.id;
  }

  async invite(actorId: string, clinicId: string, email: string, roleId: string): Promise<string> {
    const token = randomUUID();
    await this.as(actorId, "select public.create_invitation($1, $2, $3, $4)", [
      clinicId,
      email,
      roleId,
      createHash("sha256").update(token).digest("hex"),
    ]);
    return token;
  }

  /** Invites and accepts, returning the new membership ID. */
  async addMember(ownerId: string, clinicId: string, userId: string, email: string, roleKey: string): Promise<string> {
    const token = await this.invite(ownerId, clinicId, email, await this.roleId(roleKey));
    await this.as(userId, "select public.accept_invitation($1)", [token]);
    return this.memberId(clinicId, userId);
  }

  async memberId(clinicId: string, userId: string): Promise<string> {
    const [row] = await this.admin<{ id: string }>(
      "select id from public.clinic_members where clinic_id = $1 and user_id = $2",
      [clinicId, userId],
    );
    return row!.id;
  }

  async registerPatient(actorId: string, clinicId: string, name: string, phone: string | null = null, cnic: string | null = null): Promise<string> {
    const [row] = await this.as<{ id: string }>(
      actorId,
      "select public.register_patient($1, $2, 'unknown', null, false, $3, null, null, null, $4) as id",
      [clinicId, name, phone, cnic],
    );
    return row!.id;
  }

  async can(userId: string, clinicId: string, key: string): Promise<boolean> {
    const [row] = await this.as<{ ok: boolean }>(userId, "select private.has_permission($1, $2) as ok", [clinicId, key]);
    return row!.ok;
  }
}
