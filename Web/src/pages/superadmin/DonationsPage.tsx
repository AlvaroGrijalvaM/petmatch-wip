import { useEffect, useState } from "react";
import SuperAdminLayout from "@/components/panel/SuperAdminLayout";
import { supabase } from "@/lib/supabase";
import { DONATION_STATUS_LABEL, DONATION_TYPE_LABEL, mapEnumLabel } from "@/lib/mappers";
import type { DonationStatus, DonationType } from "@/lib/types";

const dateFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric" });
const moneyFormat = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

const STATUS_BADGE: Record<DonationStatus, string> = {
  exitosa: "bg-accent",
  pendiente: "bg-white",
  fallida: "bg-ink text-background",
};

const selectClass =
  "w-full rounded-2xl border-2 border-transparent bg-white px-4 py-3 font-semibold text-ink shadow-sm outline-none transition-colors focus:border-ink";

interface DonationRow {
  id: string;
  refugio_id: string;
  tipo: DonationType;
  monto: number;
  estado: DonationStatus;
  motivo_fallo: string | null;
  confirmada_en: string | null;
  creado_en: string;
  refugio: { nombre: string } | { nombre: string }[] | null;
  donante: { nombre: string } | { nombre: string }[] | null;
}

interface ShelterOption {
  id: string;
  nombre: string;
}

function getRelName(rel: { nombre: string } | { nombre: string }[] | null): string {
  const item = Array.isArray(rel) ? rel[0] : rel;
  return item?.nombre || "—";
}

export default function DonationsPage() {
  // Filtros de RF-19 / RF-55: por refugio, tipo y estado.
  const [donations, setDonations] = useState<DonationRow[]>([]);
  const [shelters, setShelters] = useState<ShelterOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shelterId, setShelterId] = useState("");
  const [type, setType] = useState<"" | DonationType>("");
  const [status, setStatus] = useState<"" | DonationStatus>("");

  useEffect(() => {
    let active = true;

    async function loadDonations() {
      setLoading(true);
      setError(null);
      try {
        const [donRes, refRes] = await Promise.all([
          supabase
            .from("donaciones")
            .select(
              "id, refugio_id, tipo, monto, estado, motivo_fallo, confirmada_en, creado_en, refugio:refugios(nombre), donante:perfiles!donante_id(nombre)",
            )
            .order("creado_en", { ascending: false }),
          supabase.from("refugios").select("id, nombre").order("nombre", { ascending: true }),
        ]);

        if (!active) return;
        if (donRes.error) throw donRes.error;
        if (refRes.error) throw refRes.error;

        setDonations((donRes.data ?? []) as DonationRow[]);
        setShelters((refRes.data ?? []) as ShelterOption[]);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "No pudimos cargar las donaciones.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDonations();
    return () => {
      active = false;
    };
  }, []);

  const visible = donations.filter(
    (d) =>
      (!shelterId || d.refugio_id === shelterId) &&
      (!type || d.tipo === type) &&
      (!status || d.estado === status),
  );

  const total = visible
    .filter((d) => d.estado === "exitosa")
    .reduce((sum, d) => sum + Number(d.monto), 0);
  const hasFilters = shelterId !== "" || type !== "" || status !== "";

  return (
    <SuperAdminLayout>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="anim-fade-up eyebrow text-ink/70">Supervisión</p>
          <h1
            style={{ animationDelay: "80ms" }}
            className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
          >
            Donaciones
          </h1>
          <p
            style={{ animationDelay: "160ms" }}
            className="anim-fade-up mt-3 max-w-xl text-base leading-7 text-ink/70"
          >
            Registro de las donaciones de la plataforma. Es solo de consulta: el dinero va directo a la
            cuenta de cada refugio y PetMatch no lo mueve ni lo retiene.
          </p>
        </div>
        <div className="anim-fade-up rounded-2xl bg-accent px-5 py-3 text-right">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/70">
            Exitosas en esta vista
          </p>
          <p className="font-heading text-2xl font-bold">{moneyFormat.format(total)}</p>
        </div>
      </div>

      <form
        aria-label="Filtros de donaciones"
        onSubmit={(event) => event.preventDefault()}
        className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end"
      >
        <div>
          <label htmlFor="filter-shelter" className="mb-2 block text-sm font-extrabold">
            Refugio
          </label>
          <select
            id="filter-shelter"
            value={shelterId}
            onChange={(event) => setShelterId(event.target.value)}
            className={selectClass}
          >
            <option value="">Todos los refugios</option>
            {shelters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-type" className="mb-2 block text-sm font-extrabold">
            Tipo
          </label>
          <select
            id="filter-type"
            value={type}
            onChange={(event) => setType(event.target.value as "" | DonationType)}
            className={selectClass}
          >
            <option value="">Todos los tipos</option>
            {(Object.keys(DONATION_TYPE_LABEL) as DonationType[]).map((key) => (
              <option key={key} value={key}>
                {DONATION_TYPE_LABEL[key]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-status" className="mb-2 block text-sm font-extrabold">
            Estado
          </label>
          <select
            id="filter-status"
            value={status}
            onChange={(event) => setStatus(event.target.value as "" | DonationStatus)}
            className={selectClass}
          >
            <option value="">Todos los estados</option>
            {(Object.keys(DONATION_STATUS_LABEL) as DonationStatus[]).map((key) => (
              <option key={key} value={key}>
                {DONATION_STATUS_LABEL[key]}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          disabled={!hasFilters}
          onClick={() => {
            setShelterId("");
            setType("");
            setStatus("");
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
        {loading
          ? "Cargando donaciones..."
          : visible.length === 1
            ? "1 donación"
            : `${visible.length} donaciones`}
      </p>

      <section
        aria-label="Lista de donaciones"
        className="anim-fade-up mt-3 rounded-[2rem] bg-white/70 p-4 shadow-soft backdrop-blur sm:p-6"
      >
        {loading ? (
          <p className="px-4 py-12 text-center font-semibold text-ink/70">Cargando donaciones...</p>
        ) : visible.length === 0 ? (
          <p className="px-4 py-12 text-center font-semibold text-ink/70">
            No hay donaciones con estos filtros. Prueba con otro refugio, tipo o estado.
          </p>
        ) : (
          <>
            <table className="hidden w-full text-left md:table">
              <caption className="sr-only">Donaciones registradas</caption>
              <thead>
                <tr className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                  <th scope="col" className="px-4 py-3">Refugio</th>
                  <th scope="col" className="px-4 py-3">Donante</th>
                  <th scope="col" className="px-4 py-3">Fecha</th>
                  <th scope="col" className="px-4 py-3">Tipo</th>
                  <th scope="col" className="px-4 py-3 text-right">Monto</th>
                  <th scope="col" className="px-4 py-3">Estado</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((d) => {
                  const dateValue = d.confirmada_en ?? d.creado_en;
                  return (
                    <tr key={d.id} className="border-t border-ink/10">
                      <th scope="row" className="px-4 py-4 font-heading text-base font-bold">
                        {getRelName(d.refugio)}
                      </th>
                      <td className="px-4 py-4 font-semibold text-ink/80">{getRelName(d.donante)}</td>
                      <td className="px-4 py-4 font-semibold text-ink/80">{dateFormat.format(new Date(dateValue))}</td>
                      <td className="px-4 py-4 font-semibold text-ink/80">
                        {mapEnumLabel(DONATION_TYPE_LABEL, d.tipo)}
                      </td>
                      <td className="px-4 py-4 text-right font-extrabold">{moneyFormat.format(Number(d.monto))}</td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex rounded-full px-3 py-1 text-sm font-extrabold ${STATUS_BADGE[d.estado]}`}>
                          {mapEnumLabel(DONATION_STATUS_LABEL, d.estado)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <ul className="space-y-3 md:hidden">
              {visible.map((d) => {
                const dateValue = d.confirmada_en ?? d.creado_en;
                return (
                  <li key={d.id} className="rounded-2xl bg-white p-5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-heading text-lg font-bold">{getRelName(d.refugio)}</p>
                      <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold ${STATUS_BADGE[d.estado]}`}>
                        {mapEnumLabel(DONATION_STATUS_LABEL, d.estado)}
                      </span>
                    </div>
                    <p className="mt-1 font-heading text-2xl font-bold">{moneyFormat.format(Number(d.monto))}</p>
                    <p className="mt-1 text-sm font-semibold text-ink/70">
                      {getRelName(d.donante)} · {mapEnumLabel(DONATION_TYPE_LABEL, d.tipo)}
                    </p>
                    <p className="mt-0.5 text-sm text-ink/60">{dateFormat.format(new Date(dateValue))}</p>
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