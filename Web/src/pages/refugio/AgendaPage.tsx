import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ShelterAdminLayout from "@/components/panel/ShelterAdminLayout";
import InterviewTabs from "@/components/panel/InterviewTabs";
import ConfirmDialog from "@/components/panel/ConfirmDialog";
import ReasonDialog from "@/components/panel/ReasonDialog";
import RecordInterviewResultDialog, {
  type RecordInterviewResultValues,
} from "@/components/panel/RecordInterviewResultDialog";
import ScheduleInterviewDialog, {
  type ScheduleFormValues,
} from "@/components/panel/ScheduleInterviewDialog";
import { useAuthStore } from "@/store/useAuthStore";
import {
  ESTADO_ENTREVISTA_BADGE,
  ESTADO_ENTREVISTA_LABEL,
  sonoraLocalToIso,
  sonoraPartsFromIso,
  VALORACION_ENTREVISTA_LABEL,
} from "@/services/adoptions.service";
import {
  cancelInterview,
  fetchShelterBlockedAdopters,
  fetchShelterInterviews,
  recordInterviewResult,
  rescheduleInterview,
  unblockAdopter,
  type BlockedAdopterRow,
  type ShelterInterviewRow,
} from "@/services/interviews.service";
import {
  formatDay,
  formatMoment,
  formatTime,
  interviewReminders,
  interviewTitle,
  KIND_LABEL,
  relativeDay,
} from "@/lib/entrevistas";

const TABS = [
  { key: "proximas", label: "Próximas" },
  { key: "realizadas", label: "Realizadas" },
  { key: "canceladas", label: "Canceladas / Inasistencias" },
  { key: "bloqueados", label: "Adoptantes bloqueados" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const byMomentAsc = (a: ShelterInterviewRow, b: ShelterInterviewRow) =>
  new Date(a.fecha_hora).getTime() - new Date(b.fecha_hora).getTime();
const byMomentDesc = (a: ShelterInterviewRow, b: ShelterInterviewRow) =>
  new Date(b.fecha_hora).getTime() - new Date(a.fecha_hora).getTime();

const actionBase =
  "inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-extrabold transition hover:-translate-y-0.5 active:scale-[0.98]";
const actionPrimary = `${actionBase} bg-ink text-background hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0`;
const actionSecondary = `${actionBase} border-2 border-ink/80 hover:bg-cards-2/40`;

type Notice = { text: string; link?: { to: string; label: string } };

const fullDateFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Hermosillo",
});

function isActiveInterview(i: ShelterInterviewRow): boolean {
  return i.estado === "programada" || i.estado === "confirmada";
}

function isPastDue(i: ShelterInterviewRow, nowMs: number): boolean {
  return isActiveInterview(i) && new Date(i.fecha_hora).getTime() <= nowMs;
}

function InterviewItem({
  interview,
  now,
  onComplete,
  onReschedule,
  onCancel,
}: {
  interview: ShelterInterviewRow;
  now: Date;
  onComplete: (i: ShelterInterviewRow) => void;
  onReschedule: (i: ShelterInterviewRow) => void;
  onCancel: (i: ShelterInterviewRow) => void;
}) {
  const nowMs = now.getTime();
  const parts = sonoraPartsFromIso(interview.fecha_hora);
  const active = isActiveInterview(interview);
  const pastDue = isPastDue(interview, nowMs);
  const hoursSince = (nowMs - new Date(interview.fecha_hora).getTime()) / (60 * 60 * 1000);
  const overdue48h = pastDue && (Boolean(interview.alerta_sin_resultado_en) || hoursSince >= 48);

  const proposedParts = interview.fecha_propuesta_adoptante
    ? sonoraPartsFromIso(interview.fecha_propuesta_adoptante)
    : null;

  return (
    <li className="rounded-2xl bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-heading text-xl font-bold">
            {formatTime(parts.time)} · {interview.adopterName}
          </p>
          <p className="mt-1 text-sm font-semibold text-ink/75">
            {interviewTitle({ kind: interview.tipo, milestoneDays: interview.milestoneDays })} · {interview.petName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {interview.solicitud_cambio_fecha && active && (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900">
              Solicitó cambio de fecha
            </span>
          )}
          <span className="rounded-full bg-cards-2/60 px-3 py-1 text-xs font-extrabold">
            {KIND_LABEL[interview.tipo]}
          </span>
          <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${ESTADO_ENTREVISTA_BADGE[interview.estado]}`}>
            {ESTADO_ENTREVISTA_LABEL[interview.estado]}
          </span>
        </div>
      </div>

      {interview.solicitud_cambio_fecha && active && (
        <div className="mt-4 rounded-2xl border-2 border-amber-200 bg-amber-50 p-4 text-sm leading-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-extrabold text-amber-950">Petición de cambio de fecha del adoptante (RF-63)</p>
            <button
              type="button"
              onClick={() => onReschedule(interview)}
              className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-extrabold text-background transition hover:bg-ink/85"
            >
              Reprogramar ahora
            </button>
          </div>
          {proposedParts && (
            <p className="mt-1 font-semibold text-amber-950">
              Fecha propuesta:{" "}
              <span className="inline-block first-letter:uppercase">{formatDay(proposedParts.date)}</span>,{" "}
              {formatTime(proposedParts.time)}
            </p>
          )}
          {interview.comentario_cambio_fecha && (
            <p className="mt-1 text-amber-950/90">Motivo: “{interview.comentario_cambio_fecha}”</p>
          )}
        </div>
      )}

      <dl className="mt-4 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">Domicilio</dt>
          <dd className="mt-0.5 break-words font-semibold">{interview.direccion_domicilio}</dd>
        </div>
        {!active && (
          <div>
            <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">Fecha y hora</dt>
            <dd className="mt-0.5 font-semibold">
              <span className="inline-block first-letter:uppercase">{formatDay(parts.date)}</span>,{" "}
              {formatTime(parts.time)}
            </dd>
          </div>
        )}
        {interview.valoracion && (
          <div>
            <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">Valoración</dt>
            <dd className="mt-0.5 font-semibold">{VALORACION_ENTREVISTA_LABEL[interview.valoracion]}</dd>
          </div>
        )}
        {interview.notas_refugio && (
          <div className="sm:col-span-2">
            <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
              Notas del refugio
            </dt>
            <dd className="mt-0.5 leading-6 text-ink/85">{interview.notas_refugio}</dd>
          </div>
        )}
        {interview.observaciones && (
          <div className="sm:col-span-2">
            <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
              {interview.estado === "no_asistio" ? "Detalle de inasistencia" : "Observaciones"}
            </dt>
            <dd className="mt-0.5 leading-6 text-ink/85">{interview.observaciones}</dd>
          </div>
        )}
        {interview.motivo_reagendado && (
          <div className="sm:col-span-2">
            <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
              Motivo del último reagendado
            </dt>
            <dd className="mt-0.5 leading-6 text-ink/85">{interview.motivo_reagendado}</dd>
          </div>
        )}
        {interview.motivo_cancelacion && (
          <div className="sm:col-span-2">
            <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
              Motivo de la cancelación
            </dt>
            <dd className="mt-0.5 leading-6 text-ink/85">{interview.motivo_cancelacion}</dd>
          </div>
        )}
      </dl>

      {active && pastDue && (
        <div
          role="alert"
          className={`mt-4 rounded-2xl p-4 text-sm font-bold leading-6 ${
            overdue48h ? "border-2 border-rose-300 bg-rose-50 text-rose-950" : "bg-accent text-ink"
          }`}
        >
          {overdue48h
            ? "⚠ Han pasado más de 48 horas desde la entrevista sin resultado registrado (RF-65). Registra cómo te fue para continuar."
            : "! La hora de esta entrevista ya pasó. Ya puedes registrar el resultado (RF-65)."}
        </div>
      )}

      {active && !pastDue && (
        <div className="mt-4 rounded-2xl bg-cards-2/40 p-4 text-sm leading-6">
          <p className="font-extrabold">Avisos automáticos al adoptante</p>
          <ul className="mt-1.5 space-y-1">
            {interviewReminders(parts.date, parts.time).map((r) => {
              const sent = r.at.getTime() <= nowMs;
              return (
                <li key={r.key}>
                  {sent ? "✓ Enviado" : "Se enviará"} · {r.label.toLowerCase()} ({formatMoment(r.at)})
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        {active && (
          <>
            <button
              type="button"
              disabled={!pastDue}
              title={
                !pastDue
                  ? "Solo puedes registrar el resultado a partir de la hora de la cita (RF-65)."
                  : undefined
              }
              onClick={() => onComplete(interview)}
              className={actionPrimary}
            >
              Registrar resultado<span className="sr-only"> de {interview.adopterName}</span>
            </button>
            <button
              type="button"
              onClick={() => onReschedule(interview)}
              className={actionSecondary}
            >
              Reprogramar<span className="sr-only"> la entrevista de {interview.adopterName}</span>
            </button>
            <button
              type="button"
              onClick={() => onCancel(interview)}
              className={actionSecondary}
            >
              Cancelar<span className="sr-only"> la entrevista de {interview.adopterName}</span>
            </button>
          </>
        )}
        <Link to={`/refugio/adopciones/${interview.solicitud_id}`} className={actionSecondary}>
          Ver solicitud<span className="sr-only"> de {interview.adopterName}</span>
        </Link>
      </div>
    </li>
  );
}

export default function AgendaPage() {
  const queryClient = useQueryClient();
  const refugio = useAuthStore((state) => state.refugio);
  const refugioId = refugio?.id ?? "";
  const shelterName = refugio?.nombre ?? "Mi refugio";
  const now = new Date();
  const nowMs = now.getTime();

  const [tab, setTab] = useState<Tab>("proximas");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [completing, setCompleting] = useState<ShelterInterviewRow | null>(null);
  const [rescheduling, setRescheduling] = useState<ShelterInterviewRow | null>(null);
  const [cancelling, setCancelling] = useState<ShelterInterviewRow | null>(null);
  const [unblocking, setUnblocking] = useState<BlockedAdopterRow | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const interviewsQuery = useQuery({
    queryKey: ["refugio", "interviews", refugioId],
    queryFn: () => fetchShelterInterviews(refugioId),
    enabled: Boolean(refugioId),
  });

  const blockedQuery = useQuery({
    queryKey: ["refugio", "blocked-adopters", refugioId],
    queryFn: () => fetchShelterBlockedAdopters(refugioId),
    enabled: Boolean(refugioId),
  });

  const interviews = interviewsQuery.data ?? [];
  const blockedAdopters = blockedQuery.data ?? [];

  const scheduled = interviews.filter(isActiveInterview).sort(byMomentAsc);
  const done = interviews.filter((i) => i.estado === "realizada").sort(byMomentDesc);
  const cancelled = interviews
    .filter((i) => i.estado === "cancelada" || i.estado === "no_asistio")
    .sort(byMomentDesc);

  const counts: Record<Tab, number> = {
    proximas: scheduled.length,
    realizadas: done.length,
    canceladas: cancelled.length,
    bloqueados: blockedAdopters.length,
  };

  const overdue = scheduled.filter((i) => isPastDue(i, nowMs));
  const groups: { date: string; items: ShelterInterviewRow[] }[] = [];
  scheduled
    .filter((i) => !isPastDue(i, nowMs))
    .forEach((i) => {
      const { date } = sonoraPartsFromIso(i.fecha_hora);
      const group = groups.find((g) => g.date === date);
      if (group) group.items.push(i);
      else groups.push({ date, items: [i] });
    });

  function invalidateAfterInterviewChange(solicitudId: string) {
    void queryClient.invalidateQueries({ queryKey: ["refugio", "interviews", refugioId] });
    void queryClient.invalidateQueries({ queryKey: ["refugio", "scheduled-interviews", refugioId] });
    void queryClient.invalidateQueries({ queryKey: ["refugio", "interview-candidates", refugioId] });
    void queryClient.invalidateQueries({ queryKey: ["refugio", "blocked-adopters", refugioId] });
    void queryClient.invalidateQueries({ queryKey: ["refugio", "adoptions", refugioId] });
    void queryClient.invalidateQueries({ queryKey: ["refugio", "follow-ups", refugioId] });
    void queryClient.invalidateQueries({ queryKey: ["refugio", "adoption-detail", solicitudId] });
  }

  const recordResultMutation = useMutation({
    mutationFn: async ({
      target,
      values,
    }: {
      target: ShelterInterviewRow;
      values: RecordInterviewResultValues;
    }) => {
      setDialogError(null);
      await recordInterviewResult({
        entrevistaId: target.id,
        tipo: target.tipo,
        resultado: values.resultado,
        valoracion: values.valoracion,
        observaciones: values.observaciones,
      });
    },
    onSuccess: (_data, { target, values }) => {
      if (values.resultado === "no_asistio") {
        setNotice({
          text:
            target.tipo === "adopcion"
              ? `Registraste la inasistencia de ${target.adopterName}. Si es su 1ra inasistencia, la solicitud regresó a Pendiente; si acumuló 2, fue rechazada automáticamente y se generó un bloqueo de 30 días.`
              : `Registraste la inasistencia de ${target.adopterName} en el seguimiento de ${target.petName}.`,
          link: { to: `/refugio/adopciones/${target.solicitud_id}`, label: "Ver solicitud" },
        });
      } else if (target.tipo === "adopcion") {
        setNotice({
          text:
            values.valoracion === "favorable"
              ? `Registraste la entrevista con ${target.adopterName} (valoración favorable). Ya puedes aprobar o rechazar su solicitud.`
              : `Registraste la entrevista con ${target.adopterName} (valoración no favorable).`,
          link: { to: `/refugio/adopciones/${target.solicitud_id}`, label: "Ver solicitud" },
        });
      } else {
        setNotice({
          text: `Registraste la entrevista del hito de ${target.milestoneDays ?? ""} días de ${target.petName}.`,
          link: { to: `/refugio/adopciones/${target.solicitud_id}`, label: "Ver solicitud" },
        });
      }
      setCompleting(null);
      setDialogError(null);
      invalidateAfterInterviewChange(target.solicitud_id);
    },
    onError: (err: Error) => {
      setDialogError(err.message || "No se pudo registrar el resultado de la entrevista.");
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: async ({
      target,
      values,
    }: {
      target: ShelterInterviewRow;
      values: ScheduleFormValues;
    }) => {
      setDialogError(null);
      await rescheduleInterview({
        entrevistaId: target.id,
        fechaHoraIso: sonoraLocalToIso(values.date, values.time),
        motivoReagendado: values.motivoReagendado,
        notasRefugio: values.message,
      });
    },
    onSuccess: (_data, { target, values }) => {
      setNotice({
        text: `La entrevista con ${target.adopterName} se reprogramó para el ${formatDay(values.date)} a las ${formatTime(values.time)}. Se le avisó del cambio y se recalcularon sus recordatorios.`,
      });
      setRescheduling(null);
      setDialogError(null);
      invalidateAfterInterviewChange(target.solicitud_id);
    },
    onError: (err: Error) => {
      setDialogError(err.message || "No se pudo reprogramar la entrevista.");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async ({ target, reason }: { target: ShelterInterviewRow; reason: string }) => {
      setDialogError(null);
      await cancelInterview({
        entrevistaId: target.id,
        motivoCancelacion: reason,
      });
    },
    onSuccess: (_data, { target }) => {
      setNotice({
        text:
          target.tipo === "adopcion"
            ? `Cancelaste la entrevista con ${target.adopterName}. Se le notificó el motivo y la solicitud quedó disponible para agendar otra cita.`
            : `Cancelaste la entrevista de seguimiento con ${target.adopterName}. Se le notificó el motivo.`,
        link: { to: "/refugio/entrevistas", label: "Agendar entrevistas" },
      });
      setCancelling(null);
      setDialogError(null);
      invalidateAfterInterviewChange(target.solicitud_id);
    },
    onError: (err: Error) => {
      setDialogError(err.message || "No se pudo cancelar la entrevista.");
    },
  });

  const unblockMutation = useMutation({
    mutationFn: async (target: BlockedAdopterRow) => {
      setDialogError(null);
      await unblockAdopter(target.id);
    },
    onSuccess: (_data, target) => {
      setNotice({
        text: `Levantaste el bloqueo de ${target.adopterName}. Ya puede volver a enviar solicitudes de adopción a ${shelterName}.`,
      });
      setUnblocking(null);
      setDialogError(null);
      void queryClient.invalidateQueries({ queryKey: ["refugio", "blocked-adopters", refugioId] });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "interviews", refugioId] });
    },
    onError: (err: Error) => {
      setDialogError(err.message || "No se pudo levantar el bloqueo del adoptante.");
    },
  });

  const itemProps = {
    now,
    onComplete: (i: ShelterInterviewRow) => {
      setDialogError(null);
      setCompleting(i);
    },
    onReschedule: (i: ShelterInterviewRow) => {
      setDialogError(null);
      setRescheduling(i);
    },
    onCancel: (i: ShelterInterviewRow) => {
      setDialogError(null);
      setCancelling(i);
    },
  };

  const activeQuery = tab === "bloqueados" ? blockedQuery : interviewsQuery;
  const reschedulingParts = rescheduling ? sonoraPartsFromIso(rescheduling.fecha_hora) : null;

  return (
    <ShelterAdminLayout>
      <p className="anim-fade-up eyebrow text-ink/70">{shelterName}</p>
      <h1
        style={{ animationDelay: "80ms" }}
        className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
      >
        Mi agenda
      </h1>
      <p
        style={{ animationDelay: "160ms" }}
        className="anim-fade-up mt-3 max-w-xl text-base leading-7 text-ink/70"
      >
        Tus entrevistas con adoptantes, por día. Después de cada una registra el resultado para seguir con
        la solicitud.
      </p>

      <InterviewTabs />

      {notice && (
        <div
          role="status"
          className="anim-fade-up mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-accent p-4 text-sm font-bold leading-6"
        >
          <p>{notice.text}</p>
          {notice.link && (
            <Link to={notice.link.to} className="underline underline-offset-4 hover:text-ink/70">
              {notice.link.label}
            </Link>
          )}
        </div>
      )}

      <div role="group" aria-label="Filtrar entrevistas" className="mt-6 flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={tab === item.key}
            onClick={() => setTab(item.key)}
            className={`rounded-full px-4 py-2 text-sm font-extrabold transition-colors ${
              tab === item.key ? "bg-ink text-background" : "bg-white/60 hover:bg-white"
            }`}
          >
            {item.label} <span className="opacity-70">({counts[item.key]})</span>
          </button>
        ))}
      </div>

      {activeQuery.isLoading ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">
            {tab === "bloqueados" ? "Cargando adoptantes bloqueados..." : "Cargando agenda de entrevistas..."}
          </p>
        </div>
      ) : activeQuery.isError ? (
        <div role="alert" className="mt-8 rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft backdrop-blur">
          <p className="font-bold text-ink">
            ⚠{" "}
            {activeQuery.error instanceof Error
              ? activeQuery.error.message
              : "No se pudo cargar la información."}
          </p>
          <button
            type="button"
            onClick={() => void activeQuery.refetch()}
            className="mt-4 rounded-full border-2 border-ink/80 px-5 py-2.5 text-sm font-extrabold transition hover:bg-white"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <>
          {tab === "proximas" && (
            <div className="mt-6 space-y-6">
              {scheduled.length === 0 && (
                <section className="anim-fade-up rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
                  <h2 className="font-heading text-2xl font-bold">No tienes entrevistas próximas</h2>
                  <p className="mx-auto mt-2 max-w-md leading-7 text-ink/70">
                    Agenda una desde una solicitud pendiente o desde el seguimiento de una adopción.
                  </p>
                  <Link to="/refugio/entrevistas" className={`${actionPrimary} mt-6`}>
                    Agendar una entrevista
                  </Link>
                </section>
              )}

              {overdue.length > 0 && (
                <section
                  aria-labelledby="overdue-interviews-title"
                  className="anim-fade-up rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
                >
                  <h2 id="overdue-interviews-title" className="font-heading text-2xl font-bold">
                    Falta registrar el resultado
                  </h2>
                  <ul className="mt-4 space-y-3">
                    {overdue.map((i) => (
                      <InterviewItem key={i.id} interview={i} {...itemProps} />
                    ))}
                  </ul>
                </section>
              )}

              {groups.map((group) => {
                const relative = relativeDay(group.date);
                const headingId = `day-${group.date}`;
                return (
                  <section
                    key={group.date}
                    aria-labelledby={headingId}
                    className="anim-fade-up rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
                  >
                    <h2 id={headingId} className="font-heading text-2xl font-bold">
                      {relative && <span className="mr-2 rounded-full bg-accent px-3 py-1 text-base">{relative}</span>}
                      <span className="inline-block first-letter:uppercase">{formatDay(group.date)}</span>
                    </h2>
                    <ul className="mt-4 space-y-3">
                      {group.items.map((i) => (
                        <InterviewItem key={i.id} interview={i} {...itemProps} />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}

          {(tab === "realizadas" || tab === "canceladas") && (
            <section
              aria-label={
                tab === "realizadas" ? "Entrevistas realizadas" : "Entrevistas canceladas o con inasistencia"
              }
              className="anim-fade-up mt-6 rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
            >
              {(tab === "realizadas" ? done : cancelled).length === 0 ? (
                <p className="rounded-2xl bg-white px-5 py-8 text-center font-semibold text-ink/70">
                  {tab === "realizadas"
                    ? "Aún no hay entrevistas realizadas."
                    : "No hay entrevistas canceladas ni inasistencias registradas."}
                </p>
              ) : (
                <ul className="space-y-3">
                  {(tab === "realizadas" ? done : cancelled).map((i) => (
                    <InterviewItem key={i.id} interview={i} {...itemProps} />
                  ))}
                </ul>
              )}
            </section>
          )}

          {tab === "bloqueados" && (
            <section
              aria-labelledby="blocked-adopters-title"
              className="anim-fade-up mt-6 rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="blocked-adopters-title" className="font-heading text-2xl font-bold">
                    Adoptantes bloqueados
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-ink/70">
                    Cuando un adoptante acumula 2 inasistencias en la misma solicitud, queda bloqueado 30 días en
                    tu refugio (RF-67, RN-22). Puedes condonar el bloqueo anticipadamente (RF-68).
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-sm font-extrabold ${
                    blockedAdopters.length > 0 ? "bg-rose-100 text-rose-900" : "bg-white"
                  }`}
                >
                  {blockedAdopters.length}
                </span>
              </div>

              {blockedAdopters.length === 0 ? (
                <p className="mt-5 rounded-2xl bg-white px-5 py-8 text-center font-semibold text-ink/70">
                  No hay adoptantes bloqueados en este momento.
                </p>
              ) : (
                <ul className="mt-5 space-y-3">
                  {blockedAdopters.map((b) => (
                    <li
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-heading text-lg font-bold">{b.adopterName}</p>
                          <span className="rounded-full bg-rose-100 px-3 py-0.5 text-xs font-extrabold text-rose-900">
                            Bloqueado hasta el {fullDateFormat.format(new Date(b.bloqueado_hasta))}
                          </span>
                        </div>
                        {b.petName && (
                          <p className="mt-1 text-sm font-semibold text-ink/75">
                            Solicitud por {b.petName}
                          </p>
                        )}
                        <p className="mt-1 text-sm text-ink/70">
                          Motivo: {b.motivo} · Generado el {fullDateFormat.format(new Date(b.creado_en))}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-3">
                        {b.solicitud_id && (
                          <Link to={`/refugio/adopciones/${b.solicitud_id}`} className={actionSecondary}>
                            Ver solicitud<span className="sr-only"> de {b.adopterName}</span>
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setDialogError(null);
                            setUnblocking(b);
                          }}
                          className={actionPrimary}
                        >
                          Levantar bloqueo<span className="sr-only"> a {b.adopterName}</span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}

      {completing && (
        <RecordInterviewResultDialog
          open
          adopter={completing.adopterName}
          pet={completing.petName}
          tipo={completing.tipo}
          milestoneDays={completing.milestoneDays}
          fechaHoraIso={completing.fecha_hora}
          isSubmitting={recordResultMutation.isPending}
          error={dialogError}
          onSubmit={(values) => recordResultMutation.mutate({ target: completing, values })}
          onCancel={() => {
            if (!recordResultMutation.isPending) {
              setDialogError(null);
              setCompleting(null);
            }
          }}
        />
      )}

      <ReasonDialog
        open={cancelling !== null}
        title="Cancelar la entrevista"
        description={
          cancelling
            ? `Se cancelarán los recordatorios y ${cancelling.adopterName} recibirá este motivo en su teléfono.`
            : ""
        }
        label="Motivo de la cancelación"
        hint="El adoptante lo verá en la app (RN-17, RN-20)."
        submitLabel="Cancelar entrevista"
        requiredMessage="Escribe el motivo de la cancelación."
        audience="el adoptante"
        isSubmitting={cancelMutation.isPending}
        error={dialogError}
        onSubmit={(reason) => {
          if (cancelling) cancelMutation.mutate({ target: cancelling, reason });
        }}
        onCancel={() => {
          if (!cancelMutation.isPending) {
            setDialogError(null);
            setCancelling(null);
          }
        }}
      />

      {rescheduling && reschedulingParts && (
        <ScheduleInterviewDialog
          key={rescheduling.id}
          open
          mode="reprogramar"
          adopter={rescheduling.adopterName}
          pet={rescheduling.petName}
          kind={rescheduling.tipo}
          milestoneDays={rescheduling.milestoneDays}
          currentInterviewId={rescheduling.id}
          currentFechaHoraIso={rescheduling.fecha_hora}
          changeRequest={{
            requested: rescheduling.solicitud_cambio_fecha,
            proposedDateIso: rescheduling.fecha_propuesta_adoptante,
            comment: rescheduling.comentario_cambio_fecha,
          }}
          initial={{
            date: reschedulingParts.date,
            time: reschedulingParts.time,
            address: rescheduling.direccion_domicilio,
            message: rescheduling.notas_refugio ?? "",
          }}
          others={scheduled}
          isSubmitting={rescheduleMutation.isPending}
          error={dialogError}
          onSubmit={(values) => rescheduleMutation.mutate({ target: rescheduling, values })}
          onCancel={() => {
            if (!rescheduleMutation.isPending) {
              setDialogError(null);
              setRescheduling(null);
            }
          }}
        />
      )}

      <ConfirmDialog
        open={unblocking !== null}
        title={unblocking ? `Levantar bloqueo a ${unblocking.adopterName}` : "Levantar bloqueo"}
        confirmLabel="Sí, levantar bloqueo"
        isSubmitting={unblockMutation.isPending}
        error={dialogError}
        onConfirm={() => {
          if (unblocking) unblockMutation.mutate(unblocking);
        }}
        onCancel={() => {
          if (!unblockMutation.isPending) {
            setDialogError(null);
            setUnblocking(null);
          }
        }}
      >
        {unblocking && (
          <>
            <p>
              Este adoptante tiene un bloqueo vigente hasta el{" "}
              <strong>{fullDateFormat.format(new Date(unblocking.bloqueado_hasta))}</strong> por:{" "}
              <strong>{unblocking.motivo}</strong>.
            </p>
            <p>
              Si levantas el bloqueo anticipadamente, podrá volver a enviar solicitudes de adopción a{" "}
              {shelterName} y esta acción quedará registrada en la bitácora (RF-68).
            </p>
          </>
        )}
      </ConfirmDialog>
    </ShelterAdminLayout>
  );
}