import {
  Baby, Bone, Brain, Cross, Ear, Eye, Flower2, Hand, HeartPulse, PersonStanding, Smile, Stethoscope, type LucideProps,
} from "lucide-react";
import type { ComponentType } from "react";

import { ToothIcon } from "@/components/brand/ToothIcon";

export type IconComponent = ComponentType<Omit<LucideProps, "ref">>;

interface SpecialtyStyle {
  icon: IconComponent;
  /** Used as --accent. Always shown with the specialty's name, never alone. */
  accent: string;
}

const FALLBACK: SpecialtyStyle = { icon: Cross, accent: "#738197" };

/** Keyed by the names in public.medical_specialties, in lower case. */
const STYLES: Record<string, SpecialtyStyle> = {
  "general medicine": { icon: Stethoscope, accent: "#2878C7" },
  dentistry: { icon: ToothIcon, accent: "#16A085" },
  dermatology: { icon: Hand, accent: "#F07878" },
  pediatrics: { icon: Baby, accent: "#E8B80E" },
  cardiology: { icon: HeartPulse, accent: "#DC4444" },
  gynecology: { icon: Flower2, accent: "#E0588F" },
  ophthalmology: { icon: Eye, accent: "#7C4FD6" },
  physiotherapy: { icon: PersonStanding, accent: "#4CA64C" },
  orthopedics: { icon: Bone, accent: "#EE8434" },
  psychiatry: { icon: Smile, accent: "#9277E8" },
  ent: { icon: Ear, accent: "#1FA7C4" },
  neurology: { icon: Brain, accent: "#4F56C9" },
};

export function getSpecialtyStyle(name: string): SpecialtyStyle {
  return STYLES[name.toLowerCase()] ?? FALLBACK;
}
