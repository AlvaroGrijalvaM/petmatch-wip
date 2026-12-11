import { createClient } from "@supabase/supabase-js";
import { env } from "./env";

/**
 * Cliente administrativo de Supabase (service_role).
 * Solo debe usarse en el servidor para operaciones privilegiadas:
 * webhooks de Stripe, tareas programadas, despacho de notificaciones y gestión de roles (RN-03, RN-07).
 */
export const supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

/**
 * Cliente público/anónimo para validar tokens JWT de usuario entrantes (RNF-06).
 */
export function createSupabaseUserClient(accessToken: string) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
