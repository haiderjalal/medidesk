import { redirect } from "next/navigation";

export default function ClinicIndexPage(): never {
  redirect("/app/dashboard");
}
