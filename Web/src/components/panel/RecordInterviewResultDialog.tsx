import { useEffect, useRef, useState, type FormEvent } from "react";
import { TextAreaField } from "@/components/auth/TextField";
import { formatDay, formatTime } from "@/lib/entrevistas";
import { sonoraPartsFromIso } from "@/services/adoptions.service";
import type { TipoEntrevista, ValoracionEntrevista } from "@/types/database";

export type RecordInterviewResultValues = {
  resultado: "realizada" | "no_asistio";
  valoracion?: ValoracionEntrevista;
  observaciones: string;
};

const OBS_MIN = 10;
const OBS_MAX = 500;

type Props = {
  open: boolean;
  adopter: string;
  pet: string;
  tipo: TipoEntrevista;
  milestoneDays?: number | null;
  fechaHoraIso: string;
  isSubmitting?: boolean;
  error?: string | null;
  onSubmit: (values: RecordInterviewResultValues) => void;
  onCancel: () => void;
};

function RecordResultForm({
  adopter,
  pet,
  tipo,
  milestoneDays,
  fechaHoraIso,
  isSubmitting = false,
  error = null,
  onSubmit,
  onCancel,
}: Omit<Props, "open">) {
  const [resultado, setResultado] = useState<"realizada" | "no_asistio">("realizada");
  const [valoracion, setValoracion] = useState<ValoracionEntrevista>("favorable");
  const [observaciones, setObservaciones] = useState("");
  const [obsError, setObsError] = useState<string | undefined>(undefined);

  const notReachedYet = new Date(fechaHoraIso).getTime() > Date.now();
  const parts = sonoraPartsFromIso(fechaHoraIso);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (notReachedYet) return;

    const trimmed = observaciones.trim();
    if (resultado === "realizada") {
      if (!trimmed) {
        setObsError("Escribe las observaciones de la entrevista.");
        return;
      }
      if (trimmed.length < OBS_MIN) {
        setObsError(`Escribe al menos ${OBS_MIN} caracteres para que tu equipo lo entienda.`);
        return;
      }
      if (trimmed.length > OBS_MAX) {
        setObsError(`Máximo ${OBS_MAX} caracteres.`);
        return;
      }
    } else if (trimmed.length > OBS_MAX) {
      setObsError(`Máximo ${OBS_MAX} caracteres.`);
      return;
    }

    setObsError(undefined);
    onSubmit({
      resultado,
      valoracion: resultado === "realizada" && tipo === "adopcion" ? valoracion : undefined,
      observaciones: trimmed,
    });
  }

  return (
    <>
      <p className="mt-2 leading-7 text-ink/75">
        {tipo === "adopcion"
          ? `Registra cómo te fue en la visita con ${adopter} por ${pet}. Con valoración favorable podrás aprobar la solicitud (RN-19).`
          : `Registra el resultado de la entrevista de seguimiento del hito de ${milestoneDays ?? ""} días de ${pet} con ${adopter}.`}
      </p>

      {notReachedYet && (
        <p role="alert" className="mt-4 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-950">
          ⏳ Aún no llega la hora programada ({formatDay(parts.date)}, {formatTime(parts.time)}). Solo
          puedes registrar el resultado a partir de la hora de la cita (RF-65).
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
        {error && (
          <p role="alert" className="anim-error rounded-2xl border-2 border-ink/80 bg-white px-4 py-3 text-sm font-bold text-ink">
            ⚠ {error}
          </p>
        )}

        <fieldset>
          <legend className="mb-2 text-sm font-extrabold">¿Se realizó la entrevista?</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  value: "realizada",
                  label: "Entrevista realizada",
                  hint: "La visita se llevó a cabo",
                },
                {
                  value: "no_asistio",
                  label: "El adoptante no asistió",
                  hint: "Registrar inasistencia (RF-67)",
                },
              ] as const
            ).map((opt) => (
              <label key={opt.value} className="cursor-pointer">
                <input
                  type="radio"
                  name="resultado-entrevista"
                  value={opt.value}
                  checked={resultado === opt.value}
                  disabled={isSubmitting || notReachedYet}
                  onChange={() => {
                    setResultado(opt.value);
                    setObsError(undefined);
                  }}
                  className="peer sr-only"
                />
                <span className="block rounded-2xl border-2 border-ink/10 bg-white p-3.5 transition peer-checked:border-ink peer-checked:bg-accent peer-disabled:opacity-50">
                  <span className="block font-extrabold">{opt.label}</span>
                  <span className="mt-0.5 block text-xs text-ink/70">{opt.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {resultado === "realizada" && tipo === "adopcion" && (
          <fieldset>
            <legend className="mb-2 text-sm font-extrabold">Valoración de la visita</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  { value: "favorable", label: "Favorable", hint: "Permite aprobar la solicitud" },
                  { value: "no_favorable", label: "No favorable", hint: "No recomienda aprobar" },
                ] as const
              ).map((opt) => (
                <label key={opt.value} className="cursor-pointer">
                  <input
                    type="radio"
                    name="valoracion-entrevista"
                    value={opt.value}
                    checked={valoracion === opt.value}
                    disabled={isSubmitting || notReachedYet}
                    onChange={() => setValoracion(opt.value)}
                    className="peer sr-only"
                  />
                  <span className="block rounded-2xl border-2 border-ink/10 bg-white p-3.5 transition peer-checked:border-ink peer-checked:bg-accent peer-disabled:opacity-50">
                    <span className="block font-extrabold">{opt.label}</span>
                    <span className="mt-0.5 block text-xs text-ink/70">{opt.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {resultado === "no_asistio" && (
          <div className="rounded-2xl border-2 border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-950">
            <p className="font-extrabold">Aviso sobre inasistencias (RF-67, RN-21, RN-22)</p>
            <p className="mt-1">
              {tipo === "adopcion"
                ? "Si es la 1ra inasistencia, la solicitud regresará a Pendiente para que puedas reagendar. Si el adoptante acumula 2 inasistencias en esta solicitud, el sistema la rechazará automáticamente y lo bloqueará en tu refugio por 30 días."
                : "Se registrará que el adoptante no asistió a esta visita de seguimiento."}
            </p>
          </div>
        )}

        <TextAreaField
          id="interview-result-notes"
          label={
            resultado === "realizada"
              ? "Observaciones de la entrevista (obligatorio)"
              : "Notas adicionales (opcional)"
          }
          rows={4}
          maxLength={OBS_MAX + 50}
          placeholder={
            resultado === "realizada"
              ? "Describe lo que observaste en el domicilio y la disposición del adoptante."
              : "Ej. Se tocó la puerta y se llamó por teléfono sin respuesta."
          }
          hint={`${observaciones.length}/${OBS_MAX} · Las ven tu refugio y el Super Admin.`}
          value={observaciones}
          error={obsError}
          disabled={isSubmitting || notReachedYet}
          onChange={(e) => setObservaciones(e.target.value)}
        />

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="rounded-full border-2 border-ink/80 px-6 py-3 font-extrabold transition hover:bg-cards-2/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Volver
          </button>
          <button
            type="submit"
            disabled={isSubmitting || notReachedYet}
            className="rounded-full bg-ink px-6 py-3 font-extrabold text-background transition hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting
              ? "Guardando..."
              : resultado === "no_asistio"
                ? "Registrar inasistencia"
                : "Guardar resultado"}
          </button>
        </div>
      </form>
    </>
  );
}

export default function RecordInterviewResultDialog(props: Props) {
  const { open, isSubmitting = false, onCancel } = props;
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={() => {
        if (!isSubmitting) onCancel();
      }}
      aria-labelledby="record-result-title"
      className="m-auto max-h-[90vh] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-[2rem] bg-white p-8 text-ink shadow-soft backdrop:bg-ink/60"
    >
      {open && (
        <>
          <h2 id="record-result-title" className="font-heading text-2xl font-bold">
            Registrar resultado de la entrevista
          </h2>
          <RecordResultForm {...props} />
        </>
      )}
    </dialog>
  );
}

