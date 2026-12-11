import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SuperAdminLayout from "@/components/panel/SuperAdminLayout";
import { supabase } from "@/lib/supabase";
import { LOG_ENTITY_LABEL, mapEnumLabel } from "@/lib/mappers";
import type { DonationStatus, InterviewStatus, LogEntity, ShelterStatus } from "@/lib/types";

const moneyFormat = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const dateTimeFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const linkClass =
  "inline-flex items-center justify-center rounded-full border-2 border-ink/80 px-4 py-2 text-sm font-extrabold transition hover:bg-cards-2/40";

interface HomeShelterRow {
  id: string;
  estado: ShelterStatus;
  enviada_en: string | null;
  creado_en: string;
}

interface HomeInterviewRow {
  id: string;
  estado: InterviewStatus;
  fecha_hora: string;
}

interface HomeDonationRow {
  id: string;
  monto: number;
  estado: DonationStatus;
}

interface HomeLogRow {
  id: string;
  entidad: LogEntity;
  entidad_id: string;
  estado_anterior: string | null;
  estado_nuevo: string;
  es_sistema: boolean;
  ocurrido_en: string;
  autor: { nombre: string } | { nombre: string }[] | null;
}

function getAuthorName(entry: HomeLogRow): string {
  if (entry.es_sistema) return "Sistema";
  const rel = Array.isArray(entry.autor) ? entry.autor[0] : entry.autor;
  return rel?.nombre || "Usuario";
}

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
  const [shelters, setShelters] = useState<HomeShelterRow[]>([]);
  const [interviews, setInterviews] = useState<HomeInterviewRow[]>([]);
  const [donations, setDonations] = useState<HomeDonationRow[]>([]);
  const [latestLogs, setLatestLogs] = useState<HomeLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setError(null);
      try {
        const [sheltersRes, interviewsRes, donationsRes, logsRes] = await Promise.all([
          supabase.from("refugios").select("id, estado, enviada_en, creado_en"),
          supabase.from("entrevistas").select("id, estado, fecha_hora"),
          supabase.from("donaciones").select("id, monto, estado"),
          supabase
            .from("bitacora")
            .select("id, entidad, entidad_id, estado_anterior, estado_nuevo, es_sistema, ocurrido_en, autor:perfiles!usuario_id(nombre)")
            .order("ocurrido_en", { ascending: false })
            .limit(5),
        ]);

        if (!active) return;

        const firstErr =
          sheltersRes.error || interviewsRes.error || donationsRes.error || logsRes.error;
        if (firstErr) {
          throw firstErr;
        }

        setShelters((sheltersRes.data ?? []) as HomeShelterRow[]);
        setInterviews((interviewsRes.data ?? []) as HomeInterviewRow[]);
        setDonations((donationsRes.data ?? []) as HomeDonationRow[]);
        setLatestLogs((logsRes.data ?? []) as HomeLogRow[]);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "No pudimos cargar el resumen del panel.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const now = new Date();

  const pending = shelters.filter(
    (s) => s.estado === "pendiente_verificacion" || s.estado === "informacion_adicional_requerida",
  );
  const oldest = pending.reduce<string | null>((min, r) => {
    const refDate = r.enviada_en ?? r.creado_en;
    return min === null || refDate < min ? refDate : min;
  }, null);
  const waitingDays = oldest
    ? Math.max(0, Math.floor((now.getTime() - new Date(oldest).getTime()) / (24 * 60 * 60 * 1000)))
    : 0;

  const activeCount = shelters.filter((s) => s.estado === "activo").length;
  const suspendedCount = shelters.filter((s) => s.estado === "suspendido").length;

  const paid = donations.filter((d) => d.estado === "exitosa");
  const paidTotal = paid.reduce((sum, d) => sum + Number(d.monto), 0);
  const failedCount = donations.filter((d) => d.estado === "fallida").length;

  const scheduled = interviews.filter((i) => i.estado === "programada" || i.estado === "confirmada");
  const noResult = scheduled.filter((i) => new Date(i.fecha_hora).getTime() < now.getTime()).length;

  // Lo que pide acción del Super Admin, en orden de importancia.
  const attention: { key: string; text: string; to: string; action: string }[] = [];
  if (pending.length > 0) {
    attention.push({
      key: "solicitudes",
      text: `${pending.length === 1 ? "1 solicitud de registro espera" : `${pending.length} solicitudes de registro esperan`} revisión o seguimiento. La más antigua lleva ${waitingDays} ${waitingDays === 1 ? "día" : "días"}.`,
      to: "/admin/solicitudes",
      action: "Revisar solicitudes",
    });
  }
  if (suspendedCount > 0) {
    attention.push({
      key: "suspendidos",
      text: `${suspendedCount === 1 ? "1 refugio está suspendido" : `${suspendedCount} refugios están suspendidos`}.`,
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
  if (failedCount > 0) {
    attention.push({
      key: "donaciones",
      text: `${failedCount === 1 ? "1 donación fallida" : `${failedCount} donaciones fallidas`} en el historial.`,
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

      {error && (
        <p role="alert" className="mt-6 rounded-2xl bg-ink px-5 py-3 text-sm font-bold text-background">
          {error}
        </p>
      )}

      <ul aria-label="Resumen" className="anim-fade-up mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          to="/admin/solicitudes"
          value={loading ? "—" : String(pending.length)}
          label="Solicitudes de registro"
          detail="Refugios esperando decisión o corrección"
        />
        <StatCard
          to="/admin/refugios"
          value={loading ? "—" : String(activeCount)}
          label="Refugios activos"
          detail={
            loading
              ? "Cargando..."
              : suspendedCount === 0
                ? "Ninguno suspendido"
                : `${suspendedCount} suspendido${suspendedCount === 1 ? "" : "s"}`
          }
        />
        <StatCard
          to="/admin/entrevistas"
          value={loading ? "—" : String(scheduled.length)}
          label="Entrevistas activas"
          detail={
            loading
              ? "Cargando..."
              : noResult === 0
                ? "Todas al corriente"
                : `${noResult} sin resultado`
          }
        />
        <StatCard
          to="/admin/donaciones"
          value={loading ? "—" : moneyFormat.format(paidTotal)}
          label="Donaciones exitosas"
          detail={loading ? "Cargando..." : `${paid.length} pagos registrados`}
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
          {loading ? (
            <p className="mt-4 rounded-2xl bg-white px-5 py-6 text-center font-semibold text-ink/70">
              Cargando pendientes...
            </p>
          ) : attention.length === 0 ? (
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
          {loading ? (
            <p className="mt-4 rounded-2xl bg-white px-5 py-6 text-center font-semibold text-ink/70">
              Cargando actividad reciente...
            </p>
          ) : latestLogs.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-white px-5 py-6 text-center font-semibold text-ink/70">
              Todavía no hay registros en la bitácora.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {latestLogs.map((entry) => (
                <li key={entry.id} className="rounded-2xl bg-white p-4">
                  <p className="text-sm font-extrabold">
                    {mapEnumLabel(LOG_ENTITY_LABEL, entry.entidad)} ·{" "}
                    <span className="font-semibold text-ink/65">{entry.entidad_id.slice(0, 8)}</span>
                  </p>
                  <p className="mt-0.5 text-sm text-ink/75">
                    {entry.estado_anterior ?? "—"} → {entry.estado_nuevo}
                  </p>
                  <p className="mt-0.5 text-xs text-ink/60">
                    {dateTimeFormat.format(new Date(entry.ocurrido_en))} · {getAuthorName(entry)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </SuperAdminLayout>
  );
}