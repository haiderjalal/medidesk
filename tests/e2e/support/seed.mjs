import { createHash, randomUUID } from "node:crypto";

/** Made-up people for tests. None of these addresses or passwords exists anywhere else. */
export const PASSWORD = "Test-only-password-1";
export const PEOPLE = {
  owner: "Imran Sheikh", doctor: "Ayesha Khan", reception: "Sana Malik", patient: "Fatima Noor",
  otherOwner: "Bilal Ahmed", admin: "Nadia Support", newcomer: "Usman Tariq",
};
export const emailOf = (key) => `${key.toLowerCase()}@demo.test`;

const EVERY_DAY = JSON.stringify([0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "00:00", end: "24:00" })));
const hash = (token) => createHash("sha256").update(token).digest("hex");

/** Two clinics with their staff, patients, one finished visit and one patient portal. */
export async function seed({ admin, as }) {
  const users = {};
  const value = async (user, call, params) => (await as(user.id, `select ${call} as v`, params))[0].v;
  for (const [key, name] of Object.entries(PEOPLE)) {
    const id = randomUUID();
    await admin("insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values ($1, $2, now(), $3)", [id, emailOf(key), JSON.stringify({ full_name: name })]);
    const [session] = await admin("insert into auth.sessions (user_id) values ($1) returning id", [id]);
    users[key] = { id, email: emailOf(key), seedSession: session.id };
  }
  const { owner, doctor, reception, patient, otherOwner } = users;
  await admin("insert into public.platform_admins (user_id) values ($1)", [users.admin.id]);
  await admin("insert into auth.mfa_factors (user_id, status) values ($1, 'verified')", [users.admin.id]);

  const clinic = await value(owner, "public.create_clinic('City Care Clinic', 'city-care', null, null, false)");
  for (const [user, roleKey] of [[doctor, "doctor"], [reception, "receptionist"]]) {
    const [role] = await admin("select id from public.roles where key = $1 and clinic_id is null", [roleKey]);
    const token = randomUUID();
    await as(owner.id, "select public.create_invitation($1, $2, $3, $4)", [clinic, user.email, role.id, hash(token)]);
    await as(user.id, "select public.accept_invitation($1)", [token]);
  }
  await admin("update public.doctor_profiles set registration_number = 'DEMO-12345' where user_id = $1", [doctor.id]);
  await value(owner, "public.save_service($1, null, 'General visit', 30, 200000, true, $2)", [clinic, [doctor.id]]);
  await as(owner.id, "select public.set_doctor_hours($1, $2, $3)", [clinic, doctor.id, EVERY_DAY]);
  await as(owner.id, "select public.save_public_page($1, true, true, $2)", [clinic, [doctor.id]]);

  const register = (user, inClinic, name, phone) =>
    value(user, "public.register_patient($1, $2, 'female', '1988-04-12', false, $3, null, null, 'Lahore', null)", [inClinic, name, phone]);
  const fatima = await register(reception, clinic, "Fatima Noor", "+923001234501");
  await as(doctor.id, "insert into public.allergies (clinic_id, patient_id, substance, severity) values ($1, $2, 'Penicillin', 'severe')", [clinic, fatima]);
  const addVisit = async (plan) => {
    const id = await value(doctor, "public.start_consultation($1, $2, null)", [clinic, fatima]);
    await as(doctor.id, "select public.save_consultation_draft($1, $2, 1, $3)", [clinic, id, JSON.stringify({ note: { chief_complaint: "Routine review", plan }, vitals: { pulse: 72 }, diagnoses: [] })]);
    await as(doctor.id, "select public.sign_clinical_note($1, $2, 2)", [clinic, id]);
    return id;
  };
  const visit = await addVisit("Come back in three months.");
  const privateVisit = await addVisit("Not shared with the patient.");
  await as(doctor.id, "select public.set_portal_share($1, 'consultation', $2, true)", [clinic, visit]);
  const portalToken = randomUUID();
  await as(reception.id, "select public.create_portal_invitation($1, $2, 'self', $3)", [clinic, fatima, hash(portalToken)]);
  const account = await value(patient, "public.accept_portal_invitation($1, '1988-04-12', null)", [portalToken]);

  const otherClinic = await value(otherOwner, "public.create_clinic('Other Clinic', 'other-clinic', null, null, true)");
  const otherPatient = await register(otherOwner, otherClinic, "Zainab Private", "+923001234599");
  return { users, ids: { clinic, patient: fatima, visit, privateVisit, account, otherClinic, otherPatient } };
}
