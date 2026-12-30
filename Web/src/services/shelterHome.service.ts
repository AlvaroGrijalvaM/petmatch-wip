import { supabase } from "@/lib/supabaseClient";
import type { TipoDonacion } from "@/types/database";

export interface ShelterOverdueMilestoneItem {
  id: string;
  adopcionId: string;
  solicitudId: string;
  dias: number;
  dueDate: string;
  petName: string;
  adopterName: string;
}

export interface ShelterNewAdoptionRequestItem {
  solicitudId: string;
  petName: string;
  adopterName: string;
  sentAt: string;
}

export interface ShelterRecentDonationItem {
  id: string;
  donorName: string;
  tipo: TipoDonacion;
  monto: number;
  date: string;
}

export interface ShelterHomeSummary {
  overdueMilestones: ShelterOverdueMilestoneItem[];
  newAdoptionRequests: ShelterNewAdoptionRequestItem[];
  receivedDonations: ShelterRecentDonationItem[];
}

export async function fetchShelterHomeSummary(refugioId: string): Promise<ShelterHomeSummary> {
  const [milestonesRes, requestsRes, donationsRes] = await Promise.all([
    supabase
      .from("hitos")
      .select(`
        id,
        adopcion_id,
        dias,
        fecha_programada,
        adopciones!inner (
          id,
          solicitud_id,
          refugio_id,
          mascotas ( id, nombre ),
          adoptante:perfiles!adopciones_adoptante_id_fkey ( id, nombre )
        )
      `)
      .eq("adopciones.refugio_id", refugioId)
      .eq("estado", "vencido")
      .order("fecha_programada", { ascending: true }),

    supabase
      .from("solicitudes_adopcion")
      .select(`
        id,
        creado_en,
        mascotas ( id, nombre ),
        adoptante:perfiles!solicitudes_adopcion_adoptante_id_fkey ( id, nombre )
      `)
      .eq("refugio_id", refugioId)
      .eq("estado", "pendiente")
      .order("creado_en", { ascending: false }),

    supabase
      .from("donaciones")
      .select(`
        id,
        tipo,
        monto,
        confirmada_en,
        creado_en,
        perfiles ( id, nombre )
      `)
      .eq("refugio_id", refugioId)
      .eq("estado", "exitosa")
      .order("confirmada_en", { ascending: false, nullsFirst: false })
      .order("creado_en", { ascending: false }),
  ]);

  if (milestonesRes.error) {
    throw new Error("No se pudieron consultar los hitos vencidos del refugio.");
  }
  if (requestsRes.error) {
    throw new Error("No se pudieron consultar las solicitudes de adopción pendientes.");
  }
  if (donationsRes.error) {
    throw new Error("No se pudieron consultar las donaciones recientes.");
  }

  interface RawOverdueRow {
    id: string;
    adopcion_id: string;
    dias: number;
    fecha_programada: string;
    adopciones:
      | {
          id: string;
          solicitud_id: string;
          mascotas?: { id: string; nombre: string } | { id: string; nombre: string }[] | null;
          adoptante?: { id: string; nombre: string } | { id: string; nombre: string }[] | null;
        }
      | {
          id: string;
          solicitud_id: string;
          mascotas?: { id: string; nombre: string } | { id: string; nombre: string }[] | null;
          adoptante?: { id: string; nombre: string } | { id: string; nombre: string }[] | null;
        }[];
  }

  interface RawRequestRow {
    id: string;
    creado_en: string;
    mascotas?: { id: string; nombre: string } | { id: string; nombre: string }[] | null;
    adoptante?: { id: string; nombre: string } | { id: string; nombre: string }[] | null;
  }

  interface RawDonationRow {
    id: string;
    tipo: TipoDonacion;
    monto: number | string;
    confirmada_en: string | null;
    creado_en: string;
    perfiles?: { id: string; nombre: string } | { id: string; nombre: string }[] | null;
  }

  const overdueMilestones: ShelterOverdueMilestoneItem[] = (
    (milestonesRes.data ?? []) as unknown as RawOverdueRow[]
  ).map((row) => {
    const adopcion = Array.isArray(row.adopciones) ? row.adopciones[0] : row.adopciones;
    const mascota = adopcion?.mascotas
      ? Array.isArray(adopcion.mascotas)
        ? adopcion.mascotas[0]
        : adopcion.mascotas
      : null;
    const adoptante = adopcion?.adoptante
      ? Array.isArray(adopcion.adoptante)
        ? adopcion.adoptante[0]
        : adopcion.adoptante
      : null;

    return {
      id: row.id,
      adopcionId: row.adopcion_id,
      solicitudId: adopcion?.solicitud_id ?? "",
      dias: row.dias,
      dueDate: row.fecha_programada,
      petName: mascota?.nombre ?? "Mascota",
      adopterName: adoptante?.nombre ?? "Adoptante",
    };
  });

  const newAdoptionRequests: ShelterNewAdoptionRequestItem[] = (
    (requestsRes.data ?? []) as unknown as RawRequestRow[]
  ).map((row) => {
    const mascota = Array.isArray(row.mascotas) ? row.mascotas[0] : row.mascotas;
    const adoptante = Array.isArray(row.adoptante) ? row.adoptante[0] : row.adoptante;

    return {
      solicitudId: row.id,
      petName: mascota?.nombre ?? "Mascota",
      adopterName: adoptante?.nombre ?? "Adoptante",
      sentAt: row.creado_en,
    };
  });

  const receivedDonations: ShelterRecentDonationItem[] = (
    (donationsRes.data ?? []) as unknown as RawDonationRow[]
  ).map((row) => {
    const perfil = Array.isArray(row.perfiles) ? row.perfiles[0] : row.perfiles;

    return {
      id: row.id,
      donorName: perfil?.nombre ?? "Donante",
      tipo: row.tipo,
      monto: Number(row.monto),
      date: row.confirmada_en ?? row.creado_en,
    };
  });

  return {
    overdueMilestones,
    newAdoptionRequests,
    receivedDonations,
  };
}
