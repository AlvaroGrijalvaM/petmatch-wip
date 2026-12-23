import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import SuperAdminLayout from "@/components/panel/SuperAdminLayout";
import { fetchSuperAdminDashboardStats } from "@/services/superadmin.service";
import type { EntidadBitacora } from "@/types/database";

const moneyFormat = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const dateTimeFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const ENTIDAD_LABEL: Record<EntidadBitacora, string> = {
  refugio: "Refugio",
  mascota: "Mascota",
  solicitud_adopcion: "Solicitud",
  hito: "Hito",
  donacion: "Donación",
  entrevista: "Entrevista",
  bloqueo: "Bloqueo",
  perfil_adoptante: "Perfil de adoptante",
};

const linkClass =
  "inline-flex items-center justify-center rounded-full border-2 border-ink/80 px-4 py-2 text-sm font-extrabold transition hover:bg-cards-2/40";

function StatCard({ to, value, label, detail }: { to: string; value: string; label: string; detail: string }) {
  return (
    <li>
      <Link
        to={to}
        className="block h-full rounded-2xl bg-white/70 p-5 shadow-soft backdrop-blur transition hover:-translate-y-0.5 hover:bg-white"
      >
        <p className="font-heading text-4xl font-bold">{value}</p>
        <p className="mt-1 font-extrabold">{label}</p>
        <p className="mt-1 text-sm text-ink/70">{detail}</p>
      </Link>
    </li>
  );
}

export default function HomePage() {
  const {
    data: stats,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["superadmin", "dashboard-stats"],
    queryFn: fetchSuperAdminDashboardStats,
  });

  const pendingCount = stats?.pendingCount ?? 0;
  const waitingDays = stats?.oldestPendingDays ?? 0;
  const active = stats?.activeSheltersCount ?? 0;
  const suspended = stats?.suspendedSheltersCount ?? 0;
  const scheduled = stats?.scheduledInterviewsCount ?? 0;
  const noResult = stats?.noResultInterviewsCount ?? 0;
  const paidCount = stats?.successfulDonationsCount ?? 0;
  const paidTotal = stats?.successfulDonationsTotal ?? 0;
  const failed = stats?.failedDonationsCount ?? 0;
  const latest = stats?.latestLogs ?? [];

  // Lo que pide acción del Super Admin, en orden de importancia.
  const attention: { key: string; text: string; to: string; action: string }[] = [];
  if (pendingCount > 0) {
    attention.push({
      key: "solicitudes",
      text: `${pendingCount === 1 ? "1 solicitud de registro espera" : `${pendingCount} solicitudes de registro esperan`} una decisión. La más antigua lleva ${waitingDays} ${waitingDays === 1 ? "día" : "días"}.`,
      to: "/admin/solicitudes",
      action: "Revisar solicitudes",
    });
  }
  if (suspended > 0) {
    attention.push({
      key: "suspendidos",
      text: `${suspended === 1 ? "1 refugio está suspendido" : `${suspended} refugios están suspendidos`}.`,
      to: "/admin/refugios",
      action: "Ver refugios",
    });
  }
  if (noResult > 0) {
    attention.push({
      key: "entrevistas",
      text: `${noResult === 1 ? "1 entrevista ya pasó" : `${noResult} entrevistas ya pasaron`} y el refugio no registró el resultado.`,
      to: "/admin/entrevistas",
      action: "Ver entrevistas",
    });
  }
  if (failed > 0) {
    attention.push({
      key: "donaciones",
      text: `${failed === 1 ? "1 donación fallida" : `${failed} donaciones fallidas`} en el historial.`,
      to: "/admin/donaciones",
      action: "Ver donaciones",
    });
  }

  return (
    <SuperAdminLayout>
      <p className="anim-fade-up eyebrow text-ink/70">Panel de administración</p>
      <h1
        style={{ animationDelay: "80ms" }}
        className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
      >
        Inicio
      </h1>
      <p
        style={{ animationDelay: "160ms" }}
        className="anim-fade-up mt-3 max-w-xl text-base leading-7 text-ink/70"
      >
        Un vistazo a lo que pasa en PetMatch y lo que necesita tu atención hoy.
      </p>

      {isLoading ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-4 py-16 text-center shadow-soft">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Cargando resumen de la plataforma...</p>
        </div>
      ) : isError ? (
        <div role="alert" className="mt-8 rounded-[2rem] bg-white/70 px-6 py-12 text-center shadow-soft">
          <p className="font-bold text-ink">
            ⚠ {error instanceof Error ? error.message : "No se pudieron cargar los datos del inicio."}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-4 rounded-full border-2 border-ink/80 px-5 py-2.5 text-sm font-extrabold transition hover:bg-white"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <ul aria-label="Resumen" className="anim-fade-up mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              to="/admin/solicitudes"
              value={String(pendingCount)}
              label="Solicitudes de registro"
              detail="Refugios esperando decisión"
            />
            <StatCard
              to="/admin/refugios"
              value={String(active)}
              label="Refugios activos"
              detail={suspended === 0 ? "Ninguno suspendido" : `${suspended} suspendido${suspended === 1 ? "" : "s"}`}
            />
            <StatCard
              to="/admin/entrevistas"
              value={String(scheduled)}
              label="Entrevistas programadas"
              detail={noResult === 0 ? "Todas al corriente" : `${noResult} sin resultado`}
            />
            <StatCard
              to="/admin/donaciones"
              value={moneyFormat.format(paidTotal)}
              label="Donaciones exitosas"
              detail={`${paidCount} pagos registrados`}
            />
          </ul>

          <div className="mt-8 grid items-start gap-6 xl:grid-cols-2">
            <section
              aria-labelledby="attention-title"
              className="anim-fade-up rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
            >
              <h2 id="attention-title" className="font-heading text-2xl font-bold">
                Requiere atención
              </h2>
              {attention.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-white px-5 py-6 text-center font-semibold text-ink/70">
                  No hay pendientes. Todo está al corriente.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {attention.map((item) => (
                    <li key={item.key} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4">
                      <p className="min-w-0 flex-1 text-sm font-semibold leading-6">{item.text}</p>
                      <Link to={item.to} className={linkClass}>
                        {item.action}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="latest-title"
              className="anim-fade-up rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 id="latest-title" className="font-heading text-2xl font-bold">
                  Últimos cambios
                </h2>
                <Link to="/admin/bitacora" className="text-sm font-extrabold underline underline-offset-4 hover:text-ink/70">
                  Ver bitácora
                </Link>
              </div>
              {latest.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-white px-5 py-6 text-center font-semibold text-ink/70">
                  Aún no hay cambios registrados en la bitácora.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {latest.map((entry) => (
                    <li key={entry.id} className="rounded-2xl bg-white p-4">
                      <p className="text-sm font-extrabold">
                        {ENTIDAD_LABEL[entry.entidad]} · {entry.entidad_id.slice(0, 8)}
                      </p>
                      <p className="mt-0.5 text-sm text-ink/75">
                        {entry.estado_anterior ?? "—"} → {entry.estado_nuevo}
                      </p>
                      <p className="mt-0.5 text-xs text-ink/60">
                        {dateTimeFormat.format(new Date(entry.ocurrido_en))} · {entry.actorName}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </SuperAdminLayout>
  );
}