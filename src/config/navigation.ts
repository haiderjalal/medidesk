import type { NavItem } from "@/components/layout/NavLinks";
import type { PermissionKey } from "@/lib/permissions/keys";

interface ClinicNavItem extends NavItem {
  permission?: PermissionKey;
}

/** Lists only pages that exist. Add an entry when its page ships. */
const CLINIC_NAV: ClinicNavItem[] = [
  { href: "/app/dashboard", label: "Dashboard" },
  { href: "/app/staff", label: "Staff", permission: "staff.manage" },
  { href: "/app/settings", label: "Clinic details" },
  { href: "/app/settings/locations", label: "Locations" },
  { href: "/app/specialties", label: "Specialties" },
  { href: "/app/settings/roles", label: "Roles", permission: "staff.manage" },
  { href: "/app/settings/audit-log", label: "Audit log", permission: "audit.read" },
];

export const PLATFORM_NAV: NavItem[] = [{ href: "/platform/clinics", label: "Clinics" }];

export function getClinicNav(permissions: ReadonlySet<PermissionKey>): NavItem[] {
  return CLINIC_NAV.filter(({ permission }) => !permission || permissions.has(permission)).map(({ href, label }) => ({ href, label }));
}
