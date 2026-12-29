/**
 * Checks what the automated tests cannot: many people acting at the same instant, on real Supabase.
 * Run it ONLY against a separate test project with all migrations applied:
 *   node --env-file=.env.test-project scripts/check-test-project.mjs
 * .env.test-project holds TEST_SUPABASE_URL, TEST_SUPABASE_PUBLISHABLE_KEY and TEST_SUPABASE_SECRET_KEY.
 * It creates made-up accounts and one clinic there, and leaves them behind.
 */
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { createClient } from "@supabase/supabase-js";

const { TEST_SUPABASE_URL: url, TEST_SUPABASE_PUBLISHABLE_KEY: publishableKey, TEST_SUPABASE_SECRET_KEY: secretKey } = process.env;
const AT_ONCE = 12;

const stop = (message) => {
  console.error(message);
  process.exit(1);
};
if (!url || !publishableKey || !secretKey) stop("Set TEST_SUPABASE_URL, TEST_SUPABASE_PUBLISHABLE_KEY and TEST_SUPABASE_SECRET_KEY first.");
for (const file of [".env.local", ".env.production.local", ".env", ".env.example"]) {
  const text = await readFile(file, "utf8").catch(() => "");
  if (/^SUPABASE_URL\s*=\s*"?([^"\r\n]+)/m.exec(text)?.[1]?.trim().replace(/\/$/, "") === url.replace(/\/$/, "")) {
    stop(`This is the project in ${file}. Use a separate test project: this script writes made-up data.`);
  }
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const server = createClient(url, secretKey, options);
const { data: clinics, error: clinicsError } = await server.from("clinics").select("slug").limit(1000);
if (clinicsError) stop(`The project did not answer as expected (${clinicsError.code || "unreachable"}). Are all migrations applied?`);
const count = clinics.filter(({ slug }) => !slug.startsWith("check-")).length;
if (count > 0 && process.env.TEST_PROJECT_HAS_DATA !== "yes") stop(`This project already has ${count} clinics. If it really is a test project, run again with TEST_PROJECT_HAS_DATA=yes.`);

const run = randomUUID().slice(0, 8);
async function createPerson(name) {
  const email = `check-${run}-${name}@example.com`;
  const password = randomUUID();
  const { data, error } = await server.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const client = createClient(url, publishableKey, options);
  const signedIn = await client.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw signedIn.error;
  return { id: data.user.id, email, call: async (fn, args) => client.rpc(fn, args) };
}
const must = async (promise) => {
  const { data, error } = await promise;
  if (error) throw new Error(`${error.code}: ${error.message}`);
  return data;
};

let failed = false;
/** Starts every attempt together and counts how many the database accepted. */
async function race(title, expected, reason, attempts) {
  const answers = await Promise.all(attempts.map((attempt) => attempt()));
  const accepted = answers.filter(({ error }) => !error).length;
  const others = [...new Set(answers.filter(({ error }) => error && error.message !== reason).map(({ error }) => `${error.code} ${error.message}`))];
  const isRight = accepted === expected && others.length === 0;
  failed ||= !isRight;
  console.log(`${isRight ? "OK  " : "FAIL"} ${title}: ${accepted} of ${attempts.length} accepted, ${expected} expected${others.length ? `. Unexpected: ${others.join("; ")}` : ""}`);
}

const owner = await createPerson("owner");
const clinic = await must(owner.call("create_clinic", { p_name: `Check ${run}`, p_slug: `check-${run}`, p_phone: null, p_city: null, p_owner_is_doctor: true }));
const service = await must(owner.call("save_service", { p_clinic_id: clinic, p_service_id: null, p_name: "Visit", p_duration_minutes: 30, p_fee_minor: 100000, p_active: true, p_doctor_ids: [owner.id] }));
await must(owner.call("set_doctor_hours", { p_clinic_id: clinic, p_doctor_id: owner.id, p_hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "00:00", end: "24:00" })) }));
const register = (name) => must(owner.call("register_patient", { p_clinic_id: clinic, p_full_name: name, p_gender: "unknown", p_date_of_birth: null, p_dob_is_estimated: false, p_phone_e164: null, p_email: null, p_address: null, p_city: null, p_cnic: null }));
const patients = await Promise.all(Array.from({ length: AT_ONCE }, (_, n) => register(`Made-up ${n}`)));

const [slot] = await must(owner.call("get_open_slots", { p_clinic_id: clinic, p_doctor_id: owner.id, p_service_id: service, p_from: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10), p_days: 1 }));
await race("Different patients book the same time", 1, "SLOT_UNAVAILABLE", patients.map((patient) => () =>
  owner.call("book_appointment", { p_clinic_id: clinic, p_patient_id: patient, p_doctor_id: owner.id, p_service_id: service, p_starts_at: slot.slot_start, p_note: null, p_key: randomUUID() })));

const invoice = randomUUID();
await must(owner.call("save_invoice", { p_clinic_id: clinic, p_invoice_id: invoice, p_revision: 0, p_patient_id: patients[0], p_appointment_id: null, p_doctor_id: null, p_items: [{ service_id: null, description: "Visit", quantity: 1, unit_price_minor: 100000 }], p_discount_minor: 0, p_discount_reason: "", p_note: "", p_issue: true }));
const pay = (paymentId) => owner.call("record_payment", { p_clinic_id: clinic, p_payment_id: paymentId, p_patient_id: patients[0], p_method: "cash", p_reference: "", p_allocations: [{ invoice_id: invoice, amount_minor: 100000 }] });
await race("The same invoice is paid in full several times", 1, "OVERPAID", Array.from({ length: AT_ONCE }, () => () => pay(randomUUID())));
const balance = await must(owner.call("get_patient_balance", { p_clinic_id: clinic, p_patient_id: patients[0] }));
if (Number(balance) !== 0) failed = true;
console.log(`${Number(balance) === 0 ? "OK  " : "FAIL"} The patient then owes ${balance}, 0 expected`);

const plan = { id: randomUUID() };
const { error: planError } = await server.from("subscription_plans").insert({ id: plan.id, key: `check-${run}`, name: `Check ${run}`, price_minor: 0, billing_interval: "month", limits: {} });
if (planError) {
  failed = true;
  console.log("FAIL The last place on a plan: the test plan could not be created");
} else {
  await must(server.from("subscriptions").update({ plan_id: plan.id }).eq("clinic_id", clinic));
  const { data: role } = await server.from("roles").select("id").eq("key", "receptionist").is("clinic_id", null).single();
  const people = await Promise.all(Array.from({ length: 4 }, (_, n) => createPerson(`staff${n}`)));
  const tokens = people.map(() => randomUUID());
  // Invitations may also be refused once the plan is full, so the limit comes after them.
  for (const [n, person] of people.entries()) {
    await must(owner.call("create_invitation", { p_clinic_id: clinic, p_email: person.email, p_role_id: role.id, p_token_hash: createHash("sha256").update(tokens[n]).digest("hex") }));
  }
  await must(server.from("subscription_plans").update({ limits: { max_staff: 2 } }).eq("id", plan.id));
  await race("Several people take the last place on a plan", 1, "PLAN_LIMIT_STAFF", people.map((person, n) => () => person.call("accept_invitation", { p_token: tokens[n] })));
  await server.from("subscription_plans").update({ active: false }).eq("id", plan.id);
}

console.log(failed ? "\nSomething is wrong. Do not launch before this is understood." : "\nAll simultaneous actions were handled correctly.");
process.exitCode = failed ? 1 : 0;
