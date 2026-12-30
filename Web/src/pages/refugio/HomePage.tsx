import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import ShelterAdminLayout from "@/components/panel/ShelterAdminLayout";
import { fetchShelterHomeSummary } from "@/services/shelterHome.service";
import { useAuthStore } from "@/store/useAuthStore";
import type { TipoDonacion } from "@/types/database";

const dayFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  timeZone: "America/Hermosillo",
});
const dateTimeFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Hermosillo",
});
const moneyFormat = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

const DONATION_TYPE_LABEL: Record<TipoDonacion, string> = {
  unica: "Donación única",
  mensual: "Apadrinamiento mensual",
  post_adopcion: "Donación post-adopción",
};

function Section({
  id,
  title,
  count,
  emptyText,
  className = "",
  children,
}: {
  id: string;
  title: string;
  count: number;
  emptyText: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`scroll-mt-6 rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8 ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="font-heading text-2xl font-bold">
          {title}
        </h2>
        <span
          className={`rounded-full px-3 py-1 text-sm font-extrabold ${count > 0 ? "bg-accent" : "bg-white"}`}
        >
          {count}
        </span>
      </div>
      {count === 0 ? (
        <p className="mt-4 rounded-2xl bg-white px-5 py-6 text-center font-semibold text-ink/70">{emptyText}</p>
      ) : (
        <ul className="mt-4 space-y-3">{children}</ul>
      )}
    </section>
  );
}

function SummaryCard({
  href,
  value,
  label,
  highlight = false,
}: {
  href: string;
  value: number;
  label: string;
  highlight?: boolean;
}) {
  const active = highlight && value > 0;
  return (
    <a
      href={href}
      className={`group block rounded-[1.75rem] p-6 shadow-soft transition hover:-translate-y-0.5 ${
        active ? "bg-ink text-background" : "bg-white/70 backdrop-blur"
      }`}
    >
      <span className="block font-heading text-5xl font-bold">{value}</span>
      <span className={`mt-1 block text-sm font-extrabold ${active ? "text-background/85" : "text-ink/70"}`}>
        {label}
      </span>
    </a>
  );
}

export default function HomePage() {
  const refugio = useAuthStore((state) => state.refugio);
  const refugioId = refugio?.id ?? "";
  const shelterName = refugio?.nombre ?? "Mi refugio";

  const {
    data: summary,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["refugio", "home-summary", refugioId],
    queryFn: () => fetchShelterHomeSummary(refugioId),
    enabled: Boolean(refugioId),
  });

  const overdueMilestones = summary?.overdueMilestones ?? [];
  const newAdoptionRequests = summary?.newAdoptionRequests ?? [];
  const receivedDonations = summary?.receivedDonations ?? [];

  const overdue = overdueMilestones.length;
  const requests = newAdoptionRequests.length;
  const donations = receivedDonations.length;
  const allClear = overdue + requests + donations === 0;

  return (
    <ShelterAdminLayout>
      <p className="anim-fade-up eyebrow text-ink/70">{shelterName}</p>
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
        {isLoading
          ? "Cargando los avisos y pendientes de tu refugio..."
          : allClear
            ? "Todo está al día. Aquí aparecerán los avisos nuevos."
            : "Esto es lo que necesita tu atención hoy. Lo más urgente va primero."}
      </p>

      {isLoading ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-4 py-16 text-center shadow-soft backdrop-blur">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Cargando resumen del refugio...</p>
        </div>
      ) : isError ? (
        <div role="alert" className="mt-8 rounded-[2rem] bg-white/70 px-6 py-12 text-center shadow-soft backdrop-blur">
          <p className="font-bold text-ink">
            ⚠ {error instanceof Error ? error.message : "No se pudieron cargar los datos del inicio."}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-4 rounded-full border-2 border-ink/80 px-5 py-2.5 text-sm font-extrabold transition hover:bg-white"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <div
            style={{ animationDelay: "240ms" }}
            className="anim-fade-up mt-8 grid gap-4 sm:grid-cols-3"
          >
            <SummaryCard href="#hitos-vencidos" value={overdue} label="Hitos vencidos" highlight />
            <SummaryCard href="#solicitudes-nuevas" value={requests} label="Solicitudes nuevas" />
            <SummaryCard href="#donaciones-recibidas" value={donations} label="Donaciones recibidas" />
          </div>

      <div style={{ animationDelay: "320ms" }} className="anim-fade-up mt-8 space-y-6">
        <Section
          id="hitos-vencidos"
          title="Hitos vencidos"
          count={overdue}
          emptyText="No hay hitos vencidos. Los seguimientos van al corriente."
        >
          {overdueMilestones.map((m) => (
            <li key={m.id}>
              <Link
                to="/refugio/adopciones/seguimiento"
                className="block rounded-2xl bg-white p-5 transition hover:-translate-y-0.5 hover:bg-cards-2/25"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-extrabold">
                    Hito de {m.dias} días · {m.petName}
                  </p>
                  <span className="text-xs font-extrabold text-ink/60">Ver seguimiento →</span>
                </div>
                <p className="mt-1 text-sm text-ink/70">
                  {m.adopterName} no lo registró a tiempo. Debía hacerlo el{" "}
                  {dayFormat.format(new Date(`${m.dueDate}T12:00:00-07:00`))}.
                </p>
              </Link>
            </li>
          ))}
        </Section>

        <div className="grid gap-6 xl:grid-cols-2">
          <Section
            id="solicitudes-nuevas"
            title="Solicitudes nuevas"
            count={requests}
            emptyText="No hay solicitudes de adopción por revisar."
          >
            {newAdoptionRequests.map((r) => (
              <li key={r.solicitudId}>
                <Link
                  to={`/refugio/adopciones/${r.solicitudId}`}
                  className="block rounded-2xl bg-white p-5 transition hover:-translate-y-0.5 hover:bg-cards-2/25"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-extrabold">
                      {r.adopterName} quiere adoptar a {r.petName}
                    </p>
                    <span className="text-xs font-extrabold text-ink/60">Revisar →</span>
                  </div>
                  <p className="mt-1 text-sm text-ink/70">
                    Enviada el {dateTimeFormat.format(new Date(r.sentAt))}
                  </p>
                </Link>
              </li>
            ))}
          </Section>

          <Section
            id="donaciones-recibidas"
            title="Donaciones recibidas"
            count={donations}
            emptyText="Aún no hay donaciones nuevas."
          >
            {receivedDonations.map((d) => (
              <li key={d.id}>
                <Link
                  to="/refugio/donaciones"
                  className="block rounded-2xl bg-white p-5 transition hover:-translate-y-0.5 hover:bg-cards-2/25"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-extrabold">
                      {moneyFormat.format(d.monto)} de {d.donorName}
                    </p>
                    <span className="text-xs font-extrabold text-ink/60">Ver donaciones →</span>
                  </div>
                  <p className="mt-1 text-sm text-ink/70">
                    {DONATION_TYPE_LABEL[d.tipo]} · {dateTimeFormat.format(new Date(d.date))}
                  </p>
                </Link>
              </li>
            ))}
          </Section>
        </div>
      </div>
        </>
      )}
    </ShelterAdminLayout>
  );
}