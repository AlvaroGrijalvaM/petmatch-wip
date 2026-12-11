import { useEffect, useState } from "react";
import SuperAdminLayout from "@/components/panel/SuperAdminLayout";
import { SelectField } from "@/components/panel/FormControls";
import { supabase } from "@/lib/supabase";
import {
  INTERVIEW_RATING_LABEL,
  INTERVIEW_STATUS_LABEL,
  INTERVIEW_TYPE_LABEL,
  mapEnumLabel,
} from "@/lib/mappers";
import type { InterviewRating, InterviewStatus, InterviewType } from "@/lib/types";

type KindFilter = "todas" | InterviewType;
type StatusFilter = "todas" | InterviewStatus;

const KIND_FILTERS: { key: KindFilter; label: string }[] = [
  { key: "todas", label: "Todas" },
  { key: "adopcion", label: INTERVIEW_TYPE_LABEL.adopcion },
  { key: "hito", label: INTERVIEW_TYPE_LABEL.hito },
];

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "todas", label: "Todos los estados" },
  { key: "programada", label: "Programadas" },
  { key: "confirmada", label: "Confirmadas" },
  { key: "realizada", label: "Realizadas" },
  { key: "no_asistio", label: "No asistió" },
  { key: "cancelada", label: "Canceladas" },
];

const STATUS_BADGE: Record<InterviewStatus, string> = {
  programada: "bg-accent",
  confirmada: "bg-accent-warm",
  realizada: "bg-ink text-background",
  no_asistio: "bg-amber-100 text-amber-900",
  cancelada: "bg-white/60 text-ink/70",
};

const dayFormat = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long" });
const timeFormat = new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit", hour12: true });

interface InterviewRow {
  id: string;
  tipo: InterviewType;
  solicitud_id: string;
  hito_id: string | null;
  refugio_id: string;
  adoptante_id: string;
  direccion_domicilio: string;
  fecha_hora: string;
  estado: InterviewStatus;
  valoracion: InterviewRating | null;
  observaciones: string | null;
  notas_refugio: string | null;
  motivo_cancelacion: string | null;
  solicitud_cambio_fecha: boolean;
  fecha_propuesta_adoptante: string | null;
  comentario_cambio_fecha: string | null;
  refugio: { nombre: string } | { nombre: string }[] | null;
  adoptante: { nombre: string } | { nombre: string }[] | null;
  solicitud:
    | { mascota: { nombre: string } | { nombre: string }[] | null }
    | { mascota: { nombre: string } | { nombre: string }[] | null }[]
    | null;
  hito: { dias: number } | { dias: number }[] | null;
}

function unwrap<T>(rel: T | T[] | null | undefined): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? (rel[0] ?? null) : rel;
}

function getPetName(row: InterviewRow): string {
  const sol = unwrap(row.solicitud);
  const pet = unwrap(sol?.mascota);
  return pet?.nombre || "Mascota";
}

function interviewTitle(row: InterviewRow): string {
  const hito = unwrap(row.hito);
  if (row.tipo === "hito" && hito?.dias) {
    return `Entrevista del hito de ${hito.dias} días`;
  }
  return "Entrevista a domicilio";
}

function needsResult(row: Pick<InterviewRow, "estado" | "fecha_hora">, now: Date): boolean {
  return (
    (row.estado === "programada" || row.estado === "confirmada") &&
    new Date(row.fecha_hora).getTime() < now.getTime()
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`cursor-pointer rounded-full px-4 py-2 text-sm font-extrabold transition-colors ${
        active ? "bg-ink text-background" : "bg-white/60 hover:bg-white"
      }`}
    >
      {children}
    </button>
  );
}

/* Texto que se abre debajo de cada entrevista: mensaje, observaciones o motivo de cancelación. */
function InterviewDetails({ interview }: { interview: InterviewRow }) {
  const rows = [
    { label: "Domicilio", value: interview.direccion_domicilio },
    { label: "Mensaje al adoptante", value: interview.notas_refugio },
    {
      label: "Valoración",
      value: interview.valoracion ? mapEnumLabel(INTERVIEW_RATING_LABEL, interview.valoracion) : null,
    },
    { label: "Observaciones del refugio", value: interview.observaciones },
    { label: "Motivo de la cancelación", value: interview.motivo_cancelacion },
    {
      label: "Cambio de fecha solicitado",
      value: interview.solicitud_cambio_fecha
        ? `${interview.fecha_propuesta_adoptante ? dayFormat.format(new Date(interview.fecha_propuesta_adoptante)) + " · " : ""}${interview.comentario_cambio_fecha ?? ""}`
        : null,
    },
  ].filter((r): r is { label: string; value: string } => Boolean(r.value));

  return (
    <dl className="grid gap-4 text-sm sm:grid-cols-2">
      {rows.map((r) => (
        <div key={r.label} className={r.label === "Observaciones del refugio" ? "sm:col-span-2" : undefined}>
          <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">{r.label}</dt>
          <dd className="mt-0.5 break-words leading-6">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function InterviewsPage() {
  // Solo lectura: el Super Admin supervisa las entrevistas de todos los refugios, no las agenda.
  const [all, setAll] = useState<InterviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shelter, setShelter] = useState("");
  const [kind, setKind] = useState<KindFilter>("todas");
  const [status, setStatus] = useState<StatusFilter>("todas");
  const now = new Date();

  useEffect(() => {
    let active = true;

    async function loadInterviews() {
      setLoading(true);
      setError(null);
      try {
        const { data, error: fetchError } = await supabase
          .from("entrevistas")
          .select(
            "id, tipo, solicitud_id, hito_id, refugio_id, adoptante_id, direccion_domicilio, fecha_hora, estado, valoracion, observaciones, notas_refugio, motivo_cancelacion, solicitud_cambio_fecha, fecha_propuesta_adoptante, comentario_cambio_fecha, refugio:refugios(nombre), adoptante:perfiles!adoptante_id(nombre), solicitud:solicitudes_adopcion(mascota:mascotas(nombre)), hito:hitos(dias)",
          )
          .order("fecha_hora", { ascending: false });

        if (!active) return;
        if (fetchError) throw fetchError;
        setAll((data ?? []) as InterviewRow[]);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "No pudimos cargar las entrevistas.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadInterviews();
    return () => {
      active = false;
    };
  }, []);

  const shelterNames = Array.from(
    new Set(all.map((i) => unwrap(i.refugio)?.nombre || "Refugio")),
  ).sort((a, b) => a.localeCompare(b, "es"));

  const scope = all.filter(
    (i) =>
      (shelter === "" || (unwrap(i.refugio)?.nombre || "Refugio") === shelter) &&
      (kind === "todas" || i.tipo === kind),
  );
  const visible = scope.filter((i) => status === "todas" || i.estado === status);

  const totals: { label: string; value: number }[] = [
    {
      label: "Programadas / Confirmadas",
      value: scope.filter((i) => i.estado === "programada" || i.estado === "confirmada").length,
    },
    { label: "Realizadas", value: scope.filter((i) => i.estado === "realizada").length },
    {
      label: "Canceladas / No asistió",
      value: scope.filter((i) => i.estado === "cancelada" || i.estado === "no_asistio").length,
    },
  ];

  return (
    <SuperAdminLayout>
      <p className="anim-fade-up eyebrow text-ink/70">Supervisión</p>
      <h1
        style={{ animationDelay: "80ms" }}
        className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
      >
        Entrevistas
      </h1>
      <p
        style={{ animationDelay: "160ms" }}
        className="anim-fade-up mt-3 max-w-xl text-base leading-7 text-ink/70"
      >
        Entrevistas que hacen los refugios con los adoptantes, antes y después de adoptar. Aquí solo se
        consultan: cada refugio agenda y registra las suyas.
      </p>

      <ul aria-label="Totales" className="mt-8 grid gap-3 sm:grid-cols-3">
        {totals.map((t) => (
          <li key={t.label} className="rounded-2xl bg-white/70 p-5 shadow-soft backdrop-blur">
            <p className="font-heading text-4xl font-bold">{loading ? "—" : t.value}</p>
            <p className="mt-1 text-sm font-extrabold text-ink/70">{t.label}</p>
          </li>
        ))}
      </ul>

      <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,18rem)_1fr] lg:items-end">
        <SelectField
          id="interviews-shelter"
          label="Refugio"
          placeholder="Todos los refugios"
          options={shelterNames}
          value={shelter}
          onChange={(e) => setShelter(e.target.value)}
        />
        <div role="group" aria-label="Filtrar por clase de entrevista" className="flex flex-wrap gap-2">
          {KIND_FILTERS.map((item) => (
            <Chip key={item.key} active={kind === item.key} onClick={() => setKind(item.key)}>
              {item.label}
            </Chip>
          ))}
        </div>
      </div>

      <div role="group" aria-label="Filtrar por estado" className="mt-4 flex flex-wrap gap-2">
        {STATUS_FILTERS.map((item) => (
          <Chip key={item.key} active={status === item.key} onClick={() => setStatus(item.key)}>
            {item.label}
          </Chip>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-ink px-5 py-3 text-sm font-bold text-background">
          {error}
        </p>
      )}

      <p role="status" className="mt-4 text-sm font-bold text-ink/70">
        {loading
          ? "Cargando entrevistas..."
          : visible.length === 1
            ? "1 entrevista"
            : `${visible.length} entrevistas`}
      </p>

      <section
        aria-label="Lista de entrevistas"
        className="anim-fade-up mt-3 rounded-[2rem] bg-white/70 p-4 shadow-soft backdrop-blur sm:p-6"
      >
        {loading ? (
          <p className="px-4 py-12 text-center font-semibold text-ink/70">Cargando entrevistas...</p>
        ) : visible.length === 0 ? (
          <p className="px-4 py-12 text-center font-semibold text-ink/70">
            No hay entrevistas con estos filtros.
          </p>
        ) : (
          <>
            <table className="hidden w-full text-left md:table">
              <caption className="sr-only">Entrevistas de los refugios</caption>
              <thead>
                <tr className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                  <th scope="col" className="px-4 py-3">Fecha</th>
                  <th scope="col" className="px-4 py-3">Refugio</th>
                  <th scope="col" className="px-4 py-3">Adoptante y mascota</th>
                  <th scope="col" className="px-4 py-3">Clase</th>
                  <th scope="col" className="px-4 py-3">Estado</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((i) => {
                  const shelterName = unwrap(i.refugio)?.nombre || "Refugio";
                  const adopterName = unwrap(i.adoptante)?.nombre || "Adoptante";
                  const petName = getPetName(i);
                  const dt = new Date(i.fecha_hora);
                  const statusLabel = needsResult(i, now)
                    ? "Sin resultado"
                    : mapEnumLabel(INTERVIEW_STATUS_LABEL, i.estado);

                  return (
                    <tr key={i.id} className="border-t border-ink/10 align-top">
                      <td className="px-4 py-4 text-sm font-semibold">
                        <span className="inline-block first-letter:uppercase">{dayFormat.format(dt)}</span>
                        <br />
                        <span className="text-ink/70">{timeFormat.format(dt)}</span>
                      </td>
                      <td className="px-4 py-4 font-heading text-base font-bold">{shelterName}</td>
                      <td className="px-4 py-4 text-sm">
                        <span className="font-extrabold">{adopterName}</span>
                        <br />
                        <span className="text-ink/70">{petName}</span>
                      </td>
                      <td className="px-4 py-4 text-sm font-semibold">
                        {interviewTitle(i)}
                        <br />
                        <span className="text-ink/60">{mapEnumLabel(INTERVIEW_TYPE_LABEL, i.tipo)}</span>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex rounded-full px-3 py-1 text-sm font-extrabold ${STATUS_BADGE[i.estado]}`}>
                          {statusLabel}
                        </span>
                        <details className="mt-3">
                          <summary className="cursor-pointer text-sm font-extrabold underline-offset-4 hover:underline">
                            Ver detalle<span className="sr-only"> de la entrevista con {adopterName}</span>
                          </summary>
                          <div className="mt-3 w-72">
                            <InterviewDetails interview={i} />
                          </div>
                        </details>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <ul className="space-y-3 md:hidden">
              {visible.map((i) => {
                const shelterName = unwrap(i.refugio)?.nombre || "Refugio";
                const adopterName = unwrap(i.adoptante)?.nombre || "Adoptante";
                const petName = getPetName(i);
                const dt = new Date(i.fecha_hora);
                const statusLabel = needsResult(i, now)
                  ? "Sin resultado"
                  : mapEnumLabel(INTERVIEW_STATUS_LABEL, i.estado);

                return (
                  <li key={i.id} className="rounded-2xl bg-white p-5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-heading text-lg font-bold">{shelterName}</p>
                      <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold ${STATUS_BADGE[i.estado]}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-ink/75">
                      {adopterName} · {petName}
                    </p>
                    <p className="mt-0.5 text-sm text-ink/60">
                      {interviewTitle(i)} · {dayFormat.format(dt)}, {timeFormat.format(dt)}
                    </p>
                    <details className="mt-3 border-t border-ink/10 pt-3">
                      <summary className="cursor-pointer text-sm font-extrabold underline-offset-4 hover:underline">
                        Ver detalle<span className="sr-only"> de la entrevista con {adopterName}</span>
                      </summary>
                      <div className="mt-3">
                        <InterviewDetails interview={i} />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </SuperAdminLayout>
  );
}