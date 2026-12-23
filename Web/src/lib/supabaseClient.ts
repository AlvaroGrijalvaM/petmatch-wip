import { createClient } from "@supabase/supabase-js";
import { env } from "@/config/env";

const storage = typeof window !== "undefined" ? window.localStorage : undefined;

export const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage,
  },
});
