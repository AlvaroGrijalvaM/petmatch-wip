import { useEffect, useRef, type ReactNode } from "react";

/* Confirmación antes de una acción que no se puede deshacer. */
export default function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  isSubmitting = false,
  error = null,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  isSubmitting?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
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
      aria-labelledby="confirm-title"
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-[2rem] bg-white p-8 text-ink shadow-soft backdrop:bg-ink/60"
    >
      <h2 id="confirm-title" className="font-heading text-2xl font-bold">
        {title}
      </h2>
      <div className="mt-3 space-y-3 leading-7 text-ink/75">{children}</div>
      {error && (
        <p role="alert" className="anim-error mt-4 rounded-2xl border-2 border-ink/80 bg-white px-4 py-3 text-sm font-bold text-ink">
          ⚠ {error}
        </p>
      )}
      <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onCancel}
          className="rounded-full border-2 border-ink/80 px-6 py-3 font-extrabold transition hover:bg-cards-2/40 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Volver
        </button>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onConfirm}
          className="rounded-full bg-ink px-6 py-3 font-extrabold text-background transition hover:bg-ink/85 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? "Procesando..." : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
