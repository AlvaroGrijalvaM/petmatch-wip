import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import ShelterAdminLayout from "@/components/panel/ShelterAdminLayout";
import {
  ADOPTION_CONDITIONS,
  fetchContractBySolicitudId,
  type ContractSnapshot,
} from "@/services/adoptions.service";

const dateFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric" });

const backLinkClass = "inline-flex items-center gap-2 text-sm font-extrabold underline-offset-4 hover:underline";

function Party({ title, rows }: { title: string; rows: { label: string; value: string }[] }) {
  return (
    <section>
      <h2 className="font-heading text-xl font-bold">{title}</h2>
      <dl className="mt-3 space-y-3">
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">{row.label}</dt>
            <dd className="mt-0.5 break-words font-semibold">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function ContractPage() {
  const { id = "" } = useParams();

  const {
    data: contract,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["refugio", "contract", id],
    queryFn: () => fetchContractBySolicitudId(id),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return (
      <ShelterAdminLayout>
        <Link to={`/refugio/adopciones/${id}`} className={backLinkClass}>
          <span aria-hidden="true">←</span> Volver a la solicitud
        </Link>
        <div className="mt-8 flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Cargando contrato de adopción...</p>
        </div>
      </ShelterAdminLayout>
    );
  }

  if (isError) {
    return (
      <ShelterAdminLayout>
        <Link to={`/refugio/adopciones/${id}`} className={backLinkClass}>
          <span aria-hidden="true">←</span> Volver a la solicitud
        </Link>
        <div role="alert" className="mt-8 rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft backdrop-blur">
          <p className="font-bold text-ink">
            ⚠ {error instanceof Error ? error.message : "No se pudo cargar el contrato."}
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

  if (!contract) {
    return (
      <ShelterAdminLayout>
        <div role="status" className="rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft">
          <h1 className="font-heading text-3xl font-bold">Este contrato aún no está disponible</h1>
          <p className="mx-auto mt-3 max-w-md leading-7 text-ink/70">
            Primero hay que aprobar la solicitud y generar el contrato desde su detalle.
          </p>
          <Link
            to={`/refugio/adopciones/${id || ""}`}
            className="mt-8 inline-flex rounded-full bg-ink px-6 py-3 font-extrabold text-background transition hover:bg-ink/85"
          >
            Volver a adopciones
          </Link>
        </div>
      </ShelterAdminLayout>
    );
  }

  const snap = contract.datos_snapshot as Partial<ContractSnapshot> & Record<string, unknown>;
  const contractNumber =
    typeof snap.numero === "string" && snap.numero
      ? snap.numero
      : `CT-${contract.solicitud_id.slice(0, 8).toUpperCase()}`;

  const shelterObj =
    typeof snap.refugio === "object" && snap.refugio !== null ? snap.refugio : null;
  const shelterRows = shelterObj
    ? [
        { label: "Nombre", value: shelterObj.nombre || "—" },
        { label: "Responsable", value: shelterObj.responsable || "—" },
        {
          label: "Dirección",
          value: [shelterObj.direccion, shelterObj.ciudad].filter(Boolean).join(", ") || "—",
        },
      ]
    : [{ label: "Nombre", value: typeof snap.refugio === "string" ? snap.refugio : "—" }];

  const adopterObj =
    typeof snap.adoptante === "object" && snap.adoptante !== null ? snap.adoptante : null;
  const adopterRows = adopterObj
    ? [
        { label: "Nombre", value: adopterObj.nombre || "—" },
        {
          label: "Hogar",
          value: `${adopterObj.tipo_vivienda || "—"} · ${adopterObj.personas_hogar ?? 1} ${
            adopterObj.personas_hogar === 1 ? "persona" : "personas"
          }`,
        },
        { label: "Domicilio", value: adopterObj.domicilio || "—" },
      ]
    : [{ label: "Nombre", value: typeof snap.adoptante === "string" ? snap.adoptante : "—" }];

  const petObj = typeof snap.mascota === "object" && snap.mascota !== null ? snap.mascota : null;
  const petRows = petObj
    ? [
        { label: "Nombre", value: petObj.nombre || "—" },
        {
          label: "Datos",
          value:
            [petObj.especie, petObj.tamano, petObj.sexo, petObj.edad].filter(Boolean).join(" · ") ||
            "—",
        },
      ]
    : [{ label: "Nombre", value: typeof snap.mascota === "string" ? snap.mascota : "—" }];

  const conditionsList = contract.condiciones
    .split("\n")
    .map((c) => c.trim())
    .filter(Boolean);
  const renderedConditions = conditionsList.length > 0 ? conditionsList : [...ADOPTION_CONDITIONS];
  const acceptsFollowUp = snap.acepta_seguimiento ?? true;
  const adopterDisplayName =
    adopterObj?.nombre || (typeof snap.adoptante === "string" ? snap.adoptante : "El adoptante");

  return (
    <ShelterAdminLayout>
      <Link to={`/refugio/adopciones/${id}`} className={backLinkClass}>
        <span aria-hidden="true">←</span> Volver a la solicitud
      </Link>

      <article
        aria-labelledby="contract-heading"
        className="anim-fade-up mx-auto mt-6 max-w-3xl rounded-[2rem] bg-white p-8 shadow-soft sm:p-12"
      >
        <header className="border-b border-ink/10 pb-6">
          <p className="eyebrow text-ink/60">PetMatch · Registro digital</p>
          <h1 id="contract-heading" className="mt-3 font-heading text-3xl font-bold tracking-tight sm:text-4xl">
            Contrato de adopción
          </h1>
          <p className="mt-3 text-sm font-semibold text-ink/70">
            N.º {contractNumber} · Generado el {dateFormat.format(new Date(contract.creado_en))}
          </p>
        </header>

        <div className="mt-8 grid gap-8 sm:grid-cols-2">
          <Party title="Refugio" rows={shelterRows} />
          <Party title="Adoptante" rows={adopterRows} />
        </div>

        <div className="mt-8">
          <Party title="Mascota" rows={petRows} />
        </div>

        <section className="mt-8" aria-labelledby="conditions-title">
          <h2 id="conditions-title" className="font-heading text-xl font-bold">
            Condiciones de adopción
          </h2>
          <ol className="mt-3 list-decimal space-y-3 pl-6 leading-7 text-ink/85">
            {renderedConditions.map((condition) => (
              <li key={condition}>{condition}</li>
            ))}
          </ol>
          <p className="mt-4 rounded-2xl bg-accent px-5 py-3 text-sm font-bold">
            {acceptsFollowUp
              ? `${adopterDisplayName} aceptó el seguimiento post-adopción al enviar su solicitud.`
              : "El adoptante no aceptó el seguimiento post-adopción."}
          </p>
        </section>

        <footer className="mt-10 rounded-2xl bg-cards-2/40 p-5 text-sm leading-6 text-ink/80">
          <strong>Aviso:</strong> este contrato es un registro digital dentro de PetMatch. No requiere firma
          y no tiene validez legal.
        </footer>
      </article>
    </ShelterAdminLayout>
  );
}