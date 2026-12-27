import type { NavItem } from "@/components/layout/NavLinks";
import type { PermissionKey } from "@/lib/permissions/keys";

interface ClinicNavItem extends NavItem {
  permission?: PermissionKey;
}

/** Lists only pages that exist. Add an entry when its page ships. */
const CLINIC_NAV: ClinicNavItem[] = [
  { href: "/app/dashboard", label: "Dashboard", icon: "dashboard", group: "Overview" },
  { href: "/app/staff", label: "Staff", icon: "staff", group: "Team", permission: "staff.manage" },
  { href: "/app/settings", label: "Clinic details", icon: "clinic", group: "Clinic" },
  { href: "/app/settings/locations", label: "Locations", icon: "locations", group: "Clinic" },
  { href: "/app/specialties", label: "Specialties", icon: "specialties", group: "Clinic" },
  { href: "/app/settings/roles", label: "Roles", icon: "roles", group: "Team", permission: "staff.manage" },
  { href: "/app/settings/audit-log", label: "Audit log", icon: "audit", group: "Security", permission: "audit.read" },
];

export const PLATFORM_NAV: NavItem[] = [{ href: "/platform/clinics", label: "Clinics", icon: "clinics", group: "Platform" }];

export function getClinicNav(permissions: ReadonlySet<PermissionKey>): NavItem[] {
  return CLINIC_NAV.filter(({ permission }) => !permission || permissions.has(permission)).map(({ href, label, icon, group }) => ({ href, label, icon, group }));
}
