import { supabase } from "@/lib/supabaseClient";
import { toSpanishAdoptionError } from "@/services/adoptions.service";
import type {
  EstadoEntrevista,
  EstadoHito,
  EstadoSolicitud,
  TipoEntrevista,
  ValoracionEntrevista,
} from "@/types/database";

export interface ShelterInterviewRow {
  id: string;
  tipo: TipoEntrevista;
  solicitud_id: string;
  hito_id: string | null;
  milestoneDays: number | null;
  refugio_id: string;
  adoptante_id: string;
  adopterName: string;
  petId: string | null;
  petName: string;
  requestStatus: EstadoSolicitud | null;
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
  alerta_sin_resultado_en: string | null;
}

export interface PreAdoptionCandidate {
  solicitudId: string;
  adoptanteId: string;
  adopterName: string;
  petId: string;
  petName: string;
  sentAt: string;
  defaultAddress: string;
  noShowCount: number;
}

export interface ReadyToDecideCandidate {
  solicitudId: string;
  adopterName: string;
  petName: string;
  interviewDateIso: string;
  valoracion: ValoracionEntrevista | null;
}

export interface MilestoneCandidateItem {
  hitoId: string;
  dias: number;
  fechaProgramada: string;
  estado: EstadoHito;
}

export interface PostAdoptionCandidateGroup {
  adopcionId: string;
  solicitudId: string;
  adoptanteId: string;
  adopterName: string;
  petId: string;
  petName: string;
  deliveryDate: string;
  defaultAddress: string;
  hitos: MilestoneCandidateItem[];
}

export interface CandidatesToScheduleData {
  toSchedule: PreAdoptionCandidate[];
  toDecide: ReadyToDecideCandidate[];
  waitingCount: number;
  postAdoptionGroups: PostAdoptionCandidateGroup[];
}

export interface BlockedAdopterRow {
  id: string;
  adoptante_id: string;
  refugio_id: string;
  solicitud_id: string | null;
  adopterName: string;
  petName: string | null;
  motivo: string;
  bloqueado_hasta: string;
  creado_en: string;
}

function formatAddress(profile?: {
  calle_numero: string;
  colonia: string;
  ciudad: string;
  codigo_postal: string;
} | null): string {
  if (!profile) return "";
  return `${profile.calle_numero}, Col. ${profile.colonia}, ${profile.ciudad}, C.P. ${profile.codigo_postal}`;
}

export async function fetchShelterInterviews(refugioId: string): Promise<ShelterInterviewRow[]> {
  const { data, error } = await supabase
    .from("entrevistas")
    .select(`
      id,
      tipo,
      solicitud_id,
      hito_id,
      refugio_id,
      adoptante_id,
      direccion_domicilio,
      fecha_hora,
      estado,
      valoracion,
      observaciones,
      notas_refugio,
      motivo_cancelacion,
      motivo_reagendado,
      solicitud_cambio_fecha,
      fecha_propuesta_adoptante,
      comentario_cambio_fecha,
      peticion_cambio_realizada,
      alerta_sin_resultado_en,
      adoptante:perfiles!entrevistas_adoptante_id_fkey ( id, nombre ),
      solicitudes_adopcion (
        id,
        estado,
        mascota_id,
        mascotas ( id, nombre )
      ),
      hitos ( id, dias )
    `)
    .eq("refugio_id", refugioId)
    .order("fecha_hora", { ascending: true });

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudo cargar la agenda de entrevistas."));
  }

  interface RawRow {
    id: string;
    tipo: TipoEntrevista;
    solicitud_id: string;
    hito_id: string | null;
    refugio_id: string;
    adoptante_id: string;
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
    alerta_sin_resultado_en?: string | null;
    adoptante?: { id: string; nombre: string } | null;
    solicitudes_adopcion?: {
      id: string;
      estado: EstadoSolicitud;
      mascota_id: string;
      mascotas?: { id: string; nombre: string } | null;
    } | null;
    hitos?: { id: string; dias: number } | null;
  }

  return ((data ?? []) as unknown as RawRow[]).map((row) => ({
    id: row.id,
    tipo: row.tipo,
    solicitud_id: row.solicitud_id,
    hito_id: row.hito_id,
    milestoneDays: row.hitos?.dias ?? null,
    refugio_id: row.refugio_id,
    adoptante_id: row.adoptante_id,
    adopterName: row.adoptante?.nombre ?? "Adoptante",
    petId: row.solicitudes_adopcion?.mascota_id ?? null,
    petName: row.solicitudes_adopcion?.mascotas?.nombre ?? "Mascota",
    requestStatus: row.solicitudes_adopcion?.estado ?? null,
    direccion_domicilio: row.direccion_domicilio,
    fecha_hora: row.fecha_hora,
    estado: row.estado,
    valoracion: row.valoracion ?? null,
    observaciones: row.observaciones ?? null,
    notas_refugio: row.notas_refugio ?? null,
    motivo_cancelacion: row.motivo_cancelacion ?? null,
    motivo_reagendado: row.motivo_reagendado ?? null,
    solicitud_cambio_fecha: Boolean(row.solicitud_cambio_fecha),
    fecha_propuesta_adoptante: row.fecha_propuesta_adoptante ?? null,
    comentario_cambio_fecha: row.comentario_cambio_fecha ?? null,
    peticion_cambio_realizada: Boolean(row.peticion_cambio_realizada),
    alerta_sin_resultado_en: row.alerta_sin_resultado_en ?? null,
  }));
}

export async function fetchCandidatesToSchedule(refugioId: string): Promise<CandidatesToScheduleData> {
  const [solicitudesRes, adopcionesRes, interviewsRes] = await Promise.all([
    supabase
      .from("solicitudes_adopcion")
      .select(`
        id,
        mascota_id,
        adoptante_id,
        estado,
        creado_en,
        mascotas ( id, nombre ),
        adoptante:perfiles!solicitudes_adopcion_adoptante_id_fkey ( id, nombre )
      `)
      .eq("refugio_id", refugioId)
      .in("estado", ["pendiente", "entrevista_programada", "entrevista_realizada"])
      .order("creado_en", { ascending: true }),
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
        hitos ( id, dias, fecha_programada, estado )
      `)
      .eq("refugio_id", refugioId)
      .order("fecha_entrega", { ascending: false }),
    supabase
      .from("entrevistas")
      .select("id, tipo, solicitud_id, hito_id, estado, valoracion, fecha_hora")
      .eq("refugio_id", refugioId),
  ]);

  if (solicitudesRes.error) {
    throw new Error(toSpanishAdoptionError(solicitudesRes.error, "No se pudieron cargar las solicitudes pendientes."));
  }
  if (adopcionesRes.error) {
    throw new Error(toSpanishAdoptionError(adopcionesRes.error, "No se pudieron cargar las adopciones entregadas."));
  }
  if (interviewsRes.error) {
    throw new Error(toSpanishAdoptionError(interviewsRes.error, "No se pudieron consultar las entrevistas existentes."));
  }

  interface RawSolicitud {
    id: string;
    mascota_id: string;
    adoptante_id: string;
    estado: EstadoSolicitud;
    creado_en: string;
    mascotas?: { id: string; nombre: string } | null;
    adoptante?: { id: string; nombre: string } | null;
  }

  interface RawAdopcion {
    id: string;
    solicitud_id: string;
    mascota_id: string;
    adoptante_id: string;
    fecha_entrega: string;
    mascotas?: { id: string; nombre: string } | null;
    adoptante?: { id: string; nombre: string } | null;
    hitos?: { id: string; dias: number; fecha_programada: string; estado: EstadoHito }[];
  }

  interface RawInterviewLite {
    id: string;
    tipo: TipoEntrevista;
    solicitud_id: string;
    hito_id: string | null;
    estado: EstadoEntrevista;
    valoracion?: ValoracionEntrevista | null;
    fecha_hora: string;
  }

  const solicitudes = (solicitudesRes.data ?? []) as unknown as RawSolicitud[];
  const adopciones = (adopcionesRes.data ?? []) as unknown as RawAdopcion[];
  const interviews = (interviewsRes.data ?? []) as unknown as RawInterviewLite[];

  const adopterIds = Array.from(
    new Set([
      ...solicitudes.map((s) => s.adoptante_id),
      ...adopciones.map((a) => a.adoptante_id),
    ])
  );

  const addressByAdopter = new Map<string, string>();
  if (adopterIds.length > 0) {
    const { data: profilesData, error: profilesErr } = await supabase
      .from("perfiles_compatibilidad")
      .select("adoptante_id, calle_numero, colonia, ciudad, codigo_postal")
      .in("adoptante_id", adopterIds);

    if (profilesErr) {
      throw new Error(toSpanishAdoptionError(profilesErr, "No se pudieron consultar los domicilios de los adoptantes."));
    }

    for (const p of (profilesData ?? []) as {
      adoptante_id: string;
      calle_numero: string;
      colonia: string;
      ciudad: string;
      codigo_postal: string;
    }[]) {
      addressByAdopter.set(p.adoptante_id, formatAddress(p));
    }
  }

  const toSchedule: PreAdoptionCandidate[] = [];
  const toDecide: ReadyToDecideCandidate[] = [];
  let waitingCount = 0;

  for (const sol of solicitudes) {
    const solPreInterviews = interviews.filter(
      (i) => i.tipo === "adopcion" && i.solicitud_id === sol.id
    );
    const hasActive = solPreInterviews.some(
      (i) => i.estado === "programada" || i.estado === "confirmada"
    );
    const doneInterview = [...solPreInterviews]
      .sort((a, b) => new Date(b.fecha_hora).getTime() - new Date(a.fecha_hora).getTime())
      .find((i) => i.estado === "realizada");

    if (sol.estado === "pendiente" && !hasActive) {
      const noShowCount = solPreInterviews.filter((i) => i.estado === "no_asistio").length;
      toSchedule.push({
        solicitudId: sol.id,
        adoptanteId: sol.adoptante_id,
        adopterName: sol.adoptante?.nombre ?? "Adoptante",
        petId: sol.mascota_id,
        petName: sol.mascotas?.nombre ?? "Mascota",
        sentAt: sol.creado_en,
        defaultAddress: addressByAdopter.get(sol.adoptante_id) ?? "",
        noShowCount,
      });
    } else if (sol.estado === "entrevista_programada" || hasActive) {
      waitingCount += 1;
    } else if (sol.estado === "entrevista_realizada" || doneInterview) {
      toDecide.push({
        solicitudId: sol.id,
        adopterName: sol.adoptante?.nombre ?? "Adoptante",
        petName: sol.mascotas?.nombre ?? "Mascota",
        interviewDateIso: doneInterview?.fecha_hora ?? sol.creado_en,
        valoracion: doneInterview?.valoracion ?? null,
      });
    }
  }

  const occupiedHitoIds = new Set(
    interviews
      .filter(
        (i) =>
          i.tipo === "hito" &&
          i.hito_id !== null &&
          (i.estado === "programada" || i.estado === "confirmada" || i.estado === "realizada")
      )
      .map((i) => i.hito_id as string)
  );

  const postAdoptionGroups: PostAdoptionCandidateGroup[] = [];
  for (const ad of adopciones) {
    const availableHitos = [...(ad.hitos ?? [])]
      .filter((h) => !occupiedHitoIds.has(h.id))
      .sort((a, b) => a.dias - b.dias)
      .map((h) => ({
        hitoId: h.id,
        dias: h.dias,
        fechaProgramada: h.fecha_programada,
        estado: h.estado,
      }));

    if (availableHitos.length > 0) {
      postAdoptionGroups.push({
        adopcionId: ad.id,
        solicitudId: ad.solicitud_id,
        adoptanteId: ad.adoptante_id,
        adopterName: ad.adoptante?.nombre ?? "Adoptante",
        petId: ad.mascota_id,
        petName: ad.mascotas?.nombre ?? "Mascota",
        deliveryDate: ad.fecha_entrega,
        defaultAddress: addressByAdopter.get(ad.adoptante_id) ?? "",
        hitos: availableHitos,
      });
    }
  }

  return {
    toSchedule,
    toDecide,
    waitingCount,
    postAdoptionGroups,
  };
}

export async function fetchShelterBlockedAdopters(refugioId: string): Promise<BlockedAdopterRow[]> {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("bloqueos_adoptante")
    .select(`
      id,
      adoptante_id,
      refugio_id,
      solicitud_id,
      motivo,
      bloqueado_hasta,
      creado_en,
      adoptante:perfiles!bloqueos_adoptante_adoptante_id_fkey ( id, nombre ),
      solicitudes_adopcion (
        id,
        mascotas ( id, nombre )
      )
    `)
    .eq("refugio_id", refugioId)
    .is("levantado_en", null)
    .gt("bloqueado_hasta", nowIso)
    .order("creado_en", { ascending: false });

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudieron cargar los adoptantes bloqueados."));
  }

  interface RawBlocked {
    id: string;
    adoptante_id: string;
    refugio_id: string;
    solicitud_id: string | null;
    motivo: string;
    bloqueado_hasta: string;
    creado_en: string;
    adoptante?: { id: string; nombre: string } | null;
    solicitudes_adopcion?: { id: string; mascotas?: { id: string; nombre: string } | null } | null;
  }

  return ((data ?? []) as unknown as RawBlocked[]).map((row) => ({
    id: row.id,
    adoptante_id: row.adoptante_id,
    refugio_id: row.refugio_id,
    solicitud_id: row.solicitud_id,
    adopterName: row.adoptante?.nombre ?? "Adoptante",
    petName: row.solicitudes_adopcion?.mascotas?.nombre ?? null,
    motivo: row.motivo,
    bloqueado_hasta: row.bloqueado_hasta,
    creado_en: row.creado_en,
  }));
}

export async function scheduleInterview(params: {
  tipo: TipoEntrevista;
  solicitudId: string;
  hitoId?: string | null;
  refugioId: string;
  adoptanteId: string;
  direccionDomicilio: string;
  fechaHoraIso: string;
  notasRefugio?: string;
  agendadaPor: string;
}): Promise<void> {
  if (new Date(params.fechaHoraIso).getTime() <= Date.now()) {
    throw new Error("La fecha y hora de la entrevista deben ser futuras (RF-62).");
  }

  const payload: Record<string, unknown> = {
    tipo: params.tipo,
    solicitud_id: params.solicitudId,
    refugio_id: params.refugioId,
    adoptante_id: params.adoptanteId,
    direccion_domicilio: params.direccionDomicilio.trim() || "Domicilio registrado en perfil",
    fecha_hora: params.fechaHoraIso,
    notas_refugio: params.notasRefugio?.trim() || null,
    agendada_por: params.agendadaPor,
  };

  if (params.tipo === "hito") {
    if (!params.hitoId) {
      throw new Error("Selecciona el hito de seguimiento para agendar la entrevista.");
    }
    payload.hito_id = params.hitoId;
  }

  const { error } = await supabase.from("entrevistas").insert(payload);

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudo agendar la entrevista."));
  }
}

export async function rescheduleInterview(params: {
  entrevistaId: string;
  fechaHoraIso: string;
  motivoReagendado: string;
  notasRefugio?: string;
}): Promise<void> {
  const motivo = params.motivoReagendado.trim();
  if (!motivo) {
    throw new Error("El motivo para reagendar la entrevista es obligatorio (RF-66, RN-17).");
  }
  if (motivo.length < 10) {
    throw new Error("Escribe al menos 10 caracteres en el motivo de reagendado.");
  }
  if (new Date(params.fechaHoraIso).getTime() <= Date.now()) {
    throw new Error("La nueva fecha de la entrevista debe ser futura (RF-66).");
  }

  const { error } = await supabase
    .from("entrevistas")
    .update({
      fecha_hora: params.fechaHoraIso,
      motivo_reagendado: motivo,
      notas_refugio: params.notasRefugio?.trim() || null,
      solicitud_cambio_fecha: false,
      fecha_propuesta_adoptante: null,
      comentario_cambio_fecha: null,
    })
    .eq("id", params.entrevistaId);

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudo reprogramar la entrevista."));
  }
}

export async function cancelInterview(params: {
  entrevistaId: string;
  motivoCancelacion: string;
}): Promise<void> {
  const motivo = params.motivoCancelacion.trim();
  if (!motivo) {
    throw new Error("El motivo de la cancelación es obligatorio (RN-17, RN-20).");
  }
  if (motivo.length < 10) {
    throw new Error("Escribe al menos 10 caracteres en el motivo de cancelación.");
  }

  const { error } = await supabase
    .from("entrevistas")
    .update({
      estado: "cancelada",
      motivo_cancelacion: motivo,
    })
    .eq("id", params.entrevistaId);

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudo cancelar la entrevista."));
  }
}

export async function recordInterviewResult(params: {
  entrevistaId: string;
  tipo: TipoEntrevista;
  resultado: "realizada" | "no_asistio";
  valoracion?: ValoracionEntrevista;
  observaciones?: string;
}): Promise<void> {
  if (params.resultado === "realizada") {
    const obs = params.observaciones?.trim() ?? "";
    if (!obs) {
      throw new Error("Escribe las observaciones de la entrevista.");
    }
    if (obs.length < 10) {
      throw new Error("Escribe al menos 10 caracteres en las observaciones.");
    }
    if (params.tipo === "adopcion" && !params.valoracion) {
      throw new Error("Elige una valoración para la entrevista de adopción.");
    }

    const { error } = await supabase
      .from("entrevistas")
      .update({
        estado: "realizada",
        observaciones: obs,
        ...(params.tipo === "adopcion" ? { valoracion: params.valoracion } : {}),
      })
      .eq("id", params.entrevistaId);

    if (error) {
      throw new Error(toSpanishAdoptionError(error, "No se pudo registrar el resultado de la entrevista."));
    }
    return;
  }

  const obsOptional = params.observaciones?.trim() || null;
  const { error } = await supabase
    .from("entrevistas")
    .update({
      estado: "no_asistio",
      ...(obsOptional ? { observaciones: obsOptional } : {}),
    })
    .eq("id", params.entrevistaId);

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudo registrar la inasistencia."));
  }
}

export async function unblockAdopter(bloqueoId: string): Promise<void> {
  const { error } = await supabase.rpc("levantar_bloqueo_adoptante", {
    p_bloqueo_id: bloqueoId,
  });

  if (error) {
    throw new Error(toSpanishAdoptionError(error, "No se pudo levantar el bloqueo del adoptante."));
  }
}


