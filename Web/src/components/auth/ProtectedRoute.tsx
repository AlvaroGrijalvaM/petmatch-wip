import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import type { RolUsuario } from "@/types/database";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: RolUsuario[];
  requireConfirmedEmail?: boolean;
}

export default function ProtectedRoute({
  children,
  allowedRoles,
  requireConfirmedEmail = true,
}: ProtectedRouteProps) {
  const location = useLocation();
  const { user, isLoading, isInitialized } = useAuthStore();

  // Esperar a que se verifique la sesión inicial (no desmontar rutas si ya hay usuario activo)
  if (!isInitialized || (isLoading && !user)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-linear-to-br from-cards to-cards-2">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Verificando sesión...</p>
        </div>
      </div>
    );
  }

  // Si no hay sesión iniciada
  if (!user) {
    const isInternalAdminRoute = location.pathname.startsWith("/admin");
    const redirectPath = isInternalAdminRoute ? "/acceso-interno" : "/login";
    return <Navigate to={redirectPath} state={{ from: location }} replace />;
  }

  // Si se requiere correo confirmado y aún no lo está (RN-08)
  if (requireConfirmedEmail && !user.emailConfirmed) {
    return <Navigate to="/confirmar-correo?estado=pendiente" replace />;
  }

  // Si el usuario es adoptante (RN-03: adoptantes no operan en panel web)
  if (user.rol === "adoptante") {
    return <Navigate to="/login" replace />;
  }

  // Si se especificaron roles permitidos y el rol del usuario no coincide
  if (allowedRoles && !allowedRoles.includes(user.rol)) {
    if (user.rol === "super_admin") {
      return <Navigate to="/admin/inicio" replace />;
    }
    if (user.rol === "admin_refugio") {
      return <Navigate to="/refugio/inicio" replace />;
    }
    if (user.rol === "representante") {
      return <Navigate to="/mi-solicitud" replace />;
    }
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
