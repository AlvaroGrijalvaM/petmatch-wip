import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import SuperAdminLayout from "@/components/panel/SuperAdminLayout";
import DecisionPanel, { type Decision } from "@/components/panel/DecisionPanel";
import RequestFiles, { type RequestFileItem } from "@/components/panel/RequestFiles";
import { supabase } from "@/lib/supabase";
import { SHELTER_STATUS_LABEL, mapEnumLabel } from "@/lib/mappers";
import type { ShelterDocumentRecord, ShelterRecord } from "@/lib/types";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const backLinkClass =
  "inline-flex items-center gap-2 text-sm font-extrabold underline-offset-4 hover:underline";

const RESULTS = {
  approve: {
    badge: "Aprobada",
    icon: "✓",
    title: "Solicitud aprobada",
    text: (shelter: string, email: string) =>
      `${shelter} ya es un refugio activo. Avisamos a ${email}.`,
  },
  reject: {
    badge: "Rechazada",
    icon: "✕",
    title: "Solicitud rechazada",
    text: (_shelter: string, email: string) =>
      `Enviamos el motivo a ${email}. El representante lo verá en el estado de su solicitud.`,
  },
  info: {
    badge: "Información solicitada",
    icon: "✎",
    title: "Mensaje enviado",
    text: (_shelter: string, email: string) =>
      `Enviamos tu mensaje a ${email}. La solicitud sigue abierta hasta que el refugio la corrija y la reenvíe.`,
  },
} as const;

export default function RequestDetailPage() {
  const { id = "" } = useParams();
  const [shelter, setShelter] = useState<ShelterRecord | null>(null);
  const [documents, setDocuments] = useState<RequestFileItem[]>([]);
  const [photos, setPhotos] = useState<RequestFileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);

  useEffect(() => {
    let active = true;

    async function loadDetail() {
      if (!id) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setLoadError(null);
      try {
        const [shelterRes, docsRes] = await Promise.all([
          supabase.from("refugios").select("*").eq("id", id).maybeSingle(),
          supabase
            .from("documentos_refugio")
            .select("*")
            .eq("refugio_id", id)
            .order("subido_en", { ascending: true }),
        ]);

        if (!active) return;
        if (shelterRes.error) throw shelterRes.error;
        if (docsRes.error) throw docsRes.error;

        const shelterRow = (shelterRes.data as ShelterRecord | null) ?? null;
        setShelter(shelterRow);

        const rawDocs = (docsRes.data ?? []) as ShelterDocumentRecord[];
        const signedFiles: RequestFileItem[] = await Promise.all(
          rawDocs.map(async (doc) => {
            const [viewRes, dlRes] = await Promise.all([
              supabase.storage.from("refugio-documentos").createSignedUrl(doc.storage_path, 3600),
              supabase.storage
                .from("refugio-documentos")
                .createSignedUrl(doc.storage_path, 3600, { download: doc.nombre_archivo }),
            ]);

            return {
              id: doc.id,
              tipo: doc.tipo,
              fileName: doc.nombre_archivo,
              mimeType: doc.mime_type,
              sizeBytes: doc.tamano_bytes,
              url: viewRes.data?.signedUrl ?? null,
              downloadUrl: dlRes.data?.signedUrl ?? viewRes.data?.signedUrl ?? null,
            };
          }),
        );

        if (!active) return;
        setDocuments(signedFiles.filter((f) => f.tipo !== "foto"));
        setPhotos(signedFiles.filter((f) => f.tipo === "foto"));
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "No pudimos cargar los datos de la solicitud.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDetail();
    return () => {
      active = false;
    };
  }, [id]);

  async function handleDecide(nextDecision: Decision) {
    if (!shelter) return;
    setSubmitting(true);
    setDecisionError(null);
    try {
      const nextStatus =
        nextDecision.action === "approve"
          ? "activo"
          : nextDecision.action === "reject"
            ? "rechazado"
            : "informacion_adicional_requerida";

      const payload =
        nextDecision.action === "approve"
          ? { estado: nextStatus }
          : { estado: nextStatus, motivo_estado: nextDecision.text?.trim() || null };

      const { data, error } = await supabase
        .from("refugios")
        .update(payload)
        .eq("id", shelter.id)
        .select()
        .single();

      if (error) throw error;
      setShelter(data as ShelterRecord);
      setDecision(nextDecision);
    } catch (err) {
      setDecisionError(
        err instanceof Error ? err.message : "No pudimos guardar tu decisión. Intenta de nuevo.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <SuperAdminLayout>
        <div role="status" className="rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft">
          <p className="font-heading text-2xl font-bold">Cargando solicitud...</p>
        </div>
      </SuperAdminLayout>
    );
  }

  if (loadError || !shelter) {
    return (
      <SuperAdminLayout>
        <div role="status" className="rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft">
          <h1 className="font-heading text-3xl font-bold">
            {loadError ? "No pudimos cargar esta solicitud" : "No encontramos esta solicitud"}
          </h1>
          <p className="mx-auto mt-3 max-w-md leading-7 text-ink/70">
            {loadError || "Puede que ya se haya resuelto o que el enlace no sea correcto."}
          </p>
          <Link
            to="/admin/solicitudes"
            className="mt-8 inline-flex rounded-full bg-ink px-6 py-3 font-extrabold text-background transition hover:bg-ink/85"
          >
            Volver a solicitudes
          </Link>
        </div>
      </SuperAdminLayout>
    );
  }

  const result = decision ? RESULTS[decision.action] : null;
  const sentAt = shelter.enviada_en ?? shelter.creado_en;
  const canDecide = shelter.estado === "pendiente_verificacion";

  const fields: { label: string; value: string }[] = [
    { label: "Responsable", value: shelter.nombre_responsable },
    { label: "Correo", value: shelter.correo },
    { label: "Teléfono", value: shelter.telefono },
    { label: "Ciudad", value: shelter.ciudad },
    { label: "Dirección", value: shelter.direccion },
  ];

  return (
    <SuperAdminLayout>
      <Link to="/admin/solicitudes" className={backLinkClass}>
        <span aria-hidden="true">←</span> Volver a solicitudes
      </Link>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="anim-fade-up eyebrow text-ink/70">Solicitud de registro</p>
          <h1
            style={{ animationDelay: "80ms" }}
            className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
          >
            {shelter.nombre}
          </h1>
          <p style={{ animationDelay: "160ms" }} className="anim-fade-up mt-3 text-ink/70">
            Enviada el {dateFormat.format(new Date(sentAt))}
          </p>
        </div>
        <span className="anim-fade-up inline-flex items-center rounded-full bg-accent px-4 py-2 text-sm font-extrabold">
          {result ? result.badge : mapEnumLabel(SHELTER_STATUS_LABEL, shelter.estado)}
        </span>
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div
          style={{ animationDelay: "240ms" }}
          className="anim-fade-up space-y-10 rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
        >
          <section aria-labelledby="data-title">
            <h2 id="data-title" className="font-heading text-2xl font-bold">
              Datos del refugio
            </h2>
            <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {fields.map((field) => (
                <div key={field.label} className={field.label === "Dirección" ? "sm:col-span-2" : ""}>
                  <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                    {field.label}
                  </dt>
                  <dd className="mt-1 break-words font-semibold">{field.value}</dd>
                </div>
              ))}
              <div className="sm:col-span-2">
                <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                  Descripción
                </dt>
                <dd className="mt-1 leading-7 text-ink/85">{shelter.descripcion}</dd>
              </div>
            </dl>
          </section>

          <RequestFiles documents={documents} photos={photos} />
        </div>

        <aside style={{ animationDelay: "320ms" }} className="anim-fade-up lg:sticky lg:top-6">
          {result && decision ? (
            <div role="status" className="rounded-[2rem] bg-white/70 p-8 shadow-soft backdrop-blur">
              <span className="flex size-14 items-center justify-center rounded-full bg-accent text-2xl font-bold">
                <span aria-hidden="true">{result.icon}</span>
              </span>
              <h2 className="mt-5 font-heading text-3xl font-bold">{result.title}</h2>
              <p className="mt-2 leading-7 text-ink/75">
                {result.text(shelter.nombre, shelter.correo)}
              </p>
              {decision.text && (
                <blockquote className="mt-4 rounded-2xl bg-cards-2/40 p-4 text-sm leading-6">
                  {decision.text}
                </blockquote>
              )}
              <Link
                to="/admin/solicitudes"
                className="mt-7 flex w-full items-center justify-center rounded-full bg-ink px-6 py-4 font-extrabold text-background transition hover:-translate-y-0.5 hover:bg-ink/85"
              >
                Volver a solicitudes
              </Link>
            </div>
          ) : canDecide ? (
            <DecisionPanel
              shelterName={shelter.nombre}
              email={shelter.correo}
              submitting={submitting}
              error={decisionError}
              onDecide={handleDecide}
            />
          ) : (
            <div className="rounded-[2rem] bg-white/70 p-8 shadow-soft backdrop-blur">
              <p className="eyebrow text-ink/70">Estado actual</p>
              <h2 className="mt-2 font-heading text-2xl font-bold">
                {mapEnumLabel(SHELTER_STATUS_LABEL, shelter.estado)}
              </h2>
              <p className="mt-3 text-sm leading-6 text-ink/75">
                {shelter.estado === "informacion_adicional_requerida"
                  ? "Ya solicitaste información adicional. Cuando el representante envíe sus correcciones, la solicitud volverá a Pendiente de verificación."
                  : "Esta solicitud ya fue resuelta y no admite nuevas acciones desde aquí."}
              </p>
              {shelter.motivo_estado && (
                <blockquote className="mt-4 rounded-2xl bg-cards-2/40 p-4 text-sm leading-6">
                  <strong>Motivo registrado:</strong> {shelter.motivo_estado}
                </blockquote>
              )}
              <Link
                to="/admin/solicitudes"
                className="mt-6 flex w-full items-center justify-center rounded-full bg-ink px-6 py-4 font-extrabold text-background transition hover:-translate-y-0.5 hover:bg-ink/85"
              >
                Volver a solicitudes
              </Link>
            </div>
          )}
        </aside>
      </div>
    </SuperAdminLayout>
  );
}
