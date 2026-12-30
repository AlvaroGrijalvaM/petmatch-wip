import { supabase } from "@/lib/supabaseClient";
import type {
  EntidadBitacora,
  EstadoDonacion,
  EstadoEntrevista,
  EstadoRefugio,
  TipoDocumentoRefugio,
  TipoDonacion,
  TipoEntrevista,
  ValoracionEntrevista,
} from "@/types/database";

export interface SuperAdminShelterRow {
  id: string;
  responsable_id: string;
  nombre: string;
  nombre_responsable: string;
  correo: string;
  telefono: string;
  ciudad: string;
  direccion: string;
  descripcion: string;
  estado: EstadoRefugio;
  motivo_estado: string | null;
  stripe_estado: string;
  enviada_en: string | null;
  resuelta_en: string | null;
  creado_en: string;
}

export interface ShelterDocumentItem {
  id: string;
  tipo: TipoDocumentoRefugio;
  storage_path: string;
  nombre_archivo: string;
  mime_type: string;
  tamano_bytes: number;
  signedUrl: string;
}

export interface SuperAdminDonationRow {
  id: string;
  refugio_id: string;
  shelterName: string;
  donorName: string;
  tipo: TipoDonacion;
  monto: number;
  estado: EstadoDonacion;
  creado_en: string;
  confirmada_en: string | null;
}

export interface SuperAdminInterviewRow {
  id: string;
  tipo: TipoEntrevista;
  refugio_id: string;
  shelterName: string;
  adopterName: string;
  petName: string | null;
  milestoneDays: number | null;
  direccion_domicilio: string;
  fecha_hora: string;
  estado: EstadoEntrevista;
  valoracion: ValoracionEntrevista | null;
  notes: string | null;
  motivo_cancelacion: string | null;
  motivo_reagendado: string | null;
}

export interface SuperAdminLogRow {
  id: string;
  entidad: EntidadBitacora;
  entidad_id: string;
  estado_anterior: string | null;
  estado_nuevo: string;
  motivo: string | null;
  es_sistema: boolean;
  actorName: string;
  ocurrido_en: string;
}
export interface SuperAdminDeliveryRow {
  id: string; // folio de solicitud o entrega
  solicitud_id: string;
  adopcion_id: string | null;
  shelterId: string;
  shelterName: string;
  shelterCity: string;
  adopterName: string;
  petName: string;
  petSpecies: string;
  status: "pendiente" | "entregado" | "cancelado";
  deliveryDate: string | null;
  approvedAt: string;
  address: string;
}
export interface SuperAdminDashboardStats {
  pendingCount: number;
  oldestPendingDays: number;
  activeSheltersCount: number;
  suspendedSheltersCount: number;
  scheduledInterviewsCount: number;
  noResultInterviewsCount: number;
  successfulDonationsCount: number;
  successfulDonationsTotal: number;
  failedDonationsCount: number;
  latestLogs: SuperAdminLogRow[];
}


export async function fetchSuperAdminDeliveries(): Promise<SuperAdminDeliveryRow[]> {
  // El Super Admin consulta solicitudes que hayan llegado a aprobación o cancelación posterior
  const { data, error } = await supabase
    .from("solicitudes_adopcion")
    .select(`
      id,
      refugio_id,
      adoptante_id,
      mascota_id,
      estado,
      motivo_decision,
      resuelta_en,
      creado_en,
      refugios (
        id,
        nombre,
        ciudad
      ),
      mascotas (
        id,
        nombre,
        especie
      ),
      adoptante:perfiles!solicitudes_adopcion_adoptante_id_fkey (
        id,
        nombre
      ),
      adopciones (
        id,
        fecha_entrega,
        creado_en
      ),
      entrevistas (
        id,
        direccion_domicilio,
        tipo,
        estado,
        creado_en
      )
    `)
    .in("estado", ["aprobada", "cancelada"])
    .order("creado_en", { ascending: false });

  if (error) {
    throw new Error(error.message || "No se pudieron cargar las entregas para supervisión.");
  }

  interface RawItem {
    id: string;
    refugio_id: string;
    adoptante_id: string;
    mascota_id: string;
    estado: string;
    motivo_decision: string | null;
    resuelta_en: string | null;
    creado_en: string;
    refugios?: { id: string; nombre: string; ciudad: string } | null;
    mascotas?: { id: string; nombre: string; especie: string } | null;
    adoptante?: { id: string; nombre: string } | null;
    adopciones?: { id: string; fecha_entrega: string; creado_en: string }[] | { id: string; fecha_entrega: string; creado_en: string } | null;
    entrevistas?: { id: string; direccion_domicilio: string; tipo: string; estado: string; creado_en: string }[] | null;
  }

  const rows = (data ?? []) as unknown as RawItem[];

  return rows.map((row) => {
    const adopcion = Array.isArray(row.adopciones) ? row.adopciones[0] : row.adopciones;
    const entrevistas = row.entrevistas ?? [];
    // Priorizar domicilio de la entrevista realizada o programada
    const address =
      entrevistas.find((e) => e.direccion_domicilio && e.direccion_domicilio.trim())?.direccion_domicilio ??
      `Domicilio registrado (${row.refugios?.ciudad ?? "Sonora"})`;

    let status: "pendiente" | "entregado" | "cancelado" = "pendiente";
    if (adopcion?.fecha_entrega) {
      status = "entregado";
    } else if (row.estado === "cancelada") {
      status = "cancelado";
    }

    return {
      id: row.id,
      solicitud_id: row.id,
      adopcion_id: adopcion?.id ?? null,
      shelterId: row.refugio_id,
      shelterName: row.refugios?.nombre ?? "Refugio",
      shelterCity: row.refugios?.ciudad ?? "",
      adopterName: row.adoptante?.nombre ?? "Adoptante",
      petName: row.mascotas?.nombre ?? "Mascota",
      petSpecies: row.mascotas?.especie ?? "mascota",
      status,
      deliveryDate: adopcion?.fecha_entrega ?? null,
      approvedAt: row.resuelta_en ?? row.creado_en,
      address,
    };
  });
}


export const DOCUMENT_TYPE_LABELS: Record<TipoDocumentoRefugio, string> = {
  identificacion: "Identificación del responsable",
  comprobante_domicilio: "Comprobante de domicilio",
  constancia_existencia: "Documento de existencia",
  foto: "Foto del refugio",
};


export async function fetchPendingShelterRequests(): Promise<SuperAdminShelterRow[]> {
  const { data, error } = await supabase
    .from("refugios")
    .select(
      "id, responsable_id, nombre, nombre_responsable, correo, telefono, ciudad, direccion, descripcion, estado, motivo_estado, stripe_estado, enviada_en, resuelta_en, creado_en"
    )
    .eq("estado", "pendiente_verificacion")
    .order("enviada_en", { ascending: true, nullsFirst: false })
    .order("creado_en", { ascending: true });

  if (error) {
    throw new Error("No se pudieron cargar las solicitudes pendientes.");
  }

  return (data ?? []) as SuperAdminShelterRow[];
}

export async function fetchShelterRequestDetail(id: string): Promise<{
  shelter: SuperAdminShelterRow | null;
  documents: ShelterDocumentItem[];
  photos: ShelterDocumentItem[];
}> {
  const { data: shelter, error: shelterErr } = await supabase
    .from("refugios")
    .select(
      "id, responsable_id, nombre, nombre_responsable, correo, telefono, ciudad, direccion, descripcion, estado, motivo_estado, stripe_estado, enviada_en, resuelta_en, creado_en"
    )
    .eq("id", id)
    .maybeSingle();

  if (shelterErr) {
    throw new Error("No se pudo consultar la solicitud del refugio.");
  }

  if (!shelter) {
    return { shelter: null, documents: [], photos: [] };
  }

  const { data: docsRaw, error: docsErr } = await supabase
    .from("documentos_refugio")
    .select("id, tipo, storage_path, nombre_archivo, mime_type, tamano_bytes, subido_en")
    .eq("refugio_id", id)
    .order("subido_en", { ascending: true });

  if (docsErr) {
    throw new Error("No se pudieron cargar los documentos del refugio.");
  }

  const rows = (docsRaw ?? []) as Omit<ShelterDocumentItem, "signedUrl">[];
  const signedMap = new Map<string, string>();

  if (rows.length > 0) {
    const paths = rows.map((r) => r.storage_path);
    const { data: signedData } = await supabase.storage
      .from("refugio-documentos")
      .createSignedUrls(paths, 3600);

    if (signedData) {
      for (const item of signedData) {
        if (item.path && item.signedUrl) {
          signedMap.set(item.path, item.signedUrl);
        }
      }
    }
  }

  const withUrls: ShelterDocumentItem[] = rows.map((row) => ({
    ...row,
    signedUrl: signedMap.get(row.storage_path) ?? "",
  }));

  return {
    shelter: shelter as SuperAdminShelterRow,
    documents: withUrls.filter((d) => d.tipo !== "foto"),
    photos: withUrls.filter((d) => d.tipo === "foto"),
  };
}

export async function resolveShelterRequest(
  id: string,
  action: "approve" | "reject" | "info",
  reason?: string
): Promise<void> {
  const trimmedReason = reason?.trim() || null;

  let nextStatus: EstadoRefugio;
  let nextMotivo: string | null = null;

  if (action === "approve") {
    nextStatus = "activo";
    nextMotivo = null;
  } else if (action === "reject") {
    if (!trimmedReason) {
      throw new Error("El motivo del rechazo es obligatorio.");
    }
    nextStatus = "rechazado";
    nextMotivo = trimmedReason;
  } else {
    if (!trimmedReason) {
      throw new Error("El mensaje para solicitar información adicional es obligatorio.");
    }
    nextStatus = "informacion_adicional_requerida";
    nextMotivo = trimmedReason;
  }

  const { error } = await supabase
    .from("refugios")
    .update({
      estado: nextStatus,
      motivo_estado: nextMotivo,
    })
    .eq("id", id);

  if (error) {
    throw new Error(error.message || "No se pudo actualizar el estado de la solicitud.");
  }
}

export async function fetchActiveAndSuspendedShelters(): Promise<SuperAdminShelterRow[]> {
  const { data, error } = await supabase
    .from("refugios")
    .select(
      "id, responsable_id, nombre, nombre_responsable, correo, telefono, ciudad, direccion, descripcion, estado, motivo_estado, stripe_estado, enviada_en, resuelta_en, creado_en"
    )
    .in("estado", ["activo", "suspendido"])
    .order("nombre", { ascending: true });

  if (error) {
    throw new Error(error.message || "No se pudieron cargar los refugios.");
  }

  return (data ?? []) as SuperAdminShelterRow[];
}

export async function suspendShelter(id: string, reason: string): Promise<void> {
  const trimmed = reason.trim();
  if (!trimmed) {
    throw new Error("Escribe el motivo de la suspensión.");
  }

  const { error } = await supabase
    .from("refugios")
    .update({
      estado: "suspendido",
      motivo_estado: trimmed,
    })
    .eq("id", id);

  if (error) {
    throw new Error(error.message || "No se pudo suspender el refugio.");
  }
}

export async function reactivateShelter(id: string): Promise<void> {
  const { error } = await supabase
    .from("refugios")
    .update({
      estado: "activo",
      motivo_estado: null,
    })
    .eq("id", id);

  if (error) {
    throw new Error(error.message || "No se pudo reactivar el refugio.");
  }
}

export async function fetchSuperAdminDonations(): Promise<SuperAdminDonationRow[]> {
  const { data, error } = await supabase
    .from("donaciones")
    .select(`
      id,
      refugio_id,
      donante_id,
      tipo,
      monto,
      estado,
      confirmada_en,
      creado_en,
      refugios (
        id,
        nombre
      ),
      perfiles (
        id,
        nombre
      )
    `)
    .order("creado_en", { ascending: false });

  if (error) {
    throw new Error(error.message || "No se pudieron consultar las donaciones.");
  }

  interface RawDonationItem {
    id: string;
    refugio_id: string;
    donante_id: string;
    tipo: TipoDonacion;
    monto: number | string;
    estado: EstadoDonacion;
    confirmada_en: string | null;
    creado_en: string;
    refugios?: { id: string; nombre: string } | null;
    perfiles?: { id: string; nombre: string } | null;
  }

  return ((data ?? []) as unknown as RawDonationItem[]).map((row) => ({
    id: row.id,
    refugio_id: row.refugio_id,
    shelterName: row.refugios?.nombre ?? "Refugio",
    donorName: row.perfiles?.nombre ?? "Donante",
    tipo: row.tipo,
    monto: Number(row.monto),
    estado: row.estado,
    creado_en: row.creado_en,
    confirmada_en: row.confirmada_en,
  }));
}

export async function fetchSuperAdminInterviews(): Promise<SuperAdminInterviewRow[]> {
  const { data, error } = await supabase
    .from("entrevistas")
    .select(`
      *,
      refugios (
        id,
        nombre
      ),
      adoptante:perfiles!entrevistas_adoptante_id_fkey (
        id,
        nombre
      ),
      solicitudes_adopcion (
        id,
        mascota_id,
        mascotas (
          id,
          nombre
        )
      ),
      hitos (
        id,
        dias
      )
    `)
    .order("fecha_hora", { ascending: false });

  if (error) {
    throw new Error(error.message || "No se pudieron consultar las entrevistas.");
  }

  interface RawInterviewItem {
    id: string;
    tipo: TipoEntrevista;
    refugio_id: string;
    direccion_domicilio: string;
    fecha_hora: string;
    estado: EstadoEntrevista;
    notas_refugio?: string | null;
    observaciones?: string | null;
    motivo_cancelacion?: string | null;
    motivo_reagendado?: string | null;
    valoracion?: ValoracionEntrevista | null;
    refugios?: { id: string; nombre: string } | null;
    adoptante?: { id: string; nombre: string } | null;
    solicitudes_adopcion?: {
      id: string;
      mascota_id: string;
      mascotas?: { id: string; nombre: string } | null;
    } | null;
    hitos?: { id: string; dias: number } | null;
  }

  return ((data ?? []) as unknown as RawInterviewItem[]).map((row) => ({
    id: row.id,
    tipo: row.tipo,
    refugio_id: row.refugio_id,
    shelterName: row.refugios?.nombre ?? "Refugio",
    adopterName: row.adoptante?.nombre ?? "Adoptante",
    petName: row.solicitudes_adopcion?.mascotas?.nombre ?? null,
    milestoneDays: row.hitos?.dias ?? null,
    direccion_domicilio: row.direccion_domicilio,
    fecha_hora: row.fecha_hora,
    estado: row.estado,
    valoracion: row.valoracion ?? null,
    notes: row.observaciones ?? row.notas_refugio ?? null,
    motivo_cancelacion: row.motivo_cancelacion ?? null,
    motivo_reagendado: row.motivo_reagendado ?? null,
  }));
}

function formatRoleLabel(role?: string | null): string {
  switch (role) {
    case "super_admin":
      return "Super Admin";
    case "admin_refugio":
      return "Admin de Refugio";
    case "representante":
      return "Representante";
    case "adoptante":
      return "Adoptante";
    default:
      return "Usuario";
  }
}

export async function fetchSuperAdminLogs(filters?: {
  entidad?: string;
  desde?: string;
  hasta?: string;
}): Promise<SuperAdminLogRow[]> {
  let query = supabase
    .from("bitacora")
    .select(`
      id,
      entidad,
      entidad_id,
      estado_anterior,
      estado_nuevo,
      motivo,
      es_sistema,
      ocurrido_en,
      usuario_id,
      perfiles (
        id,
        nombre,
        rol
      )
    `)
    .order("ocurrido_en", { ascending: false });

  if (filters?.entidad) {
    query = query.eq("entidad", filters.entidad);
  }
  if (filters?.desde) {
    query = query.gte("ocurrido_en", new Date(`${filters.desde}T00:00:00`).toISOString());
  }
  if (filters?.hasta) {
    query = query.lte("ocurrido_en", new Date(`${filters.hasta}T23:59:59.999`).toISOString());
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(error.message || "No se pudo consultar la bitácora.");
  }

  interface RawLogItem {
    id: string;
    entidad: EntidadBitacora;
    entidad_id: string;
    estado_anterior: string | null;
    estado_nuevo: string;
    motivo: string | null;
    es_sistema: boolean;
    ocurrido_en: string;
    usuario_id: string | null;
    perfiles?: { id: string; nombre: string; rol: string } | null;
  }

  return ((data ?? []) as unknown as RawLogItem[]).map((row) => {
    let actor = "Sistema";
    if (!row.es_sistema && row.perfiles) {
      actor = `${row.perfiles.nombre} (${formatRoleLabel(row.perfiles.rol)})`;
    } else if (!row.es_sistema) {
      actor = "Usuario";
    }

    return {
      id: row.id,
      entidad: row.entidad,
      entidad_id: row.entidad_id,
      estado_anterior: row.estado_anterior,
      estado_nuevo: row.estado_nuevo,
      motivo: row.motivo,
      es_sistema: row.es_sistema,
      actorName: actor,
      ocurrido_en: row.ocurrido_en,
    };
  });
}

export async function fetchSuperAdminDashboardStats(): Promise<SuperAdminDashboardStats> {
  const [pendingReqs, allShelters, donations, interviews, logs] = await Promise.all([
    fetchPendingShelterRequests(),
    fetchActiveAndSuspendedShelters(),
    fetchSuperAdminDonations(),
    fetchSuperAdminInterviews(),
    fetchSuperAdminLogs(),
  ]);

  const now = new Date();
  const oldest = pendingReqs.reduce<string | null>((min, r) => {
    const dateStr = r.enviada_en || r.creado_en;
    return min === null || dateStr < min ? dateStr : min;
  }, null);

  const oldestPendingDays = oldest
    ? Math.max(0, Math.floor((now.getTime() - new Date(oldest).getTime()) / (24 * 60 * 60 * 1000)))
    : 0;

  const activeSheltersCount = allShelters.filter((s) => s.estado === "activo").length;
  const suspendedSheltersCount = allShelters.filter((s) => s.estado === "suspendido").length;

  const successfulDonations = donations.filter((d) => d.estado === "exitosa");
  const successfulDonationsCount = successfulDonations.length;
  const successfulDonationsTotal = successfulDonations.reduce((sum, d) => sum + d.monto, 0);
  const failedDonationsCount = donations.filter((d) => d.estado === "fallida").length;

  const scheduledInterviews = interviews.filter(
    (i) => i.estado === "programada" || i.estado === "confirmada"
  );
  const scheduledInterviewsCount = scheduledInterviews.length;
  const noResultInterviewsCount = scheduledInterviews.filter(
    (i) => new Date(i.fecha_hora).getTime() < now.getTime()
  ).length;

  return {
    pendingCount: pendingReqs.length,
    oldestPendingDays,
    activeSheltersCount,
    suspendedSheltersCount,
    scheduledInterviewsCount,
    noResultInterviewsCount,
    successfulDonationsCount,
    successfulDonationsTotal,
    failedDonationsCount,
    latestLogs: logs.slice(0, 5),
  };
}


