import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import ShelterAdminLayout from "@/components/panel/ShelterAdminLayout";
import AdoptionTabs from "@/components/panel/AdoptionTabs";
import { useAuthStore } from "@/store/useAuthStore";
import {
  ESTADO_ENTREVISTA_LABEL,
  ESTADO_HITO_LABEL,
  fetchShelterFollowUps,
  NIVEL_HITO_LABEL,
  type FollowUpMilestone,
} from "@/services/adoptions.service";
import type { EstadoHito } from "@/types/database";

const dayFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Hermosillo",
});
const fmtDate = (date: string) => dayFormat.format(new Date(`${date}T12:00:00-07:00`));
const fmtTimestamp = (iso: string) => dayFormat.format(new Date(iso));

const STATE_LABEL: Record<EstadoHito, string> = {
  pendiente: ESTADO_HITO_LABEL.pendiente,
  disponible: ESTADO_HITO_LABEL.disponible,
  completado: `✓ ${ESTADO_HITO_LABEL.completado}`,
  completado_con_retraso: `✓ ${ESTADO_HITO_LABEL.completado_con_retraso}`,
  vencido: `! ${ESTADO_HITO_LABEL.vencido}`,
};

const STATE_BADGE: Record<EstadoHito, string> = {
  pendiente: "bg-white",
  disponible: "bg-white border-2 border-ink",
  completado: "bg-accent",
  completado_con_retraso: "bg-accent",
  vencido: "bg-ink text-background",
};

function isCompletedMilestone(m: FollowUpMilestone): boolean {
  return m.estado === "completado" || m.estado === "completado_con_retraso";
}

function MilestonePhoto({ src, alt }: { src: string | null; alt: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const broken = !src || failedSrc === src;

  if (broken) {
    return (
      <div className="flex aspect-4/3 w-full items-center justify-center rounded-2xl bg-cards-2/40 p-4 text-center text-xs font-semibold text-ink/70">
        Foto registrada, pero no disponible para vista previa.
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailedSrc(src)}
      className="aspect-4/3 w-full rounded-2xl object-cover"
    />
  );
}

export default function FollowUpPage() {
  const refugio = useAuthStore((state) => state.refugio);
  const refugioId = refugio?.id ?? "";
  const shelterName = refugio?.nombre ?? "Mi refugio";

  const {
    data: adoptions = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["refugio", "follow-ups", refugioId],
    queryFn: () => fetchShelterFollowUps(refugioId),
    enabled: Boolean(refugioId),
  });

  const overdue = adoptions.flatMap((adoption) =>
    adoption.hitos
      .filter((m) => m.estado === "vencido")
      .map((milestone) => ({ adoption, milestone }))
  );

  return (
    <ShelterAdminLayout>
      <p className="anim-fade-up eyebrow text-ink/70">{shelterName}</p>
      <h1
        style={{ animationDelay: "80ms" }}
        className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
      >
        Adopciones
      </h1>
      <p
        style={{ animationDelay: "160ms" }}
        className="anim-fade-up mt-3 max-w-xl text-base leading-7 text-ink/70"
      >
        Seguimiento de las mascotas que ya fueron entregadas: los cinco hitos de cada adopción y lo que
        registró el adoptante.
      </p>

      <AdoptionTabs />

      {isLoading ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Cargando seguimiento post-adopción...</p>
        </div>
      ) : isError ? (
        <div role="alert" className="mt-8 rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft backdrop-blur">
          <p className="font-bold text-ink">
            ⚠ {error instanceof Error ? error.message : "No se pudo cargar el seguimiento post-adopción."}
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
          <section
            id="hitos-vencidos"
            aria-labelledby="overdue-title"
            className="anim-fade-up mt-8 rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="overdue-title" className="font-heading text-2xl font-bold">
                Hitos vencidos
              </h2>
              <span
                className={`rounded-full px-3 py-1 text-sm font-extrabold ${
                  overdue.length > 0 ? "bg-ink text-background" : "bg-white"
                }`}
              >
                {overdue.length}
              </span>
            </div>
            {overdue.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-white px-5 py-6 text-center font-semibold text-ink/70">
                No hay hitos vencidos. Los seguimientos van al corriente.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {overdue.map(({ adoption, milestone }) => (
                  <li
                    key={milestone.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5"
                  >
                    <div>
                      <p className="font-extrabold">
                        Hito de {milestone.dias} días · {adoption.petName}
                      </p>
                      <p className="mt-1 text-sm text-ink/70">
                        {adoption.adopterName} no lo registró. Debía hacerlo el {fmtDate(milestone.fecha_programada)}.
                      </p>
                    </div>
                    <Link
                      to={`/refugio/adopciones/${adoption.solicitudId}`}
                      className="rounded-full border-2 border-ink/80 px-4 py-2 text-sm font-extrabold transition hover:bg-cards-2/40"
                    >
                      Ver adopción<span className="sr-only"> de {adoption.petName}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {adoptions.length === 0 ? (
            <section className="anim-fade-up mt-8 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
              <h2 className="font-heading text-2xl font-bold">Aún no hay adopciones entregadas</h2>
              <p className="mx-auto mt-2 max-w-md leading-7 text-ink/70">
                Cuando registres la entrega de una mascota, aquí aparecerán sus cinco hitos de seguimiento.
              </p>
            </section>
          ) : (
            <ul aria-label="Adopciones entregadas" className="mt-8 space-y-6">
              {adoptions.map((adoption) => {
                const done = adoption.hitos.filter(isCompletedMilestone).length;
                return (
                  <li
                    key={adoption.adopcionId}
                    className="anim-fade-up rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-heading text-2xl font-bold">
                          <Link
                            to={`/refugio/adopciones/${adoption.solicitudId}`}
                            className="underline-offset-4 hover:underline"
                          >
                            {adoption.petName}
                          </Link>
                        </h2>
                        <p className="mt-1 text-sm text-ink/70">
                          Adoptado por {adoption.adopterName} · Entregado el {fmtDate(adoption.fechaEntrega)}
                        </p>
                      </div>
                      <span className="rounded-full bg-accent px-4 py-1.5 text-sm font-extrabold">
                        {done} de {adoption.hitos.length} registrados
                      </span>
                    </div>

                    <ol className="mt-5 space-y-3">
                      {adoption.hitos.map((m) => {
                        const completed = isCompletedMilestone(m);
                        const interview = m.interview;
                        return (
                          <li key={m.id} className="rounded-2xl bg-white p-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <p className="font-extrabold">Hito de {m.dias} días</p>
                                <p className="text-sm text-ink/65">{fmtDate(m.fecha_programada)}</p>
                              </div>
                              <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${STATE_BADGE[m.estado]}`}>
                                {STATE_LABEL[m.estado]}
                              </span>
                            </div>

                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-ink/70">
                              <span>
                                Entrevista de seguimiento:{" "}
                                <strong className="font-semibold text-ink">
                                  {interview ? ESTADO_ENTREVISTA_LABEL[interview.estado] : "Sin programar"}
                                </strong>
                              </span>
                              <Link
                                to={
                                  interview
                                    ? "/refugio/entrevistas/agenda"
                                    : `/refugio/entrevistas?tipo=despues&hito=${m.id}`
                                }
                                className="font-extrabold underline-offset-4 hover:underline"
                              >
                                {interview ? "Ver en agenda" : "Programar entrevista"}
                              </Link>
                            </div>

                            {completed && (
                              <details className="group mt-3 border-t border-ink/10 pt-3">
                                <summary className="cursor-pointer text-sm font-extrabold underline-offset-4 hover:underline">
                                  Ver lo que registró el adoptante
                                  <span className="sr-only">
                                    {" "}
                                    del hito de {m.dias} días de {adoption.petName}
                                  </span>
                                </summary>
                                <div className="mt-4 grid gap-5 sm:grid-cols-[minmax(0,12rem)_1fr]">
                                  <MilestonePhoto
                                    src={m.photoSignedUrl}
                                    alt={`Foto de ${adoption.petName} en el hito de ${m.dias} días`}
                                  />
                                  <dl className="space-y-3 text-sm">
                                    <div>
                                      <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                                        Registrado el
                                      </dt>
                                      <dd className="mt-0.5 font-semibold">
                                        {m.completado_en ? fmtTimestamp(m.completado_en) : "—"}
                                      </dd>
                                    </div>
                                    <div>
                                      <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                                        Estado de salud
                                      </dt>
                                      <dd className="mt-0.5 leading-6">
                                        {m.estado_salud ? NIVEL_HITO_LABEL[m.estado_salud] : "—"}
                                      </dd>
                                    </div>
                                    <div>
                                      <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                                        Adaptación
                                      </dt>
                                      <dd className="mt-0.5 leading-6">
                                        {m.adaptacion ? NIVEL_HITO_LABEL[m.adaptacion] : "—"}
                                      </dd>
                                    </div>
                                    <div>
                                      <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                                        Comentarios
                                      </dt>
                                      <dd className="mt-0.5 leading-6">{m.comentarios || "—"}</dd>
                                    </div>
                                  </dl>
                                </div>
                              </details>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </ShelterAdminLayout>
  );
}