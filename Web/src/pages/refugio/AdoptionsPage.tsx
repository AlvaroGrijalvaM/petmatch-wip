import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import AdoptionTabs from "@/components/panel/AdoptionTabs";
import ShelterAdminLayout from "@/components/panel/ShelterAdminLayout";
import { useAuthStore } from "@/store/useAuthStore";
import {
  ESTADO_SOLICITUD_BADGE,
  ESTADO_SOLICITUD_LABEL,
  fetchShelterAdoptions,
  type AdoptionListItem,
} from "@/services/adoptions.service";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

type FilterOption = "todas" | "activas" | "aprobada" | "rechazada" | "cancelada";

export default function AdoptionsPage() {
  const refugio = useAuthStore((state) => state.refugio);
  const refugioId = refugio?.id ?? "";
  const shelterName = refugio?.nombre ?? "Mi refugio";

  const [filter, setFilter] = useState<FilterOption>("todas");

  const {
    data: requests = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["refugio", "adoptions", refugioId],
    queryFn: () => fetchShelterAdoptions(refugioId),
    enabled: Boolean(refugioId),
  });

  const matchesFilter = (item: AdoptionListItem) => {
    if (filter === "todas") return true;
    if (filter === "activas") {
      return (
        item.estado === "pendiente" ||
        item.estado === "entrevista_programada" ||
        item.estado === "entrevista_realizada"
      );
    }
    return item.estado === filter;
  };

  const filtered = requests.filter(matchesFilter);

  const counts = {
    todas: requests.length,
    activas: requests.filter((r) =>
      ["pendiente", "entrevista_programada", "entrevista_realizada"].includes(r.estado)
    ).length,
    aprobada: requests.filter((r) => r.estado === "aprobada").length,
    rechazada: requests.filter((r) => r.estado === "rechazada").length,
    cancelada: requests.filter((r) => r.estado === "cancelada").length,
  };
  return (
    <ShelterAdminLayout>
      <p className="anim-fade-up eyebrow text-ink/70">{shelterName}</p>
      <h1
        style={{ animationDelay: "80ms" }}
        className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
      >
        Solicitudes de adopción
      </h1>
      <p
        style={{ animationDelay: "160ms" }}
        className="anim-fade-up mt-3 max-w-2xl text-base leading-7 text-ink/70"
      >
        Revisa las solicitudes de adopción recibidas por {shelterName}, evalúa los criterios de
        compatibilidad y gestiona las entrevistas y entregas.
      </p>

      <AdoptionTabs />

      <div
        role="group"
        aria-label="Filtrar solicitudes"
        style={{ animationDelay: "240ms" }}
        className="anim-fade-up mt-6 flex flex-wrap gap-2"
      >
        {(
          [
            { key: "todas", label: "Todas" },
            { key: "activas", label: "En proceso" },
            { key: "aprobada", label: "Aprobadas" },
            { key: "rechazada", label: "Rechazadas" },
            { key: "cancelada", label: "Canceladas" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={filter === tab.key}
            onClick={() => setFilter(tab.key)}
            className={`rounded-full px-4 py-2 text-sm font-extrabold transition-colors ${
              filter === tab.key ? "bg-ink text-background" : "bg-white/70 hover:bg-white"
            }`}
          >
            {tab.label} ({counts[tab.key]})
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Cargando solicitudes de adopción...</p>
        </div>
      ) : isError ? (
        <div role="alert" className="mt-8 rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft backdrop-blur">
          <p className="font-bold text-ink">
            ⚠ {error instanceof Error ? error.message : "No se pudieron cargar las solicitudes."}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-4 rounded-full border-2 border-ink/80 px-5 py-2.5 text-sm font-extrabold transition hover:bg-white"
          >
            Reintentar
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <section className="anim-fade-up mt-8 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
          <h2 className="font-heading text-2xl font-bold">
            {filter === "todas" ? "No hay solicitudes de adopción" : "No hay solicitudes en este filtro"}
          </h2>
          <p className="mx-auto mt-2 max-w-md leading-7 text-ink/70">
            {filter === "todas"
              ? "Cuando los adoptantes envíen solicitudes desde la app móvil para tus mascotas disponibles, aparecerán aquí."
              : "Cambia el filtro para revisar las demás solicitudes."}
          </p>
        </section>
      ) : (
        <section aria-label="Lista de solicitudes de adopción" className="mt-6 space-y-3.5">
          {filtered.map((request) => (
            <article
              key={request.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white/75 p-5 shadow-soft transition hover:bg-white"
            >
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-ink/55">
                  ID: {request.id.slice(0, 8).toUpperCase()}
                </p>
                <h2 className="mt-1 font-heading text-xl font-bold">{request.petName}</h2>
                <p className="mt-1 text-sm text-ink/70">
                  Solicitante: <strong className="text-ink">{request.adopterName}</strong>
                </p>
                <p className="mt-1 text-xs text-ink/60">
                  Enviada el {dateFormat.format(new Date(request.creado_en))}
                </p>
                {request.deliveryDate && (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-accent/60 px-2 py-0.5 text-xs font-bold text-ink">
                    <span>✓</span> Entregada el {request.deliveryDate}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
                    ESTADO_SOLICITUD_BADGE[request.estado]
                  }`}
                >
                  {ESTADO_SOLICITUD_LABEL[request.estado]}
                </span>
                <Link
                  to={`/refugio/adopciones/${request.id}`}
                  className="rounded-full border-2 border-ink/80 px-4 py-2 text-sm font-extrabold transition hover:bg-cards-2/40"
                >
                  Ver solicitud
                </Link>
              </div>
            </article>
          ))}
        </section>
      )}
    </ShelterAdminLayout>
  );
}
