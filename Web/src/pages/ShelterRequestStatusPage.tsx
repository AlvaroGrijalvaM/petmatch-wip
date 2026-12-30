import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import PanelHeader from "@/components/panel/PanelHeader";
import RequestFiles from "@/components/panel/RequestFiles";
import ShelterRequestFilesEditor from "@/components/panel/ShelterRequestFilesEditor";
import { primaryButtonClass, secondaryButtonClass } from "@/components/auth/styles";
import { TextAreaField, TextField } from "@/components/auth/TextField";
import { ApiError, apiClient } from "@/lib/apiClient";
import { supabase } from "@/lib/supabaseClient";
import {
  fetchMyShelterRequest,
  MIN_SHELTER_PHOTOS,
  REQUIRED_DOCUMENT_TYPES,
  saveShelterCorrectionsAndResubmit,
  type ShelterDocumentType,
} from "@/services/shelterRequest.service";
import { useAuthStore } from "@/store/useAuthStore";
import type { EstadoRefugio } from "@/types/database";

/* Estados del refugio (RN-01). */
type StatusKey = "correo" | "pendiente" | "informacion" | "rechazado" | "activo" | "suspendido";

function mapEstadoToStatusKey(estado: EstadoRefugio): StatusKey {
  switch (estado) {
    case "correo_por_confirmar":
      return "correo";
    case "pendiente_verificacion":
      return "pendiente";
    case "informacion_adicional_requerida":
      return "informacion";
    case "rechazado":
      return "rechazado";
    case "activo":
      return "activo";
    case "suspendido":
      return "suspendido";
  }
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Pendiente de envío";
  try {
    return new Intl.DateTimeFormat("es-MX", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const icons = {
  mail: (
    <Svg>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="m4 8 8 6 8-6" />
    </Svg>
  ),
  clock: (
    <Svg>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Svg>
  ),
  edit: (
    <Svg>
      <path d="M4 20h4L19 9l-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </Svg>
  ),
  cross: (
    <Svg>
      <circle cx="12" cy="12" r="9" />
      <path d="m9 9 6 6M15 9l-6 6" />
    </Svg>
  ),
  check: (
    <Svg>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12.5 2.8 2.8L16.5 9.5" />
    </Svg>
  ),
  pause: (
    <Svg>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 9v6M14 9v6" />
    </Svg>
  ),
};

type StatusConfig = {
  label: string;
  title: string;
  badgeClass: string;
  icon: ReactNode;
  reasonTitle?: string;
  reasonText?: string;
};

const STATUSES: Record<StatusKey, StatusConfig> = {
  correo: {
    label: "Correo por confirmar",
    title: "Confirma tu correo para continuar",
    badgeClass: "bg-accent text-ink",
    icon: icons.mail,
  },
  pendiente: {
    label: "Pendiente de verificación",
    title: "Tu solicitud está en revisión",
    badgeClass: "bg-accent text-ink",
    icon: icons.clock,
  },
  informacion: {
    label: "Información adicional requerida",
    title: "Necesitamos que corrijas o completes algo",
    badgeClass: "bg-accent-warm text-ink",
    icon: icons.edit,
    reasonTitle: "Qué debes corregir",
  },
  rechazado: {
    label: "Rechazada",
    title: "Tu solicitud no fue aprobada",
    badgeClass: "bg-ink text-background",
    icon: icons.cross,
    reasonTitle: "Motivo del rechazo",
  },
  activo: {
    label: "Activo",
    title: "¡Tu refugio fue aprobado!",
    badgeClass: "bg-cards text-ink",
    icon: icons.check,
  },
  suspendido: {
    label: "Suspendido",
    title: "Tu refugio está suspendido",
    badgeClass: "bg-ink text-background",
    icon: icons.pause,
    reasonTitle: "Motivo de la suspensión",
  },
};

/* Pasos de la barra de progreso. Suspendido no la muestra. */
const STEP_LABELS = ["Correo confirmado", "En revisión", "Decisión"];
type StepState = "done" | "current" | "upcoming" | "rejected";

function stepState(status: StatusKey, index: number): StepState {
  switch (status) {
    case "correo":
      return index === 0 ? "current" : "upcoming";
    case "pendiente":
    case "informacion":
      return index === 0 ? "done" : index === 1 ? "current" : "upcoming";
    case "rechazado":
      return index === 2 ? "rejected" : "done";
    default:
      return "done";
  }
}

const stepCircle: Record<StepState, string> = {
  done: "bg-ink text-background",
  current: "border-2 border-ink bg-white text-ink",
  upcoming: "bg-white/60 text-ink/50",
  rejected: "bg-ink text-background",
};

const stepText: Record<StepState, string> = {
  done: "completado",
  current: "paso actual",
  upcoming: "pendiente",
  rejected: "no aprobado",
};

function Stepper({ status }: { status: StatusKey }) {
  return (
    <ol className="mt-8 flex" aria-label="Progreso de tu solicitud">
      {STEP_LABELS.map((label, index) => {
        const state = stepState(status, index);
        const last = index === STEP_LABELS.length - 1;
        return (
          <li
            key={label}
            aria-current={state === "current" ? "step" : undefined}
            className="relative flex-1 text-center"
          >
            {!last && (
              <span
                aria-hidden="true"
                className={`absolute left-1/2 top-4 h-0.5 w-full ${
                  stepState(status, index + 1) === "upcoming" ? "bg-ink/20" : "bg-ink"
                }`}
              />
            )}
            <span
              className={`relative z-10 mx-auto flex size-8 items-center justify-center rounded-full text-sm font-extrabold ${stepCircle[state]}`}
            >
              {state === "done" ? "✓" : state === "rejected" ? "✕" : index + 1}
            </span>
            <span className="mt-2 block px-1 text-xs font-bold leading-4 text-ink/80 sm:text-sm">
              {label}
              <span className="sr-only"> ({stepText[state]})</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Description({ status, email }: { status: StatusKey; email: string }) {
  switch (status) {
    case "correo":
      return (
        <p>
          Te enviamos un enlace a <strong className="break-all">{email}</strong>. Es de un solo uso
          y vence en 1 hora. Mientras no lo confirmes, tu solicitud no llega al equipo de PetMatch.
        </p>
      );
    case "pendiente":
      return (
        <p>
          El equipo de PetMatch está revisando tus datos, documentos y fotos. Te avisaremos por
          correo y aquí mismo cuando haya una decisión. No necesitas hacer nada por ahora.
        </p>
      );
    case "informacion":
      return (
        <p>
          Revisa el mensaje del equipo, haz los cambios y reenvía tu solicitud. Volverá a quedar en
          revisión.
        </p>
      );
    case "rechazado":
      return (
        <p>
          El equipo revisó tu solicitud y decidió no aprobarla. La solicitud quedó cerrada y tu
          refugio no puede publicar mascotas.
        </p>
      );
    case "activo":
      return (
        <p>
          Ya eres Administrador de tu refugio. Puedes publicar tus mascotas, recibir solicitudes de
          adopción y vincular tu cuenta de Stripe para recibir donaciones.
        </p>
      );
    case "suspendido":
      return (
        <p>
          Mientras dure la suspensión, tu refugio y sus mascotas no aparecen en la app y no recibes
          solicitudes ni donaciones nuevas. Tu información y tu historial se conservan.
        </p>
      );
  }
}

export default function ShelterRequestStatusPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, refreshContext } = useAuthStore();
  const userId = user?.id ?? "";
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [editingInfo, setEditingInfo] = useState(false);
  const [formValues, setFormValues] = useState({
    nombre: "",
    ciudad: "",
    direccion: "",
    telefono: "",
    descripcion: "",
  });

  const [docReplacements, setDocReplacements] = useState<Partial<Record<ShelterDocumentType, File>>>({});
  const [photoReplacements, setPhotoReplacements] = useState<Record<string, File>>({});
  const [addedPhotos, setAddedPhotos] = useState<File[]>([]);
  const [removedPhotoIds, setRemovedPhotoIds] = useState<string[]>([]);

  const {
    data: details = null,
    isLoading: loading,
    isError,
    error,
    refetch: loadShelter,
  } = useQuery({
    queryKey: ["panel", "my-shelter-request", userId],
    queryFn: () => fetchMyShelterRequest(userId),
    enabled: Boolean(userId),
  });

  const shelter = details?.shelter ?? null;
  const documents = details?.documents ?? [];
  const photos = details?.photos ?? [];

  const loadError = isError
    ? error instanceof Error
      ? error.message
      : "Ocurrió un error al consultar el estado de tu solicitud."
    : null;

  useEffect(() => {
    if (!shelter || editingInfo) return;
    setFormValues({
      nombre: shelter.nombre,
      ciudad: shelter.ciudad,
      direccion: shelter.direccion,
      telefono: shelter.telefono,
      descripcion: shelter.descripcion,
    });
  }, [shelter, editingInfo]);

  function resetFileChanges() {
    setDocReplacements({});
    setPhotoReplacements({});
    setAddedPhotos([]);
    setRemovedPhotoIds([]);
  }

  async function handleResendEmail() {
    if (!user?.email) return;
    setActionError(null);
    setActionMsg(null);
    setActionLoading(true);
    try {
      await supabase.auth.resend({
        type: "signup",
        email: user.email,
        options: { emailRedirectTo: `${window.location.origin}/confirmar-correo` },
      });
      setActionMsg("Si tu cuenta sigue pendiente de confirmar, te enviamos un nuevo enlace.");
    } catch {
      setActionError("No pudimos reenviar el correo en este momento.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSubmitForReview() {
    setActionError(null);
    setActionMsg(null);
    setActionLoading(true);
    try {
      await apiClient.post("/auth/submit-shelter-request");
      await refreshContext(undefined, { silent: true });
      await queryClient.invalidateQueries({ queryKey: ["panel", "my-shelter-request", userId] });
      setActionMsg("Tu solicitud fue enviada a revisión correctamente.");
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "No se pudo enviar la solicitud a revisión. Inténtalo de nuevo."
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSaveAndResubmit() {
    if (!shelter) return;
    setActionError(null);
    setActionMsg(null);

    if (
      formValues.nombre.trim().length < 2 ||
      formValues.ciudad.trim().length < 2 ||
      formValues.direccion.trim().length < 5 ||
      formValues.telefono.trim().length < 7 ||
      formValues.descripcion.trim().length < 10
    ) {
      setActionError("Completa correctamente todos los datos del refugio antes de reenviar.");
      return;
    }

    const missingDoc = REQUIRED_DOCUMENT_TYPES.some(
      (tipo) => !docReplacements[tipo] && !documents.some((d) => d.tipo === tipo)
    );
    if (missingDoc) {
      setActionError("Debes contar con los 3 documentos obligatorios adjuntos.");
      return;
    }

    const finalPhotosCount =
      photos.filter((p) => !removedPhotoIds.includes(p.id)).length + addedPhotos.length;
    if (finalPhotosCount < MIN_SHELTER_PHOTOS) {
      setActionError(`El refugio debe conservar al menos ${MIN_SHELTER_PHOTOS} fotos.`);
      return;
    }

    setActionLoading(true);
    try {
      await saveShelterCorrectionsAndResubmit({
        refugioId: shelter.id,
        fields: formValues,
        documentReplacements: docReplacements,
        existingDocuments: documents,
        photoReplacements,
        addedPhotos,
        removedPhotoIds,
        existingPhotos: photos,
      });

      await refreshContext(undefined, { silent: true });
      await queryClient.invalidateQueries({ queryKey: ["panel", "my-shelter-request", userId] });
      resetFileChanges();
      setEditingInfo(false);
      setActionMsg("Tus correcciones y archivos fueron enviados y tu solicitud volvió a revisión.");
    } catch (err) {
      setActionError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "No pudimos reenviar tu solicitud. Verifica los campos e inténtalo de nuevo."
      );
    } finally {
      setActionLoading(false);
    }
  }

  const status: StatusKey = shelter ? mapEstadoToStatusKey(shelter.estado) : "pendiente";
  const config = STATUSES[status];
  const reasonText = shelter?.motivo_estado ?? undefined;

  return (
    <div className="min-h-screen overflow-x-hidden bg-linear-to-br from-cards to-cards-2 text-ink">
      <PanelHeader />

      <main className="mx-auto max-w-3xl px-6 pb-20 pt-4 sm:px-10">
        <p className="anim-fade-up eyebrow text-ink/70" style={{ animationDelay: "100ms" }}>
          Mi solicitud
        </p>
        <h1
          style={{ animationDelay: "180ms" }}
          className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
        >
          Estado de tu solicitud
        </h1>
        {shelter && (
          <p
            style={{ animationDelay: "260ms" }}
            className="anim-fade-up mt-3 text-base leading-7 text-ink/70"
          >
            Registro del refugio <strong>{shelter.nombre}</strong>
          </p>
        )}

        {loading ? (
          <div className="mt-8 flex flex-col items-center gap-4 rounded-[2rem] bg-white/70 p-12 text-center shadow-soft">
            <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
            <p className="text-sm font-bold text-ink/70">Cargando estado de tu solicitud...</p>
          </div>
        ) : loadError || !shelter ? (
          <div className="mt-8 rounded-[2rem] bg-white/70 p-8 shadow-soft">
            <p className="font-bold text-ink">
              ⚠ {loadError || "No encontramos una solicitud de refugio asociada a esta cuenta."}
            </p>
            <button
              type="button"
              onClick={() => void loadShelter()}
              className={`${secondaryButtonClass} mt-4 max-w-xs`}
            >
              Reintentar
            </button>
          </div>
        ) : (
          <>
            <section
              key={status}
              aria-live="polite"
              style={{ animationDelay: "340ms" }}
              className="anim-fade-up mt-8 rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-10"
            >
              <span
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold ${config.badgeClass}`}
              >
                {config.icon}
                {config.label}
              </span>

              <h2 className="mt-5 font-heading text-3xl font-bold tracking-tight sm:text-4xl">
                {config.title}
              </h2>
              <div className="mt-3 text-base leading-7 text-ink/75">
                <Description status={status} email={user?.email ?? shelter.correo} />
              </div>

              {reasonText && (
                <div className="mt-6 rounded-2xl border-2 border-ink/80 bg-white p-5">
                  <p className="text-sm font-extrabold">{config.reasonTitle}</p>
                  <p className="mt-2 leading-7">{reasonText}</p>
                  <p className="mt-3 text-xs text-ink/55">Mensaje del equipo de PetMatch</p>
                </div>
              )}

              {actionMsg && (
                <p className="mt-6 rounded-2xl bg-cards px-5 py-3.5 text-sm font-bold text-ink">
                  ✓ {actionMsg}
                </p>
              )}

              {actionError && (
                <p
                  role="alert"
                  className="mt-6 rounded-2xl border-2 border-ink/80 bg-white px-5 py-3.5 text-sm font-bold text-ink"
                >
                  ⚠ {actionError}
                </p>
              )}

              {status !== "suspendido" && <Stepper status={status} />}

              {status === "correo" && (
                <div className="mt-8 flex flex-wrap gap-3">
                  {user?.emailConfirmed ? (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => void handleSubmitForReview()}
                      className={`${primaryButtonClass} max-w-xs disabled:opacity-60`}
                    >
                      {actionLoading ? "Enviando..." : "Enviar solicitud a revisión"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => void handleResendEmail()}
                      className={`${primaryButtonClass} max-w-xs disabled:opacity-60`}
                    >
                      {actionLoading ? "Enviando..." : "Reenviar correo de confirmación"}
                    </button>
                  )}
                </div>
              )}

              {status === "informacion" && !editingInfo && (
                <div className="mt-8 max-w-sm">
                  <button
                    type="button"
                    onClick={() => setEditingInfo(true)}
                    className={primaryButtonClass}
                  >
                    Corregir y reenviar solicitud
                  </button>
                </div>
              )}

              {status === "informacion" && editingInfo && (
                <div className="mt-8 space-y-4 rounded-2xl bg-white/80 p-5">
                  <h3 className="font-heading text-xl font-bold">Actualiza los datos del refugio</h3>
                  <TextField
                    id="edit-nombre"
                    label="Nombre del refugio"
                    value={formValues.nombre}
                    onChange={(e) => setFormValues((p) => ({ ...p, nombre: e.target.value }))}
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      id="edit-ciudad"
                      label="Ciudad"
                      value={formValues.ciudad}
                      onChange={(e) => setFormValues((p) => ({ ...p, ciudad: e.target.value }))}
                    />
                    <TextField
                      id="edit-telefono"
                      label="Teléfono"
                      value={formValues.telefono}
                      onChange={(e) => setFormValues((p) => ({ ...p, telefono: e.target.value }))}
                    />
                  </div>
                  <TextField
                    id="edit-direccion"
                    label="Dirección"
                    value={formValues.direccion}
                    onChange={(e) => setFormValues((p) => ({ ...p, direccion: e.target.value }))}
                  />
                  <TextAreaField
                    id="edit-descripcion"
                    label="Descripción"
                    rows={3}
                    value={formValues.descripcion}
                    onChange={(e) => setFormValues((p) => ({ ...p, descripcion: e.target.value }))}
                  />

                  <ShelterRequestFilesEditor
                    documents={documents}
                    photos={photos}
                    documentReplacements={docReplacements}
                    onDocumentReplace={(tipo, file) =>
                      setDocReplacements((prev) => ({ ...prev, [tipo]: file }))
                    }
                    onDocumentReset={(tipo) =>
                      setDocReplacements((prev) => {
                        const copy = { ...prev };
                        delete copy[tipo];
                        return copy;
                      })
                    }
                    photoReplacements={photoReplacements}
                    onPhotoReplace={(photoId, file) =>
                      setPhotoReplacements((prev) => ({ ...prev, [photoId]: file }))
                    }
                    onPhotoReplaceReset={(photoId) =>
                      setPhotoReplacements((prev) => {
                        const copy = { ...prev };
                        delete copy[photoId];
                        return copy;
                      })
                    }
                    addedPhotos={addedPhotos}
                    onAddPhotos={(files) => setAddedPhotos((prev) => [...prev, ...files])}
                    onRemoveAddedPhoto={(index) =>
                      setAddedPhotos((prev) => prev.filter((_, i) => i !== index))
                    }
                    removedPhotoIds={removedPhotoIds}
                    onToggleRemovePhoto={(photoId) =>
                      setRemovedPhotoIds((prev) =>
                        prev.includes(photoId)
                          ? prev.filter((id) => id !== photoId)
                          : [...prev, photoId]
                      )
                    }
                    disabled={actionLoading}
                  />

                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => void handleSaveAndResubmit()}
                      className={`${primaryButtonClass} max-w-xs disabled:opacity-60`}
                    >
                      {actionLoading ? "Reenviando..." : "Guardar y reenviar"}
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => {
                        resetFileChanges();
                        setActionError(null);
                        setEditingInfo(false);
                      }}
                      className={`${secondaryButtonClass} max-w-40`}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              {status === "activo" && (
                <div className="mt-8 max-w-sm">
                  <button
                    type="button"
                    onClick={() => navigate("/refugio/inicio")}
                    className={primaryButtonClass}
                  >
                    Ir al panel de mi refugio
                  </button>
                </div>
              )}

              {(status === "rechazado" || status === "suspendido") && (
                <p className="mt-8 text-sm leading-6 text-ink/70">
                  ¿Tienes dudas? Escríbenos a{" "}
                  <a
                    href="mailto:hola@petmatch.mx"
                    className="font-extrabold text-ink underline underline-offset-4"
                  >
                    hola@petmatch.mx
                  </a>
                  .
                </p>
              )}
            </section>

            <section
              aria-labelledby="datos-solicitud"
              style={{ animationDelay: "440ms" }}
              className="anim-fade-up mt-6 rounded-[2rem] bg-white/50 p-6 sm:p-8"
            >
              <h2 id="datos-solicitud" className="font-heading text-2xl font-bold">
                Datos de tu solicitud
              </h2>
              <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                {[
                  ["Refugio", shelter.nombre],
                  ["Ciudad", shelter.ciudad],
                  ["Responsable", shelter.nombre_responsable],
                  ["Correo de acceso", user?.email ?? shelter.correo],
                  ["Fecha de envío", formatDate(shelter.enviada_en ?? shelter.creado_en)],
                ].map(([term, value]) => (
                  <div key={term}>
                    <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                      {term}
                    </dt>
                    <dd className="mt-1 break-words font-bold">{value}</dd>
                  </div>
                ))}
              </dl>

              {!editingInfo && (
                <div className="mt-8 border-t border-ink/10 pt-8">
                  <RequestFiles documents={documents} photos={photos} />
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}