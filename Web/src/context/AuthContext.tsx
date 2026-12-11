import React, { createContext, useContext, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { ShelterRecord, ShelterStatus, StripeStatus, UserProfileRecord, UserRole } from "@/lib/types";

export type { UserRole, ShelterStatus, StripeStatus };

export type ShelterInfo = ShelterRecord;
export type UserProfile = UserProfileRecord;

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  shelter: ShelterInfo | null;
  loading: boolean;
  signIn: (email: string, pass: string) => Promise<{ error?: string; role?: UserRole }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [shelter, setShelter] = useState<ShelterInfo | null>(null);
  const [loading, setLoading] = useState(true);

  async function fetchUserData(userId: string) {
    try {
      const { data: pData, error: pErr } = await supabase
        .from("perfiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (pErr) {
        console.error("Error al cargar perfil:", pErr);
        return { profile: null, shelter: null };
      }

      let sInfo: ShelterInfo | null = null;
      if (pData && (pData.rol === "admin_refugio" || pData.rol === "representante")) {
        const { data: sData, error: sErr } = await supabase
          .from("refugios")
          .select("*")
          .eq("responsable_id", userId)
          .maybeSingle();

        if (sErr) {
          console.error("Error al cargar refugio:", sErr);
        } else {
          sInfo = (sData as ShelterInfo) ?? null;
        }
      }

      return { profile: (pData as UserProfile) ?? null, shelter: sInfo };
    } catch (err) {
      console.error("Error inesperado al cargar usuario:", err);
      return { profile: null, shelter: null };
    }
  }

  async function loadUserData(userId: string) {
    const { profile: p, shelter: s } = await fetchUserData(userId);
    setProfile(p);
    setShelter(s);
  }

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session: initSession } }) => {
      if (!mounted) return;
      setSession(initSession);
      setUser(initSession?.user ?? null);
      if (initSession?.user) {
        loadUserData(initSession.user.id).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, curSession) => {
      if (!mounted) return;
      setSession(curSession);
      setUser(curSession?.user ?? null);
      if (curSession?.user) {
        await loadUserData(curSession.user.id);
      } else {
        setProfile(null);
        setShelter(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function signIn(email: string, pass: string): Promise<{ error?: string; role?: UserRole }> {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: pass,
    });

    if (error) {
      return { error: error.message };
    }

    if (data.user) {
      setUser(data.user);
      setSession(data.session);
      const { profile: p, shelter: s } = await fetchUserData(data.user.id);
      setProfile(p);
      setShelter(s);
      return { role: p?.rol };
    }

    return {};
  }

  async function signOut() {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
    setShelter(null);
  }

  async function refreshProfile() {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      await loadUserData(data.user.id);
    }
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        shelter,
        loading,
        signIn,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth debe usarse dentro de un AuthProvider");
  }
  return context;
}

