import { z } from "zod";

const envSchema = z.object({
  VITE_SUPABASE_URL: z.string().url("VITE_SUPABASE_URL debe ser una URL válida."),
  VITE_SUPABASE_ANON_KEY: z.string().min(1, "VITE_SUPABASE_ANON_KEY es requerida."),
  VITE_API_URL: z.string().url("VITE_API_URL debe ser una URL válida."),
});

const rawEnv = {
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  VITE_API_URL: import.meta.env.VITE_API_URL,
};

const parsed = envSchema.safeParse(rawEnv);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Error en variables de entorno de Web: ${details}`);
}

export const env = {
  SUPABASE_URL: parsed.data.VITE_SUPABASE_URL.replace(/\/+$/, ""),
  SUPABASE_ANON_KEY: parsed.data.VITE_SUPABASE_ANON_KEY,
  API_URL: parsed.data.VITE_API_URL.replace(/\/+$/, ""),
} as const;
