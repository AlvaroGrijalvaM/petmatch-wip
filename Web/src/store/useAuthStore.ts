import type { Session, Subscription } from "@supabase/supabase-js";
import { create } from "zustand";
import { supabase } from "@/lib/supabaseClient";
import type { RefugioAsociado, RolUsuario } from "@/types/database";

export interface AuthUser {
  id: string;
  email: string;
  nombre: string;
  rol: RolUsuario;
  emailConfirmed: boolean;
}

interface AuthState {
  session: Session | null;
  user: AuthUser | null;
  rol: RolUsuario | null;
  refugio: RefugioAsociado | null;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;

  initialize: () => Promise<void>;
  refreshContext: (
    sessionOverride?: Session | null,
    options?: { silent?: boolean }
  ) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

let authSubscription: Subscription | null = null;
let initializePromise: Promise<void> | null = null;

async function fetchUserContext(session: Session): Promise<{
  user: AuthUser;
  refugio: RefugioAsociado | null;
}> {
  const { data: perfil, error: perfilError } = await supabase
    .from("perfiles")
    .select("id, nombre, rol")
    .eq("id", session.user.id)
    .single();

  if (perfilError || !perfil) {
    throw new Error("No se pudo cargar el perfil del usuario.");
  }

  const rol = perfil.rol as RolUsuario;
  let refugio: RefugioAsociado | null = null;

  if (rol === "representante" || rol === "admin_refugio") {
    const { data: refugioData } = await supabase
      .from("refugios")
      .select("id, nombre, estado, motivo_estado, stripe_estado, correo, ciudad")
      .eq("responsable_id", session.user.id)
      .maybeSingle();

    if (refugioData) {
      refugio = refugioData as RefugioAsociado;
    }
  }

  return {
    user: {
      id: session.user.id,
      email: session.user.email ?? "",
      nombre: perfil.nombre,
      rol,
      emailConfirmed: Boolean(session.user.email_confirmed_at),
    },
    refugio,
  };
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  rol: null,
  refugio: null,
  isLoading: true,
  isInitialized: false,
  error: null,

  clearError: () => set({ error: null }),

  refreshContext: async (sessionOverride, options) => {
    const silent = options?.silent ?? false;
    if (!silent || !get().isInitialized) {
      set({ isLoading: true, error: null });
    } else {
      set({ error: null });
    }

    try {
      const activeSession =
        sessionOverride !== undefined
          ? sessionOverride
          : (await supabase.auth.getSession()).data.session;

      if (!activeSession) {
        set({
          session: null,
          user: null,
          rol: null,
          refugio: null,
          isLoading: false,
          isInitialized: true,
        });
        return;
      }

      const { user, refugio } = await fetchUserContext(activeSession);

      set({
        session: activeSession,
        user,
        rol: user.rol,
        refugio,
        isLoading: false,
        isInitialized: true,
        error: null,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "No se pudo verificar la sesión actual.";
      set({
        session: null,
        user: null,
        rol: null,
        refugio: null,
        isLoading: false,
        isInitialized: true,
        error: message,
      });
    }
  },

  initialize: async () => {
    if (get().isInitialized && authSubscription) return;
    if (initializePromise) return initializePromise;

    initializePromise = (async () => {
      await get().refreshContext();

      if (!authSubscription) {
        const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
          if (event === "SIGNED_OUT" || !nextSession) {
            set({
              session: null,
              user: null,
              rol: null,
              refugio: null,
              isLoading: false,
              isInitialized: true,
              error: null,
            });
            return;
          }

          if (
            event === "SIGNED_IN" ||
            event === "TOKEN_REFRESHED" ||
            event === "USER_UPDATED"
          ) {
            const isAlreadyLoaded = get().isInitialized && get().user !== null;
            void get().refreshContext(nextSession, { silent: isAlreadyLoaded });
          }
        });

        authSubscription = data.subscription;
      }
    })();

    try {
      await initializePromise;
    } finally {
      initializePromise = null;
    }
  },

  signOut: async () => {
    set({ isLoading: true, error: null });
    try {
      await supabase.auth.signOut();
    } finally {
      set({
        session: null,
        user: null,
        rol: null,
        refugio: null,
        isLoading: false,
        isInitialized: true,
      });
    }
  },
}));
