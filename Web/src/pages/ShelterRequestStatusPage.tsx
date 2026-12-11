import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import PanelHeader from "@/components/panel/PanelHeader";
import { primaryButtonClass } from "@/components/auth/styles";
import ResubmitShelterInfoForm from "@/components/registro/ResubmitShelterInfoForm";
import { useAuth, type ShelterStatus } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { apiRequest } from "@/lib/api";
import { DOCUMENT_TYPE_LABEL, mapEnumLabel } from "@/lib/mappers";
import type { ShelterDocumentRecord } from "@/lib/types";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/* Estados del refugio (RN-01). */
type StatusKey = "correo" | "pendiente" | "informacion" | "rechazado" | "activo" | "suspendido";

function mapShelterStatus(estado?: ShelterStatus): StatusKey {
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
    default:
      return "pendiente";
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
          Te enviamos un enlace a <strong className="break-all">{email}</strong>. Es de un solo
          uso y vence en 1 hora. Mientras no lo confirmes, tu solicitud no llega al equipo de
          PetMatch.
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
  const { shelter, user, profile, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [editingInfo, setEditingInfo] = useState(false);
  const [documents, setDocuments] = useState<ShelterDocumentRecord[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);

  const loadDocuments = useCallback(async (refugioId: string) => {
    setLoadingDocs(true);
    try {
      const { data, error } = await supabase
        .from("documentos_refugio")
        .select("*")
        .eq("refugio_id", refugioId)
        .order("subido_en", { ascending: true });
      if (!error && data) {
        setDocuments(data as ShelterDocumentRecord[]);
      }
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    if (shelter?.id) {
      void loadDocuments(shelter.id);
    } else {
      setDocuments([]);
    }
  }, [shelter?.id, loadDocuments]);

  async function openDocument(doc: ShelterDocumentRecord) {
    const { data, error } = await supabase.storage
      .from("refugio-documentos")
      .createSignedUrl(doc.storage_path, 300);
    if (error || !data?.signedUrl) {
      setNotice({ kind: "error", text: "No se pudo abrir el archivo en este momento." });
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  if (!shelter) {
    return (
      <div className="min-h-screen overflow-x-hidden bg-linear-to-br from-cards to-cards-2 text-ink">
        <PanelHeader />
        <main className="mx-auto max-w-3xl px-6 pb-20 pt-10 text-center sm:px-10">
          <div className="rounded-[2rem] bg-white/70 p-10 shadow-soft">
            <h1 className="font-heading text-3xl font-bold">No encontramos tu refugio</h1>
            <p className="mt-3 text-ink/70">Aún no hay una solicitud de refugio asociada a esta cuenta.</p>
            <Link to="/registro-refugio" className={`${primaryButtonClass} mt-6 inline-flex max-w-xs`}>
              Registrar refugio
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const status = mapShelterStatus(shelter.estado);
  const config = STATUSES[status];
  const email = user?.email || shelter.correo;
  const sentDateRaw = shelter.enviada_en || shelter.creado_en;
  const sentOn = sentDateRaw ? dateFormat.format(new Date(sentDateRaw)) : "—";

  async function handleResendEmail() {
    setBusy(true);
    setNotice(null);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/confirmar-correo`,
        },
      });
      if (error) throw error;
      setNotice({ kind: "ok", text: `Enviamos un nuevo enlace de confirmación a ${email}.` });
    } catch (err) {
      setNotice({ kind: "error", text: err instanceof Error ? err.message : "No se pudo reenviar el correo." });
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitToReview() {
    setBusy(true);
    setNotice(null);
    try {
      await apiRequest("/auth/submit-shelter-request", { method: "POST" });
      await refreshProfile();
      setNotice({ kind: "ok", text: "Tu solicitud fue enviada a revisión." });
    } catch (err) {
      setNotice({ kind: "error", text: err instanceof Error ? err.message : "No se pudo enviar la solicitud." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-linear-to-br from-cards to-cards-2 text-ink">
      <PanelHeader userLabel={`${profile?.rol === "admin_refugio" ? "Admin de Refugio" : "Representante"} · ${shelter.nombre_responsable}`} />

      <main className="mx-auto max-w-3xl px-6 pb-20 pt-4 sm:px-10">
        <p className="anim-fade-up eyebrow text-ink/70" style={{ animationDelay: "100ms" }}>Mi solicitud</p>
        <h1 style={{ animationDelay: "180ms" }} className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl">
          Estado de tu solicitud
        </h1>
        <p style={{ animationDelay: "260ms" }} className="anim-fade-up mt-3 text-base leading-7 text-ink/70">
          Registro del refugio <strong>{shelter.nombre}</strong>
        </p>

        {notice && (
          <p role={notice.kind === "error" ? "alert" : "status"} className={`mt-6 rounded-2xl px-5 py-3 text-sm font-bold ${notice.kind === "error" ? "bg-ink text-background" : "bg-accent text-ink"}`}>
            {notice.text}
          </p>
        )}

        <section key={status} aria-live="polite" style={{ animationDelay: "340ms" }} className="anim-fade-up mt-8 rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-10">
          <span className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold ${config.badgeClass}`}>
            {config.icon}
            {config.label}
          </span>

          <h2 className="mt-5 font-heading text-3xl font-bold tracking-tight sm:text-4xl">{config.title}</h2>
          <div className="mt-3 text-base leading-7 text-ink/75">
            <Description status={status} email={email} />
          </div>

          {shelter.motivo_estado && config.reasonTitle && (
            <div className="mt-6 rounded-2xl border-2 border-ink/80 bg-white p-5">
              <p className="text-sm font-extrabold">{config.reasonTitle}</p>
              <p className="mt-2 leading-7">{shelter.motivo_estado}</p>
              <p className="mt-3 text-xs text-ink/55">Mensaje del equipo de PetMatch</p>
            </div>
          )}

          {status !== "suspendido" && <Stepper status={status} />}

          <div className="mt-8 max-w-sm space-y-3">
            {status === "correo" && (user?.email_confirmed_at ? (
              <button type="button" disabled={busy} onClick={handleSubmitToReview} className={primaryButtonClass}>
                {busy ? "Enviando..." : "Enviar solicitud a revisión"}
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={handleResendEmail} className={primaryButtonClass}>
                {busy ? "Reenviando..." : "Reenviar correo de confirmación"}
              </button>
            ))}

            {status === "informacion" && !editingInfo && (
              <button type="button" onClick={() => setEditingInfo(true)} className={primaryButtonClass}>
                Corregir y reenviar solicitud
              </button>
            )}

            {status === "activo" && (
              <Link to="/refugio/inicio" className={primaryButtonClass}>Ir al panel de mi refugio</Link>
            )}
          </div>

          {status === "informacion" && editingInfo && (
            <ResubmitShelterInfoForm
              shelter={shelter}
              documents={documents}
              onCancel={() => setEditingInfo(false)}
              onError={(msg) => setNotice({ kind: "error", text: msg })}
              onSuccess={async () => {
                await refreshProfile();
                await loadDocuments(shelter.id);
                setEditingInfo(false);
                setNotice({ kind: "ok", text: "Correcciones enviadas. Tu solicitud volvió a revisión." });
              }}
            />
          )}

          {(status === "rechazado" || status === "suspendido") && (
            <p className="mt-8 text-sm leading-6 text-ink/70">
              ¿Tienes dudas? Escríbenos a{" "}
              <a href="mailto:hola@petmatch.mx" className="font-extrabold text-ink underline underline-offset-4">hola@petmatch.mx</a>.
            </p>
          )}
        </section>

        <section aria-labelledby="datos-solicitud" style={{ animationDelay: "440ms" }} className="anim-fade-up mt-6 rounded-[2rem] bg-white/50 p-6 sm:p-8">
          <h2 id="datos-solicitud" className="font-heading text-2xl font-bold">Datos de tu solicitud</h2>
          <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {[
              ["Refugio", shelter.nombre],
              ["Ciudad", shelter.ciudad],
              ["Dirección", shelter.direccion],
              ["Teléfono", shelter.telefono],
              ["Responsable", shelter.nombre_responsable],
              ["Correo de acceso", email],
              ["Fecha de envío", sentOn],
            ].map(([term, value]) => (
              <div key={term}>
                <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">{term}</dt>
                <dd className="mt-1 break-words font-bold">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-6 border-t border-ink/15 pt-5">
            <h3 className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
              Documentos y fotos enviados ({documents.length})
            </h3>
            {loadingDocs ? (
              <p className="mt-2 text-sm text-ink/65">Cargando archivos...</p>
            ) : documents.length === 0 ? (
              <p className="mt-2 text-sm text-ink/65">No se encontraron documentos registrados.</p>
            ) : (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {documents.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-white/80 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold">{doc.nombre_archivo}</p>
                      <p className="text-xs text-ink/65">
                        {mapEnumLabel(DOCUMENT_TYPE_LABEL, doc.tipo)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openDocument(doc)}
                      className="shrink-0 rounded-full bg-ink/10 px-3 py-1.5 text-xs font-extrabold text-ink transition hover:bg-ink hover:text-background"
                    >
                      Ver
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}