import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import SuperAdminLayout from "@/components/panel/SuperAdminLayout";
import DecisionPanel, { type Decision } from "@/components/panel/DecisionPanel";
import RequestFiles from "@/components/panel/RequestFiles";
import { fetchShelterRequestDetail, resolveShelterRequest } from "@/services/superadmin.service";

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
  const queryClient = useQueryClient();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["superadmin", "shelter-request-detail", id],
    queryFn: () => fetchShelterRequestDetail(id),
    enabled: Boolean(id),
  });

  const resolveMutation = useMutation({
    mutationFn: async (d: Decision) => {
      setMutationError(null);
      await resolveShelterRequest(id, d.action, d.text);
    },
    onSuccess: (_, d) => {
      setDecision(d);
      void queryClient.invalidateQueries({ queryKey: ["superadmin", "pending-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["superadmin", "active-shelters"] });
      void queryClient.invalidateQueries({ queryKey: ["superadmin", "shelter-request-detail", id] });
      void queryClient.invalidateQueries({ queryKey: ["superadmin", "dashboard-stats"] });
    },
    onError: (err: Error) => {
      setMutationError(err.message || "No se pudo procesar la decisión.");
    },
  });

  if (isLoading) {
    return (
      <SuperAdminLayout>
        <div className="flex flex-col items-center justify-center gap-3 px-4 py-20 text-center">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Cargando detalles de la solicitud...</p>
        </div>
      </SuperAdminLayout>
    );
  }

  if (isError || !data?.shelter) {
    return (
      <SuperAdminLayout>
        <div role="status" className="rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft">
          <h1 className="font-heading text-3xl font-bold">No encontramos esta solicitud</h1>
          <p className="mx-auto mt-3 max-w-md leading-7 text-ink/70">
            {isError && error instanceof Error
              ? error.message
              : "Puede que ya se haya resuelto o que el enlace no sea correcto."}
          </p>
          <div className="mt-8 flex justify-center gap-3">
            {isError && (
              <button
                type="button"
                onClick={() => void refetch()}
                className="rounded-full border-2 border-ink/80 px-6 py-3 font-extrabold transition hover:bg-white"
              >
                Reintentar
              </button>
            )}
            <Link
              to="/admin/solicitudes"
              className="inline-flex rounded-full bg-ink px-6 py-3 font-extrabold text-background transition hover:bg-ink/85"
            >
              Volver a solicitudes
            </Link>
          </div>
        </div>
      </SuperAdminLayout>
    );
  }

  const { shelter, documents, photos } = data;
  const result = decision ? RESULTS[decision.action] : null;

  const fields: { label: string; value: string }[] = [
    { label: "Responsable", value: shelter.nombre_responsable },
    { label: "Correo", value: shelter.correo },
    { label: "Teléfono", value: shelter.telefono },
    { label: "Ciudad", value: shelter.ciudad },
    { label: "Dirección", value: shelter.direccion },
  ];

  const sentDate = shelter.enviada_en ?? shelter.creado_en;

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
            Enviada el {dateFormat.format(new Date(sentDate))}
          </p>
        </div>
        <span className="anim-fade-up inline-flex items-center rounded-full bg-accent px-4 py-2 text-sm font-extrabold">
          {result
            ? result.badge
            : shelter.estado === "activo"
            ? "Aprobada"
            : shelter.estado === "rechazado"
            ? "Rechazada"
            : shelter.estado === "informacion_adicional_requerida"
            ? "Información requerida"
            : "Pendiente de verificación"}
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
          ) : shelter.estado !== "pendiente_verificacion" ? (
            <div role="status" className="rounded-[2rem] bg-white/70 p-8 shadow-soft backdrop-blur">
              <span className="flex size-14 items-center justify-center rounded-full bg-accent text-2xl font-bold">
                ✓
              </span>
              <h2 className="mt-5 font-heading text-2xl font-bold">Solicitud ya resuelta</h2>
              <p className="mt-2 text-sm leading-6 text-ink/75">
                Esta solicitud ya fue atendida y se encuentra en estado <strong>{shelter.estado}</strong>.
              </p>
              {shelter.motivo_estado && (
                <blockquote className="mt-4 rounded-2xl bg-cards-2/40 p-4 text-sm leading-6">
                  {shelter.motivo_estado}
                </blockquote>
              )}
              <Link
                to="/admin/solicitudes"
                className="mt-7 flex w-full items-center justify-center rounded-full bg-ink px-6 py-4 font-extrabold text-background transition hover:-translate-y-0.5 hover:bg-ink/85"
              >
                Volver a solicitudes
              </Link>
            </div>
          ) : (
            <DecisionPanel
              shelterName={shelter.nombre}
              email={shelter.correo}
              isSubmitting={resolveMutation.isPending}
              error={mutationError}
              onDecide={(d) => resolveMutation.mutate(d)}
            />
          )}
        </aside>
      </div>
    </SuperAdminLayout>
  );
}
