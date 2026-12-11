import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth, type UserRole } from "@/context/AuthContext";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  requireActiveShelter?: boolean;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  requireActiveShelter = false,
}: ProtectedRouteProps) {
  const { session, profile, shelter, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-ink">
        <div className="flex flex-col items-center gap-4">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="font-heading font-bold text-ink/70">Cargando PetMatch...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    const isSuperAdminRoute = location.pathname.startsWith("/admin");
    const loginUrl = isSuperAdminRoute ? "/acceso-interno" : "/login";
    return <Navigate to={loginUrl} state={{ from: location }} replace />;
  }

  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-ink">
        <div className="flex flex-col items-center gap-4">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="font-heading font-bold text-ink/70">Verificando permisos...</p>
        </div>
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(profile.rol)) {
    if (profile.rol === "super_admin") {
      return <Navigate to="/admin/inicio" replace />;
    }
    if (profile.rol === "admin_refugio") {
      return <Navigate to="/refugio/inicio" replace />;
    }
    if (profile.rol === "representante") {
      return <Navigate to="/mi-solicitud" replace />;
    }
    return <Navigate to="/" replace />;
  }

  // Si requiere refugio activo pero no tiene refugio o está pendiente/rechazado/suspendido
  if (requireActiveShelter && (!shelter || shelter.estado !== "activo")) {
    return <Navigate to="/mi-solicitud" replace />;
  }

  return <>{children}</>;
}

