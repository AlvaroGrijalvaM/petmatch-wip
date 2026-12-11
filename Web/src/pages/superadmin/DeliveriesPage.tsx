import { useEffect, useMemo, useState } from "react";
import SuperAdminLayout from "@/components/panel/SuperAdminLayout";
import { supabase } from "@/lib/supabase";
import { SPECIES_LABEL, mapEnumLabel } from "@/lib/mappers";
import type { PetSpecies } from "@/lib/types";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("es-MX", {
  hour: "2-digit",
  minute: "2-digit",
});

type DeliveryStatus = "pendiente" | "entregado" | "cancelado";

const STATUS: Record<DeliveryStatus, { label: string; className: string }> = {
  pendiente: { label: "Pendiente de entrega", className: "bg-amber-100 text-amber-900" },
  entregado: { label: "Entregada", className: "bg-accent text-ink" },
  cancelado: { label: "Cancelada", className: "bg-ink text-background" },
};

const selectClass =
  "rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm font-bold text-ink outline-none transition focus:border-ink";

interface DeliveryQueryRow {
  id: string;
  estado: "aprobada" | "cancelada";
  direccion_domicilio: string;
  motivo_decision: string | null;
  resuelta_en: string | null;
  creado_en: string;
  refugio_id: string;
  refugio: { nombre: string } | { nombre: string }[] | null;
  adoptante: { nombre: string } | { nombre: string }[] | null;
  mascota: { nombre: string; especie: PetSpecies } | { nombre: string; especie: PetSpecies }[] | null;
  adopcion:
    | { id: string; fecha_entrega: string; creado_en: string }
    | { id: string; fecha_entrega: string; creado_en: string }[]
    | null;
}

interface DeliveryItem {
  id: string;
  folio: string;
  shelterId: string;
  shelterName: string;
  recipient: string;
  petName: string;
  petSpecies: string;
  date: string;
  isDeliveryDate: boolean;
  address: string;
  status: DeliveryStatus;
  cancelReason: string | null;
}

function unwrap<T>(rel: T | T[] | null | undefined): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? (rel[0] ?? null) : rel;
}

export default function DeliveriesPage() {
  const [items, setItems] = useState<DeliveryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<"" | DeliveryStatus>("");
  const [shelterId, setShelterId] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;

    async function loadDeliveries() {
      setLoading(true);
      setError(null);
      try {
        const { data, error: fetchError } = await supabase
          .from("solicitudes_adopcion")
          .select(
            "id, estado, direccion_domicilio, motivo_decision, resuelta_en, creado_en, refugio_id, refugio:refugios(nombre), adoptante:perfiles!adoptante_id(nombre), mascota:mascotas(nombre, especie), adopcion:adopciones(id, fecha_entrega, creado_en)",
          )
          .in("estado", ["aprobada", "cancelada"])
          .order("creado_en", { ascending: false });

        if (!active) return;
        if (fetchError) throw fetchError;

        const mapped: DeliveryItem[] = ((data ?? []) as DeliveryQueryRow[]).map((row) => {
          const ref = unwrap(row.refugio);
          const adop = unwrap(row.adoptante);
          const pet = unwrap(row.mascota);
          const adoption = unwrap(row.adopcion);

          const deliveryStatus: DeliveryStatus = adoption
            ? "entregado"
            : row.estado === "cancelada"
              ? "cancelado"
              : "pendiente";

          const rawDate = adoption
            ? `${adoption.fecha_entrega}T12:00:00`
            : row.resuelta_en ?? row.creado_en;

          return {
            id: row.id,
            folio: (adoption?.id ?? row.id).slice(0, 8).toUpperCase(),
            shelterId: row.refugio_id,
            shelterName: ref?.nombre || "Refugio",
            recipient: adop?.nombre || "Adoptante",
            petName: pet?.nombre || "Mascota",
            petSpecies: pet ? mapEnumLabel(SPECIES_LABEL, pet.especie) : "",
            date: rawDate,
            isDeliveryDate: Boolean(adoption),
            address: row.direccion_domicilio,
            status: deliveryStatus,
            cancelReason: row.motivo_decision,
          };
        });

        setItems(mapped);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "No pudimos cargar las entregas.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDeliveries();
    return () => {
      active = false;
    };
  }, []);

  const shelters = useMemo(() => {
    const map = new Map<string, string>();
    items.forEach((item) => {
      if (!map.has(item.shelterId)) map.set(item.shelterId, item.shelterName);
    });
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [items]);

  const visible = items
    .filter((item) => {
      const query = search.trim().toLocaleLowerCase("es-MX");
      const matchesSearch =
        !query ||
        [item.folio, item.recipient, item.petName, item.address, item.shelterName].some((value) =>
          value.toLocaleLowerCase("es-MX").includes(query),
        );
      return matchesSearch && (!status || item.status === status) && (!shelterId || item.shelterId === shelterId);
    })
    .slice()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const counts = {
    pendiente: items.filter((item) => item.status === "pendiente").length,
    entregado: items.filter((item) => item.status === "entregado").length,
    cancelado: items.filter((item) => item.status === "cancelado").length,
  };
  const hasFilters = Boolean(status || shelterId || search);

  return (
    <SuperAdminLayout>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-ink/70">Supervisión</p>
          <h1 className="mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl">Entregas</h1>
          <p className="mt-3 max-w-2xl leading-7 text-ink/70">
            Supervisa las solicitudes aprobadas pendientes de entrega, adopciones concretadas y cancelaciones.
          </p>
        </div>
        <div className="rounded-2xl bg-accent px-5 py-3 text-right">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/70">Total registradas</p>
          <p className="font-heading text-2xl font-bold tabular-nums">{loading ? "—" : items.length}</p>
        </div>
      </div>

      <section aria-label="Resumen de estados" className="mt-7 grid gap-3 sm:grid-cols-3">
        {(["pendiente", "entregado", "cancelado"] as DeliveryStatus[]).map((key) => (
          <div key={key} className="rounded-2xl bg-white/75 p-4 shadow-soft">
            <p className="text-sm font-bold text-ink/65">{STATUS[key].label}</p>
            <p className="mt-1 font-heading text-3xl font-bold tabular-nums">
              {loading ? "—" : counts[key]}
            </p>
          </div>
        ))}
      </section>

      <section aria-label="Filtros de entregas" className="mt-7 grid gap-4 rounded-[2rem] bg-white/65 p-5 shadow-soft sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-end">
        <div>
          <label htmlFor="delivery-search" className="mb-2 block text-sm font-extrabold">Buscar</label>
          <input
            id="delivery-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Folio, adoptante, mascota, dirección..."
            className={`${selectClass} w-full`}
          />
        </div>
        <div>
          <label htmlFor="delivery-shelter" className="mb-2 block text-sm font-extrabold">Refugio</label>
          <select id="delivery-shelter" value={shelterId} onChange={(event) => setShelterId(event.target.value)} className={`${selectClass} w-full`}>
            <option value="">Todos los refugios</option>
            {shelters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="delivery-status" className="mb-2 block text-sm font-extrabold">Estado</label>
          <select id="delivery-status" value={status} onChange={(event) => setStatus(event.target.value as "" | DeliveryStatus)} className={`${selectClass} w-full`}>
            <option value="">Todos los estados</option>
            <option value="pendiente">Pendiente de entrega</option>
            <option value="entregado">Entregada</option>
            <option value="cancelado">Cancelada</option>
          </select>
        </div>
        <button
          type="button"
          disabled={!hasFilters}
          onClick={() => { setSearch(""); setShelterId(""); setStatus(""); }}
          className="rounded-full border-2 border-ink/80 px-5 py-3 text-sm font-extrabold transition hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Limpiar
        </button>
      </section>

      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-ink px-5 py-3 text-sm font-bold text-background">
          {error}
        </p>
      )}

      <p role="status" className="mt-5 text-sm font-bold text-ink/70">
        {loading
          ? "Cargando entregas..."
          : visible.length === 1
            ? "1 entrega encontrada"
            : `${visible.length} entregas encontradas`}
      </p>

      <section aria-label="Listado de entregas" className="mt-3 space-y-3">
        {loading ? (
          <div className="rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft font-semibold text-ink/70">
            Cargando entregas...
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft">
            <h2 className="font-heading text-2xl font-bold">No encontramos entregas</h2>
            <p className="mt-2 text-ink/70">Prueba con otro folio, refugio o estado.</p>
          </div>
        ) : visible.map((item) => (
          <article key={item.id} className="rounded-[2rem] bg-white/75 p-5 shadow-soft sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/55">{item.folio}</p>
                <h2 className="mt-1 font-heading text-xl font-bold">
                  {item.petName}
                  {item.petSpecies ? ` (${item.petSpecies})` : ""} · {item.shelterName}
                </h2>
                <p className="mt-1 text-sm text-ink/70">
                  Adoptante: <strong className="text-ink">{item.recipient}</strong>
                </p>
              </div>
              <span className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${STATUS[item.status].className}`}>
                {STATUS[item.status].label}
              </span>
            </div>
            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-xl bg-cards-2/50 p-3">
                <p className="font-extrabold">{item.isDeliveryDate ? "Fecha de entrega" : "Fecha de actualización"}</p>
                <p className="mt-1 text-ink/75">
                  {dateFormat.format(new Date(item.date))}
                  {!item.isDeliveryDate && ` · ${timeFormat.format(new Date(item.date))}`}
                </p>
              </div>
              <div className="rounded-xl bg-cards-2/50 p-3">
                <p className="font-extrabold">Dirección de entrega</p>
                <p className="mt-1 text-ink/75">{item.address}</p>
              </div>
            </div>
            {item.cancelReason && (
              <p className="mt-3 rounded-xl bg-cards-2/40 p-3 text-sm leading-6">
                <strong>Motivo de cancelación:</strong> {item.cancelReason}
              </p>
            )}
          </article>
        ))}
      </section>
    </SuperAdminLayout>
  );
}
