import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ShelterAdminLayout from "@/components/panel/ShelterAdminLayout";
import { useAuthStore } from "@/store/useAuthStore";
import {
  fetchShelterDeliveries,
  registerAdoptionDelivery,
  todaySonoraStr,
  type ShelterDeliveryItem,
} from "@/services/adoptions.service";

type Filter = "todas" | "pendientes" | "entregadas";
const dateFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric" });
const fmt = (value: string) => dateFormat.format(new Date(`${value}T12:00:00`));

export default function DeliveriesPage() {
  const queryClient = useQueryClient();
  const refugio = useAuthStore((state) => state.refugio);
  const userId = useAuthStore((state) => state.user?.id ?? "");
  const refugioId = refugio?.id ?? "";
  const shelterName = refugio?.nombre ?? "Mi refugio";

  const [filter, setFilter] = useState<Filter>("todas");
  const [dates, setDates] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const today = todaySonoraStr();

  const {
    data: records = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["refugio", "deliveries", refugioId],
    queryFn: () => fetchShelterDeliveries(refugioId),
    enabled: Boolean(refugioId),
  });

  const sortedRecords = useMemo(
    () =>
      [...records].sort(
        (a, b) =>
          Number(Boolean(a.deliveryDate)) - Number(Boolean(b.deliveryDate)) ||
          a.petName.localeCompare(b.petName, "es")
      ),
    [records]
  );

  const visible = sortedRecords.filter(
    (item) =>
      filter === "todas" ||
      (filter === "pendientes" ? !item.deliveryDate : Boolean(item.deliveryDate))
  );

  const counts = {
    todas: sortedRecords.length,
    pendientes: sortedRecords.filter((x) => !x.deliveryDate).length,
    entregadas: sortedRecords.filter((x) => x.deliveryDate).length,
  };

  const deliverMutation = useMutation({
    mutationFn: async (params: { item: ShelterDeliveryItem; date: string }) => {
      return registerAdoptionDelivery({
        solicitudId: params.item.solicitudId,
        mascotaId: params.item.mascotaId,
        refugioId: params.item.refugioId,
        adoptanteId: params.item.adoptanteId,
        fechaEntrega: params.date,
        registradaPor: userId,
      });
    },
    onSuccess: (_data, variables) => {
      setRowErrors((prev) => {
        const copy = { ...prev };
        delete copy[variables.item.solicitudId];
        return copy;
      });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "deliveries", refugioId] });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "adoptions", refugioId] });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "follow-ups", refugioId] });
      void queryClient.invalidateQueries({
        queryKey: ["refugio", "adoption-detail", variables.item.solicitudId],
      });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "pets", refugioId] });
    },
    onError: (err: Error, variables) => {
      setRowErrors((prev) => ({
        ...prev,
        [variables.item.solicitudId]: err.message || "No se pudo registrar la entrega.",
      }));
    },
  });

  function saveDelivery(item: ShelterDeliveryItem) {
    const date = dates[item.solicitudId] || today;
    if (!date) {
      setRowErrors((prev) => ({ ...prev, [item.solicitudId]: "Elige la fecha de entrega." }));
      return;
    }
    if (date > today) {
      setRowErrors((prev) => ({
        ...prev,
        [item.solicitudId]: "La fecha de entrega no puede ser futura. Elige hoy o una fecha anterior.",
      }));
      return;
    }
    setRowErrors((prev) => {
      const copy = { ...prev };
      delete copy[item.solicitudId];
      return copy;
    });
    deliverMutation.mutate({ item, date });
  }

  return (
    <ShelterAdminLayout>
      <p className="eyebrow text-ink/70">{shelterName}</p>
      <h1 className="mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl">
        Entregas de mascotas
      </h1>
      <p className="mt-3 max-w-2xl leading-7 text-ink/70">
        Administra las adopciones aprobadas, registra cuándo se entrega cada mascota y consulta las entregas
        concretadas.
      </p>

      <div role="group" aria-label="Filtrar entregas" className="mt-7 flex flex-wrap gap-2">
        {(["todas", "pendientes", "entregadas"] as Filter[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={`rounded-full px-4 py-2 text-sm font-extrabold transition ${
              filter === key ? "bg-ink text-background" : "bg-white/70 hover:bg-white"
            }`}
          >
            {key === "todas" ? "Todas" : key === "pendientes" ? "Pendientes de entrega" : "Entregadas"} (
            {counts[key]})
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Cargando entregas...</p>
        </div>
      ) : isError ? (
        <div role="alert" className="mt-6 rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft backdrop-blur">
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
        <section className="mt-5 rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft">
          <h2 className="font-heading text-2xl font-bold">No hay entregas en esta lista</h2>
          <p className="mt-2 text-ink/70">
            Las solicitudes aprobadas aparecerán aquí para registrar su entrega.
          </p>
        </section>
      ) : (
        <ul className="mt-5 grid gap-4">
          {visible.map((item) => {
            const isSavingThis =
              deliverMutation.isPending && deliverMutation.variables?.item.solicitudId === item.solicitudId;
            const rowError = rowErrors[item.solicitudId];
            return (
              <li key={item.solicitudId} className="rounded-[2rem] bg-white/75 p-5 shadow-soft sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/55">
                      Solicitud {item.solicitudId.slice(0, 8).toUpperCase()}
                    </p>
                    <h2 className="mt-1 font-heading text-2xl font-bold">{item.petName}</h2>
                    <p className="mt-1 text-sm text-ink/70">
                      Adoptante: <strong className="text-ink">{item.adopterName}</strong>
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-4 py-1.5 text-sm font-extrabold ${
                      item.deliveryDate ? "bg-accent" : "bg-white"
                    }`}
                  >
                    {item.deliveryDate ? "Entregada" : "Pendiente de entrega"}
                  </span>
                </div>
                {item.deliveryDate ? (
                  <p className="mt-4 rounded-2xl bg-cards-2/50 px-4 py-3 text-sm font-semibold">
                    Fecha de entrega: {fmt(item.deliveryDate)}
                  </p>
                ) : (
                  <div className="mt-4 rounded-2xl bg-cards-2/50 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                      <div className="flex-1">
                        <label
                          htmlFor={`delivery-${item.solicitudId}`}
                          className="mb-1.5 block text-sm font-extrabold"
                        >
                          Fecha de entrega
                        </label>
                        <input
                          id={`delivery-${item.solicitudId}`}
                          type="date"
                          max={today}
                          disabled={isSavingThis}
                          value={dates[item.solicitudId] ?? today}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDates((current) => ({ ...current, [item.solicitudId]: val }));
                            setRowErrors((prev) => {
                              const copy = { ...prev };
                              delete copy[item.solicitudId];
                              return copy;
                            });
                          }}
                          className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 font-semibold disabled:opacity-60"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isSavingThis}
                        onClick={() => saveDelivery(item)}
                        className="rounded-full bg-ink px-5 py-3 text-sm font-extrabold text-background transition hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isSavingThis ? "Registrando..." : "Registrar entrega"}
                      </button>
                    </div>
                    {rowError && (
                      <p role="alert" className="mt-2.5 text-sm font-bold text-ink">
                        ⚠ {rowError}
                      </p>
                    )}
                  </div>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-ink/60">
                    Al registrar, se habilitan los cinco hitos de seguimiento.
                  </p>
                  <Link
                    to={`/refugio/adopciones/${item.solicitudId}`}
                    className="rounded-full border-2 border-ink/70 px-4 py-2 text-sm font-extrabold transition hover:bg-cards-2/50"
                  >
                    Ver adopción
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </ShelterAdminLayout>
  );
}
