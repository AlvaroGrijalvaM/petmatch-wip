import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import SuperAdminLayout from "@/components/panel/SuperAdminLayout";
import {
  fetchSuperAdminDeliveries,
} from "@/services/superadmin.service";

type DeliveryStatus = "pendiente" | "entregado" | "cancelado";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const STATUS: Record<DeliveryStatus, { label: string; className: string }> = {
  pendiente: { label: "Pendiente de entrega", className: "bg-amber-100 text-amber-900" },
  entregado: { label: "Entregada", className: "bg-accent text-ink" },
  cancelado: { label: "Cancelada", className: "bg-ink text-background" },
};

const selectClass =
  "rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm font-bold text-ink outline-none transition focus:border-ink";

export default function DeliveriesPage() {
  const [status, setStatus] = useState<"" | DeliveryStatus>("");
  const [shelter, setShelter] = useState("");
  const [search, setSearch] = useState("");

  const {
    data: deliveries = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["superadmin", "deliveries"],
    queryFn: fetchSuperAdminDeliveries,
  });

  const shelters = useMemo(
    () => [...new Set(deliveries.map((item) => item.shelterName))].sort((a, b) => a.localeCompare(b, "es")),
    [deliveries],
  );

  const visible = useMemo(() => {
    return deliveries
      .filter((item) => {
        const query = search.trim().toLocaleLowerCase("es-MX");
        const matchesSearch =
          !query ||
          [item.id, item.adopterName, item.petName, item.address, item.shelterName].some((value) =>
            value.toLocaleLowerCase("es-MX").includes(query),
          );
        return matchesSearch && (!status || item.status === status) && (!shelter || item.shelterName === shelter);
      })
      .sort((a, b) => {
        const dateA = a.deliveryDate ? new Date(a.deliveryDate).getTime() : new Date(a.approvedAt).getTime();
        const dateB = b.deliveryDate ? new Date(b.deliveryDate).getTime() : new Date(b.approvedAt).getTime();
        return dateB - dateA;
      });
  }, [deliveries, search, status, shelter]);

  const counts = {
    total: deliveries.length,
    pendiente: deliveries.filter((item) => item.status === "pendiente").length,
    entregado: deliveries.filter((item) => item.status === "entregado").length,
    cancelado: deliveries.filter((item) => item.status === "cancelado").length,
  };
  const hasFilters = Boolean(status || shelter || search);

  return (
    <SuperAdminLayout>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="anim-fade-up eyebrow text-ink/70">Supervisión</p>
          <h1
            style={{ animationDelay: "80ms" }}
            className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
          >
            Entregas
          </h1>
          <p
            style={{ animationDelay: "160ms" }}
            className="anim-fade-up mt-3 max-w-2xl leading-7 text-ink/70"
          >
            Consulta el estado de las entregas y adopciones aprobadas en todos los refugios de la plataforma.
          </p>
        </div>
        <div className="anim-fade-up rounded-2xl bg-accent px-5 py-3 text-right">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/70">Total registradas</p>
          <p className="font-heading text-2xl font-bold tabular-nums">{counts.total}</p>
        </div>
      </div>

      <section aria-label="Resumen de estados" className="anim-fade-up mt-7 grid gap-3 sm:grid-cols-3">
        {(["pendiente", "entregado", "cancelado"] as DeliveryStatus[]).map((key) => (
          <div key={key} className="rounded-2xl bg-white/75 p-4 shadow-soft">
            <p className="text-sm font-bold text-ink/65">{STATUS[key].label}</p>
            <p className="mt-1 font-heading text-3xl font-bold tabular-nums">{counts[key]}</p>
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
            placeholder="Folio, adoptante, mascota, refugio..."
            className={`${selectClass} w-full`}
          />
        </div>
        <div>
          <label htmlFor="delivery-shelter" className="mb-2 block text-sm font-extrabold">Refugio</label>
          <select id="delivery-shelter" value={shelter} onChange={(event) => setShelter(event.target.value)} className={`${selectClass} w-full`}>
            <option value="">Todos los refugios</option>
            {shelters.map((name) => <option key={name} value={name}>{name}</option>)}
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
          onClick={() => { setSearch(""); setShelter(""); setStatus(""); }}
          className="rounded-full border-2 border-ink/80 px-5 py-2.5 text-sm font-extrabold transition hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Limpiar
        </button>
      </section>

      <p role="status" className="mt-5 text-sm font-bold text-ink/70">
        {visible.length === 1 ? "1 entrega encontrada" : `${visible.length} entregas encontradas`}
      </p>

      <section aria-label="Listado de entregas" className="mt-3 space-y-3">
        {isLoading ? (
          <div className="flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
            <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
            <p className="text-sm font-bold text-ink/70">Cargando entregas...</p>
          </div>
        ) : isError ? (
          <div role="alert" className="rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft backdrop-blur">
            <p className="font-bold text-ink">
              ⚠ {error instanceof Error ? error.message : "No se pudieron cargar las entregas."}
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="mt-4 rounded-full border-2 border-ink/80 px-5 py-2.5 text-sm font-extrabold transition hover:bg-white"
            >
              Reintentar
            </button>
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
                <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/55">
                  Solicitud {item.id.slice(0, 8).toUpperCase()}
                </p>
                <h2 className="mt-1 font-heading text-xl font-bold">
                  {item.petName} · <span className="font-medium text-ink/80">{item.shelterName}</span>
                </h2>
                <p className="mt-1 text-sm text-ink/70">
                  Persona adoptante: <strong className="text-ink">{item.adopterName}</strong>
                </p>
              </div>
              <span className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${STATUS[item.status].className}`}>
                {STATUS[item.status].label}
              </span>
            </div>
            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-xl bg-cards-2/50 p-3">
                <p className="font-extrabold">
                  {item.deliveryDate ? "Fecha de entrega concretada" : "Fecha de aprobación"}
                </p>
                <p className="mt-1 text-ink/75">
                  {dateFormat.format(new Date(item.deliveryDate ? `${item.deliveryDate}T12:00:00` : item.approvedAt))}
                </p>
              </div>
              <div className="rounded-xl bg-cards-2/50 p-3">
                <p className="font-extrabold">Dirección de entrega o contacto</p>
                <p className="mt-1 text-ink/75">{item.address}</p>
              </div>
            </div>
          </article>
        ))}
      </section>
    </SuperAdminLayout>
  );
}
