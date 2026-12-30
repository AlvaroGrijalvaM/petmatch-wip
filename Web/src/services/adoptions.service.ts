import { supabase } from "@/lib/supabaseClient";
import type {
  EspecieMascota,
  EspacioVivienda,
  EstadoEntrevista,
  EstadoHito,
  EstadoMascota,
  EstadoSolicitud,
  NivelCompromiso,
  NivelExperiencia,
  NivelHito,
  SexoMascota,
  TamanoMascota,
  TipoEntrevista,
  TipoVivienda,
  ValoracionEntrevista,
} from "@/types/database";

export const ADOPTION_CONDITIONS = [
  "El adoptante se compromete a darle a la mascota alimento, agua, atención veterinaria y un lugar seguro donde vivir.",
  "El adoptante no podrá vender, regalar, ceder ni abandonar a la mascota. Si ya no puede conservarla, deberá avisar al refugio.",
  "El adoptante acepta el seguimiento post-adopción: registrar en la app cinco hitos, a los 7, 30, 90, 180 y 365 días contados desde la fecha de entrega, con un formulario y una foto en cada uno.",
] as const;

export const ESTADO_SOLICITUD_LABEL: Record<EstadoSolicitud, string> = {
  pendiente: "Pendiente",
  entrevista_programada: "Entrevista programada",
  entrevista_realizada: "Entrevista realizada",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
  cancelada: "Cancelada",
};

export const ESTADO_SOLICITUD_BADGE: Record<EstadoSolicitud, string> = {
  pendiente: "bg-amber-100 text-amber-900",
  entrevista_programada: "bg-cards-2 text-ink",
  entrevista_realizada: "bg-accent/70 text-ink",
  aprobada: "bg-accent text-ink",
  rechazada: "bg-rose-100 text-rose-900",
  cancelada: "bg-ink/10 text-ink/70",
};

export const ESPACIO_COMPAT_LABEL: Record<EspacioVivienda, string> = {
  reducido: "Reducido (departamento o cuarto)",
  medio: "Medio (casa sin patio)",
  amplio: "Amplio (casa con patio o jardín)",
};

export const EXPERIENCIA_COMPAT_LABEL: Record<NivelExperiencia, string> = {
  ninguna: "Ninguna",
  basica: "Básica",
  amplia: "Amplia",
};

export const COMPROMISO_COMPAT_LABEL: Record<NivelCompromiso, string> = {
  bajo: "Bajo",
  medio: "Medio",
  alto: "Alto",
};

export const TIPO_VIVIENDA_LABEL: Record<TipoVivienda, string> = {
  casa: "Casa",
  departamento: "Departamento",
  cuarto: "Cuarto",
  otro: "Otro",
};

export const ESPECIE_LABEL: Record<EspecieMascota, string> = {
  perro: "Perro",
  gato: "Gato",
  otra: "Otra",
};

export const TAMANO_LABEL: Record<TamanoMascota, string> = {
  pequeno: "Pequeño",
  mediano: "Mediano",
  grande: "Grande",
};

export const SEXO_LABEL: Record<SexoMascota, string> = {
  macho: "Macho",
  hembra: "Hembra",
};

export const ESTADO_HITO_LABEL: Record<EstadoHito, string> = {
  pendiente: "Pendiente",
  disponible: "Disponible",
  completado: "Completado",
  vencido: "Vencido",
  completado_con_retraso: "Completado con retraso",
};

export const NIVEL_HITO_LABEL: Record<NivelHito, string> = {
  excelente: "Excelente",
  buena: "Buena",
  regular: "Regular",
  mala: "Mala",
};

export const ESTADO_ENTREVISTA_LABEL: Record<EstadoEntrevista, string> = {
  programada: "Programada",
  confirmada: "Confirmada por adoptante",
  realizada: "Realizada",
  no_asistio: "No asistió",
  cancelada: "Cancelada",
};

export const ESTADO_ENTREVISTA_BADGE: Record<EstadoEntrevista, string> = {
  programada: "bg-accent",
  confirmada: "bg-cards-2 text-ink",
  realizada: "bg-ink text-background",
  no_asistio: "bg-rose-100 text-rose-900",
  cancelada: "bg-white/60 text-ink/70",
};

export const VALORACION_ENTREVISTA_LABEL: Record<ValoracionEntrevista, string> = {
  favorable: "Favorable",
  no_favorable: "No favorable",
};

/** Fecha de hoy (YYYY-MM-DD) en zona horaria de Sonora (America/Hermosillo). */
export function todaySonoraStr(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Hermosillo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Convierte fecha (YYYY-MM-DD) y hora (HH:MM) de Sonora (UTC-7, sin horario de verano) a ISO UTC. */
export function sonoraLocalToIso(date: string, time: string): string {
  return new Date(`${date}T${time}:00-07:00`).toISOString();
}

/** Extrae fecha (YYYY-MM-DD) y hora (HH:MM) en zona horaria de Sonora desde un timestamp ISO. */
export function sonoraPartsFromIso(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Hermosillo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Hermosillo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return { date, time };
}

export function formatAgeLabel(years: number, months: number): string {
  const y = years > 0 ? `${years} ${years === 1 ? "año" : "años"}` : "";
  const m = months > 0 ? `${months} ${months === 1 ? "mes" : "meses"}` : "";
  return [y, m].filter(Boolean).join(" y ") || "Recién nacida";
}

export interface AdoptionListItem {
  id: string;
  mascota_id: string;
  adoptante_id: string;
  refugio_id: string;
  estado: EstadoSolicitud;
  motivo_adopcion: string;
  acepta_seguimiento: boolean;
  motivo_decision: string | null;
  resuelta_en: string | null;
  creado_en: string;
  petName: string;
  petStatus: EstadoMascota;
  adopterName: string;
  deliveryDate: string | null;
  contractId: string | null;
}

export interface AdopterCompatibilityProfile {
  adoptante_id: string;
  espacio: EspacioVivienda;
  horas_en_casa: number;
  experiencia: NivelExperiencia;
  compromiso: NivelCompromiso;
  hay_ninos: boolean;
  tiene_otras_mascotas: boolean;
  tipo_vivienda: TipoVivienda;
  personas_hogar: number;
  calle_numero: string;
  colonia: string;
  ciudad: string;
  codigo_postal: string;
  actualizado_en: string;
}

export interface CompatibilityRpcResult {
  cumplidos: number;
  espacio_cumple: boolean;
  tiempo_cumple: boolean;
  experiencia_cumple: boolean;
  compromiso_cumple: boolean;
  ninos_cumple: boolean;
  mascotas_cumple: boolean;
  perfil_modificado: boolean;
  perfil_actualizado_en: string | null;
}

export interface AdoptionInterviewRow {
  id: string;
  tipo: TipoEntrevista;
  solicitud_id: string;
  hito_id: string | null;
  milestoneDays: number | null;
  direccion_domicilio: string;
  fecha_hora: string;
  estado: EstadoEntrevista;
  valoracion: ValoracionEntrevista | null;
  observaciones: string | null;
  notas_refugio: string | null;
  motivo_cancelacion: string | null;
  motivo_reagendado: string | null;
  solicitud_cambio_fecha: boolean;
  fecha_propuesta_adoptante: string | null;
  comentario_cambio_fecha: string | null;
  peticion_cambio_realizada: boolean;
}

export interface ContractSnapshot {
  numero?: string;
  refugio: {
    nombre: string;
    responsable: string;
    direccion: string;
    ciudad: string;
    correo?: string;
    telefono?: string;
  };
  adoptante: {
    nombre: string;
    tipo_vivienda: string;
    personas_hogar: number;
    domicilio: string;
  };
  mascota: {
    nombre: string;
    especie: string;
    tamano: string;
    sexo: string;
    edad: string;
  };
  acepta_seguimiento: boolean;
}

export interface AdoptionContractRow {
  id: string;
  solicitud_id: string;
  refugio_id: string;
  mascota_id: string;
  adoptante_id: string;
  fecha_contrato: string;
  condiciones: string;
  datos_snapshot: ContractSnapshot;
  creado_en: string;
}

export interface MilestoneRow {
  id: string;
  adopcion_id: string;
  dias: number;
  fecha_programada: string;
  estado: EstadoHito;
  completado_en: string | null;
  vencido_en: string | null;
}

export interface AdoptionDeliveryRow {
  id: string;
  solicitud_id: string;
  mascota_id: string;
  refugio_id: string;
  adoptante_id: string;
  fecha_entrega: string;
  creado_en: string;
  hitos: MilestoneRow[];
}

export interface AdoptionDetailData {
  id: string;
  mascota_id: string;
  adoptante_id: string;
  refugio_id: string;
  estado: EstadoSolicitud;
  motivo_adopcion: string;
  acepta_seguimiento: boolean;
  motivo_decision: string | null;
  resuelta_en: string | null;
  creado_en: string;
  pet: {
    id: string;
    nombre: string;
    especie: EspecieMascota;
    tamano: TamanoMascota;
    sexo: SexoMascota;
    edad_anios: number;
    edad_meses: number;
    estado: EstadoMascota;
    req_espacio_min: EspacioVivienda;
    req_horas_min: number;
    req_experiencia: NivelExperiencia;
    req_compromiso: NivelCompromiso;
    compatible_ninos: boolean;
    compatible_otras_mascotas: boolean;
  };
  adopter: {
    id: string;
    nombre: string;
  };
  adopterProfile: AdopterCompatibilityProfile | null;
  compatibility: CompatibilityRpcResult | null;
  interviews: AdoptionInterviewRow[];
  contract: AdoptionContractRow | null;
  delivery: AdoptionDeliveryRow | null;
  otherPendingCount: number;
}

export interface ShelterDeliveryItem {
  solicitudId: string;
  mascotaId: string;
  refugioId: string;
  adoptanteId: string;
  petName: string;
  adopterName: string;
  approvedAt: string;
  deliveryId: string | null;
  deliveryDate: string | null;
}

export interface FollowUpMilestoneInterview {
  id: string;
  estado: EstadoEntrevista;
  fecha_hora: string;
}

export interface FollowUpMilestone {
  id: string;
  adopcion_id: string;
  dias: number;
  fecha_programada: string;
  estado: EstadoHito;
  estado_salud: NivelHito | null;
  adaptacion: NivelHito | null;
  comentarios: string | null;
  foto_path: string | null;
  photoSignedUrl: string | null;
  completado_en: string | null;
  vencido_en: string | null;
  interview: FollowUpMilestoneInterview | null;
}

export interface FollowUpAdoptionItem {
  adopcionId: string;
  solicitudId: string;
  mascotaId: string;
  adoptanteId: string;
  petName: string;
  adopterName: string;
  fechaEntrega: string;
  hitos: FollowUpMilestone[];
}

export function toSpanishAdoptionError(
  error: { message?: string; code?: string } | null | undefined,
  fallback: string
): string {
  const msg = error?.message ?? "";
  if (!msg) return fallback;
  if (
    msg.includes("(RF-") ||
    msg.includes("(RN-") ||
    msg.includes("No se puede") ||
    msg.includes("No tienes permiso") ||
    msg.includes("Bloqueo no encontrado") ||
    msg.includes("Este bloqueo ya fue") ||
    msg.includes("Una solicitud de adopción solo puede aprobarse") ||
    msg.includes("La fecha de entrega") ||
    msg.includes("La nueva fecha") ||
    msg.includes("La mascota no está disponible") ||
    msg.includes("El contrato solo se genera") ||
    msg.includes("Solo se puede entregar") ||
    msg.includes("La entrevista de adopción") ||
    msg.includes("El hito no corresponde") ||
    msg.includes("El motivo")
  ) {
    return msg;
  }
  if (error?.code === "23505") {
    if (msg.includes("contratos")) return "Ya existe un contrato generado para esta solicitud.";
    if (msg.includes("adopciones")) return "La entrega de esta mascota ya fue registrada.";
    if (msg.includes("entrevistas_hito")) return "Este hito ya tiene una entrevista programada o realizada.";
    if (msg.includes("entrevistas")) return "Ya existe una entrevista activa para esta solicitud.";
    return "Esta acción ya fue registrada anteriormente.";
  }
  if (error?.code === "42501" || msg.toLowerCase().includes("row-level security") || msg.toLowerCase().includes("permission denied")) {
    return "No tienes permiso para realizar esta acción o tu refugio no está activo.";
  }
  if (error?.code === "PGRST116" || msg.toLowerCase().includes("0 rows")) {
    return "No encontramos el registro solicitado.";
  }
  if (msg.toLowerCase().includes("failed to fetch") || msg.toLowerCase().includes("network")) {
    return "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";
  }
  return fallback;
}

export async function fetchShelterAdoptions(refugioId: string): Promise<AdoptionListItem[]> {
  const { data, error } = await supabase
    .from("solicitudes_adopcion")
    .select(`
      id,
      mascota_id,
      adoptante_id,
      refugio_id,
      estado,
      motivo_adopcion,
      acepta_seguimiento,
      motivo_decision,
      resuelta_en,
      creado_en,
      mascotas ( id, nombre, estado ),
      adoptante:perfiles!solicitudes_adopcion_adoptante_id_fkey ( id, nombre ),
      adopciones ( id, fecha_entrega ),
      contratos ( id )
    `)
    .eq("refugio_id", refugioId)
    .order("creado_en", { ascending: false });

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudieron cargar las solicitudes de adopción."));
  }

  interface RawRow {
    id: string;
    mascota_id: string;
    adoptante_id: string;
    refugio_id: string;
    estado: EstadoSolicitud;
    motivo_adopcion: string;
    acepta_seguimiento: boolean;
    motivo_decision: string | null;
    resuelta_en: string | null;
    creado_en: string;
    mascotas?: { id: string; nombre: string; estado: EstadoMascota } | null;
    adoptante?: { id: string; nombre: string } | null;
    adopciones?: { id: string; fecha_entrega: string }[] | { id: string; fecha_entrega: string } | null;
    contratos?: { id: string }[] | { id: string } | null;
  }

  return ((data ?? []) as unknown as RawRow[]).map((row) => {
    const adopcionObj = Array.isArray(row.adopciones) ? row.adopciones[0] : row.adopciones;
    const contratoObj = Array.isArray(row.contratos) ? row.contratos[0] : row.contratos;
    return {
      id: row.id,
      mascota_id: row.mascota_id,
      adoptante_id: row.adoptante_id,
      refugio_id: row.refugio_id,
      estado: row.estado,
      motivo_adopcion: row.motivo_adopcion,
      acepta_seguimiento: row.acepta_seguimiento,
      motivo_decision: row.motivo_decision,
      resuelta_en: row.resuelta_en,
      creado_en: row.creado_en,
      petName: row.mascotas?.nombre ?? "Mascota",
      petStatus: row.mascotas?.estado ?? "disponible",
      adopterName: row.adoptante?.nombre ?? "Adoptante",
      deliveryDate: adopcionObj?.fecha_entrega ?? null,
      contractId: contratoObj?.id ?? null,
    };
  });
}

export async function fetchAdoptionDetail(solicitudId: string): Promise<AdoptionDetailData | null> {
  const { data: rawSol, error: solErr } = await supabase
    .from("solicitudes_adopcion")
    .select(`
      id,
      mascota_id,
      adoptante_id,
      refugio_id,
      estado,
      motivo_adopcion,
      acepta_seguimiento,
      motivo_decision,
      resuelta_en,
      creado_en,
      mascotas (
        id, nombre, especie, tamano, sexo, edad_anios, edad_meses, estado,
        req_espacio_min, req_horas_min, req_experiencia, req_compromiso,
        compatible_ninos, compatible_otras_mascotas
      ),
      adoptante:perfiles!solicitudes_adopcion_adoptante_id_fkey ( id, nombre ),
      contratos (
        id, solicitud_id, refugio_id, mascota_id, adoptante_id,
        fecha_contrato, condiciones, datos_snapshot, creado_en
      ),
      adopciones (
        id, solicitud_id, mascota_id, refugio_id, adoptante_id, fecha_entrega, creado_en,
        hitos ( id, adopcion_id, dias, fecha_programada, estado, completado_en, vencido_en )
      )
    `)
    .eq("id", solicitudId)
    .maybeSingle();

  if (solErr) {
    if (solErr.code === "22P02") return null;
    throw new Error(toSpanishAdoptionError(solErr, "No se pudo consultar el detalle de la solicitud."));
  }
  if (!rawSol) return null;

  interface RawDetail {
    id: string;
    mascota_id: string;
    adoptante_id: string;
    refugio_id: string;
    estado: EstadoSolicitud;
    motivo_adopcion: string;
    acepta_seguimiento: boolean;
    motivo_decision: string | null;
    resuelta_en: string | null;
    creado_en: string;
    mascotas: AdoptionDetailData["pet"];
    adoptante: AdoptionDetailData["adopter"];
    contratos: AdoptionContractRow[] | AdoptionContractRow | null;
    adopciones:
      | (AdoptionDeliveryRow & { hitos?: MilestoneRow[] })[]
      | (AdoptionDeliveryRow & { hitos?: MilestoneRow[] })
      | null;
  }

  const sol = rawSol as unknown as RawDetail;

  const [profileRes, compatRes, interviewsRes, otherCountRes] = await Promise.all([
    supabase
      .from("perfiles_compatibilidad")
      .select(
        "adoptante_id, espacio, horas_en_casa, experiencia, compromiso, hay_ninos, tiene_otras_mascotas, tipo_vivienda, personas_hogar, calle_numero, colonia, ciudad, codigo_postal, actualizado_en"
      )
      .eq("adoptante_id", sol.adoptante_id)
      .maybeSingle(),
    supabase.rpc("compatibilidad_solicitud", { p_solicitud_id: solicitudId }),
    supabase
      .from("entrevistas")
      .select(`
        *,
        hitos ( id, dias )
      `)
      .eq("solicitud_id", solicitudId)
      .order("fecha_hora", { ascending: true }),
    supabase
      .from("solicitudes_adopcion")
      .select("id", { count: "exact", head: true })
      .eq("mascota_id", sol.mascota_id)
      .neq("id", solicitudId)
      .in("estado", ["pendiente", "entrevista_programada", "entrevista_realizada"]),
  ]);

  if (profileRes.error) {
    throw new Error(toSpanishAdoptionError(profileRes.error, "No se pudo consultar el perfil del adoptante."));
  }
  if (compatRes.error) {
    throw new Error(toSpanishAdoptionError(compatRes.error, "No se pudo evaluar la compatibilidad de la solicitud."));
  }
  if (interviewsRes.error) {
    throw new Error(toSpanishAdoptionError(interviewsRes.error, "No se pudieron consultar las entrevistas."));
  }

  const compatRow = Array.isArray(compatRes.data)
    ? (compatRes.data[0] as CompatibilityRpcResult | undefined) ?? null
    : (compatRes.data as CompatibilityRpcResult | null);

  interface RawInterview {
    id: string;
    tipo: TipoEntrevista;
    solicitud_id: string;
    hito_id: string | null;
    direccion_domicilio: string;
    fecha_hora: string;
    estado: EstadoEntrevista;
    valoracion?: ValoracionEntrevista | null;
    observaciones?: string | null;
    notas_refugio?: string | null;
    motivo_cancelacion?: string | null;
    motivo_reagendado?: string | null;
    solicitud_cambio_fecha?: boolean;
    fecha_propuesta_adoptante?: string | null;
    comentario_cambio_fecha?: string | null;
    peticion_cambio_realizada?: boolean;
    hitos?: { id: string; dias: number } | null;
  }

  const interviews: AdoptionInterviewRow[] = ((interviewsRes.data ?? []) as unknown as RawInterview[]).map((i) => ({
    id: i.id,
    tipo: i.tipo,
    solicitud_id: i.solicitud_id,
    hito_id: i.hito_id,
    milestoneDays: i.hitos?.dias ?? null,
    direccion_domicilio: i.direccion_domicilio,
    fecha_hora: i.fecha_hora,
    estado: i.estado,
    valoracion: i.valoracion ?? null,
    observaciones: i.observaciones ?? null,
    notas_refugio: i.notas_refugio ?? null,
    motivo_cancelacion: i.motivo_cancelacion ?? null,
    motivo_reagendado: i.motivo_reagendado ?? null,
    solicitud_cambio_fecha: Boolean(i.solicitud_cambio_fecha),
    fecha_propuesta_adoptante: i.fecha_propuesta_adoptante ?? null,
    comentario_cambio_fecha: i.comentario_cambio_fecha ?? null,
    peticion_cambio_realizada: Boolean(i.peticion_cambio_realizada),
  }));

  const rawContract = Array.isArray(sol.contratos) ? sol.contratos[0] ?? null : sol.contratos ?? null;
  const rawDelivery = Array.isArray(sol.adopciones) ? sol.adopciones[0] ?? null : sol.adopciones ?? null;

  const delivery: AdoptionDeliveryRow | null = rawDelivery
    ? {
        ...rawDelivery,
        hitos: [...(rawDelivery.hitos ?? [])].sort((a, b) => a.dias - b.dias),
      }
    : null;

  return {
    id: sol.id,
    mascota_id: sol.mascota_id,
    adoptante_id: sol.adoptante_id,
    refugio_id: sol.refugio_id,
    estado: sol.estado,
    motivo_adopcion: sol.motivo_adopcion,
    acepta_seguimiento: sol.acepta_seguimiento,
    motivo_decision: sol.motivo_decision,
    resuelta_en: sol.resuelta_en,
    creado_en: sol.creado_en,
    pet: sol.mascotas,
    adopter: sol.adoptante,
    adopterProfile: (profileRes.data as AdopterCompatibilityProfile | null) ?? null,
    compatibility: compatRow,
    interviews,
    contract: rawContract,
    delivery,
    otherPendingCount: otherCountRes.count ?? 0,
  };
}

export async function decideAdoptionRequest(params: {
  solicitudId: string;
  action: "approve" | "reject";
  motivo?: string;
}): Promise<void> {
  if (params.action === "approve") {
    const { error } = await supabase
      .from("solicitudes_adopcion")
      .update({ estado: "aprobada" })
      .eq("id", params.solicitudId);

    if (error) {
      throw new Error(toSpanishAdoptionError(error, "No se pudo aprobar la solicitud."));
    }
    return;
  }

  const trimmed = params.motivo?.trim() ?? "";
  if (!trimmed) {
    throw new Error("El motivo del rechazo es obligatorio.");
  }

  const { error } = await supabase
    .from("solicitudes_adopcion")
    .update({ estado: "rechazada", motivo_decision: trimmed })
    .eq("id", params.solicitudId);

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudo rechazar la solicitud."));
  }
}

export async function cancelApprovedAdoption(params: {
  solicitudId: string;
  motivo: string;
}): Promise<void> {
  const trimmed = params.motivo.trim();
  if (!trimmed) {
    throw new Error("Escribe el motivo de la cancelación.");
  }

  const { error } = await supabase
    .from("solicitudes_adopcion")
    .update({ estado: "cancelada", motivo_decision: trimmed })
    .eq("id", params.solicitudId);

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudo cancelar la adopción."));
  }
}

export async function generateAdoptionContract(params: {
  detail: AdoptionDetailData;
  userId: string;
}): Promise<AdoptionContractRow> {
  const { detail, userId } = params;

  const { data: shelter, error: shelterErr } = await supabase
    .from("refugios")
    .select("id, nombre, nombre_responsable, direccion, ciudad, correo, telefono")
    .eq("id", detail.refugio_id)
    .single();

  if (shelterErr || !shelter) {
    throw new Error(toSpanishAdoptionError(shelterErr, "No se pudieron obtener los datos del refugio."));
  }

  const profile = detail.adopterProfile;
  const domicilio = profile
    ? `${profile.calle_numero}, Col. ${profile.colonia}, ${profile.ciudad}, C.P. ${profile.codigo_postal}`
    : "Domicilio registrado en perfil";

  const snapshot: ContractSnapshot = {
    numero: `CT-${detail.id.slice(0, 8).toUpperCase()}`,
    refugio: {
      nombre: shelter.nombre,
      responsable: shelter.nombre_responsable,
      direccion: shelter.direccion,
      ciudad: shelter.ciudad,
      correo: shelter.correo,
      telefono: shelter.telefono,
    },
    adoptante: {
      nombre: detail.adopter.nombre,
      tipo_vivienda: profile ? TIPO_VIVIENDA_LABEL[profile.tipo_vivienda] : "—",
      personas_hogar: profile?.personas_hogar ?? 1,
      domicilio,
    },
    mascota: {
      nombre: detail.pet.nombre,
      especie: ESPECIE_LABEL[detail.pet.especie],
      tamano: TAMANO_LABEL[detail.pet.tamano],
      sexo: SEXO_LABEL[detail.pet.sexo],
      edad: formatAgeLabel(detail.pet.edad_anios, detail.pet.edad_meses),
    },
    acepta_seguimiento: detail.acepta_seguimiento,
  };

  const { data, error } = await supabase
    .from("contratos")
    .insert({
      solicitud_id: detail.id,
      refugio_id: detail.refugio_id,
      mascota_id: detail.mascota_id,
      adoptante_id: detail.adoptante_id,
      condiciones: ADOPTION_CONDITIONS.join("\n"),
      datos_snapshot: snapshot,
      generado_por: userId,
    })
    .select(
      "id, solicitud_id, refugio_id, mascota_id, adoptante_id, fecha_contrato, condiciones, datos_snapshot, creado_en"
    )
    .single();

  if (error || !data) {
    throw new Error(toSpanishAdoptionError(error, "No se pudo generar el contrato de adopción."));
  }

  return data as AdoptionContractRow;
}

export async function fetchContractBySolicitudId(solicitudId: string): Promise<AdoptionContractRow | null> {
  const { data, error } = await supabase
    .from("contratos")
    .select(
      "id, solicitud_id, refugio_id, mascota_id, adoptante_id, fecha_contrato, condiciones, datos_snapshot, creado_en"
    )
    .eq("solicitud_id", solicitudId)
    .maybeSingle();

  if (error) {
    if (error.code === "22P02") return null;
    throw new Error(toSpanishAdoptionError(error, "No se pudo consultar el contrato."));
  }
  return (data as AdoptionContractRow | null) ?? null;
}

export async function registerAdoptionDelivery(params: {
  solicitudId: string;
  mascotaId: string;
  refugioId: string;
  adoptanteId: string;
  fechaEntrega: string;
  registradaPor: string;
}): Promise<AdoptionDeliveryRow> {
  const today = todaySonoraStr();
  if (!params.fechaEntrega) {
    throw new Error("Elige la fecha de entrega.");
  }
  if (params.fechaEntrega > today) {
    throw new Error("La fecha de entrega no puede ser futura. Elige hoy o una fecha anterior.");
  }

  const { data, error } = await supabase
    .from("adopciones")
    .insert({
      solicitud_id: params.solicitudId,
      mascota_id: params.mascotaId,
      refugio_id: params.refugioId,
      adoptante_id: params.adoptanteId,
      fecha_entrega: params.fechaEntrega,
      registrada_por: params.registradaPor,
    })
    .select("id, solicitud_id, mascota_id, refugio_id, adoptante_id, fecha_entrega, creado_en")
    .single();

  if (error || !data) {
    throw new Error(toSpanishAdoptionError(error, "No se pudo registrar la entrega de la mascota."));
  }

  const { data: hitosData } = await supabase
    .from("hitos")
    .select("id, adopcion_id, dias, fecha_programada, estado, completado_en, vencido_en")
    .eq("adopcion_id", data.id)
    .order("dias", { ascending: true });

  return {
    ...(data as Omit<AdoptionDeliveryRow, "hitos">),
    hitos: (hitosData ?? []) as MilestoneRow[],
  };
}

export async function fetchShelterDeliveries(refugioId: string): Promise<ShelterDeliveryItem[]> {
  const { data, error } = await supabase
    .from("solicitudes_adopcion")
    .select(`
      id,
      mascota_id,
      refugio_id,
      adoptante_id,
      resuelta_en,
      creado_en,
      mascotas ( id, nombre ),
      adoptante:perfiles!solicitudes_adopcion_adoptante_id_fkey ( id, nombre ),
      adopciones ( id, fecha_entrega )
    `)
    .eq("refugio_id", refugioId)
    .eq("estado", "aprobada")
    .order("creado_en", { ascending: false });

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudieron cargar las entregas."));
  }

  interface RawDeliveryList {
    id: string;
    mascota_id: string;
    refugio_id: string;
    adoptante_id: string;
    resuelta_en: string | null;
    creado_en: string;
    mascotas?: { id: string; nombre: string } | null;
    adoptante?: { id: string; nombre: string } | null;
    adopciones?: { id: string; fecha_entrega: string }[] | { id: string; fecha_entrega: string } | null;
  }

  return ((data ?? []) as unknown as RawDeliveryList[]).map((row) => {
    const adopcion = Array.isArray(row.adopciones) ? row.adopciones[0] : row.adopciones;
    return {
      solicitudId: row.id,
      mascotaId: row.mascota_id,
      refugioId: row.refugio_id,
      adoptanteId: row.adoptante_id,
      petName: row.mascotas?.nombre ?? "Mascota",
      adopterName: row.adoptante?.nombre ?? "Adoptante",
      approvedAt: row.resuelta_en ?? row.creado_en,
      deliveryId: adopcion?.id ?? null,
      deliveryDate: adopcion?.fecha_entrega ?? null,
    };
  });
}

export async function schedulePreAdoptionInterview(params: {
  solicitudId: string;
  refugioId: string;
  adoptanteId: string;
  direccionDomicilio: string;
  fechaHoraIso: string;
  notasRefugio?: string;
  agendadaPor: string;
}): Promise<void> {
  const { error } = await supabase.from("entrevistas").insert({
    tipo: "adopcion",
    solicitud_id: params.solicitudId,
    refugio_id: params.refugioId,
    adoptante_id: params.adoptanteId,
    direccion_domicilio: params.direccionDomicilio.trim(),
    fecha_hora: params.fechaHoraIso,
    notas_refugio: params.notasRefugio?.trim() || null,
    agendada_por: params.agendadaPor,
  });

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudo agendar la entrevista."));
  }
}

export async function completePreAdoptionInterview(params: {
  entrevistaId: string;
  valoracion: ValoracionEntrevista;
  observaciones: string;
}): Promise<void> {
  const trimmed = params.observaciones.trim();
  if (!trimmed) {
    throw new Error("Escribe las observaciones de la entrevista.");
  }

  const { error } = await supabase
    .from("entrevistas")
    .update({
      estado: "realizada",
      valoracion: params.valoracion,
      observaciones: trimmed,
    })
    .eq("id", params.entrevistaId);

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudo registrar el resultado de la entrevista."));
  }
}

export async function fetchShelterFollowUps(refugioId: string): Promise<FollowUpAdoptionItem[]> {
  const [adoptionsRes, interviewsRes] = await Promise.all([
    supabase
      .from("adopciones")
      .select(`
        id,
        solicitud_id,
        mascota_id,
        adoptante_id,
        fecha_entrega,
        mascotas ( id, nombre ),
        adoptante:perfiles!adopciones_adoptante_id_fkey ( id, nombre ),
        hitos (
          id,
          adopcion_id,
          dias,
          fecha_programada,
          estado,
          estado_salud,
          adaptacion,
          comentarios,
          foto_path,
          completado_en,
          vencido_en
        )
      `)
      .eq("refugio_id", refugioId)
      .order("fecha_entrega", { ascending: false }),
    supabase
      .from("entrevistas")
      .select("id, hito_id, estado, fecha_hora")
      .eq("refugio_id", refugioId)
      .eq("tipo", "hito")
      .order("fecha_hora", { ascending: false }),
  ]);

  if (adoptionsRes.error) {
    throw new Error(toSpanishAdoptionError(adoptionsRes.error, "No se pudo cargar el seguimiento post-adopción."));
  }
  if (interviewsRes.error) {
    throw new Error(toSpanishAdoptionError(interviewsRes.error, "No se pudieron consultar las entrevistas de seguimiento."));
  }

  interface RawMilestone {
    id: string;
    adopcion_id: string;
    dias: number;
    fecha_programada: string;
    estado: EstadoHito;
    estado_salud: NivelHito | null;
    adaptacion: NivelHito | null;
    comentarios: string | null;
    foto_path: string | null;
    completado_en: string | null;
    vencido_en: string | null;
  }

  interface RawAdoption {
    id: string;
    solicitud_id: string;
    mascota_id: string;
    adoptante_id: string;
    fecha_entrega: string;
    mascotas?: { id: string; nombre: string } | null;
    adoptante?: { id: string; nombre: string } | null;
    hitos?: RawMilestone[];
  }

  interface RawFollowUpInterview {
    id: string;
    hito_id: string | null;
    estado: EstadoEntrevista;
    fecha_hora: string;
  }

  const adoptions = (adoptionsRes.data ?? []) as unknown as RawAdoption[];
  const interviews = (interviewsRes.data ?? []) as unknown as RawFollowUpInterview[];

  // Para cada hito, priorizar entrevista activa o realizada (entrevistas_hito_activa_idx)
  const interviewByHito = new Map<string, FollowUpMilestoneInterview>();
  for (const row of interviews) {
    if (!row.hito_id) continue;
    const isActiveOrDone =
      row.estado === "programada" || row.estado === "confirmada" || row.estado === "realizada";
    if (isActiveOrDone && !interviewByHito.has(row.hito_id)) {
      interviewByHito.set(row.hito_id, {
        id: row.id,
        estado: row.estado,
        fecha_hora: row.fecha_hora,
      });
    }
  }

  // Generar URLs firmadas en lote desde el bucket privado 'hito-fotos'
  const photoPaths = Array.from(
    new Set(
      adoptions
        .flatMap((a) => a.hitos ?? [])
        .map((h) => h.foto_path)
        .filter((path): path is string => Boolean(path && path.trim()))
    )
  );

  const signedUrlByPath = new Map<string, string>();
  if (photoPaths.length > 0) {
    const { data: signedData } = await supabase.storage
      .from("hito-fotos")
      .createSignedUrls(photoPaths, 3600);

    if (signedData) {
      for (const item of signedData) {
        if (item.path && item.signedUrl) {
          signedUrlByPath.set(item.path, item.signedUrl);
        }
      }
    }
  }

  return adoptions.map((adoption) => {
    const hitos: FollowUpMilestone[] = [...(adoption.hitos ?? [])]
      .sort((a, b) => a.dias - b.dias)
      .map((h) => ({
        id: h.id,
        adopcion_id: h.adopcion_id,
        dias: h.dias,
        fecha_programada: h.fecha_programada,
        estado: h.estado,
        estado_salud: h.estado_salud ?? null,
        adaptacion: h.adaptacion ?? null,
        comentarios: h.comentarios ?? null,
        foto_path: h.foto_path ?? null,
        photoSignedUrl: h.foto_path ? (signedUrlByPath.get(h.foto_path) ?? null) : null,
        completado_en: h.completado_en ?? null,
        vencido_en: h.vencido_en ?? null,
        interview: interviewByHito.get(h.id) ?? null,
      }));

    return {
      adopcionId: adoption.id,
      solicitudId: adoption.solicitud_id,
      mascotaId: adoption.mascota_id,
      adoptanteId: adoption.adoptante_id,
      petName: adoption.mascotas?.nombre ?? "Mascota",
      adopterName: adoption.adoptante?.nombre ?? "Adoptante",
      fechaEntrega: adoption.fecha_entrega,
      hitos,
    };
  });
}

export async function fetchShelterScheduledInterviews(refugioId: string): Promise<
  {
    id: string;
    solicitud_id: string;
    fecha_hora: string;
    estado: EstadoEntrevista;
  }[]
> {
  const { data, error } = await supabase
    .from("entrevistas")
    .select("id, solicitud_id, fecha_hora, estado")
    .eq("refugio_id", refugioId)
    .in("estado", ["programada", "confirmada"]);

  if (error) {
    return [];
  }

  return (data ?? []) as {
    id: string;
    solicitud_id: string;
    fecha_hora: string;
    estado: EstadoEntrevista;
  }[];
}

