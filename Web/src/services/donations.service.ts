import { ApiError, apiClient } from "@/lib/apiClient";
import { supabase } from "@/lib/supabaseClient";
import type { EstadoStripe, TipoDonacion } from "@/types/database";

export const DONATION_TYPE_ORDER: TipoDonacion[] = ["unica", "mensual", "post_adopcion"];

export const DONATION_TYPE_LABEL: Record<TipoDonacion, string> = {
  unica: "Única",
  mensual: "Apadrinamiento mensual",
  post_adopcion: "Post-adopción",
};

export interface ShelterDonationRow {
  id: string;
  donorName: string;
  tipo: TipoDonacion;
  monto: number;
  fecha: string;
}

export interface ShelterStripeInfo {
  stripe_estado: EstadoStripe;
  accountLast4: string | null;
}

export interface StripeOnboardingResponse {
  url: string;
  stripe_account_id: string;
  stripe_estado: EstadoStripe;
}

export interface StripeStatusResponse {
  stripe_estado: EstadoStripe;
  charges_enabled: boolean;
  details_submitted?: boolean;
  stripe_account_last4?: string | null;
}

export interface StripeUnlinkResponse {
  ok: boolean;
  stripe_estado: EstadoStripe;
}

export function toSpanishDonationError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 0) {
      return "No se pudo conectar con el servidor de pagos. Verifica tu conexión e inténtalo de nuevo.";
    }
    if (err.status === 401) {
      return "Tu sesión expiró. Inicia sesión nuevamente para continuar.";
    }
    return err.message || fallback;
  }

  if (err && typeof err === "object") {
    const pgErr = err as { message?: string; code?: string };
    const msg = pgErr.message ?? "";
    if (pgErr.code === "42501" || msg.toLowerCase().includes("row-level security") || msg.toLowerCase().includes("permission denied")) {
      return "No tienes permiso para consultar o modificar la información de donaciones de este refugio.";
    }
    if (msg.toLowerCase().includes("failed to fetch") || msg.toLowerCase().includes("network")) {
      return "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";
    }
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return fallback;
}

export async function fetchShelterStripeInfo(refugioId: string): Promise<ShelterStripeInfo> {
  const { data, error } = await supabase
    .from("refugios")
    .select("stripe_estado, stripe_account_id")
    .eq("id", refugioId)
    .single();

  if (error || !data) {
    throw new Error(toSpanishDonationError(error, "No se pudo consultar el estado de Stripe de tu refugio."));
  }

  return {
    stripe_estado: data.stripe_estado as EstadoStripe,
    accountLast4: data.stripe_account_id ? String(data.stripe_account_id).slice(-4) : null,
  };
}

export async function fetchShelterDonations(refugioId: string): Promise<ShelterDonationRow[]> {
  const { data, error } = await supabase
    .from("donaciones")
    .select(`
      id,
      tipo,
      monto,
      confirmada_en,
      creado_en,
      perfiles (
        id,
        nombre
      )
    `)
    .eq("refugio_id", refugioId)
    .eq("estado", "exitosa")
    .order("confirmada_en", { ascending: false, nullsFirst: false })
    .order("creado_en", { ascending: false });

  if (error) {
    throw new Error(toSpanishDonationError(error, "No se pudieron cargar las donaciones recibidas."));
  }

  interface RawDonationRow {
    id: string;
    tipo: TipoDonacion;
    monto: number | string;
    confirmada_en: string | null;
    creado_en: string;
    perfiles?: { id: string; nombre: string } | { id: string; nombre: string }[] | null;
  }

  return ((data ?? []) as unknown as RawDonationRow[]).map((row) => {
    const perfil = Array.isArray(row.perfiles) ? row.perfiles[0] : row.perfiles;
    return {
      id: row.id,
      donorName: perfil?.nombre ?? "Donante",
      tipo: row.tipo,
      monto: Number(row.monto),
      fecha: row.confirmada_en ?? row.creado_en,
    };
  });
}

export async function fetchActiveSponsorshipsCount(refugioId: string): Promise<number> {
  const { count, error } = await supabase
    .from("apadrinamientos")
    .select("id", { count: "exact", head: true })
    .eq("refugio_id", refugioId)
    .in("estado", ["activo", "pendiente"]);

  if (error) {
    throw new Error(toSpanishDonationError(error, "No se pudo consultar el total de apadrinamientos activos."));
  }

  return count ?? 0;
}

export async function startStripeOnboarding(): Promise<StripeOnboardingResponse> {
  try {
    return await apiClient.post<StripeOnboardingResponse>("/stripe/connect/onboarding");
  } catch (err) {
    throw new Error(toSpanishDonationError(err, "No se pudo iniciar la vinculación con Stripe."));
  }
}

export async function syncStripeConnectStatus(): Promise<StripeStatusResponse> {
  try {
    return await apiClient.get<StripeStatusResponse>("/stripe/connect/status");
  } catch (err) {
    throw new Error(toSpanishDonationError(err, "No se pudo sincronizar el estado de tu cuenta de Stripe."));
  }
}

export async function unlinkStripeConnect(): Promise<StripeUnlinkResponse> {
  try {
    return await apiClient.delete<StripeUnlinkResponse>("/stripe/connect");
  } catch (err) {
    throw new Error(toSpanishDonationError(err, "No se pudo desvincular la cuenta de Stripe."));
  }
}
