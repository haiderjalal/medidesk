import { redirect } from "next/navigation";

export default function PlatformIndexPage(): never {
  redirect("/platform/clinics");
}
