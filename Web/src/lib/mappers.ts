import type {
  AdopterProfile,
  CommitmentLevel as NumericCommitmentLevel,
  ExperienceLevel as NumericExperienceLevel,
  PetRequirements,
  SpaceLevel as NumericSpaceLevel,
} from "@/lib/compatibilidad";
import type {
  ActivityLevel,
  AdoptionStatus,
  AgeRange,
  CommitmentLevel,
  CompatibilityProfileSnapshot,
  DocumentType,
  DonationStatus,
  DonationType,
  ExperienceLevel,
  InterviewRating,
  InterviewStatus,
  InterviewType,
  LogEntity,
  MilestoneRating,
  MilestoneStatus,
  PetRecord,
  PetSex,
  PetSize,
  PetSpecies,
  PetStatus,
  ShelterStatus,
  SpaceHousing,
  SponsorshipStatus,
  StripeStatus,
  UserRole,
} from "@/lib/types";

/* Traducción centralizada de enums de PostgreSQL a etiquetas de interfaz en español (RN-18, RNF-16). */

export const USER_ROLE_LABEL: Record<UserRole, string> = {
  super_admin: "Super Admin",
  admin_refugio: "Admin de Refugio",
  representante: "Representante de Refugio",
  adoptante: "Adoptante",
};

export const SHELTER_STATUS_LABEL: Record<ShelterStatus, string> = {
  correo_por_confirmar: "Correo por confirmar",
  pendiente_verificacion: "Pendiente de verificación",
  informacion_adicional_requerida: "Información adicional requerida",
  activo: "Activo",
  rechazado: "Rechazado",
  suspendido: "Suspendido",
};

export const STRIPE_STATUS_LABEL: Record<StripeStatus, string> = {
  sin_vincular: "Sin vincular",
  en_proceso: "En proceso",
  vinculada: "Vinculada",
};

export const DOCUMENT_TYPE_LABEL: Record<DocumentType, string> = {
  identificacion: "Identificación oficial del responsable",
  comprobante_domicilio: "Comprobante de domicilio del refugio",
  constancia_existencia: "Documento que respalda la existencia del refugio",
  foto: "Fotografía del refugio",
};

export const SPECIES_LABEL: Record<PetSpecies, string> = {
  perro: "Perro",
  gato: "Gato",
  otra: "Otra",
};

export const PET_SIZE_LABEL: Record<PetSize, string> = {
  pequeno: "Pequeño",
  mediano: "Mediano",
  grande: "Grande",
};

export const PET_SEX_LABEL: Record<PetSex, string> = {
  macho: "Macho",
  hembra: "Hembra",
};

export const ACTIVITY_LABEL: Record<ActivityLevel, string> = {
  bajo: "Bajo",
  medio: "Medio",
  alto: "Alto",
};

export const AGE_RANGE_LABEL: Record<AgeRange, string> = {
  cachorro: "Cachorro (hasta 12 meses)",
  joven: "Joven (1 a 3 años)",
  adulto: "Adulto (4 a 7 años)",
  senior: "Senior (8+ años)",
};

export const PET_STATUS_LABEL: Record<PetStatus, string> = {
  disponible: "Disponible",
  en_proceso_adopcion: "En proceso de adopción",
  adoptada: "Adoptada",
};

export const SPACE_HOUSING_LABEL: Record<SpaceHousing, string> = {
  reducido: "Reducido (departamento o cuarto)",
  medio: "Medio (casa sin patio)",
  amplio: "Amplio (casa con patio o jardín)",
};

export const EXPERIENCE_LEVEL_LABEL: Record<ExperienceLevel, string> = {
  ninguna: "Ninguna",
  basica: "Básica",
  amplia: "Amplia",
};

export const COMMITMENT_LEVEL_LABEL: Record<CommitmentLevel, string> = {
  bajo: "Bajo",
  medio: "Medio",
  alto: "Alto",
};

export const ADOPTION_STATUS_LABEL: Record<AdoptionStatus, string> = {
  pendiente: "Pendiente",
  entrevista_programada: "Entrevista programada",
  entrevista_realizada: "Entrevista realizada",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
  cancelada: "Cancelada",
};

export const INTERVIEW_TYPE_LABEL: Record<InterviewType, string> = {
  adopcion: "Antes de adoptar",
  hito: "Seguimiento",
};

export const INTERVIEW_STATUS_LABEL: Record<InterviewStatus, string> = {
  programada: "Programada",
  confirmada: "Confirmada",
  realizada: "Realizada",
  no_asistio: "No asistió",
  cancelada: "Cancelada",
};

export const INTERVIEW_RATING_LABEL: Record<InterviewRating, string> = {
  favorable: "Favorable",
  no_favorable: "No favorable",
};

export const MILESTONE_STATUS_LABEL: Record<MilestoneStatus, string> = {
  pendiente: "Pendiente",
  disponible: "Disponible",
  completado: "Completado",
  vencido: "Vencido",
  completado_con_retraso: "Completado con retraso",
};

export const MILESTONE_RATING_LABEL: Record<MilestoneRating, string> = {
  excelente: "Excelente",
  buena: "Buena",
  regular: "Regular",
  mala: "Mala",
};

export const DONATION_TYPE_LABEL: Record<DonationType, string> = {
  unica: "Única",
  mensual: "Apadrinamiento mensual",
  post_adopcion: "Post-adopción",
};

export const DONATION_STATUS_LABEL: Record<DonationStatus, string> = {
  pendiente: "Pendiente",
  exitosa: "Exitosa",
  fallida: "Fallida",
};

export const SPONSORSHIP_STATUS_LABEL: Record<SponsorshipStatus, string> = {
  pendiente: "Pendiente",
  activo: "Activo",
  cancelado: "Cancelado",
};

export const LOG_ENTITY_LABEL: Record<LogEntity, string> = {
  refugio: "Refugio",
  mascota: "Mascota",
  solicitud_adopcion: "Solicitud de adopción",
  hito: "Hito de seguimiento",
  donacion: "Donación",
  entrevista: "Entrevista",
  bloqueo: "Bloqueo de adoptante",
};

/* ---------- Helpers genéricos y de compatibilidad (RN-05, RNF-26) ---------- */

export function mapEnumLabel<T extends string>(
  map: Record<T, string>,
  value: T | string | null | undefined,
  fallback = "—",
): string {
  if (!value) return fallback;
  return (map as Record<string, string>)[value] ?? value;
}

const SPACE_TO_NUM: Record<SpaceHousing, NumericSpaceLevel> = {
  reducido: 1,
  medio: 2,
  amplio: 3,
};

const NUM_TO_SPACE: Record<NumericSpaceLevel, SpaceHousing> = {
  1: "reducido",
  2: "medio",
  3: "amplio",
};

const EXP_TO_NUM: Record<ExperienceLevel, NumericExperienceLevel> = {
  ninguna: 0,
  basica: 1,
  amplia: 2,
};

const NUM_TO_EXP: Record<NumericExperienceLevel, ExperienceLevel> = {
  0: "ninguna",
  1: "basica",
  2: "amplia",
};

const COMP_TO_NUM: Record<CommitmentLevel, NumericCommitmentLevel> = {
  bajo: 0,
  medio: 1,
  alto: 2,
};

const NUM_TO_COMP: Record<NumericCommitmentLevel, CommitmentLevel> = {
  0: "bajo",
  1: "medio",
  2: "alto",
};

export function spaceEnumToLevel(value: SpaceHousing): NumericSpaceLevel {
  return SPACE_TO_NUM[value];
}

export function levelToSpaceEnum(level: NumericSpaceLevel): SpaceHousing {
  return NUM_TO_SPACE[level];
}

export function experienceEnumToLevel(value: ExperienceLevel): NumericExperienceLevel {
  return EXP_TO_NUM[value];
}

export function levelToExperienceEnum(level: NumericExperienceLevel): ExperienceLevel {
  return NUM_TO_EXP[level];
}

export function commitmentEnumToLevel(value: CommitmentLevel): NumericCommitmentLevel {
  return COMP_TO_NUM[value];
}

export function levelToCommitmentEnum(level: NumericCommitmentLevel): CommitmentLevel {
  return NUM_TO_COMP[level];
}

export function snapshotToAdopterProfile(snapshot: CompatibilityProfileSnapshot): AdopterProfile {
  return {
    space: spaceEnumToLevel(snapshot.espacio),
    hoursAtHome: snapshot.horas_en_casa,
    experience: experienceEnumToLevel(snapshot.experiencia),
    commitment: commitmentEnumToLevel(snapshot.compromiso),
    hasChildren: snapshot.hay_ninos,
    hasOtherPets: snapshot.tiene_otras_mascotas,
  };
}

export function petRecordToRequirements(
  pet: Pick<
    PetRecord,
    | "req_espacio_min"
    | "req_horas_min"
    | "req_experiencia"
    | "req_compromiso"
    | "compatible_ninos"
    | "compatible_otras_mascotas"
  >,
): PetRequirements {
  return {
    minSpace: spaceEnumToLevel(pet.req_espacio_min),
    minHours: pet.req_horas_min,
    experience: experienceEnumToLevel(pet.req_experiencia),
    commitment: commitmentEnumToLevel(pet.req_compromiso),
    childrenOk: pet.compatible_ninos,
    petsOk: pet.compatible_otras_mascotas,
  };
}

export function getAgeRangeFromMonths(totalMonths: number): AgeRange {
  if (totalMonths <= 12) return "cachorro";
  if (totalMonths < 48) return "joven";
  if (totalMonths < 96) return "adulto";
  return "senior";
}

export function formatPetAge(years: number, months: number): string {
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? "año" : "años"}`);
  if (months > 0 || parts.length === 0) {
    parts.push(`${months} ${months === 1 ? "mes" : "meses"}`);
  }
  return parts.join(" y ");
}
