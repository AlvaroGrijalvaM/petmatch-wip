import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ShelterAdminLayout from "@/components/panel/ShelterAdminLayout";
import ConfirmDialog from "@/components/panel/ConfirmDialog";
import { useAuthStore } from "@/store/useAuthStore";
import {
  ACTIVIDAD_OPTIONS,
  deletePet,
  ESPECIE_LABEL,
  ESPECIE_OPTIONS,
  fetchShelterPets,
  RANGO_EDAD_OPTIONS,
  restorePet,
  SEXO_LABEL,
  SEXO_OPTIONS,
  TAMANO_LABEL,
  TAMANO_OPTIONS,
  type PetRow,
} from "@/services/pets.service";
import type {
  EspecieMascota,
  EstadoMascota,
  NivelActividad,
  RangoEdad,
  SexoMascota,
  TamanoMascota,
} from "@/types/database";

type PetView = "activas" | "ocultas";

const selectClass =
  "w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm font-bold text-ink outline-none transition focus:border-ink";

const STATUS_BADGE: Record<EstadoMascota | "oculta", { label: string; className: string }> = {
  disponible: { label: "Disponible", className: "bg-accent" },
  en_proceso_adopcion: { label: "En proceso de adopción", className: "bg-white" },
  adoptada: { label: "Adoptada", className: "bg-ink text-background" },
  oculta: { label: "Oculta", className: "bg-cards-2" },
};

function ageLabel(years: number, months: number) {
  const y = years > 0 ? `${years} ${years === 1 ? "año" : "años"}` : "";
  const m = months > 0 ? `${months} ${months === 1 ? "mes" : "meses"}` : "";
  return [y, m].filter(Boolean).join(" y ") || "Recién nacida";
}

/* RF-22: no se puede eliminar ni ocultar una mascota con adopción aprobada o concretada. */
const canModifyVisibility = (pet: PetRow) =>
  pet.eliminada_en === null && pet.estado === "disponible";

const buttonBase =
  "inline-flex flex-1 items-center justify-center rounded-full px-4 py-2.5 text-sm font-extrabold transition hover:-translate-y-0.5 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";

export default function PetsPage() {
  const queryClient = useQueryClient();
  const refugio = useAuthStore((state) => state.refugio);
  const refugioId = refugio?.id ?? "";
  const shelterName = refugio?.nombre ?? "Mi refugio";

  const [view, setView] = useState<PetView>("activas");
  const [especie, setEspecie] = useState<"" | EspecieMascota>("");
  const [tamano, setTamano] = useState<"" | TamanoMascota>("");
  const [sexo, setSexo] = useState<"" | SexoMascota>("");
  const [actividad, setActividad] = useState<"" | NivelActividad>("");
  const [rangoEdad, setRangoEdad] = useState<"" | RangoEdad>("");
  const [estado, setEstado] = useState<"" | EstadoMascota>("");
  const [deleting, setDeleting] = useState<PetRow | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const location = useLocation();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(() => {
    const saved = (location.state as { message?: string } | null)?.message;
    return saved ? { kind: "ok", text: saved } : null;
  });

  const hasFilters = Boolean(especie || tamano || sexo || actividad || rangoEdad || estado);

  const {
    data: pets = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["refugio", "pets", refugioId, view, especie, tamano, sexo, actividad, rangoEdad, estado],
    queryFn: () =>
      fetchShelterPets(refugioId, {
        onlyDeleted: view === "ocultas",
        especie,
        tamano,
        sexo,
        actividad,
        rangoEdad,
        estado: view === "activas" ? estado : "",
      }),
    enabled: Boolean(refugioId),
  });

  const hideOrDeleteMutation = useMutation({
    mutationFn: async ({ pet }: { pet: PetRow; mode: "hide" | "delete" }) => {
      setActionError(null);
      await deletePet(pet.id);
    },
    onSuccess: (_, { pet, mode }) => {
      setMessage({
        kind: "ok",
        text:
          mode === "hide"
            ? `${pet.nombre} quedó oculta y dejó de aparecer en la app. Puedes volver a publicarla en la pestaña «Ocultas».`
            : `${pet.nombre} ya no aparece en la app. Su historial se conserva.`,
      });
      setDeleting(null);
      void queryClient.invalidateQueries({ queryKey: ["refugio", "pets", refugioId] });
    },
    onError: (err: Error, { mode }) => {
      const msg = err.message || "No se pudo completar la acción.";
      if (mode === "delete") {
        setActionError(msg);
      } else {
        setMessage({ kind: "error", text: msg });
      }
    },
  });

  const restoreMutation = useMutation({
    mutationFn: async (pet: PetRow) => {
      await restorePet(pet.id);
      return pet;
    },
    onSuccess: (pet) => {
      setMessage({
        kind: "ok",
        text: `${pet.nombre} volvió a estar disponible y aparece en la app.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["refugio", "pets", refugioId] });
    },
    onError: (err: Error) => {
      setMessage({ kind: "error", text: err.message || "No se pudo volver a publicar la mascota." });
    },
  });

  function askDelete(pet: PetRow) {
    if (!canModifyVisibility(pet)) {
      setMessage({
        kind: "error",
        text:
          pet.estado === "adoptada"
            ? `No se puede eliminar a ${pet.nombre}: ya fue adoptada y su historial debe conservarse.`
            : `No se puede eliminar a ${pet.nombre}: tiene una adopción aprobada. Cancélala primero si quieres retirarla.`,
      });
      return;
    }
    setMessage(null);
    setActionError(null);
    setDeleting(pet);
  }

  function handleHide(pet: PetRow) {
    if (!canModifyVisibility(pet)) {
      setMessage({
        kind: "error",
        text: `No se puede ocultar ${pet.nombre}: tiene una adopción aprobada o concretada.`,
      });
      return;
    }
    setMessage(null);
    hideOrDeleteMutation.mutate({ pet, mode: "hide" });
  }

  const isBusy = hideOrDeleteMutation.isPending || restoreMutation.isPending;

  return (
    <ShelterAdminLayout>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="anim-fade-up eyebrow text-ink/70">{shelterName}</p>
          <h1
            style={{ animationDelay: "80ms" }}
            className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
          >
            Mis mascotas
          </h1>
          <p
            style={{ animationDelay: "160ms" }}
            className="anim-fade-up mt-3 max-w-xl text-base leading-7 text-ink/70"
          >
            Las mascotas de tu refugio. Solo las <strong>disponibles</strong> aparecen en la app para los
            adoptantes.
          </p>
        </div>
        <Link
          to="/refugio/mascotas/nueva"
          className="anim-fade-up inline-flex items-center rounded-full bg-ink px-6 py-3 font-extrabold text-background transition hover:-translate-y-0.5 hover:bg-ink/85"
        >
          Agregar mascota
        </Link>
      </div>

      <div role="group" aria-label="Filtrar mascotas" className="mt-6 flex flex-wrap gap-2">
        {(
          [
            { key: "activas", label: "Publicadas" },
            { key: "ocultas", label: "Ocultas / Retiradas" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={view === tab.key}
            onClick={() => {
              setMessage(null);
              setView(tab.key);
              if (tab.key === "ocultas") setEstado("");
            }}
            className={`rounded-full px-4 py-2 text-sm font-extrabold transition-colors ${
              view === tab.key ? "bg-ink text-background" : "bg-white/60 hover:bg-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section
        aria-label="Filtros por características"
        className="mt-4 grid gap-3 rounded-[2rem] bg-white/65 p-5 shadow-soft sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 xl:items-end"
      >
        <div>
          <label htmlFor="pet-filter-especie" className="mb-1.5 block text-xs font-extrabold uppercase tracking-[0.08em] text-ink/70">
            Especie
          </label>
          <select
            id="pet-filter-especie"
            value={especie}
            onChange={(e) => setEspecie(e.target.value as "" | EspecieMascota)}
            className={selectClass}
          >
            <option value="">Todas</option>
            {ESPECIE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pet-filter-tamano" className="mb-1.5 block text-xs font-extrabold uppercase tracking-[0.08em] text-ink/70">
            Tamaño
          </label>
          <select
            id="pet-filter-tamano"
            value={tamano}
            onChange={(e) => setTamano(e.target.value as "" | TamanoMascota)}
            className={selectClass}
          >
            <option value="">Todos</option>
            {TAMANO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pet-filter-edad" className="mb-1.5 block text-xs font-extrabold uppercase tracking-[0.08em] text-ink/70">
            Edad
          </label>
          <select
            id="pet-filter-edad"
            value={rangoEdad}
            onChange={(e) => setRangoEdad(e.target.value as "" | RangoEdad)}
            className={selectClass}
          >
            <option value="">Todas</option>
            {RANGO_EDAD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pet-filter-sexo" className="mb-1.5 block text-xs font-extrabold uppercase tracking-[0.08em] text-ink/70">
            Sexo
          </label>
          <select
            id="pet-filter-sexo"
            value={sexo}
            onChange={(e) => setSexo(e.target.value as "" | SexoMascota)}
            className={selectClass}
          >
            <option value="">Todos</option>
            {SEXO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pet-filter-actividad" className="mb-1.5 block text-xs font-extrabold uppercase tracking-[0.08em] text-ink/70">
            Actividad
          </label>
          <select
            id="pet-filter-actividad"
            value={actividad}
            onChange={(e) => setActividad(e.target.value as "" | NivelActividad)}
            className={selectClass}
          >
            <option value="">Todas</option>
            {ACTIVIDAD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row xl:flex-col">
          {view === "activas" && (
            <div className="flex-1">
              <label htmlFor="pet-filter-estado" className="mb-1.5 block text-xs font-extrabold uppercase tracking-[0.08em] text-ink/70">
                Estado
              </label>
              <select
                id="pet-filter-estado"
                value={estado}
                onChange={(e) => setEstado(e.target.value as "" | EstadoMascota)}
                className={selectClass}
              >
                <option value="">Todos</option>
                <option value="disponible">Disponible</option>
                <option value="en_proceso_adopcion">En proceso</option>
                <option value="adoptada">Adoptada</option>
              </select>
            </div>
          )}
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setEspecie("");
                setTamano("");
                setSexo("");
                setActividad("");
                setRangoEdad("");
                setEstado("");
              }}
              className="rounded-full border-2 border-ink/80 px-4 py-2 text-xs font-extrabold transition hover:bg-white"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </section>

      {message && (
        <p
          role={message.kind === "error" ? "alert" : "status"}
          className={`anim-fade-up mt-6 rounded-2xl px-5 py-3 text-sm font-bold ${
            message.kind === "error" ? "bg-ink text-background" : "bg-accent"
          }`}
        >
          {message.text}
        </p>
      )}

      {isLoading ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Cargando mascotas del refugio...</p>
        </div>
      ) : isError ? (
        <div role="alert" className="mt-8 rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft backdrop-blur">
          <p className="font-bold text-ink">
            ⚠ {error instanceof Error ? error.message : "No se pudieron cargar las mascotas."}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-4 rounded-full border-2 border-ink/80 px-5 py-2.5 text-sm font-extrabold transition hover:bg-white"
          >
            Reintentar
          </button>
        </div>
      ) : pets.length === 0 ? (
        <section className="anim-fade-up mt-8 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
          <h2 className="font-heading text-2xl font-bold">
            {hasFilters
              ? "No hay mascotas con esos filtros"
              : view === "ocultas"
                ? "No hay mascotas ocultas"
                : "Aún no tienes mascotas"}
          </h2>
          <p className="mx-auto mt-2 max-w-md leading-7 text-ink/70">
            {hasFilters
              ? "Prueba limpiando o cambiando los filtros de búsqueda."
              : view === "ocultas"
                ? "Las mascotas que ocultes o retires aparecerán aquí conservando su historial."
                : "Agrega la primera para que los adoptantes la vean en la app."}
          </p>
          {view === "activas" && !hasFilters && (
            <Link
              to="/refugio/mascotas/nueva"
              className="mt-6 inline-flex rounded-full bg-ink px-6 py-3 font-extrabold text-background transition hover:bg-ink/85"
            >
              Agregar mascota
            </Link>
          )}
        </section>
      ) : (
        <ul
          aria-label="Lista de mascotas"
          style={{ animationDelay: "240ms" }}
          className="anim-fade-up mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
        >
          {pets.map((pet) => {
            const badge = pet.eliminada_en ? STATUS_BADGE.oculta : STATUS_BADGE[pet.estado];
            const editableVisibility = canModifyVisibility(pet);
            return (
              <li
                key={pet.id}
                className="flex flex-col overflow-hidden rounded-[1.75rem] bg-white/70 shadow-soft backdrop-blur"
              >
                {pet.photoUrl ? (
                  <img
                    src={pet.photoUrl}
                    alt={`Foto de ${pet.nombre}`}
                    loading="lazy"
                    className="aspect-4/3 w-full bg-cards-2/40 object-cover"
                  />
                ) : (
                  <div className="flex aspect-4/3 w-full items-center justify-center bg-cards-2/40 text-sm font-bold text-ink/60">
                    Sin foto
                  </div>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-heading text-2xl font-bold">{pet.nombre}</h2>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-ink/70">
                    {ESPECIE_LABEL[pet.especie]} · {TAMANO_LABEL[pet.tamano]} · {SEXO_LABEL[pet.sexo]}
                  </p>
                  <p className="text-sm text-ink/60">{ageLabel(pet.edad_anios, pet.edad_meses)}</p>

                  <div className="mt-5 flex flex-wrap gap-2 pt-1">
                    {pet.eliminada_en ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => restoreMutation.mutate(pet)}
                        className={`${buttonBase} basis-full border-2 border-ink/80 hover:bg-cards-2/40`}
                      >
                        Volver a publicar<span className="sr-only"> a {pet.nombre}</span>
                      </button>
                    ) : (
                      editableVisibility && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleHide(pet)}
                          className={`${buttonBase} basis-full border-2 border-ink/80 hover:bg-cards-2/40`}
                        >
                          Ocultar mascota<span className="sr-only"> a {pet.nombre}</span>
                        </button>
                      )
                    )}
                    <Link
                      to={`/refugio/mascotas/${pet.id}/editar`}
                      className={`${buttonBase} bg-accent hover:bg-accent-warm`}
                    >
                      Editar<span className="sr-only"> a {pet.nombre}</span>
                    </Link>
                    {!pet.eliminada_en && (
                      <button
                        type="button"
                        disabled={isBusy || !editableVisibility}
                        onClick={() => askDelete(pet)}
                        className={`${buttonBase} border-2 border-ink/80 hover:bg-cards-2/40`}
                      >
                        Eliminar<span className="sr-only"> a {pet.nombre}</span>
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `¿Eliminar a ${deleting.nombre}?` : ""}
        confirmLabel="Eliminar"
        isSubmitting={hideOrDeleteMutation.isPending}
        error={actionError}
        onCancel={() => {
          if (!hideOrDeleteMutation.isPending) {
            setActionError(null);
            setDeleting(null);
          }
        }}
        onConfirm={() => {
          if (deleting) {
            hideOrDeleteMutation.mutate({ pet: deleting, mode: "delete" });
          }
        }}
      >
        <p>
          La mascota dejará de mostrarse en el catálogo y en la app, pero su ficha e historial se
          conservarán (RF-22).
        </p>
      </ConfirmDialog>
    </ShelterAdminLayout>
  );
}