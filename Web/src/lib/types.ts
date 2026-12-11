export type UserRole = "super_admin" | "admin_refugio" | "representante" | "adoptante";

export type ShelterStatus =
  | "correo_por_confirmar"
  | "pendiente_verificacion"
  | "informacion_adicional_requerida"
  | "activo"
  | "rechazado"
  | "suspendido";

export type StripeStatus = "sin_vincular" | "en_proceso" | "vinculada";

export type DocumentType =
  | "identificacion"
  | "comprobante_domicilio"
  | "constancia_existencia"
  | "foto";

export type PetSpecies = "perro" | "gato" | "otra";
export type PetSize = "pequeno" | "mediano" | "grande";
export type PetSex = "macho" | "hembra";
export type ActivityLevel = "bajo" | "medio" | "alto";
export type AgeRange = "cachorro" | "joven" | "adulto" | "senior";
export type PetStatus = "disponible" | "en_proceso_adopcion" | "adoptada";

export type SpaceHousing = "reducido" | "medio" | "amplio";
export type ExperienceLevel = "ninguna" | "basica" | "amplia";
export type CommitmentLevel = "bajo" | "medio" | "alto";

export type AdoptionStatus =
  | "pendiente"
  | "entrevista_programada"
  | "entrevista_realizada"
  | "aprobada"
  | "rechazada"
  | "cancelada";

export type InterviewType = "adopcion" | "hito";
export type InterviewStatus = "programada" | "confirmada" | "realizada" | "no_asistio" | "cancelada";
export type InterviewRating = "favorable" | "no_favorable";

export type MilestoneStatus =
  | "pendiente"
  | "disponible"
  | "completado"
  | "vencido"
  | "completado_con_retraso";

export type MilestoneRating = "excelente" | "buena" | "regular" | "mala";

export type DonationType = "unica" | "mensual" | "post_adopcion";
export type DonationStatus = "pendiente" | "exitosa" | "fallida";

export type NotificationChannel = "panel" | "push" | "correo";

export interface ShelterRecord {
  id: string;
  responsable_id: string;
  nombre: string;
  nombre_responsable: string;
  correo: string;
  telefono: string;
  ciudad: string;
  direccion: string;
  descripcion: string;
  estado: ShelterStatus;
  motivo_estado: string | null;
  stripe_account_id: string | null;
  stripe_estado: StripeStatus;
  enviada_en: string | null;
  resuelta_en: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface ShelterDocumentRecord {
  id: string;
  refugio_id: string;
  tipo: DocumentType;
  storage_path: string;
  nombre_archivo: string;
  mime_type: string;
  tamano_bytes: number;
  subido_en: string;
}

export interface UserProfileRecord {
  id: string;
  nombre: string;
  rol: UserRole;
  stripe_customer_id: string | null;
  creado_en: string;
  actualizado_en: string;
}
export type SponsorshipStatus = "pendiente" | "activo" | "cancelado";

export type LogEntity =
  | "refugio"
  | "mascota"
  | "solicitud_adopcion"
  | "hito"
  | "donacion"
  | "entrevista"
  | "bloqueo";

export interface CompatibilityProfileSnapshot {
  espacio: SpaceHousing;
  horas_en_casa: number;
  experiencia: ExperienceLevel;
  compromiso: CommitmentLevel;
  hay_ninos: boolean;
  tiene_otras_mascotas: boolean;
}

export interface PetRecord {
  id: string;
  refugio_id: string;
  nombre: string;
  especie: PetSpecies;
  tamano: PetSize;
  edad_anios: number;
  edad_meses: number;
  edad_total_meses: number;
  sexo: PetSex;
  actividad: ActivityLevel;
  descripcion: string;
  req_espacio_min: SpaceHousing;
  req_horas_min: number;
  req_experiencia: ExperienceLevel;
  req_compromiso: CommitmentLevel;
  compatible_ninos: boolean;
  compatible_otras_mascotas: boolean;
  estado: PetStatus;
  eliminada_en: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface PetPhotoRecord {
  id: string;
  mascota_id: string;
  storage_path: string;
  mime_type: string;
  tamano_bytes: number;
  orden: number;
  subido_en: string;
}

export interface AdoptionRequestRecord {
  id: string;
  mascota_id: string;
  adoptante_id: string;
  refugio_id: string;
  motivo_adopcion: string;
  tipo_vivienda: string;
  personas_hogar: number;
  direccion_domicilio: string;
  acepta_seguimiento: boolean;
  perfil_snapshot: CompatibilityProfileSnapshot;
  estado: AdoptionStatus;
  motivo_decision: string | null;
  resuelta_en: string | null;
  resuelta_por: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface InterviewRecord {
  id: string;
  tipo: InterviewType;
  solicitud_id: string;
  hito_id: string | null;
  refugio_id: string;
  adoptante_id: string;
  direccion_domicilio: string;
  fecha_hora: string;
  estado: InterviewStatus;
  valoracion: InterviewRating | null;
  observaciones: string | null;
  notas_refugio: string | null;
  motivo_cancelacion: string | null;
  solicitud_cambio_fecha: boolean;
  fecha_propuesta_adoptante: string | null;
  comentario_cambio_fecha: string | null;
  peticion_cambio_realizada: boolean;
  alerta_sin_resultado_en: string | null;
  agendada_por: string;
  creado_en: string;
  actualizado_en: string;
}

export interface MilestoneRecord {
  id: string;
  adopcion_id: string;
  dias: 7 | 30 | 90 | 180 | 365;
  fecha_programada: string;
  estado: MilestoneStatus;
  estado_salud: MilestoneRating | null;
  adaptacion: MilestoneRating | null;
  comentarios: string | null;
  foto_path: string | null;
  foto_mime_type: string | null;
  foto_tamano_bytes: number | null;
  completado_en: string | null;
  vencido_en: string | null;
  alerta_vencido_generada_en: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface DonationRecord {
  id: string;
  donante_id: string;
  refugio_id: string;
  mascota_id: string | null;
  apadrinamiento_id: string | null;
  adopcion_id: string | null;
  tipo: DonationType;
  monto: number;
  moneda: string;
  estado: DonationStatus;
  motivo_fallo: string | null;
  stripe_payment_intent_id: string | null;
  confirmada_en: string | null;
  expira_en: string;
  creado_en: string;
  actualizado_en: string;
}

export interface AuditLogRecord {
  id: string;
  entidad: LogEntity;
  entidad_id: string;
  estado_anterior: string | null;
  estado_nuevo: string;
  motivo: string | null;
  usuario_id: string | null;
  es_sistema: boolean;
  ocurrido_en: string;
}

