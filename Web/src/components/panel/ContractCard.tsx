import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/useAuthStore";
import {
  generateAdoptionContract,
  type AdoptionContractRow,
  type AdoptionDetailData,
} from "@/services/adoptions.service";

const dateFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric" });

/* Paso siguiente de una solicitud aprobada: generar el contrato (RF-38) y abrirlo. */
export default function ContractCard({
  detail,
  contract,
}: {
  detail: AdoptionDetailData;
  contract: AdoptionContractRow | null;
}) {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id ?? "");
  const [justCreated, setJustCreated] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const generateMutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null);
      return generateAdoptionContract({ detail, userId });
    },
    onSuccess: () => {
      setJustCreated(true);
      void queryClient.invalidateQueries({ queryKey: ["refugio", "adoption-detail", detail.id] });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "adoptions", detail.refugio_id] });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "contract", detail.id] });
    },
    onError: (err: Error) => {
      setErrorMsg(err.message || "No se pudo generar el contrato.");
    },
  });

  const adopter = detail.adopter.nombre;

  return (
    <section
      aria-labelledby="contract-title"
      className="rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
    >
      <h2 id="contract-title" className="font-heading text-2xl font-bold">
        Contrato de adopción
      </h2>

      {contract ? (
        <>
          <p role="status" className="mt-2 text-sm leading-6 text-ink/75">
            {justCreated
              ? `Contrato generado. Se avisó a ${adopter} en su teléfono y ya puede consultarlo en la app.`
              : `Generado el ${dateFormat.format(new Date(contract.creado_en))}. ${adopter} puede consultarlo en la app.`}
          </p>
          <Link
            to={`/refugio/adopciones/${detail.id}/contrato`}
            className="mt-5 flex w-full items-center justify-center rounded-full bg-ink px-6 py-4 font-extrabold text-background transition hover:-translate-y-0.5 hover:bg-ink/85"
          >
            Ver contrato
          </Link>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm leading-6 text-ink/75">
            Genera el contrato con los datos del adoptante, de la mascota y del refugio. Es un registro
            digital: no requiere firma ni tiene validez legal.
          </p>
          {errorMsg && (
            <p role="alert" className="anim-error mt-3 rounded-2xl border-2 border-ink/80 bg-white px-4 py-2.5 text-sm font-bold text-ink">
              ⚠ {errorMsg}
            </p>
          )}
          <button
            type="button"
            disabled={generateMutation.isPending}
            onClick={() => generateMutation.mutate()}
            className="mt-5 flex w-full items-center justify-center rounded-full bg-ink px-6 py-4 font-extrabold text-background transition hover:-translate-y-0.5 hover:bg-ink/85 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {generateMutation.isPending ? "Generando..." : "Generar contrato"}
          </button>
        </>
      )}
    </section>
  );
}