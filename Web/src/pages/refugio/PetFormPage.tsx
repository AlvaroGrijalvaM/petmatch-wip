import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ShelterAdminLayout from "@/components/panel/ShelterAdminLayout";
import { ChoiceGroup, SelectField } from "@/components/panel/FormControls";
import PetPhotoPicker, {
  MAX_PET_PHOTOS,
  MIN_PET_PHOTOS,
  photoProblem,
  type PetPhotoItem,
} from "@/components/panel/PetPhotoPicker";
import { TextAreaField, TextField } from "@/components/auth/TextField";
import { primaryButtonClass, secondaryButtonClass } from "@/components/auth/styles";
import { MIN_CRITERIA } from "@/lib/compatibilidad";
import { useAuthStore } from "@/store/useAuthStore";
import {
  ACTIVIDAD_OPTIONS,
  COMPROMISO_OPTIONS,
  createPet,
  ESPECIE_OPTIONS,
  ESPACIO_OPTIONS,
  EXPERIENCIA_OPTIONS,
  fetchPetById,
  photoItemsFromPet,
  SEXO_OPTIONS,
  TAMANO_OPTIONS,
  updatePet,
  type PetInputData,
  type PetRow,
} from "@/services/pets.service";
import type {
  EspecieMascota,
  EspacioVivienda,
  EstadoMascota,
  NivelActividad,
  NivelCompromiso,
  NivelExperiencia,
  SexoMascota,
  TamanoMascota,
} from "@/types/database";

/* Formulario de mascota: sirve para agregar (RF-20) y para editar (RF-21). Incluye los seis requisitos de
   adopción de RF-24, que alimentan la regla de compatibilidad de RN-05. Los valores de las listas son los de
   RN-18. */

const YES_NO = [
  { value: "si", label: "Sí" },
  { value: "no", label: "No" },
];

const oneOf = (values: readonly string[], message: string) =>
  z.string().refine((value) => values.includes(value), message);

const wholeNumber = (min: number, max: number, empty: string, invalid: string) =>
  z
    .string()
    .trim()
    .min(1, empty)
    .refine((value) => /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max, invalid);

/* ---------- Validación (RF-20, RF-24, RN-18) ---------- */
const petSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Escribe el nombre de la mascota.")
    .max(40, "El nombre puede tener máximo 40 caracteres."),
  species: oneOf(["perro", "gato", "otra"], "Elige la especie."),
  size: oneOf(["pequeno", "mediano", "grande"], "Elige el tamaño."),
  ageYears: wholeNumber(0, 30, "Escribe los años (0 si es menor de un año).", "Los años van de 0 a 30, sin decimales."),
  ageMonths: wholeNumber(0, 11, "Escribe los meses (0 si son años completos).", "Los meses van de 0 a 11, sin decimales."),
  sex: oneOf(["macho", "hembra"], "Elige el sexo."),
  activity: oneOf(["bajo", "medio", "alto"], "Elige el nivel de actividad."),
  minSpace: oneOf(["reducido", "medio", "amplio"], "Elige el espacio mínimo que necesita."),
  minHours: wholeNumber(0, 24, "Escribe las horas mínimas al día.", "Las horas van de 0 a 24, sin decimales."),
  experience: oneOf(["ninguna", "basica", "amplia"], "Elige la experiencia previa que pides."),
  commitment: oneOf(["bajo", "medio", "alto"], "Elige el nivel de compromiso que exige."),
  childrenOk: oneOf(["si", "no"], "Indica si es compatible con niños."),
  petsOk: oneOf(["si", "no"], "Indica si es compatible con otras mascotas."),
  description: z
    .string()
    .trim()
    .min(1, "Escribe una descripción de la mascota.")
    .max(1000, "La descripción puede tener máximo 1000 caracteres."),
  photos: z.array(z.custom<PetPhotoItem>()).superRefine((items, ctx) => {
    if (items.length < MIN_PET_PHOTOS) {
      ctx.addIssue({ code: "custom", message: "Sube al menos una foto de la mascota." });
      return;
    }
    if (items.length > MAX_PET_PHOTOS) {
      const extra = items.length - MAX_PET_PHOTOS;
      ctx.addIssue({
        code: "custom",
        message: `Puedes subir máximo ${MAX_PET_PHOTOS} fotos (llevas ${items.length}). Quita ${extra}.`,
      });
      return;
    }
    for (const item of items) {
      const problem = photoProblem(item);
      if (problem) {
        ctx.addIssue({ code: "custom", message: problem });
        return;
      }
    }
  }),
});

type PetFormValues = z.infer<typeof petSchema>;

const EMPTY_VALUES: PetFormValues = {
  name: "",
  species: "",
  size: "",
  ageYears: "0",
  ageMonths: "0",
  sex: "",
  activity: "",
  // Los seis requisitos empiezan sin respuesta a propósito: no se puede publicar sin elegirlos (RF-24).
  minSpace: "",
  minHours: "",
  experience: "",
  commitment: "",
  childrenOk: "",
  petsOk: "",
  description: "",
  photos: [],
};

function SectionTitle({ number, children }: { number: number; children: string }) {
  return (
    <h2 className="flex items-center gap-3 font-heading text-2xl font-bold">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-extrabold text-background">
        {number}
      </span>
      {children}
    </h2>
  );
}

const cardClass = "anim-fade-up mt-8 rounded-[2rem] bg-white/50 p-6 shadow-soft backdrop-blur sm:p-8";

const STATUS_NOTE: Record<Exclude<EstadoMascota, "disponible"> | "oculta", string> = {
  en_proceso_adopcion:
    "Esta mascota tiene una adopción aprobada. Puedes corregir sus datos, pero cambiar los requisitos no afecta esa solicitud.",
  adoptada:
    "Esta mascota ya fue adoptada. Puedes corregir sus datos, pero no vuelve a aparecer en la app.",
  oculta:
    "Esta mascota está oculta y no aparece para los adoptantes. Puedes editar sus datos o volver a publicarla desde la lista de mascotas.",
};

function PetForm({ pet }: { pet: PetRow | null }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refugio = useAuthStore((state) => state.refugio);
  const refugioId = refugio?.id ?? "";
  const shelterName = refugio?.nombre ?? "Mi refugio";
  const editing = pet !== null;
  const isHidden = pet?.eliminada_en !== null && pet?.eliminada_en !== undefined;
  const initialPhotos = pet ? photoItemsFromPet(pet.mascota_fotos) : [];

  const [submitError, setSubmitError] = useState<string | null>(null);

  const defaults: PetFormValues = pet
    ? {
        name: pet.nombre,
        species: pet.especie,
        size: pet.tamano,
        ageYears: String(pet.edad_anios),
        ageMonths: String(pet.edad_meses),
        sex: pet.sexo,
        activity: pet.actividad,
        minSpace: pet.req_espacio_min,
        minHours: String(pet.req_horas_min),
        experience: pet.req_experiencia,
        commitment: pet.req_compromiso,
        childrenOk: pet.compatible_ninos ? "si" : "no",
        petsOk: pet.compatible_otras_mascotas ? "si" : "no",
        description: pet.descripcion,
        photos: initialPhotos,
      }
    : EMPTY_VALUES;

  const {
    register,
    control,
    trigger,
    handleSubmit,
    formState: { errors, submitCount },
  } = useForm<PetFormValues>({
    resolver: zodResolver(petSchema),
    mode: "onTouched",
    defaultValues: defaults,
  });

  const saveMutation = useMutation({
    mutationFn: async (values: PetFormValues) => {
      const input: PetInputData = {
        nombre: values.name.trim(),
        especie: values.species as EspecieMascota,
        tamano: values.size as TamanoMascota,
        edad_anios: Number(values.ageYears),
        edad_meses: Number(values.ageMonths),
        sexo: values.sex as SexoMascota,
        actividad: values.activity as NivelActividad,
        descripcion: values.description.trim(),
        req_espacio_min: values.minSpace as EspacioVivienda,
        req_horas_min: Number(values.minHours),
        req_experiencia: values.experience as NivelExperiencia,
        req_compromiso: values.commitment as NivelCompromiso,
        compatible_ninos: values.childrenOk === "si",
        compatible_otras_mascotas: values.petsOk === "si",
      };

      if (editing && pet) {
        const photosChanged =
          values.photos.some((item) => Boolean(item.file)) ||
          values.photos.length !== initialPhotos.length ||
          values.photos.some((item, idx) => item.id !== initialPhotos[idx]?.id);

        await updatePet(pet.id, refugioId, input, values.photos, photosChanged, isHidden);
        return { nombre: input.nombre };
      }

      const created = await createPet(refugioId, input, values.photos);
      return { nombre: created?.nombre ?? input.nombre };
    },
    onSuccess: async ({ nombre }) => {
      await queryClient.invalidateQueries({ queryKey: ["refugio", "pets", refugioId] });
      if (pet?.id) {
        await queryClient.invalidateQueries({ queryKey: ["refugio", "pet", pet.id] });
      }
      navigate("/refugio/mascotas", {
        replace: true,
        state: {
          message: editing
            ? `Guardaste los cambios de ${nombre}.`
            : `${nombre} ya está en tu lista como Disponible y aparece en la app.`,
        },
      });
    },
    onError: (err: Error) => {
      setSubmitError(err.message || "No se pudo guardar la mascota. Inténtalo de nuevo.");
    },
  });

  function onSubmit(values: PetFormValues) {
    setSubmitError(null);
    saveMutation.mutate(values);
  }

  const errorCount = Object.keys(errors).length;
  const statusBannerKey: Exclude<EstadoMascota, "disponible"> | "oculta" | null = pet
    ? isHidden
      ? "oculta"
      : pet.estado !== "disponible"
        ? pet.estado
        : null
    : null;

  return (
    <ShelterAdminLayout>
      <Link
        to="/refugio/mascotas"
        className="anim-fade-in inline-flex rounded-full bg-white/60 px-5 py-2.5 text-sm font-extrabold transition-colors hover:bg-white"
      >
        ← Volver a Mis mascotas
      </Link>

      <p
        style={{ animationDelay: "60ms" }}
        className="anim-fade-up eyebrow mt-8 text-ink/70"
      >
        {shelterName}
      </p>
      <h1
        style={{ animationDelay: "120ms" }}
        className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
      >
        {pet ? `Editar a ${pet.nombre}` : "Agregar mascota"}
      </h1>
      <p
        style={{ animationDelay: "200ms" }}
        className="anim-fade-up mt-3 max-w-2xl text-base leading-7 text-ink/70"
      >
        {editing
          ? "Corrige los datos o las fotos. Los cambios se ven en tu panel y en la app."
          : "Llena todos los datos. Al guardarla queda como Disponible y los adoptantes la ven en la app."}
      </p>

      {statusBannerKey && (
        <p role="note" className="anim-fade-up mt-6 rounded-2xl bg-white px-5 py-3 text-sm font-bold">
          {STATUS_NOTE[statusBannerKey]}
        </p>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* 1. Datos de la mascota */}
        <section aria-labelledby="datos-titulo" className={cardClass}>
          <div id="datos-titulo">
            <SectionTitle number={1}>Datos de la mascota</SectionTitle>
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <TextField
                id="name"
                label="Nombre"
                autoComplete="off"
                placeholder="Por ejemplo, Max"
                error={errors.name?.message}
                {...register("name")}
              />
            </div>
            <SelectField
              id="species"
              label="Especie"
              options={ESPECIE_OPTIONS}
              error={errors.species?.message}
              {...register("species")}
            />
            <SelectField
              id="size"
              label="Tamaño"
              options={TAMANO_OPTIONS}
              error={errors.size?.message}
              {...register("size")}
            />
            <TextField
              id="ageYears"
              type="number"
              inputMode="numeric"
              min={0}
              max={30}
              step={1}
              label="Edad: años"
              error={errors.ageYears?.message}
              {...register("ageYears")}
            />
            <TextField
              id="ageMonths"
              type="number"
              inputMode="numeric"
              min={0}
              max={11}
              step={1}
              label="Edad: meses"
              hint="De 0 a 11. Si es menor de un año, deja los años en 0."
              error={errors.ageMonths?.message}
              {...register("ageMonths")}
            />
            <SelectField
              id="sex"
              label="Sexo"
              options={SEXO_OPTIONS}
              error={errors.sex?.message}
              {...register("sex")}
            />
            <SelectField
              id="activity"
              label="Nivel de actividad"
              options={ACTIVIDAD_OPTIONS}
              error={errors.activity?.message}
              {...register("activity")}
            />
          </div>
        </section>

        {/* 2. Requisitos de adopción (RF-24) */}
        <section aria-labelledby="requisitos-titulo" style={{ animationDelay: "80ms" }} className={cardClass}>
          <div id="requisitos-titulo">
            <SectionTitle number={2}>Requisitos de adopción</SectionTitle>
          </div>
          <p className="mt-3 max-w-2xl leading-7 text-ink/70">
            La app le muestra esta mascota a los adoptantes que cumplen al menos {MIN_CRITERIA} de estos 6
            requisitos. Los seis son obligatorios: sin ellos la mascota no queda disponible.
          </p>

          <div className="mt-6 space-y-6">
            <Controller
              control={control}
              name="minSpace"
              render={({ field, fieldState }) => (
                <ChoiceGroup
                  label="Espacio mínimo en el hogar"
                  options={ESPACIO_OPTIONS}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={fieldState.error?.message}
                />
              )}
            />

            <div className="max-w-xs">
              <TextField
                id="minHours"
                type="number"
                inputMode="numeric"
                min={0}
                max={24}
                step={1}
                label="Tiempo mínimo en casa (horas al día)"
                hint="Horas que alguien debe estar con la mascota, de 0 a 24."
                error={errors.minHours?.message}
                {...register("minHours")}
              />
            </div>

            <Controller
              control={control}
              name="experience"
              render={({ field, fieldState }) => (
                <ChoiceGroup
                  label="Experiencia previa con mascotas"
                  options={EXPERIENCIA_OPTIONS}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={fieldState.error?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="commitment"
              render={({ field, fieldState }) => (
                <ChoiceGroup
                  label="Compromiso que exige"
                  hint="Grado de cuidado: rutinas, entrenamiento y atención médica."
                  options={COMPROMISO_OPTIONS}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={fieldState.error?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="childrenOk"
              render={({ field, fieldState }) => (
                <ChoiceGroup
                  label="¿Es compatible con niños?"
                  options={YES_NO}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={fieldState.error?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="petsOk"
              render={({ field, fieldState }) => (
                <ChoiceGroup
                  label="¿Es compatible con otras mascotas?"
                  options={YES_NO}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={fieldState.error?.message}
                />
              )}
            />
          </div>
        </section>

        {/* 3. Descripción y fotos */}
        <section aria-labelledby="fotos-titulo" style={{ animationDelay: "160ms" }} className={cardClass}>
          <div id="fotos-titulo">
            <SectionTitle number={3}>Descripción y fotos</SectionTitle>
          </div>
          <div className="mt-6 space-y-6">
            <TextAreaField
              id="description"
              label="Descripción"
              placeholder="Cuenta cómo es su carácter, su historia y qué cuidados necesita."
              hint="Es lo primero que lee quien quiere adoptarla. Máximo 1000 caracteres."
              error={errors.description?.message}
              {...register("description")}
            />

            <Controller
              control={control}
              name="photos"
              render={({ field, fieldState }) => (
                <PetPhotoPicker
                  id="photos"
                  items={field.value}
                  onChange={(items) => {
                    field.onChange(items);
                    void trigger("photos");
                  }}
                  onBlur={field.onBlur}
                  inputRef={field.ref}
                  error={fieldState.error?.message}
                />
              )}
            />
          </div>
        </section>

        {submitCount > 0 && errorCount > 0 && (
          <p role="alert" className="anim-error mt-8 rounded-2xl bg-ink px-5 py-3 text-sm font-bold text-background">
            {errorCount === 1
              ? "Falta 1 dato por corregir. Revisa el campo marcado."
              : `Faltan ${errorCount} datos por corregir. Revisa los campos marcados.`}
          </p>
        )}

        {submitError && (
          <p role="alert" className="anim-error mt-6 rounded-2xl bg-ink px-5 py-3 text-sm font-bold text-background">
            ⚠ {submitError}
          </p>
        )}

        <div className="mt-8 flex flex-col gap-3 sm:flex-row-reverse sm:justify-start">
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className={`${primaryButtonClass} sm:max-w-xs`}
          >
            {saveMutation.isPending
              ? editing
                ? "Guardando cambios..."
                : "Publicando mascota..."
              : editing
                ? "Guardar cambios"
                : "Guardar mascota"}
          </button>
          <Link to="/refugio/mascotas" className={`${secondaryButtonClass} sm:max-w-[12rem]`}>
            Cancelar
          </Link>
        </div>
      </form>
    </ShelterAdminLayout>
  );
}

export default function PetFormPage() {
  const { id } = useParams<{ id: string }>();
  const refugioId = useAuthStore((state) => state.refugio?.id ?? "");

  const {
    data: pet,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["refugio", "pet", id],
    queryFn: () => fetchPetById(id!),
    enabled: Boolean(id),
  });

  if (id) {
    if (isLoading) {
      return (
        <ShelterAdminLayout>
          <div className="flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
            <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
            <p className="text-sm font-bold text-ink/70">Cargando información de la mascota...</p>
          </div>
        </ShelterAdminLayout>
      );
    }

    if (isError) {
      return (
        <ShelterAdminLayout>
          <section role="alert" className="anim-fade-up rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
            <h1 className="font-heading text-3xl font-bold">No pudimos cargar la mascota</h1>
            <p className="mx-auto mt-2 max-w-md leading-7 text-ink/70">
              {error instanceof Error ? error.message : "Ocurrió un error al consultar los datos."}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => void refetch()}
                className="rounded-full bg-ink px-6 py-3 font-extrabold text-background transition hover:bg-ink/85"
              >
                Reintentar
              </button>
              <Link
                to="/refugio/mascotas"
                className="rounded-full border-2 border-ink/80 px-6 py-3 font-extrabold transition hover:bg-white"
              >
                Volver a Mis mascotas
              </Link>
            </div>
          </section>
        </ShelterAdminLayout>
      );
    }

    if (!pet || (refugioId && pet.refugio_id !== refugioId)) {
      return (
        <ShelterAdminLayout>
          <section className="anim-fade-up rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
            <h1 className="font-heading text-3xl font-bold">No encontramos esta mascota</h1>
            <p className="mx-auto mt-2 max-w-md leading-7 text-ink/70">
              Puede que ya no exista o que la dirección esté incompleta. Vuelve a tu lista y elige otra.
            </p>
            <Link
              to="/refugio/mascotas"
              className="mt-6 inline-flex rounded-full bg-ink px-6 py-3 font-extrabold text-background transition hover:bg-ink/85"
            >
              Volver a Mis mascotas
            </Link>
          </section>
        </ShelterAdminLayout>
      );
    }

    return <PetForm key={pet.id} pet={pet} />;
  }

  // "key" reinicia el formulario si se pasa de editar una mascota a agregar otra.
  return <PetForm key="nueva" pet={null} />;
}