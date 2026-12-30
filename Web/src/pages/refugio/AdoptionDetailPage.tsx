import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ShelterAdminLayout from "@/components/panel/ShelterAdminLayout";
import AdoptionDecisionPanel, { type AdoptionDecision } from "@/components/panel/AdoptionDecisionPanel";
import AdoptionInterviewCard, { InterviewHistory } from "@/components/panel/AdoptionInterviewCard";
import ContractCard from "@/components/panel/ContractCard";
import DeliveryCard from "@/components/panel/DeliveryCard";
import { useAuthStore } from "@/store/useAuthStore";
import {
  COMPROMISO_COMPAT_LABEL,
  decideAdoptionRequest,
  ESPACIO_COMPAT_LABEL,
  ESTADO_SOLICITUD_BADGE,
  ESTADO_SOLICITUD_LABEL,
  EXPERIENCIA_COMPAT_LABEL,
  fetchAdoptionDetail,
  fetchShelterScheduledInterviews,
  TIPO_VIVIENDA_LABEL,
} from "@/services/adoptions.service";
import { MIN_CRITERIA } from "@/lib/compatibilidad";
import type { EstadoSolicitud } from "@/types/database";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const dayFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const modifiedDateFormat = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Hermosillo",
});

const backLinkClass = "inline-flex items-center gap-2 text-sm font-extrabold underline-offset-4 hover:underline";

function isActivePreDecision(estado: EstadoSolicitud): boolean {
  return (
    estado === "pendiente" ||
    estado === "entrevista_programada" ||
    estado === "entrevista_realizada"
  );
}

export default function AdoptionDetailPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const refugioId = useAuthStore((state) => state.refugio?.id ?? "");
  const [decideError, setDecideError] = useState<string | null>(null);

  const {
    data: detail,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["refugio", "adoption-detail", id],
    queryFn: () => fetchAdoptionDetail(id),
    enabled: Boolean(id),
  });

  const { data: scheduledInterviews = [] } = useQuery({
    queryKey: ["refugio", "scheduled-interviews", refugioId],
    queryFn: () => fetchShelterScheduledInterviews(refugioId),
    enabled: Boolean(refugioId),
  });

  const decideMutation = useMutation({
    mutationFn: async (next: AdoptionDecision) => {
      setDecideError(null);
      await decideAdoptionRequest({
        solicitudId: id,
        action: next.action,
        motivo: next.text,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["refugio", "adoption-detail", id] });
      if (refugioId) {
        void queryClient.invalidateQueries({ queryKey: ["refugio", "adoptions", refugioId] });
        void queryClient.invalidateQueries({ queryKey: ["refugio", "deliveries", refugioId] });
        void queryClient.invalidateQueries({ queryKey: ["refugio", "pets", refugioId] });
        void queryClient.invalidateQueries({ queryKey: ["refugio", "scheduled-interviews", refugioId] });
        void queryClient.invalidateQueries({ queryKey: ["refugio", "interviews", refugioId] });
        void queryClient.invalidateQueries({ queryKey: ["refugio", "interview-candidates", refugioId] });
      }
    },
    onError: (err: Error) => {
      setDecideError(err.message || "No se pudo registrar la decisión.");
    },
  });

  if (isLoading) {
    return (
      <ShelterAdminLayout>
        <Link to="/refugio/adopciones" className={backLinkClass}>
          <span aria-hidden="true">←</span> Volver a adopciones
        </Link>
        <div className="mt-8 flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Cargando detalle de la solicitud...</p>
        </div>
      </ShelterAdminLayout>
    );
  }

  if (isError) {
    return (
      <ShelterAdminLayout>
        <Link to="/refugio/adopciones" className={backLinkClass}>
          <span aria-hidden="true">←</span> Volver a adopciones
        </Link>
        <div role="alert" className="mt-8 rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft backdrop-blur">
          <p className="font-bold text-ink">
            ⚠ {error instanceof Error ? error.message : "No se pudo cargar la solicitud."}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-4 rounded-full border-2 border-ink/80 px-5 py-2.5 text-sm font-extrabold transition hover:bg-white"
          >
            Reintentar
          </button>
        </div>
      </ShelterAdminLayout>
    );
  }

  if (!detail) {
    return (
      <ShelterAdminLayout>
        <div role="status" className="rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft">
          <h1 className="font-heading text-3xl font-bold">No encontramos esta solicitud</h1>
          <p className="mx-auto mt-3 max-w-md leading-7 text-ink/70">
            Puede que el enlace no sea correcto o que la solicitud no sea de tu refugio.
          </p>
          <Link
            to="/refugio/adopciones"
            className="mt-8 inline-flex rounded-full bg-ink px-6 py-3 font-extrabold text-background transition hover:bg-ink/85"
          >
            Volver a adopciones
          </Link>
        </div>
      </ShelterAdminLayout>
    );
  }

  const petName = detail.pet.nombre;
  const adopterName = detail.adopter.nombre;
  const profile = detail.adopterProfile;
  const compat = detail.compatibility;
  const metCount = compat?.cumplidos ?? 0;
  const compatible = metCount >= MIN_CRITERIA;

  const interviewDone = detail.interviews.some(
    (i) => i.tipo === "adopcion" && i.estado === "realizada" && i.valoracion === "favorable"
  );

  const delivered = detail.estado === "aprobada" && detail.delivery !== null;
  const badgeLabel = delivered ? "Entregada" : ESTADO_SOLICITUD_LABEL[detail.estado];
  const badgeClass = delivered ? "bg-ink text-background" : ESTADO_SOLICITUD_BADGE[detail.estado];

  const answers = [
    {
      label: "Tipo de vivienda",
      value: profile ? TIPO_VIVIENDA_LABEL[profile.tipo_vivienda] : "No registrado",
    },
    {
      label: "Personas en el hogar",
      value: profile ? String(profile.personas_hogar) : "—",
    },
    {
      label: "Acepta el seguimiento",
      value: detail.acepta_seguimiento ? "Sí" : "No",
    },
    {
      label: "Domicilio",
      value: profile
        ? `${profile.calle_numero}, Col. ${profile.colonia}, ${profile.ciudad}, C.P. ${profile.codigo_postal}`
        : "Sin domicilio registrado",
    },
  ];

  const criteriaRows = [
    {
      key: "space",
      label: "Espacio",
      required: `Mínimo: ${ESPACIO_COMPAT_LABEL[detail.pet.req_espacio_min]}`,
      offered: profile ? ESPACIO_COMPAT_LABEL[profile.espacio] : "Sin perfil registrado",
      met: compat?.espacio_cumple ?? false,
    },
    {
      key: "hours",
      label: "Tiempo en casa",
      required: `Mínimo ${detail.pet.req_horas_min} h al día`,
      offered: profile ? `${profile.horas_en_casa} h al día` : "Sin perfil registrado",
      met: compat?.tiempo_cumple ?? false,
    },
    {
      key: "experience",
      label: "Experiencia previa",
      required: `Requerida: ${EXPERIENCIA_COMPAT_LABEL[detail.pet.req_experiencia].toLowerCase()}`,
      offered: profile ? EXPERIENCIA_COMPAT_LABEL[profile.experiencia] : "Sin perfil registrado",
      met: compat?.experiencia_cumple ?? false,
    },
    {
      key: "commitment",
      label: "Compromiso",
      required: `Exigido: ${COMPROMISO_COMPAT_LABEL[detail.pet.req_compromiso].toLowerCase()}`,
      offered: profile ? COMPROMISO_COMPAT_LABEL[profile.compromiso] : "Sin perfil registrado",
      met: compat?.compromiso_cumple ?? false,
    },
    {
      key: "children",
      label: "Niños",
      required: detail.pet.compatible_ninos ? "Compatible con niños" : "No compatible con niños",
      offered: profile
        ? profile.hay_ninos
          ? "Hay niños en casa"
          : "No hay niños en casa"
        : "Sin perfil registrado",
      met: compat?.ninos_cumple ?? false,
    },
    {
      key: "pets",
      label: "Otras mascotas",
      required: detail.pet.compatible_otras_mascotas
        ? "Compatible con otras mascotas"
        : "No compatible con otras mascotas",
      offered: profile
        ? profile.tiene_otras_mascotas
          ? "Tiene otras mascotas"
          : "No tiene otras mascotas"
        : "Sin perfil registrado",
      met: compat?.mascotas_cumple ?? false,
    },
  ];

  return (
    <ShelterAdminLayout>
      <Link to="/refugio/adopciones" className={backLinkClass}>
        <span aria-hidden="true">←</span> Volver a adopciones
      </Link>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="anim-fade-up eyebrow text-ink/70">Solicitud de adopción</p>
          <h1
            style={{ animationDelay: "80ms" }}
            className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
          >
            {adopterName} quiere adoptar a {petName}
          </h1>
          <p style={{ animationDelay: "160ms" }} className="anim-fade-up mt-3 text-ink/70">
            Enviada el {dateFormat.format(new Date(detail.creado_en))}
          </p>
        </div>
        <span className={`anim-fade-up inline-flex rounded-full px-4 py-2 text-sm font-extrabold ${badgeClass}`}>
          {badgeLabel}
        </span>
      </div>

      <div className="mt-8 grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div
          style={{ animationDelay: "240ms" }}
          className="anim-fade-up space-y-10 rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
        >
          <section aria-labelledby="answers-title">
            <h2 id="answers-title" className="font-heading text-2xl font-bold">
              Respuestas del adoptante
            </h2>
            <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {answers.map((a) => (
                <div key={a.label}>
                  <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">{a.label}</dt>
                  <dd className="mt-1 break-words font-semibold">{a.value}</dd>
                </div>
              ))}
              <div className="sm:col-span-2">
                <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                  Motivo para adoptar
                </dt>
                <dd className="mt-1 leading-7 text-ink/85">{detail.motivo_adopcion}</dd>
              </div>
            </dl>
          </section>

          <section aria-labelledby="criteria-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="criteria-title" className="font-heading text-2xl font-bold">
                Compatibilidad
              </h2>
              <span
                className={`rounded-full px-4 py-1.5 text-sm font-extrabold ${
                  compatible ? "bg-accent" : "bg-ink text-background"
                }`}
              >
                Cumple {metCount} de 6
              </span>
            </div>

            {compat?.perfil_modificado && compat.perfil_actualizado_en && (
              <p
                role="status"
                className="mt-3 rounded-2xl border-2 border-ink/20 bg-amber-50 px-4 py-3 text-sm font-bold text-ink"
              >
                ⚠ Perfil modificado el {modifiedDateFormat.format(new Date(compat.perfil_actualizado_en))}: el
                adoptante actualizó su perfil después de enviar la solicitud. La evaluación refleja su perfil
                vigente.
              </p>
            )}

            <p className="mt-2 text-sm leading-6 text-ink/70">
              Lo que pide {petName} contra el perfil vigente de {adopterName}.{" "}
              {compatible
                ? `Cumple el mínimo de ${MIN_CRITERIA} criterios.`
                : `No llega al mínimo de ${MIN_CRITERIA} criterios.`}
            </p>
            <ul className="mt-4 space-y-3">
              {criteriaRows.map((c) => (
                <li key={c.key} className="flex items-start gap-4 rounded-2xl bg-white p-4">
                  {/* El resultado va con símbolo y texto, no solo con color. */}
                  <span
                    aria-hidden="true"
                    className={`flex size-9 shrink-0 items-center justify-center rounded-full text-lg font-bold ${
                      c.met ? "bg-accent" : "bg-ink text-background"
                    }`}
                  >
                    {c.met ? "✓" : "✕"}
                  </span>
                  <div className="min-w-0">
                    <p className="font-extrabold">
                      {c.label}{" "}
                      <span className="font-semibold text-ink/70">· {c.met ? "Cumple" : "No cumple"}</span>
                    </p>
                    <p className="mt-1 text-sm text-ink/70">Pide: {c.required}</p>
                    <p className="text-sm text-ink/70">Ofrece: {c.offered}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <InterviewHistory interviews={detail.interviews} />
        </div>

        <aside style={{ animationDelay: "320ms" }} className="anim-fade-up">
          {isActivePreDecision(detail.estado) ? (
            <div className="space-y-6">
              <AdoptionInterviewCard detail={detail} scheduledInterviews={scheduledInterviews} />
              <AdoptionDecisionPanel
                adopter={adopterName}
                pet={petName}
                canApprove={detail.pet.estado === "disponible"}
                interviewDone={interviewDone}
                isSubmitting={decideMutation.isPending}
                error={decideError}
                onDecide={(next) => decideMutation.mutate(next)}
              />
            </div>
          ) : (
            <div className="space-y-6">
              <div role="status" className="rounded-[2rem] bg-white/70 p-8 shadow-soft backdrop-blur">
                <h2 className="font-heading text-3xl font-bold">
                  {delivered && "Adopción concretada"}
                  {detail.estado === "aprobada" && !delivered && "Solicitud aprobada"}
                  {detail.estado === "rechazada" && "Solicitud rechazada"}
                  {detail.estado === "cancelada" && "Adopción cancelada"}
                </h2>
                <p className="mt-2 leading-7 text-ink/75">
                  {delivered &&
                    detail.delivery &&
                    `${petName} se entregó el ${dayFormat.format(new Date(`${detail.delivery.fecha_entrega}T12:00:00`))} y ya está Adoptada.`}
                  {detail.estado === "aprobada" &&
                    !delivered &&
                    `${petName} está en "En proceso de adopción" y se avisó a ${adopterName}.`}
                  {detail.estado === "rechazada" && "El adoptante recibió el motivo en su teléfono."}
                  {detail.estado === "cancelada" && "La adopción se canceló antes de registrar la entrega."}
                </p>
                {detail.motivo_decision && (
                  <blockquote className="mt-4 rounded-2xl bg-cards-2/40 p-4 text-sm leading-6">
                    {detail.motivo_decision}
                  </blockquote>
                )}
                <Link
                  to="/refugio/adopciones"
                  className="mt-7 flex w-full items-center justify-center rounded-full bg-ink px-6 py-4 font-extrabold text-background transition hover:-translate-y-0.5 hover:bg-ink/85"
                >
                  Volver a adopciones
                </Link>
              </div>
              {detail.estado === "aprobada" && (
                <ContractCard detail={detail} contract={detail.contract} />
              )}
              {detail.estado === "aprobada" && <DeliveryCard detail={detail} />}
            </div>
          )}
        </aside>
      </div>
    </ShelterAdminLayout>
  );
}