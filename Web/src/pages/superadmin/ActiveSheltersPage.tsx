import { useEffect, useState } from "react";
import SuperAdminLayout from "@/components/panel/SuperAdminLayout";
import ConfirmDialog from "@/components/panel/ConfirmDialog";
import ReasonDialog from "@/components/panel/ReasonDialog";
import { supabase } from "@/lib/supabase";
import { SHELTER_STATUS_LABEL, mapEnumLabel } from "@/lib/mappers";
import type { ShelterRecord } from "@/lib/types";

const dateFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric" });

type ActiveShelterStatus = "activo" | "suspendido";
type Filter = "todos" | ActiveShelterStatus;
const FILTERS: { key: Filter; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "activo", label: "Activos" },
  { key: "suspendido", label: "Suspendidos" },
];

const STATUS_BADGE: Record<ActiveShelterStatus, string> = {
  activo: "bg-accent",
  suspendido: "bg-ink text-background",
};

const actionClass =
  "inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-extrabold transition hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50";

export default function ActiveSheltersPage() {
  const [shelters, setShelters] = useState<ShelterRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("todos");
  const [suspending, setSuspending] = useState<ShelterRecord | null>(null);
  const [reactivating, setReactivating] = useState<ShelterRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;

    async function loadShelters() {
      setLoading(true);
      setError(null);
      try {
        const { data, error: fetchError } = await supabase
          .from("refugios")
          .select("*")
          .in("estado", ["activo", "suspendido"])
          .order("nombre", { ascending: true });

        if (!active) return;
        if (fetchError) throw fetchError;
        setShelters((data ?? []) as ShelterRecord[]);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "No pudimos cargar los refugios.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadShelters();
    return () => {
      active = false;
    };
  }, []);

  const visible = shelters.filter((s) => {
    const matchesFilter = filter === "todos" || s.estado === filter;
    const term = search.trim().toLocaleLowerCase("es-MX");
    const matchesSearch =
      !term ||
      [s.nombre, s.ciudad, s.nombre_responsable, s.correo].some((v) =>
        v.toLocaleLowerCase("es-MX").includes(term),
      );
    return matchesFilter && matchesSearch;
  });

  async function suspend(reason: string) {
    if (!suspending) return;
    const target = suspending;
    setSubmitting(true);
    setError(null);
    try {
      const { data, error: updateErr } = await supabase
        .from("refugios")
        .update({ estado: "suspendido", motivo_estado: reason })
        .eq("id", target.id)
        .select()
        .single();

      if (updateErr) throw updateErr;
      const updated = data as ShelterRecord;
      setShelters((list) => list.map((s) => (s.id === target.id ? updated : s)));
      setNotice(`${target.nombre} quedó suspendido. Se avisará a ${target.correo}.`);
      setSuspending(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos suspender el refugio.");
    } finally {
      setSubmitting(false);
    }
  }

  async function reactivate() {
    if (!reactivating) return;
    const target = reactivating;
    setSubmitting(true);
    setError(null);
    try {
      const { data, error: updateErr } = await supabase
        .from("refugios")
        .update({ estado: "activo" })
        .eq("id", target.id)
        .select()
        .single();

      if (updateErr) throw updateErr;
      const updated = data as ShelterRecord;
      setShelters((list) => list.map((s) => (s.id === target.id ? updated : s)));
      setNotice(`${target.nombre} volvió a estar activo.`);
      setReactivating(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos reactivar el refugio.");
    } finally {
      setSubmitting(false);
    }
  }

  function actionButton(shelter: ShelterRecord) {
    return shelter.estado === "activo" ? (
      <button
        type="button"
        disabled={submitting}
        onClick={() => setSuspending(shelter)}
        className={`${actionClass} border-2 border-ink/80 hover:bg-cards-2/40`}
      >
        Suspender<span className="sr-only"> a {shelter.nombre}</span>
      </button>
    ) : (
      <button
        type="button"
        disabled={submitting}
        onClick={() => setReactivating(shelter)}
        className={`${actionClass} bg-ink text-background hover:bg-ink/85`}
      >
        Reactivar<span className="sr-only"> a {shelter.nombre}</span>
      </button>
    );
  }

  return (
    <SuperAdminLayout>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="anim-fade-up eyebrow text-ink/70">Supervisión</p>
          <h1
            style={{ animationDelay: "80ms" }}
            className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
          >
            Refugios activos
          </h1>
          <p
            style={{ animationDelay: "160ms" }}
            className="anim-fade-up mt-3 max-w-xl text-base leading-7 text-ink/70"
          >
            Refugios aprobados. Un refugio suspendido deja de aparecer en la app y no recibe solicitudes
            ni donaciones, pero conserva su información e historial.
          </p>
        </div>
        <span className="anim-fade-up inline-flex items-center rounded-full bg-accent px-4 py-2 text-sm font-extrabold">
          {loading ? "—" : `${shelters.filter((s) => s.estado === "activo").length} activos`}
        </span>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div>
          <label htmlFor="shelter-search" className="mb-2 block text-sm font-extrabold">
            Buscar refugio
          </label>
          <input
            id="shelter-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Nombre, ciudad, responsable o correo..."
            className="w-full rounded-2xl border-2 border-transparent bg-white px-4 py-3 font-semibold text-ink shadow-sm outline-none transition-colors focus:border-ink"
          />
        </div>
        <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={filter === item.key}
              onClick={() => setFilter(item.key)}
              className={`rounded-full px-4 py-2.5 text-sm font-extrabold transition-colors cursor-pointer ${
                filter === item.key ? "bg-ink text-background" : "bg-white/60 hover:bg-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-ink px-5 py-3 text-sm font-bold text-background">
          {error}
        </p>
      )}

      {/* Aviso de la última acción; los lectores de pantalla lo anuncian solos. */}
      <p
        role="status"
        className={notice ? "anim-fade-up mt-4 rounded-2xl bg-accent px-5 py-3 text-sm font-bold" : "sr-only"}
      >
        {notice}
      </p>

      <section
        aria-label="Lista de refugios"
        className="anim-fade-up mt-6 rounded-[2rem] bg-white/70 p-4 shadow-soft backdrop-blur sm:p-6"
      >
        {loading ? (
          <p className="px-4 py-12 text-center font-semibold text-ink/70">Cargando refugios...</p>
        ) : visible.length === 0 ? (
          <p className="px-4 py-12 text-center font-semibold text-ink/70">
            No hay refugios que coincidan con este filtro.
          </p>
        ) : (
          <>
            <table className="hidden w-full text-left md:table">
              <caption className="sr-only">Refugios aprobados y su estado</caption>
              <thead>
                <tr className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                  <th scope="col" className="px-4 py-3">Refugio</th>
                  <th scope="col" className="px-4 py-3">Ciudad</th>
                  <th scope="col" className="px-4 py-3">Estado</th>
                  <th scope="col" className="px-4 py-3"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => {
                  const statusKey: ActiveShelterStatus = s.estado === "suspendido" ? "suspendido" : "activo";
                  return (
                    <tr key={s.id} className="border-t border-ink/10 align-top">
                      <th scope="row" className="px-4 py-4">
                        <span className="font-heading text-lg font-bold">{s.nombre}</span>
                        <span className="mt-0.5 block text-sm font-semibold text-ink/65">
                          {s.nombre_responsable} · {s.correo}
                        </span>
                        {s.estado === "suspendido" && s.motivo_estado && (
                          <span className="mt-2 block max-w-md rounded-2xl bg-cards-2/40 p-3 text-sm font-normal leading-6">
                            <strong>Motivo:</strong> {s.motivo_estado}
                          </span>
                        )}
                      </th>
                      <td className="px-4 py-4 font-semibold text-ink/80">{s.ciudad}</td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex rounded-full px-3 py-1 text-sm font-extrabold ${STATUS_BADGE[statusKey]}`}>
                          {mapEnumLabel(SHELTER_STATUS_LABEL, s.estado)}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right">{actionButton(s)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <ul className="space-y-3 md:hidden">
              {visible.map((s) => {
                const statusKey: ActiveShelterStatus = s.estado === "suspendido" ? "suspendido" : "activo";
                const approvedAt = s.resuelta_en ?? s.creado_en;
                return (
                  <li key={s.id} className="rounded-2xl bg-white p-5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-heading text-xl font-bold">{s.nombre}</p>
                      <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold ${STATUS_BADGE[statusKey]}`}>
                        {mapEnumLabel(SHELTER_STATUS_LABEL, s.estado)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-ink/70">{s.ciudad} · {s.nombre_responsable}</p>
                    <p className="mt-0.5 text-sm text-ink/60">Activo desde el {dateFormat.format(new Date(approvedAt))}</p>
                    {s.estado === "suspendido" && s.motivo_estado && (
                      <p className="mt-3 rounded-2xl bg-cards-2/40 p-3 text-sm leading-6">
                        <strong>Motivo:</strong> {s.motivo_estado}
                      </p>
                    )}
                    <div className="mt-4 flex [&>button]:w-full">{actionButton(s)}</div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <ReasonDialog
        open={suspending !== null}
        title={suspending ? `Suspender a ${suspending.nombre}` : ""}
        description="El refugio dejará de aparecer en la app y no recibirá solicitudes ni donaciones nuevas. Conserva su información e historial."
        label="Motivo de la suspensión"
        hint="El representante lo verá en su panel y le llegará por correo."
        submitLabel={submitting ? "Suspendiendo..." : "Suspender refugio"}
        onSubmit={suspend}
        onCancel={() => {
          if (!submitting) setSuspending(null);
        }}
      />

      <ConfirmDialog
        open={reactivating !== null}
        title={reactivating ? `¿Reactivar a ${reactivating.nombre}?` : ""}
        confirmLabel={submitting ? "Reactivando..." : "Reactivar"}
        onCancel={() => {
          if (!submitting) setReactivating(null);
        }}
        onConfirm={reactivate}
      >
        <p>
          Recupera sus funciones y sus mascotas disponibles vuelven a aparecer en la app. Se avisará a{" "}
          {reactivating?.correo}.
        </p>
      </ConfirmDialog>
    </SuperAdminLayout>
  );
}