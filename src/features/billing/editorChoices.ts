import "server-only";

import { listServices } from "@/features/services/repositories/service.repository";
import { listClinicPeople } from "@/features/staff/repositories/people.repository";

interface EditorChoices {
  services: { id: string; name: string; feeMinor: number }[];
  doctors: { id: string; name: string }[];
}

/** The services and doctors an invoice can be made for. */
export async function getEditorChoices(clinicId: string, currentDoctorId: string | null): Promise<EditorChoices> {
  const [services, people] = await Promise.all([listServices(clinicId), listClinicPeople(clinicId)]);
  return {
    services: services.filter(({ active }) => active).map(({ id, name, feeMinor }) => ({ id, name, feeMinor })),
    // A doctor who has left stays selectable on what they already did.
    doctors: people.filter((person) => person.is_active_doctor || person.user_id === currentDoctorId).map((person) => ({ id: person.user_id, name: person.full_name })),
  };
}
