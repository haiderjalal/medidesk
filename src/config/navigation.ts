import type { NavItem } from "@/components/layout/NavLinks";
import type { PermissionKey } from "@/lib/permissions/keys";

interface ClinicNavItem extends NavItem {
  /** Any one of them is enough. */
  permission?: PermissionKey | PermissionKey[];
  isOwnerOnly?: boolean;
}

/** Lists only pages that exist. Add an entry when its page ships. */
const CLINIC_NAV: ClinicNavItem[] = [
  { href: "/app/dashboard", label: "Dashboard", icon: "dashboard", group: "Overview" },
  { href: "/app/calendar", label: "Calendar", icon: "calendar", group: "Care", permission: "appointments.read" },
  { href: "/app/appointments", label: "Appointments", icon: "appointments", group: "Care", permission: "appointments.read" },
  { href: "/app/booking-requests", label: "Online requests", icon: "requests", group: "Care", permission: "appointments.read" },
  { href: "/app/waiting-room", label: "Waiting room", icon: "queue", group: "Care", permission: "appointments.read" },
  { href: "/app/patients", label: "Patients", icon: "patients", group: "Care", permission: "patients.read" },
  { href: "/app/consultations", label: "Consultations", icon: "consultations", group: "Care", permission: "consultations.read" },
  { href: "/app/billing/invoices", label: "Invoices", icon: "invoices", group: "Money", permission: "invoices.read" },
  { href: "/app/billing/payments", label: "Payments", icon: "payments", group: "Money", permission: "invoices.read" },
  { href: "/app/reports", label: "Reports", icon: "reports", group: "Money", permission: "reports.read" },
  { href: "/app/staff", label: "Staff", icon: "staff", group: "Team", permission: "staff.manage" },
  { href: "/app/settings", label: "Clinic details", icon: "clinic", group: "Clinic" },
  { href: "/app/settings/locations", label: "Locations", icon: "locations", group: "Clinic" },
  { href: "/app/settings/public-page", label: "Public page", icon: "publicPage", group: "Clinic", permission: "clinic.settings.manage" },
  { href: "/app/settings/notifications", label: "Patient emails", icon: "emails", group: "Clinic", permission: "clinic.settings.manage" },
  { href: "/app/services", label: "Services", icon: "services", group: "Clinic" },
  { href: "/app/availability", label: "Working hours", icon: "hours", group: "Clinic" },
  { href: "/app/medicines", label: "Medicines", icon: "medicines", group: "Clinic", permission: "prescriptions.read" },
  { href: "/app/intake-forms", label: "Intake forms", icon: "forms", group: "Clinic", permission: "templates.manage" },
  { href: "/app/clinical-templates", label: "Note templates", icon: "templates", group: "Clinic", permission: "templates.manage" },
  { href: "/app/specialties", label: "Specialties", icon: "specialties", group: "Clinic" },
  { href: "/app/settings/roles", label: "Roles", icon: "roles", group: "Team", permission: "staff.manage" },
  { href: "/app/settings/subscription", label: "Subscription", icon: "subscription", group: "MediDesk", permission: ["clinic.settings.manage", "staff.manage"] },
  { href: "/app/settings/support", label: "Help and support", icon: "support", group: "MediDesk", permission: ["clinic.settings.manage", "staff.manage"] },
  { href: "/app/settings/audit-log", label: "Audit log", icon: "audit", group: "Security", permission: "audit.read" },
  { href: "/app/settings/access-log", label: "Record access", icon: "access", group: "Security", permission: "audit.read" },
  { href: "/app/settings/export", label: "Export records", icon: "export", group: "Security", isOwnerOnly: true },
];

export function getPortalNav(accountId: string, hasOthers: boolean): NavItem[] {
  const base = `/portal/${accountId}`;
  return [
    { href: base, label: "Overview", icon: "dashboard", group: "My health" },
    { href: `${base}/appointments`, label: "Appointments", icon: "appointments", group: "My health" },
    { href: `${base}/records`, label: "Records", icon: "consultations", group: "My health" },
    { href: `${base}/forms`, label: "Forms", icon: "forms", group: "My health" },
    ...(hasOthers ? [{ href: "/portal", label: "Other patients", icon: "patients", group: "Switch" } as const] : []),
  ];
}

export const PLATFORM_NAV: NavItem[] = [
  { href: "/platform", label: "Overview", icon: "dashboard", group: "Platform" },
  { href: "/platform/clinics", label: "Clinics", icon: "clinics", group: "Platform" },
  { href: "/platform/support", label: "Support", icon: "support", group: "Platform" },
  { href: "/platform/plans", label: "Plans", icon: "plans", group: "Money" },
  { href: "/platform/payments", label: "Payments", icon: "payments", group: "Money" },
];

export function getClinicNav(permissions: ReadonlySet<PermissionKey>, isOwner: boolean): NavItem[] {
  return CLINIC_NAV.filter(({ permission, isOwnerOnly }) => (isOwner || !isOwnerOnly) && (!permission || [permission].flat().some((key) => permissions.has(key)))).map(({ href, label, icon, group }) => ({ href, label, icon, group }));
}
