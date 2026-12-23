import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import SuperAdminLayout from "@/components/panel/SuperAdminLayout";
import { fetchSuperAdminLogs } from "@/services/superadmin.service";
import type { EntidadBitacora } from "@/types/database";

const dateTimeFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const TYPE_LABEL: Record<EntidadBitacora, string> = {
  refugio: "Refugio",
  mascota: "Mascota",
  solicitud_adopcion: "Solicitud de adopción",
  hito: "Hito",
  donacion: "Donación",
  entrevista: "Entrevista",
  bloqueo: "Bloqueo",
  perfil_adoptante: "Perfil de adoptante",
};

const fieldClass =
  "w-full rounded-2xl border-2 border-transparent bg-white px-4 py-3 font-semibold text-ink shadow-sm outline-none transition-colors focus:border-ink";

export default function LogPage() {
  // Filtros de RF-61: por entidad y por fecha (desde / hasta, ambos días incluidos).
  const [type, setType] = useState<"" | EntidadBitacora>("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const invalidRange = from !== "" && to !== "" && from > to;

  const {
    data: logs = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["superadmin", "logs", type, from, to],
    queryFn: () =>
      fetchSuperAdminLogs({
        entidad: type || undefined,
        desde: from || undefined,
        hasta: to || undefined,
      }),
    enabled: !invalidRange,
  });

  const visible = invalidRange ? [] : logs;
  const hasFilters = type !== "" || from !== "" || to !== "";

  return (
    <SuperAdminLayout>
      <div>
        <p className="anim-fade-up eyebrow text-ink/70">Supervisión</p>
        <h1
          style={{ animationDelay: "80ms" }}
          className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
        >
          Bitácora
        </h1>
        <p
          style={{ animationDelay: "160ms" }}
          className="anim-fade-up mt-3 max-w-xl text-base leading-7 text-ink/70"
        >
          Historial de cambios de estado de la plataforma, del más reciente al más antiguo. Es solo de
          lectura: los registros no se pueden editar ni borrar.
        </p>
      </div>

      <form
        aria-label="Filtros de la bitácora"
        onSubmit={(event) => event.preventDefault()}
        className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_auto] lg:items-end"
      >
        <div>
          <label htmlFor="log-type" className="mb-2 block text-sm font-extrabold">
            Tipo de registro
          </label>
          <select
            id="log-type"
            value={type}
            onChange={(event) => setType(event.target.value as "" | EntidadBitacora)}
            className={fieldClass}
          >
            <option value="">Todos los tipos</option>
            {(Object.keys(TYPE_LABEL) as EntidadBitacora[]).map((key) => (
              <option key={key} value={key}>
                {TYPE_LABEL[key]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="log-from" className="mb-2 block text-sm font-extrabold">
            Desde
          </label>
          <input
            id="log-from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="log-to" className="mb-2 block text-sm font-extrabold">
            Hasta
          </label>
          <input
            id="log-to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
            className={fieldClass}
          />
        </div>
        <button
          type="button"
          disabled={!hasFilters}
          onClick={() => {
            setType("");
            setFrom("");
            setTo("");
          }}
          className="rounded-full border-2 border-ink/80 px-5 py-3 text-sm font-extrabold transition hover:bg-white/60 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Limpiar filtros
        </button>
      </form>

      <p role="status" className="mt-4 text-sm font-bold text-ink/70">
        {invalidRange
          ? "⚠ La fecha inicial no puede ser posterior a la final."
          : visible.length === 1
            ? "1 registro"
            : `${visible.length} registros`}
      </p>

      <section
        aria-label="Registros de la bitácora"
        className="anim-fade-up mt-3 rounded-[2rem] bg-white/70 p-4 shadow-soft backdrop-blur sm:p-6"
      >
        {isLoading && !invalidRange ? (
          <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
            <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
            <p className="text-sm font-bold text-ink/70">Cargando bitácora...</p>
          </div>
        ) : isError && !invalidRange ? (
          <div role="alert" className="px-4 py-12 text-center">
            <p className="font-bold text-ink">
              ⚠ {error instanceof Error ? error.message : "No se pudo consultar la bitácora."}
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
          <p className="px-4 py-12 text-center font-semibold text-ink/70">
            {invalidRange
              ? "Corrige el rango de fechas para ver los registros."
              : "No hay registros con estos filtros. Prueba con otro tipo o con otras fechas."}
          </p>
        ) : (
          <>
            <table className="hidden w-full text-left lg:table">
              <caption className="sr-only">Cambios de estado registrados</caption>
              <thead>
                <tr className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                  <th scope="col" className="px-4 py-3">Fecha y hora</th>
                  <th scope="col" className="px-4 py-3">Tipo</th>
                  <th scope="col" className="px-4 py-3">Registro / Motivo</th>
                  <th scope="col" className="px-4 py-3">Cambio</th>
                  <th scope="col" className="px-4 py-3">Quién</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((e) => (
                  <tr key={e.id} className="border-t border-ink/10 align-top">
                    <td className="whitespace-nowrap px-4 py-4 text-sm font-semibold text-ink/80">
                      {dateTimeFormat.format(new Date(e.ocurrido_en))}
                    </td>
                    <td className="px-4 py-4">
                      <span className="inline-flex rounded-full bg-accent px-3 py-1 text-sm font-extrabold">
                        {TYPE_LABEL[e.entidad]}
                      </span>
                    </td>
                    <th scope="row" className="px-4 py-4 text-sm font-bold">
                      <span className="font-mono text-xs text-ink/60">{e.entidad_id.slice(0, 8)}</span>
                      {e.motivo && (
                        <span className="mt-1 block font-normal text-ink/80">{e.motivo}</span>
                      )}
                    </th>
                    <td className="px-4 py-4 text-sm font-semibold">
                      <span className="text-ink/65">{e.estado_anterior ?? "—"}</span>
                      <span aria-label="cambió a"> → </span>
                      <span>{e.estado_nuevo}</span>
                    </td>
                    <td className="px-4 py-4 text-sm font-semibold text-ink/80">{e.actorName}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="space-y-3 lg:hidden">
              {visible.map((e) => (
                <li key={e.id} className="rounded-2xl bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-accent px-3 py-1 text-xs font-extrabold">
                      {TYPE_LABEL[e.entidad]}
                    </span>
                    <span className="text-xs font-semibold text-ink/60">
                      {dateTimeFormat.format(new Date(e.ocurrido_en))}
                    </span>
                  </div>
                  <p className="mt-3 font-mono text-xs font-bold text-ink/60">
                    ID: {e.entidad_id.slice(0, 8)}
                  </p>
                  {e.motivo && <p className="mt-1 text-sm font-bold">{e.motivo}</p>}
                  <p className="mt-1 text-sm font-semibold">
                    <span className="text-ink/65">{e.estado_anterior ?? "—"}</span>
                    <span aria-label="cambió a"> → </span>
                    {e.estado_nuevo}
                  </p>
                  <p className="mt-2 text-sm text-ink/65">Por: {e.actorName}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </SuperAdminLayout>
  );
}