import { useEffect, useRef, useState, type FormEvent } from "react";
import { TextAreaField, TextField } from "@/components/auth/TextField";
import {
  formatDay,
  formatMoment,
  formatTime,
  interviewReminders,
  interviewTitle,
  MIN_GAP_MINUTES,
  toDate,
  todaySonoraDate,
  type InterviewKind,
} from "@/lib/entrevistas";
import { sonoraPartsFromIso } from "@/services/adoptions.service";

export type ScheduleFormValues = {
  date: string;
  time: string;
  address: string;
  message: string;
  motivoReagendado: string;
};

export interface ScheduledSlotRef {
  id: string;
  fecha_hora: string;
  estado: string;
}

export interface ChangeRequestInfo {
  requested: boolean;
  proposedDateIso: string | null;
  comment: string | null;
}

const MESSAGE_MAX = 300;
const MOTIVO_MIN = 10;
const MOTIVO_MAX = 500;

type FormErrors = {
  date?: string;
  time?: string;
  address?: string;
  message?: string;
  motivoReagendado?: string;
};

type Props = {
  open: boolean;
  mode: "agendar" | "reprogramar";
  adopter: string;
  pet: string;
  kind: InterviewKind;
  milestoneDays?: number | null;
  currentInterviewId?: string;
  currentFechaHoraIso?: string;
  changeRequest?: ChangeRequestInfo;
  initial: { date?: string; time?: string; address?: string; message?: string };
  others: ScheduledSlotRef[];
  isSubmitting?: boolean;
  error?: string | null;
  onSubmit: (values: ScheduleFormValues) => void;
  onCancel: () => void;
};

function ScheduleForm({
  mode,
  kind,
  milestoneDays,
  currentInterviewId,
  currentFechaHoraIso,
  changeRequest,
  initial,
  others,
  isSubmitting = false,
  error = null,
  onSubmit,
  onCancel,
}: Omit<Props, "open" | "adopter" | "pet">) {
  const [date, setDate] = useState(initial.date ?? "");
  const [time, setTime] = useState(initial.time ?? "");
  const [address, setAddress] = useState(initial.address ?? "");
  const [message, setMessage] = useState(initial.message ?? "");
  const [motivoReagendado, setMotivoReagendado] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});

  const now = new Date();
  const hasMoment = date !== "" && time !== "" && toDate(date, time).getTime() > now.getTime();
  const reminders = hasMoment ? interviewReminders(date, time) : [];
  const title = interviewTitle({ kind, milestoneDays }).toLowerCase();

  const currentParts = currentFechaHoraIso ? sonoraPartsFromIso(currentFechaHoraIso) : null;
  const proposedParts = changeRequest?.proposedDateIso
    ? sonoraPartsFromIso(changeRequest.proposedDateIso)
    : null;

  const addressFromProfile = Boolean(initial.address?.trim());
  const addressLocked = mode === "reprogramar" || addressFromProfile;

  function applyProposedDate() {
    if (!proposedParts) return;
    setDate(proposedParts.date);
    setTime(proposedParts.time);
    setErrors((prev) => ({ ...prev, date: undefined, time: undefined }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: FormErrors = {};

    if (!date) found.date = "Elige la fecha de la entrevista.";
    if (!time) found.time = "Elige la hora de la entrevista.";

    if (date && time) {
      const start = toDate(date, time);
      if (start.getTime() <= Date.now()) {
        if (date < todaySonoraDate()) {
          found.date = "Esa fecha ya pasó. Elige hoy o una fecha posterior.";
        } else {
          found.time = "Esa hora ya pasó. Elige una hora posterior a la actual.";
        }
      } else if (
        mode === "reprogramar" &&
        currentParts &&
        date === currentParts.date &&
        time === currentParts.time
      ) {
        found.time = "Elige una fecha u hora distinta a la cita actual.";
      } else {
        const clash = others.find((o) => {
          if (currentInterviewId && o.id === currentInterviewId) return false;
          if (o.estado !== "programada" && o.estado !== "confirmada") return false;
          const otherMs = new Date(o.fecha_hora).getTime();
          return Math.abs(otherMs - start.getTime()) < MIN_GAP_MINUTES * 60 * 1000;
        });
        if (clash) {
          const clashParts = sonoraPartsFromIso(clash.fecha_hora);
          found.time = `Ya tienes una entrevista el ${formatDay(clashParts.date)} a las ${formatTime(clashParts.time)}. Deja al menos una hora entre entrevistas.`;
        }
      }
    }

    if (!addressLocked && address.trim().length < 5) {
      found.address = "Escribe el domicilio completo del adoptante para la entrevista.";
    }

    if (message.length > MESSAGE_MAX) {
      found.message = `Máximo ${MESSAGE_MAX} caracteres.`;
    }

    if (mode === "reprogramar") {
      const trimmedMotivo = motivoReagendado.trim();
      if (!trimmedMotivo) {
        found.motivoReagendado = "Escribe el motivo por el que reprogramas la entrevista (RF-66).";
      } else if (trimmedMotivo.length < MOTIVO_MIN) {
        found.motivoReagendado = `Escribe al menos ${MOTIVO_MIN} caracteres para que el adoptante lo entienda.`;
      } else if (trimmedMotivo.length > MOTIVO_MAX) {
        found.motivoReagendado = `Máximo ${MOTIVO_MAX} caracteres.`;
      }
    }

    setErrors(found);
    if (Object.keys(found).length === 0) {
      onSubmit({
        date,
        time,
        address: address.trim() || "Domicilio registrado en perfil",
        message: message.trim(),
        motivoReagendado: motivoReagendado.trim(),
      });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-5 space-y-5">
      {error && (
        <p role="alert" className="anim-error rounded-2xl border-2 border-ink/80 bg-white px-4 py-3 text-sm font-bold text-ink">
          ⚠ {error}
        </p>
      )}

      {mode === "reprogramar" && currentParts && (
        <div className="rounded-2xl bg-cards-2/40 p-4 text-sm">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">Cita actual</p>
          <p className="mt-1 font-bold">
            <span className="inline-block first-letter:uppercase">{formatDay(currentParts.date)}</span>,{" "}
            {formatTime(currentParts.time)}
          </p>
        </div>
      )}

      {mode === "reprogramar" && changeRequest?.requested && (
        <div className="rounded-2xl border-2 border-ink/20 bg-amber-50 p-4 text-sm leading-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-extrabold text-ink">El adoptante solicitó cambio de fecha</p>
            {proposedParts && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={applyProposedDate}
                className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-extrabold text-background transition hover:bg-ink/85 disabled:opacity-50"
              >
                Usar fecha propuesta
              </button>
            )}
          </div>
          {proposedParts && (
            <p className="mt-1.5 font-semibold text-ink">
              Fecha propuesta:{" "}
              <span className="inline-block first-letter:uppercase">{formatDay(proposedParts.date)}</span>,{" "}
              {formatTime(proposedParts.time)}
            </p>
          )}
          {changeRequest.comment && (
            <p className="mt-1 text-ink/85">Motivo del adoptante: “{changeRequest.comment}”</p>
          )}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="interview-date"
          label="Fecha (hora de Sonora)"
          type="date"
          min={todaySonoraDate()}
          value={date}
          disabled={isSubmitting}
          onChange={(e) => setDate(e.target.value)}
          error={errors.date}
        />
        <TextField
          id="interview-time"
          label="Hora"
          type="time"
          step={900}
          value={time}
          disabled={isSubmitting}
          onChange={(e) => setTime(e.target.value)}
          error={errors.time}
        />
      </div>

      {mode === "reprogramar" && (
        <TextAreaField
          id="interview-reschedule-reason"
          label="Motivo del reagendado (obligatorio)"
          rows={3}
          maxLength={MOTIVO_MAX + 50}
          placeholder="Por ejemplo: se ajustó a la fecha solicitada por el adoptante."
          hint={`${motivoReagendado.length}/${MOTIVO_MAX} · Quedará registrado en bitácora (RF-66).`}
          value={motivoReagendado}
          disabled={isSubmitting}
          onChange={(e) => setMotivoReagendado(e.target.value)}
          error={errors.motivoReagendado}
        />
      )}

      <TextField
        id="interview-address"
        label="Domicilio del adoptante"
        autoComplete="off"
        placeholder="Calle, número, colonia y ciudad"
        hint={
          mode === "reprogramar"
            ? "El domicilio registrado no se modifica al reprogramar."
            : addressFromProfile
              ? "Obtenido del perfil vigente del adoptante (RF-62)."
              : "El adoptante no tiene domicilio visible; se usará el registrado en su perfil."
        }
        value={address}
        readOnly={addressLocked}
        disabled={isSubmitting}
        className={addressLocked ? "bg-cards-2/25 text-ink/80" : undefined}
        onChange={(e) => setAddress(e.target.value)}
        error={errors.address}
      />

      <TextAreaField
        id="interview-message"
        label="Mensaje o notas del refugio (opcional)"
        rows={3}
        maxLength={MESSAGE_MAX + 50}
        placeholder="Por ejemplo: qué documentos tener a la mano."
        hint={`${message.length}/${MESSAGE_MAX} · Notas de la cita.`}
        value={message}
        disabled={isSubmitting}
        onChange={(e) => setMessage(e.target.value)}
        error={errors.message}
      />

      <div className="rounded-2xl bg-cards-2/40 p-4 text-sm leading-6">
        <p className="font-extrabold">Avisos automáticos al adoptante</p>
        <ul className="mt-2 space-y-1.5">
          <li>
            <strong>Al guardar:</strong> recibe la notificación de la {title}.
          </li>
          {hasMoment ? (
            reminders.map((r) => (
              <li key={r.key}>
                <strong>{r.label}:</strong> {formatMoment(r.at)}
                {r.at.getTime() <= now.getTime() && (
                  <span className="text-ink/70"> · ya pasó, este aviso no se enviará</span>
                )}
              </li>
            ))
          ) : (
            <>
              <li>
                <strong>Un día antes:</strong> a las 12:00 p. m. (hora Sonora).
              </li>
              <li>
                <strong>El mismo día:</strong> 3 horas antes de la entrevista.
              </li>
            </>
          )}
        </ul>
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onCancel}
          className="rounded-full border-2 border-ink/80 px-6 py-3 font-extrabold transition hover:bg-cards-2/40 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Volver
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-full bg-ink px-6 py-3 font-extrabold text-background transition hover:bg-ink/85 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting
            ? "Guardando..."
            : mode === "agendar"
              ? "Agendar y avisar"
              : "Reprogramar y avisar"}
        </button>
      </div>
    </form>
  );
}

/* Ventana para agendar una entrevista o cambiar su fecha. El formulario se monta solo al abrir, así cada
   vez empieza limpio (o con los datos de la entrevista que se reprograma). */
export default function ScheduleInterviewDialog(props: Props) {
  const { open, mode, adopter, pet, kind, milestoneDays, isSubmitting = false, onCancel } = props;
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const heading =
    mode === "reprogramar"
      ? "Reprogramar entrevista"
      : (kind === "seguimiento" || kind === "hito")
        ? `Agendar entrevista del hito de ${milestoneDays} días`
        : "Agendar entrevista a domicilio";

  return (
    <dialog
      ref={ref}
      onClose={() => {
        if (!isSubmitting) onCancel();
      }}
      aria-labelledby="schedule-title"
      className="m-auto max-h-[90vh] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-[2rem] bg-white p-8 text-ink shadow-soft backdrop:bg-ink/60"
    >
      {open && (
        <>
          <h2 id="schedule-title" className="font-heading text-2xl font-bold">
            {heading}
          </h2>
          <p className="mt-3 leading-7 text-ink/75">
            Con <strong>{adopter}</strong>, por <strong>{pet}</strong>.
            {mode === "reprogramar" &&
              " Si estaba confirmada, volverá a estado Programada y se recalcularán los recordatorios."}
          </p>
          <ScheduleForm {...props} />
        </>
      )}
    </dialog>
  );
}