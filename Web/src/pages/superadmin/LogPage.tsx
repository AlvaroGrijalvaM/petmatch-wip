import { useEffect, useState } from "react";
import SuperAdminLayout from "@/components/panel/SuperAdminLayout";
import { supabase } from "@/lib/supabase";
import { LOG_ENTITY_LABEL, USER_ROLE_LABEL, mapEnumLabel } from "@/lib/mappers";
import type { LogEntity, UserRole } from "@/lib/types";

const dateTimeFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const fieldClass =
  "w-full rounded-2xl border-2 border-transparent bg-white px-4 py-3 font-semibold text-ink shadow-sm outline-none transition-colors focus:border-ink";

interface LogRow {
  id: string;
  entidad: LogEntity;
  entidad_id: string;
  estado_anterior: string | null;
  estado_nuevo: string;
  motivo: string | null;
  usuario_id: string | null;
  es_sistema: boolean;
  ocurrido_en: string;
  autor: { nombre: string; rol: UserRole } | { nombre: string; rol: UserRole }[] | null;
}

function formatAuthor(entry: LogRow): string {
  if (entry.es_sistema) return "Sistema";
  const rel = Array.isArray(entry.autor) ? entry.autor[0] : entry.autor;
  if (!rel) return "Usuario";
  return `${rel.nombre} (${mapEnumLabel(USER_ROLE_LABEL, rel.rol)})`;
}

export default function LogPage() {
  // Filtros de RF-61: por tipo de registro y por fecha (desde / hasta, ambos días incluidos).
  const [type, setType] = useState<"" | LogEntity>("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [entries, setEntries] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const invalidRange = from !== "" && to !== "" && from > to;
  const hasFilters = type !== "" || from !== "" || to !== "";

  useEffect(() => {
    let active = true;

    async function loadLogs() {
      if (invalidRange) {
        setEntries([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        let query = supabase
          .from("bitacora")
          .select(
            "id, entidad, entidad_id, estado_anterior, estado_nuevo, motivo, usuario_id, es_sistema, ocurrido_en, autor:perfiles!usuario_id(nombre, rol)",
          )
          .order("ocurrido_en", { ascending: false })
          .limit(200);

        if (type) {
          query = query.eq("entidad", type);
        }
        if (from) {
          query = query.gte("ocurrido_en", new Date(`${from}T00:00:00`).toISOString());
        }
        if (to) {
          query = query.lte("ocurrido_en", new Date(`${to}T23:59:59.999`).toISOString());
        }

        const { data, error: fetchError } = await query;
        if (!active) return;
        if (fetchError) throw fetchError;

        setEntries((data ?? []) as LogRow[]);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "No pudimos cargar la bitácora.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadLogs();
    return () => {
      active = false;
    };
  }, [type, from, to, invalidRange]);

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
            onChange={(event) => setType(event.target.value as "" | LogEntity)}
            className={fieldClass}
          >
            <option value="">Todos los tipos</option>
            {(Object.keys(LOG_ENTITY_LABEL) as LogEntity[]).map((key) => (
              <option key={key} value={key}>
                {LOG_ENTITY_LABEL[key]}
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

      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-ink px-5 py-3 text-sm font-bold text-background">
          {error}
        </p>
      )}

      <p role="status" className="mt-4 text-sm font-bold text-ink/70">
        {invalidRange
          ? "⚠ La fecha inicial no puede ser posterior a la final."
          : loading
            ? "Cargando registros..."
            : entries.length === 1
              ? "1 registro"
              : `${entries.length} registros`}
      </p>

      <section
        aria-label="Registros de la bitácora"
        className="anim-fade-up mt-3 rounded-[2rem] bg-white/70 p-4 shadow-soft backdrop-blur sm:p-6"
      >
        {loading ? (
          <p className="px-4 py-12 text-center font-semibold text-ink/70">Cargando bitácora...</p>
        ) : entries.length === 0 ? (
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
                  <th scope="col" className="px-4 py-3">Registro</th>
                  <th scope="col" className="px-4 py-3">Cambio</th>
                  <th scope="col" className="px-4 py-3">Quién</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} className="border-t border-ink/10 align-top">
                    <td className="whitespace-nowrap px-4 py-4 text-sm font-semibold text-ink/80">
                      {dateTimeFormat.format(new Date(e.ocurrido_en))}
                    </td>
                    <td className="px-4 py-4">
                      <span className="inline-flex rounded-full bg-accent px-3 py-1 text-sm font-extrabold">
                        {mapEnumLabel(LOG_ENTITY_LABEL, e.entidad)}
                      </span>
                    </td>
                    <th scope="row" className="px-4 py-4 text-sm font-bold">
                      <span title={e.entidad_id}>{e.entidad_id.slice(0, 8)}</span>
                      {e.motivo && (
                        <span className="mt-1 block max-w-xs font-normal text-ink/70">{e.motivo}</span>
                      )}
                    </th>
                    <td className="px-4 py-4 text-sm font-semibold">
                      <span className="text-ink/65">{e.estado_anterior ?? "—"}</span>
                      <span aria-label="cambió a"> → </span>
                      <span>{e.estado_nuevo}</span>
                    </td>
                    <td className="px-4 py-4 text-sm font-semibold text-ink/80">{formatAuthor(e)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="space-y-3 lg:hidden">
              {entries.map((e) => (
                <li key={e.id} className="rounded-2xl bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-accent px-3 py-1 text-xs font-extrabold">
                      {mapEnumLabel(LOG_ENTITY_LABEL, e.entidad)}
                    </span>
                    <span className="text-xs font-semibold text-ink/60">
                      {dateTimeFormat.format(new Date(e.ocurrido_en))}
                    </span>
                  </div>
                  <p className="mt-3 font-bold">ID: {e.entidad_id.slice(0, 8)}</p>
                  <p className="mt-1 text-sm font-semibold">
                    <span className="text-ink/65">{e.estado_anterior ?? "—"}</span>
                    <span aria-label="cambió a"> → </span>
                    {e.estado_nuevo}
                  </p>
                  {e.motivo && <p className="mt-2 text-sm text-ink/75">{e.motivo}</p>}
                  <p className="mt-2 text-sm text-ink/65">Por: {formatAuthor(e)}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </SuperAdminLayout>
  );
}