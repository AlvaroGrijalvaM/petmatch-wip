import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import ReasonDialog from "@/components/panel/ReasonDialog";
import RecordInterviewResultDialog, {
  type RecordInterviewResultValues,
} from "@/components/panel/RecordInterviewResultDialog";
import ScheduleInterviewDialog, {
  type ScheduleFormValues,
  type ScheduledSlotRef,
} from "@/components/panel/ScheduleInterviewDialog";
import { useAuthStore } from "@/store/useAuthStore";
import {
  ESTADO_ENTREVISTA_BADGE,
  ESTADO_ENTREVISTA_LABEL,
  sonoraLocalToIso,
  sonoraPartsFromIso,
  VALORACION_ENTREVISTA_LABEL,
  type AdoptionDetailData,
  type AdoptionInterviewRow,
} from "@/services/adoptions.service";
import {
  cancelInterview,
  recordInterviewResult,
  rescheduleInterview,
  scheduleInterview,
} from "@/services/interviews.service";
import { formatDay, formatTime } from "@/lib/entrevistas";

const primary =
  "flex w-full items-center justify-center rounded-full bg-ink px-6 py-4 font-extrabold text-background transition hover:-translate-y-0.5 hover:bg-ink/85 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0";
const secondary =
  "flex w-full items-center justify-center rounded-full border-2 border-ink/80 px-6 py-3.5 font-extrabold transition hover:bg-cards-2/40 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";

/* Paso previo a la decisión: la entrevista a domicilio con el adoptante. */
export default function AdoptionInterviewCard({
  detail,
  scheduledInterviews,
}: {
  detail: AdoptionDetailData;
  scheduledInterviews: ScheduledSlotRef[];
}) {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id ?? "");
  const [scheduling, setScheduling] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const preInterviews = detail.interviews.filter((i) => i.tipo === "adopcion");
  const noShowCount = preInterviews.filter((i) => i.estado === "no_asistio").length;
  const activeInterview = preInterviews.find(
    (i) => i.estado === "programada" || i.estado === "confirmada"
  );
  const completedInterview = [...preInterviews]
    .reverse()
    .find((i) => i.estado === "realizada");
  const interview = activeInterview ?? completedInterview;

  const adopter = detail.adopter.nombre;
  const pet = detail.pet.nombre;

  const profile = detail.adopterProfile;
  const defaultAddress = profile
    ? `${profile.calle_numero}, Col. ${profile.colonia}, ${profile.ciudad}, C.P. ${profile.codigo_postal}`
    : "";

  function invalidateRelatedQueries(includeBlocked = false) {
    void queryClient.invalidateQueries({ queryKey: ["refugio", "adoption-detail", detail.id] });
    void queryClient.invalidateQueries({ queryKey: ["refugio", "adoptions", detail.refugio_id] });
    void queryClient.invalidateQueries({ queryKey: ["refugio", "scheduled-interviews", detail.refugio_id] });
    void queryClient.invalidateQueries({ queryKey: ["refugio", "interviews", detail.refugio_id] });
    void queryClient.invalidateQueries({ queryKey: ["refugio", "interview-candidates", detail.refugio_id] });
    if (includeBlocked) {
      void queryClient.invalidateQueries({ queryKey: ["refugio", "blocked-adopters", detail.refugio_id] });
    }
  }

  const scheduleMutation = useMutation({
    mutationFn: async (values: ScheduleFormValues) => {
      setActionError(null);
      await scheduleInterview({
        tipo: "adopcion",
        solicitudId: detail.id,
        refugioId: detail.refugio_id,
        adoptanteId: detail.adoptante_id,
        direccionDomicilio: values.address,
        fechaHoraIso: sonoraLocalToIso(values.date, values.time),
        notasRefugio: values.message,
        agendadaPor: userId,
      });
    },
    onSuccess: (_data, values) => {
      setScheduling(false);
      setActionError(null);
      setActionNotice(
        `Entrevista agendada para el ${formatDay(values.date)} a las ${formatTime(values.time)}.`
      );
      invalidateRelatedQueries();
    },
    onError: (err: Error) => {
      setActionError(err.message || "No se pudo agendar la entrevista.");
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: async (values: ScheduleFormValues) => {
      if (!activeInterview) return;
      setActionError(null);
      await rescheduleInterview({
        entrevistaId: activeInterview.id,
        fechaHoraIso: sonoraLocalToIso(values.date, values.time),
        motivoReagendado: values.motivoReagendado,
        notasRefugio: values.message,
      });
    },
    onSuccess: (_data, values) => {
      setRescheduling(false);
      setActionError(null);
      setActionNotice(
        `Entrevista reprogramada para el ${formatDay(values.date)} a las ${formatTime(values.time)}.`
      );
      invalidateRelatedQueries();
    },
    onError: (err: Error) => {
      setActionError(err.message || "No se pudo reprogramar la entrevista.");
    },
  });

  const recordResultMutation = useMutation({
    mutationFn: async (values: RecordInterviewResultValues) => {
      if (!activeInterview) return;
      setActionError(null);
      await recordInterviewResult({
        entrevistaId: activeInterview.id,
        tipo: "adopcion",
        resultado: values.resultado,
        valoracion: values.valoracion,
        observaciones: values.observaciones,
      });
    },
    onSuccess: (_data, values) => {
      setCompleting(false);
      setActionError(null);
      if (values.resultado === "no_asistio") {
        setActionNotice(
          noShowCount >= 1
            ? "Segunda inasistencia registrada: la solicitud fue rechazada automáticamente y el adoptante quedó bloqueado por 30 días."
            : "Inasistencia registrada: la solicitud regresó a estado Pendiente para reagendar."
        );
      } else {
        setActionNotice(
          values.valoracion === "favorable"
            ? "Resultado favorable registrado. Ya puedes aprobar o rechazar la solicitud."
            : "Resultado registrado como no favorable."
        );
      }
      invalidateRelatedQueries(values.resultado === "no_asistio");
    },
    onError: (err: Error) => {
      setActionError(err.message || "No se pudo registrar el resultado.");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (reason: string) => {
      if (!activeInterview) return;
      setActionError(null);
      await cancelInterview({
        entrevistaId: activeInterview.id,
        motivoCancelacion: reason,
      });
    },
    onSuccess: () => {
      setCancelling(false);
      setActionError(null);
      setActionNotice(
        "Entrevista cancelada. El adoptante recibió el motivo y la solicitud regresó a Pendiente."
      );
      invalidateRelatedQueries();
    },
    onError: (err: Error) => {
      setActionError(err.message || "No se pudo cancelar la entrevista.");
    },
  });

  const parts = interview ? sonoraPartsFromIso(interview.fecha_hora) : null;
  const isScheduled =
    interview?.estado === "programada" || interview?.estado === "confirmada";
  const isPastDue =
    isScheduled && interview ? new Date(interview.fecha_hora).getTime() <= Date.now() : false;
  const proposedParts =
    interview?.solicitud_cambio_fecha && interview.fecha_propuesta_adoptante
      ? sonoraPartsFromIso(interview.fecha_propuesta_adoptante)
      : null;

  const badgeClass = interview
    ? isPastDue
      ? "bg-amber-100 text-amber-900"
      : ESTADO_ENTREVISTA_BADGE[interview.estado]
    : "bg-white";
  const badgeText = interview
    ? isPastDue
      ? "Falta registrar"
      : ESTADO_ENTREVISTA_LABEL[interview.estado]
    : "Sin agendar";

  const hasOpenDialog = scheduling || rescheduling || completing || cancelling;

  return (
    <section
      aria-labelledby="adoption-interview-title"
      className="rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="adoption-interview-title" className="font-heading text-2xl font-bold">
          Entrevista
        </h2>
        <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${badgeClass}`}>
          {badgeText}
        </span>
      </div>

      {actionNotice && (
        <p role="status" className="mt-4 rounded-2xl bg-accent p-3.5 text-sm font-bold leading-6 text-ink">
          {actionNotice}
        </p>
      )}

      {actionError && !hasOpenDialog && (
        <p role="alert" className="anim-error mt-4 rounded-2xl border-2 border-ink/80 bg-white px-4 py-3 text-sm font-bold text-ink">
          ⚠ {actionError}
        </p>
      )}

      {noShowCount > 0 && !completedInterview && (
        <p className="mt-4 rounded-2xl border-2 border-rose-200 bg-rose-50 p-3.5 text-xs font-bold leading-5 text-rose-950">
          ⚠ Este adoptante ya tiene {noShowCount} inasistencia previa en esta solicitud. Si vuelve a
          faltar, el sistema rechazará la solicitud automáticamente y lo bloqueará por 30 días (RF-67).
        </p>
      )}

      {!interview && (
        <>
          <p className="mt-2 text-sm leading-6 text-ink/75">
            Antes de decidir, visita a {adopter} en su domicilio para conocerlo y ver dónde viviría{" "}
            {pet}. Al agendarla se le envía una notificación.
          </p>
          <button
            type="button"
            onClick={() => {
              setActionNotice(null);
              setActionError(null);
              setScheduling(true);
            }}
            className={`${primary} mt-5`}
          >
            Agendar entrevista
          </button>
        </>
      )}

      {isScheduled && interview && parts && (
        <>
          <p className="mt-2 text-sm leading-6 text-ink/75">
            {isPastDue
              ? "La hora de la entrevista ya pasó. Registra el resultado o inasistencia para continuar."
              : "Ya está agendada. Cuando la hagas (a partir de la hora de la cita), registra el resultado."}
          </p>

          {interview.solicitud_cambio_fecha && (
            <div className="mt-4 rounded-2xl border-2 border-amber-200 bg-amber-50 p-4 text-sm leading-6">
              <p className="font-extrabold text-amber-950">
                El adoptante solicitó cambio de fecha (RF-63)
              </p>
              {proposedParts && (
                <p className="mt-1 font-semibold text-amber-950">
                  Fecha propuesta:{" "}
                  <span className="inline-block first-letter:uppercase">{formatDay(proposedParts.date)}</span>,{" "}
                  {formatTime(proposedParts.time)}
                </p>
              )}
              {interview.comentario_cambio_fecha && (
                <p className="mt-1 text-amber-950/90">“{interview.comentario_cambio_fecha}”</p>
              )}
            </div>
          )}

          <dl className="mt-4 space-y-3 rounded-2xl bg-white p-4 text-sm">
            <div>
              <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">Cuándo</dt>
              <dd className="mt-0.5 font-semibold">
                <span className="inline-block first-letter:uppercase">{formatDay(parts.date)}</span>,{" "}
                {formatTime(parts.time)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">Dónde</dt>
              <dd className="mt-0.5 break-words font-semibold">{interview.direccion_domicilio}</dd>
            </div>
            {interview.notas_refugio && (
              <div>
                <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                  Notas del refugio
                </dt>
                <dd className="mt-0.5 leading-6 text-ink/85">{interview.notas_refugio}</dd>
              </div>
            )}
          </dl>

          <div className="mt-5 grid gap-3">
            <button
              type="button"
              disabled={!isPastDue}
              title={
                !isPastDue
                  ? "Solo puedes registrar el resultado a partir de la hora de la cita (RF-65)."
                  : undefined
              }
              onClick={() => {
                setActionNotice(null);
                setActionError(null);
                setCompleting(true);
              }}
              className={primary}
            >
              Registrar resultado
            </button>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setActionNotice(null);
                  setActionError(null);
                  setRescheduling(true);
                }}
                className={secondary}
              >
                Reprogramar
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionNotice(null);
                  setActionError(null);
                  setCancelling(true);
                }}
                className={secondary}
              >
                Cancelar
              </button>
            </div>
            <Link
              to="/refugio/entrevistas/agenda"
              className="mt-1 text-center text-xs font-extrabold text-ink/75 underline underline-offset-4 hover:text-ink"
            >
              Abrir en mi agenda
            </Link>
          </div>
        </>
      )}

      {interview?.estado === "realizada" && parts && (
        <>
          <p className="mt-2 text-sm leading-6 text-ink/75">
            Se realizó el {formatDay(parts.date)}, {formatTime(parts.time)}.
            {interview.valoracion === "favorable"
              ? " Valoración favorable: ya puedes aprobar o rechazar la solicitud."
              : " Valoración no favorable (RN-19)."}
          </p>
          {interview.valoracion && (
            <p className="mt-3 inline-flex rounded-full bg-accent px-3 py-1 text-xs font-extrabold">
              Valoración: {VALORACION_ENTREVISTA_LABEL[interview.valoracion]}
            </p>
          )}
          {(interview.observaciones || interview.notas_refugio) && (
            <blockquote className="mt-3 rounded-2xl bg-cards-2/40 p-4 text-sm leading-6">
              {interview.observaciones ?? interview.notas_refugio}
            </blockquote>
          )}
        </>
      )}

      {scheduling && (
        <ScheduleInterviewDialog
          open
          mode="agendar"
          adopter={adopter}
          pet={pet}
          kind="adopcion"
          initial={{ address: defaultAddress }}
          others={scheduledInterviews}
          isSubmitting={scheduleMutation.isPending}
          error={actionError}
          onSubmit={(values) => scheduleMutation.mutate(values)}
          onCancel={() => {
            if (!scheduleMutation.isPending) {
              setActionError(null);
              setScheduling(false);
            }
          }}
        />
      )}

      {rescheduling && activeInterview && parts && (
        <ScheduleInterviewDialog
          key={activeInterview.id}
          open
          mode="reprogramar"
          adopter={adopter}
          pet={pet}
          kind="adopcion"
          currentInterviewId={activeInterview.id}
          currentFechaHoraIso={activeInterview.fecha_hora}
          changeRequest={{
            requested: activeInterview.solicitud_cambio_fecha,
            proposedDateIso: activeInterview.fecha_propuesta_adoptante,
            comment: activeInterview.comentario_cambio_fecha,
          }}
          initial={{
            date: parts.date,
            time: parts.time,
            address: activeInterview.direccion_domicilio,
            message: activeInterview.notas_refugio ?? "",
          }}
          others={scheduledInterviews}
          isSubmitting={rescheduleMutation.isPending}
          error={actionError}
          onSubmit={(values) => rescheduleMutation.mutate(values)}
          onCancel={() => {
            if (!rescheduleMutation.isPending) {
              setActionError(null);
              setRescheduling(false);
            }
          }}
        />
      )}

      {completing && activeInterview && (
        <RecordInterviewResultDialog
          open
          adopter={adopter}
          pet={pet}
          tipo="adopcion"
          fechaHoraIso={activeInterview.fecha_hora}
          isSubmitting={recordResultMutation.isPending}
          error={actionError}
          onSubmit={(values) => recordResultMutation.mutate(values)}
          onCancel={() => {
            if (!recordResultMutation.isPending) {
              setActionError(null);
              setCompleting(false);
            }
          }}
        />
      )}

      <ReasonDialog
        open={cancelling}
        title="Cancelar la entrevista"
        description={`Se cancelarán los recordatorios y ${adopter} recibirá este motivo en su teléfono.`}
        label="Motivo de la cancelación"
        hint="El adoptante lo verá en la app (RN-17, RN-20)."
        submitLabel="Cancelar entrevista"
        requiredMessage="Escribe el motivo de la cancelación."
        audience="el adoptante"
        isSubmitting={cancelMutation.isPending}
        error={actionError}
        onSubmit={(reason) => cancelMutation.mutate(reason)}
        onCancel={() => {
          if (!cancelMutation.isPending) {
            setActionError(null);
            setCancelling(false);
          }
        }}
      />
    </section>
  );
}

/* Historial de entrevistas de una solicitud: la de antes de adoptar y las de cada hito. Solo lectura. */
export function InterviewHistory({ interviews }: { interviews: AdoptionInterviewRow[] }) {
  if (interviews.length === 0) return null;

  return (
    <section aria-labelledby="interview-history-title">
      <h2 id="interview-history-title" className="font-heading text-2xl font-bold">
        Entrevistas
      </h2>
      <ul className="mt-4 space-y-3">
        {interviews.map((i) => {
          const parts = sonoraPartsFromIso(i.fecha_hora);
          const title =
            i.tipo === "hito" && i.milestoneDays
              ? `Entrevista del hito de ${i.milestoneDays} días`
              : "Entrevista a domicilio";
          return (
            <li key={i.id} className="rounded-2xl bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-extrabold">{title}</p>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                    ESTADO_ENTREVISTA_BADGE[i.estado]
                  }`}
                >
                  {ESTADO_ENTREVISTA_LABEL[i.estado]}
                </span>
              </div>
              <p className="mt-1 text-sm text-ink/70">
                {formatDay(parts.date)}, {formatTime(parts.time)}
              </p>
              {i.valoracion && (
                <p className="mt-1.5 text-xs font-bold text-ink/75">
                  Valoración: {VALORACION_ENTREVISTA_LABEL[i.valoracion]}
                </p>
              )}
              {(i.observaciones || i.notas_refugio) && (
                <p className="mt-2 text-sm leading-6 text-ink/85">
                  {i.observaciones ?? i.notas_refugio}
                </p>
              )}
              {i.motivo_reagendado && (
                <p className="mt-2 text-sm leading-6 text-ink/85">
                  Reagendada: {i.motivo_reagendado}
                </p>
              )}
              {i.motivo_cancelacion && (
                <p className="mt-2 text-sm leading-6 text-ink/85">
                  Cancelada: {i.motivo_cancelacion}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}