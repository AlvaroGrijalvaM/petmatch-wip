import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ShelterAdminLayout from "@/components/panel/ShelterAdminLayout";
import InterviewTabs from "@/components/panel/InterviewTabs";
import ScheduleInterviewDialog, { type ScheduleFormValues } from "@/components/panel/ScheduleInterviewDialog";
import { useAuthStore } from "@/store/useAuthStore";
import {
  ESTADO_HITO_LABEL,
  fetchShelterScheduledInterviews,
  sonoraLocalToIso,
  VALORACION_ENTREVISTA_LABEL,
} from "@/services/adoptions.service";
import {
  fetchCandidatesToSchedule,
  scheduleInterview,
} from "@/services/interviews.service";
import { formatDay, formatTime } from "@/lib/entrevistas";
import type { TipoEntrevista } from "@/types/database";

const dayFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Hermosillo",
});
const fmtDay = (isoOrDate: string) => {
  const datePart = isoOrDate.slice(0, 10);
  return dayFormat.format(new Date(`${datePart}T12:00:00-07:00`));
};

type Tipo = "antes" | "despues";

type Candidate = {
  key: string;
  solicitudId: string;
  adoptanteId: string;
  hitoId?: string;
  adopter: string;
  pet: string;
  tipo: TipoEntrevista;
  milestoneDays?: number;
  defaultAddress: string;
};

const actionBase =
  "inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-extrabold transition hover:-translate-y-0.5 active:scale-[0.98]";
const actionPrimary = `${actionBase} bg-ink text-background hover:bg-ink/85`;
const actionSecondary = `${actionBase} border-2 border-ink/80 hover:bg-cards-2/40`;

export default function ScheduleInterviewsPage() {
  const queryClient = useQueryClient();
  const refugio = useAuthStore((state) => state.refugio);
  const refugioId = refugio?.id ?? "";
  const shelterName = refugio?.nombre ?? "Mi refugio";
  const userId = useAuthStore((state) => state.user?.id ?? "");

  const [params, setParams] = useSearchParams();
  const tipo: Tipo = params.get("tipo") === "despues" ? "despues" : "antes";
  const [scheduling, setScheduling] = useState<Candidate | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const {
    data: candidates,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["refugio", "interview-candidates", refugioId],
    queryFn: () => fetchCandidatesToSchedule(refugioId),
    enabled: Boolean(refugioId),
  });

  const { data: scheduledInterviews = [] } = useQuery({
    queryKey: ["refugio", "scheduled-interviews", refugioId],
    queryFn: () => fetchShelterScheduledInterviews(refugioId),
    enabled: Boolean(refugioId),
  });

  const scheduleMutation = useMutation({
    mutationFn: async ({ target, values }: { target: Candidate; values: ScheduleFormValues }) => {
      setScheduleError(null);
      await scheduleInterview({
        tipo: target.tipo,
        solicitudId: target.solicitudId,
        hitoId: target.hitoId ?? null,
        refugioId,
        adoptanteId: target.adoptanteId,
        direccionDomicilio: values.address,
        fechaHoraIso: sonoraLocalToIso(values.date, values.time),
        notasRefugio: values.message,
        agendadaPor: userId,
      });
    },
    onSuccess: (_data, { target, values }) => {
      setNotice(
        `Entrevista agendada con ${target.adopter} el ${formatDay(values.date)} a las ${formatTime(values.time)}. ` +
          "Se le envió la notificación y quedaron programados sus recordatorios.",
      );
      setScheduling(null);
      setScheduleError(null);
      void queryClient.invalidateQueries({ queryKey: ["refugio", "interview-candidates", refugioId] });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "interviews", refugioId] });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "scheduled-interviews", refugioId] });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "adoptions", refugioId] });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "follow-ups", refugioId] });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "adoption-detail", target.solicitudId] });
    },
    onError: (err: Error) => {
      setScheduleError(err.message || "No se pudo agendar la entrevista.");
    },
  });

  const toSchedule = candidates?.toSchedule ?? [];
  const toDecide = candidates?.toDecide ?? [];
  const waitingCount = candidates?.waitingCount ?? 0;
  const postAdoptionGroups = candidates?.postAdoptionGroups ?? [];
  const postCount = postAdoptionGroups.reduce((sum, g) => sum + g.hitos.length, 0);
  const requestedHitoId = params.get("hito");

  useEffect(() => {
    if (!requestedHitoId || postAdoptionGroups.length === 0) return;

    for (const group of postAdoptionGroups) {
      const milestone = group.hitos.find((m) => m.hitoId === requestedHitoId);
      if (milestone) {
        setScheduleError(null);
        setScheduling({
          key: milestone.hitoId,
          solicitudId: group.solicitudId,
          adoptanteId: group.adoptanteId,
          hitoId: milestone.hitoId,
          adopter: group.adopterName,
          pet: group.petName,
          tipo: "hito",
          milestoneDays: milestone.dias,
          defaultAddress: group.defaultAddress,
        });
        break;
      }
    }

    const next = new URLSearchParams(params);
    next.delete("hito");
    setParams(next, { replace: true });
  }, [requestedHitoId, postAdoptionGroups, params, setParams]);

  function chooseTipo(next: Tipo) {
    setParams(next === "antes" ? {} : { tipo: next }, { replace: true });
  }

  const TIPOS: { key: Tipo; label: string; count: number }[] = [
    { key: "antes", label: "Antes de adoptar", count: toSchedule.length },
    { key: "despues", label: "Después de adoptar", count: postCount },
  ];

  return (
    <ShelterAdminLayout>
      <p className="anim-fade-up eyebrow text-ink/70">{shelterName}</p>
      <h1
        style={{ animationDelay: "80ms" }}
        className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
      >
        Agendar entrevistas
      </h1>
      <p
        style={{ animationDelay: "160ms" }}
        className="anim-fade-up mt-3 max-w-xl text-base leading-7 text-ink/70"
      >
        Antes de adoptar, visitas al adoptante en su domicilio para conocerlo y decidir si aceptas su
        solicitud. Después de adoptar, una entrevista por cada hito de seguimiento.
      </p>

      <InterviewTabs />

      {notice && (
        <div
          role="status"
          className="anim-fade-up mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-accent p-4 text-sm font-bold leading-6"
        >
          <p>{notice}</p>
          <Link to="/refugio/entrevistas/agenda" className="underline underline-offset-4 hover:text-ink/70">
            Ver mi agenda
          </Link>
        </div>
      )}

      <div role="group" aria-label="Tipo de entrevista" className="mt-6 flex flex-wrap gap-2">
        {TIPOS.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={tipo === item.key}
            onClick={() => chooseTipo(item.key)}
            className={`rounded-full px-4 py-2 text-sm font-extrabold transition-colors ${
              tipo === item.key ? "bg-ink text-background" : "bg-white/60 hover:bg-white"
            }`}
          >
            {item.label} <span className="opacity-70">({item.count})</span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Cargando entrevistas por agendar...</p>
        </div>
      ) : isError ? (
        <div role="alert" className="mt-8 rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft backdrop-blur">
          <p className="font-bold text-ink">
            ⚠ {error instanceof Error ? error.message : "No se pudieron cargar las entrevistas por agendar."}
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
          {tipo === "antes" && (
            <div className="mt-6 space-y-6">
              <section
                aria-labelledby="to-schedule-title"
                className="anim-fade-up rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 id="to-schedule-title" className="font-heading text-2xl font-bold">
                    Solicitudes por agendar
                  </h2>
                  <span className={`rounded-full px-3 py-1 text-sm font-extrabold ${toSchedule.length > 0 ? "bg-accent" : "bg-white"}`}>
                    {toSchedule.length}
                  </span>
                </div>
                {toSchedule.length === 0 ? (
                  <p className="mt-4 rounded-2xl bg-white px-5 py-6 text-center font-semibold text-ink/70">
                    No hay solicitudes sin entrevista. Todo está agendado.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {toSchedule.map((r) => (
                      <li key={r.solicitudId} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-heading text-lg font-bold">{r.adopterName}</p>
                            {r.noShowCount > 0 && (
                              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-extrabold text-rose-900">
                                {r.noShowCount} inasistencia previa
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm font-semibold text-ink/75">Quiere adoptar a {r.petName}</p>
                          <p className="mt-0.5 text-sm text-ink/60">Solicitud del {fmtDay(r.sentAt)}</p>
                          {r.defaultAddress && (
                            <p className="mt-1 text-xs text-ink/65">Domicilio: {r.defaultAddress}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-3">
                          <Link to={`/refugio/adopciones/${r.solicitudId}`} className={actionSecondary}>
                            Ver solicitud<span className="sr-only"> de {r.adopterName}</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setScheduleError(null);
                              setScheduling({
                                key: r.solicitudId,
                                solicitudId: r.solicitudId,
                                adoptanteId: r.adoptanteId,
                                adopter: r.adopterName,
                                pet: r.petName,
                                tipo: "adopcion",
                                defaultAddress: r.defaultAddress,
                              });
                            }}
                            className={actionPrimary}
                          >
                            Agendar<span className="sr-only"> entrevista con {r.adopterName}</span>
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {toDecide.length > 0 && (
                <section
                  aria-labelledby="to-decide-title"
                  className="anim-fade-up rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 id="to-decide-title" className="font-heading text-2xl font-bold">
                      Entrevista hecha, falta decidir
                    </h2>
                    <span className="rounded-full bg-accent px-3 py-1 text-sm font-extrabold">{toDecide.length}</span>
                  </div>
                  <ul className="mt-4 space-y-3">
                    {toDecide.map((item) => (
                      <li key={item.solicitudId} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-heading text-lg font-bold">{item.adopterName}</p>
                            {item.valoracion && (
                              <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-extrabold">
                                Valoración: {VALORACION_ENTREVISTA_LABEL[item.valoracion]}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm font-semibold text-ink/75">Quiere adoptar a {item.petName}</p>
                          <p className="mt-0.5 text-sm text-ink/60">Entrevista del {fmtDay(item.interviewDateIso)}</p>
                        </div>
                        <Link to={`/refugio/adopciones/${item.solicitudId}`} className={actionPrimary}>
                          Decidir<span className="sr-only"> la solicitud de {item.adopterName}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {waitingCount > 0 && (
                <p className="rounded-2xl bg-white/60 px-5 py-4 text-sm font-semibold text-ink/75">
                  {waitingCount === 1
                    ? "1 solicitud ya tiene su entrevista agendada."
                    : `${waitingCount} solicitudes ya tienen su entrevista agendada.`}{" "}
                  <Link to="/refugio/entrevistas/agenda" className="font-extrabold underline underline-offset-4">
                    Ver mi agenda
                  </Link>
                </p>
              )}
            </div>
          )}

          {tipo === "despues" && (
            <div className="mt-6 space-y-6">
              {postCount === 0 ? (
                <section className="anim-fade-up rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
                  <h2 className="font-heading text-2xl font-bold">No hay hitos por agendar</h2>
                  <p className="mx-auto mt-2 max-w-md leading-7 text-ink/70">
                    Cuando registres la entrega de una mascota, sus cinco hitos aparecerán aquí para agendar la
                    entrevista de cada uno.
                  </p>
                </section>
              ) : (
                postAdoptionGroups.map((group) => (
                  <section
                    key={group.adopcionId}
                    aria-label={`Hitos de ${group.petName}`}
                    className="anim-fade-up rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
                  >
                    <h2 className="font-heading text-2xl font-bold">{group.petName}</h2>
                    <p className="mt-1 text-sm text-ink/70">
                      Adoptado por {group.adopterName} · Entregado el {fmtDay(group.deliveryDate)}
                    </p>
                    <ul className="mt-4 space-y-3">
                      {group.hitos.map((m) => (
                        <li key={m.hitoId} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5">
                          <div>
                            <p className="font-extrabold">Hito de {m.dias} días</p>
                            <p className="mt-0.5 text-sm text-ink/65">
                              {fmtDay(m.fechaProgramada)} · {ESTADO_HITO_LABEL[m.estado]}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setScheduleError(null);
                              setScheduling({
                                key: m.hitoId,
                                solicitudId: group.solicitudId,
                                adoptanteId: group.adoptanteId,
                                hitoId: m.hitoId,
                                adopter: group.adopterName,
                                pet: group.petName,
                                tipo: "hito",
                                milestoneDays: m.dias,
                                defaultAddress: group.defaultAddress,
                              });
                            }}
                            className={actionPrimary}
                          >
                            Agendar<span className="sr-only"> entrevista del hito de {m.dias} días de {group.petName}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))
              )}
            </div>
          )}
        </>
      )}

      {scheduling && (
        <ScheduleInterviewDialog
          key={scheduling.key}
          open
          mode="agendar"
          adopter={scheduling.adopter}
          pet={scheduling.pet}
          kind={scheduling.tipo}
          milestoneDays={scheduling.milestoneDays}
          initial={{ address: scheduling.defaultAddress }}
          others={scheduledInterviews}
          isSubmitting={scheduleMutation.isPending}
          error={scheduleError}
          onSubmit={(values) => scheduleMutation.mutate({ target: scheduling, values })}
          onCancel={() => {
            if (!scheduleMutation.isPending) {
              setScheduleError(null);
              setScheduling(null);
            }
          }}
        />
      )}
    </ShelterAdminLayout>
  );
}