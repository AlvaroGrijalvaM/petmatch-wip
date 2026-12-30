import { supabase } from "@/lib/supabaseClient";
import type {
  EspecieMascota,
  EstadoMascota,
  EspacioVivienda,
  NivelActividad,
  NivelCompromiso,
  NivelExperiencia,
  RangoEdad,
  SexoMascota,
  TamanoMascota,
} from "@/types/database";
import type { PetPhotoItem } from "@/components/panel/PetPhotoPicker";

export interface PetPhotoRow {
  id: string;
  storage_path: string;
  mime_type: string;
  tamano_bytes: number;
  orden: number;
}

export interface PetRow {
  id: string;
  refugio_id: string;
  nombre: string;
  especie: EspecieMascota;
  tamano: TamanoMascota;
  edad_anios: number;
  edad_meses: number;
  edad_total_meses: number;
  sexo: SexoMascota;
  actividad: NivelActividad;
  descripcion: string;
  req_espacio_min: EspacioVivienda;
  req_horas_min: number;
  req_experiencia: NivelExperiencia;
  req_compromiso: NivelCompromiso;
  compatible_ninos: boolean;
  compatible_otras_mascotas: boolean;
  estado: EstadoMascota;
  eliminada_en: string | null;
  creado_en: string;
  actualizado_en: string;
  mascota_fotos?: PetPhotoRow[];
  photoUrl?: string;
}

export interface PetInputData {
  nombre: string;
  especie: EspecieMascota;
  tamano: TamanoMascota;
  edad_anios: number;
  edad_meses: number;
  sexo: SexoMascota;
  actividad: NivelActividad;
  descripcion: string;
  req_espacio_min: EspacioVivienda;
  req_horas_min: number;
  req_experiencia: NivelExperiencia;
  req_compromiso: NivelCompromiso;
  compatible_ninos: boolean;
  compatible_otras_mascotas: boolean;
}

export function getPetPhotoPublicUrl(storagePath: string): string {
  if (storagePath.startsWith("http://") || storagePath.startsWith("https://") || storagePath.startsWith("/")) {
    return storagePath;
  }
  return supabase.storage.from("mascota-fotos").getPublicUrl(storagePath).data.publicUrl;
}

export interface ShelterPetsFilters {
  onlyDeleted?: boolean;
  especie?: EspecieMascota | "";
  tamano?: TamanoMascota | "";
  sexo?: SexoMascota | "";
  actividad?: NivelActividad | "";
  estado?: EstadoMascota | "";
  rangoEdad?: RangoEdad | "";
}

export function getPetAgeRange(totalMonths: number): RangoEdad {
  if (totalMonths <= 12) return "cachorro";
  if (totalMonths < 48) return "joven";
  if (totalMonths < 96) return "adulto";
  return "senior";
}

export async function fetchShelterPets(
  refugioId: string,
  options?: ShelterPetsFilters
): Promise<PetRow[]> {
  let query = supabase
    .from("mascotas")
    .select(`
      id, refugio_id, nombre, especie, tamano, edad_anios, edad_meses, edad_total_meses,
      sexo, actividad, descripcion, req_espacio_min, req_horas_min, req_experiencia,
      req_compromiso, compatible_ninos, compatible_otras_mascotas, estado, eliminada_en,
      creado_en, actualizado_en,
      mascota_fotos ( id, storage_path, mime_type, tamano_bytes, orden )
    `)
    .eq("refugio_id", refugioId)
    .order("creado_en", { ascending: false });

  if (options?.onlyDeleted) {
    query = query.not("eliminada_en", "is", null);
  } else {
    query = query.is("eliminada_en", null);
  }

  if (options?.especie) {
    query = query.eq("especie", options.especie);
  }
  if (options?.tamano) {
    query = query.eq("tamano", options.tamano);
  }
  if (options?.sexo) {
    query = query.eq("sexo", options.sexo);
  }
  if (options?.actividad) {
    query = query.eq("actividad", options.actividad);
  }
  if (options?.estado) {
    query = query.eq("estado", options.estado);
  }
  if (options?.rangoEdad === "cachorro") {
    query = query.lte("edad_total_meses", 12);
  } else if (options?.rangoEdad === "joven") {
    query = query.gte("edad_total_meses", 13).lt("edad_total_meses", 48);
  } else if (options?.rangoEdad === "adulto") {
    query = query.gte("edad_total_meses", 48).lt("edad_total_meses", 96);
  } else if (options?.rangoEdad === "senior") {
    query = query.gte("edad_total_meses", 96);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(toSpanishPetError(error, "No se pudieron cargar las mascotas."));
  }

  const rows = (data ?? []) as PetRow[];
  return rows.map((p) => {
    const sorted = (p.mascota_fotos ?? []).sort((a, b) => a.orden - b.orden);
    return {
      ...p,
      mascota_fotos: sorted,
      photoUrl: sorted[0] ? getPetPhotoPublicUrl(sorted[0].storage_path) : "",
    };
  });
}

export async function fetchPetById(petId: string): Promise<PetRow | null> {
  const { data, error } = await supabase
    .from("mascotas")
    .select(`
      id, refugio_id, nombre, especie, tamano, edad_anios, edad_meses, edad_total_meses,
      sexo, actividad, descripcion, req_espacio_min, req_horas_min, req_experiencia,
      req_compromiso, compatible_ninos, compatible_otras_mascotas, estado, eliminada_en,
      creado_en, actualizado_en,
      mascota_fotos ( id, storage_path, mime_type, tamano_bytes, orden )
    `)
    .eq("id", petId)
    .maybeSingle();

  if (error) {
    if (error.code === "22P02") return null;
    throw new Error(toSpanishPetError(error, "No se pudo obtener la información de la mascota."));
  }
  if (!data) return null;

  const row = data as PetRow;
  const sorted = (row.mascota_fotos ?? []).sort((a, b) => a.orden - b.orden);
  return {
    ...row,
    mascota_fotos: sorted,
    photoUrl: sorted[0] ? getPetPhotoPublicUrl(sorted[0].storage_path) : "",
  };
}

function toSpanishPetError(error: { message?: string; code?: string } | null | undefined, fallback: string): string {
  const msg = error?.message ?? "";
  if (!msg) return fallback;
  if (
    msg.includes("(RF-") ||
    msg.includes("(RN-") ||
    msg.includes("Mascota no encontrada") ||
    msg.includes("No tienes permiso") ||
    msg.includes("Solo un administrador") ||
    msg.includes("La mascota debe tener")
  ) {
    return msg;
  }
  if (error?.code === "42501" || msg.toLowerCase().includes("row-level security") || msg.toLowerCase().includes("permission denied")) {
    return "No tienes permiso para modificar mascotas de este refugio o el refugio no está activo.";
  }
  if (error?.code === "PGRST116" || msg.toLowerCase().includes("0 rows")) {
    return "No encontramos la mascota solicitada.";
  }
  if (msg.toLowerCase().includes("mime type") || msg.toLowerCase().includes("invalid")) {
    return "Verifica que las fotos sean JPG o PNG y no superen 5 MB cada una.";
  }
  if (msg.toLowerCase().includes("payload too large") || msg.toLowerCase().includes("exceeded the maximum allowed size")) {
    return "Una de las fotos supera el tamaño máximo permitido de 5 MB.";
  }
  if (msg.toLowerCase().includes("failed to fetch") || msg.toLowerCase().includes("network")) {
    return "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";
  }
  return fallback;
}

async function uploadPhoto(
  refugioId: string,
  mascotaId: string,
  file: File,
  orden: number
): Promise<{ storage_path: string; mime_type: string; tamano_bytes: number; orden: number }> {
  const ext = file.name.split(".").pop()?.toLowerCase() || (file.type === "image/png" ? "png" : "jpg");
  const fileName = `${Date.now()}_${orden}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const storagePath = `${refugioId}/${mascotaId}/${fileName}`;

  const { error } = await supabase.storage
    .from("mascota-fotos")
    .upload(storagePath, file, { contentType: file.type, upsert: true });

  if (error) {
    throw new Error(toSpanishPetError(error, `No se pudo subir la imagen «${file.name}».`));
  }

  return { storage_path: storagePath, mime_type: file.type, tamano_bytes: file.size, orden };
}

async function removeUploadedPhotos(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  await supabase.storage.from("mascota-fotos").remove(paths);
}

async function processPhotosPayload(
  refugioId: string,
  mascotaId: string,
  items: PetPhotoItem[]
): Promise<{
  payload: { storage_path: string; mime_type: string; tamano_bytes: number; orden: number }[];
  uploadedPaths: string[];
}> {
  const payload: { storage_path: string; mime_type: string; tamano_bytes: number; orden: number }[] = [];
  const uploadedPaths: string[] = [];

  try {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.file) {
        const uploaded = await uploadPhoto(refugioId, mascotaId, item.file, i + 1);
        uploadedPaths.push(uploaded.storage_path);
        payload.push(uploaded);
      } else {
        const path = item.storagePath || item.url.replace(/^.*\/mascota-fotos\//, "");
        payload.push({
          storage_path: path,
          mime_type: item.mimeType || "image/jpeg",
          tamano_bytes: item.tamanoBytes || 1024,
          orden: i + 1,
        });
      }
    }
    return { payload, uploadedPaths };
  } catch (err) {
    await removeUploadedPhotos(uploadedPaths);
    throw err;
  }
}

export async function createPet(
  refugioId: string,
  input: PetInputData,
  photos: PetPhotoItem[]
): Promise<PetRow> {
  if (!refugioId) {
    throw new Error("No se encontró el refugio asociado a tu cuenta.");
  }

  const mascotaId = crypto.randomUUID();
  const { payload: fotosPayload, uploadedPaths } = await processPhotosPayload(refugioId, mascotaId, photos);

  const { data, error } = await supabase.rpc("crear_mascota_con_fotos", {
    p_mascota_id: mascotaId,
    p_refugio_id: refugioId,
    p_nombre: input.nombre.trim(),
    p_especie: input.especie,
    p_tamano: input.tamano,
    p_edad_anios: input.edad_anios,
    p_edad_meses: input.edad_meses,
    p_sexo: input.sexo,
    p_actividad: input.actividad,
    p_descripcion: input.descripcion.trim(),
    p_req_espacio_min: input.req_espacio_min,
    p_req_horas_min: input.req_horas_min,
    p_req_experiencia: input.req_experiencia,
    p_req_compromiso: input.req_compromiso,
    p_compatible_ninos: input.compatible_ninos,
    p_compatible_otras_mascotas: input.compatible_otras_mascotas,
    p_fotos: fotosPayload,
  });

  if (error) {
    await removeUploadedPhotos(uploadedPaths);
    throw new Error(toSpanishPetError(error, "No se pudo guardar la mascota. Inténtalo de nuevo."));
  }
  return data as PetRow;
}

export async function updatePet(
  petId: string,
  refugioId: string,
  input: PetInputData,
  photos: PetPhotoItem[],
  photosChanged = true,
  isHidden = false
): Promise<void> {
  if (isHidden && photosChanged) {
    throw new Error(
      "Para cambiar las fotos de una mascota oculta, primero vuelve a publicarla desde Mis mascotas."
    );
  }

  const { error: updErr } = await supabase
    .from("mascotas")
    .update({
      nombre: input.nombre.trim(),
      especie: input.especie,
      tamano: input.tamano,
      edad_anios: input.edad_anios,
      edad_meses: input.edad_meses,
      sexo: input.sexo,
      actividad: input.actividad,
      descripcion: input.descripcion.trim(),
      req_espacio_min: input.req_espacio_min,
      req_horas_min: input.req_horas_min,
      req_experiencia: input.req_experiencia,
      req_compromiso: input.req_compromiso,
      compatible_ninos: input.compatible_ninos,
      compatible_otras_mascotas: input.compatible_otras_mascotas,
    })
    .eq("id", petId);

  if (updErr) {
    throw new Error(toSpanishPetError(updErr, "No se pudieron actualizar los datos de la mascota."));
  }

  if (photosChanged) {
    const { payload: fotosPayload, uploadedPaths } = await processPhotosPayload(refugioId, petId, photos);
    const { error: rpcErr } = await supabase.rpc("reemplazar_fotos_mascota", {
      p_mascota_id: petId,
      p_fotos: fotosPayload,
    });

    if (rpcErr) {
      await removeUploadedPhotos(uploadedPaths);
      throw new Error(toSpanishPetError(rpcErr, "No se pudieron actualizar las fotos de la mascota."));
    }
  }
}

export async function deletePet(petId: string): Promise<void> {
  const { error } = await supabase
    .from("mascotas")
    .update({ eliminada_en: new Date().toISOString() })
    .eq("id", petId);

  if (error) {
    throw new Error(toSpanishPetError(error, "No se pudo eliminar la mascota."));
  }
}

export async function restorePet(petId: string): Promise<void> {
  const { error } = await supabase
    .from("mascotas")
    .update({ eliminada_en: null })
    .eq("id", petId);

  if (error) {
    throw new Error(toSpanishPetError(error, "No se pudo volver a publicar la mascota."));
  }
}

export const ESPECIE_OPTIONS: { value: EspecieMascota; label: string }[] = [
  { value: "perro", label: "Perro" },
  { value: "gato", label: "Gato" },
  { value: "otra", label: "Otra" },
];

export const TAMANO_OPTIONS: { value: TamanoMascota; label: string }[] = [
  { value: "pequeno", label: "Pequeño" },
  { value: "mediano", label: "Mediano" },
  { value: "grande", label: "Grande" },
];

export const SEXO_OPTIONS: { value: SexoMascota; label: string }[] = [
  { value: "macho", label: "Macho" },
  { value: "hembra", label: "Hembra" },
];

export const ACTIVIDAD_OPTIONS: { value: NivelActividad; label: string }[] = [
  { value: "bajo", label: "Bajo" },
  { value: "medio", label: "Medio" },
  { value: "alto", label: "Alto" },
];

export const ESPACIO_OPTIONS: { value: EspacioVivienda; label: string }[] = [
  { value: "reducido", label: "Reducido (departamento o cuarto)" },
  { value: "medio", label: "Medio (casa sin patio)" },
  { value: "amplio", label: "Amplio (casa con patio o jardín)" },
];

export const EXPERIENCIA_OPTIONS: { value: NivelExperiencia; label: string }[] = [
  { value: "ninguna", label: "Ninguna" },
  { value: "basica", label: "Básica" },
  { value: "amplia", label: "Amplia" },
];

export const COMPROMISO_OPTIONS: { value: NivelCompromiso; label: string }[] = [
  { value: "bajo", label: "Bajo" },
  { value: "medio", label: "Medio" },
  { value: "alto", label: "Alto" },
];

export const ESPECIE_LABEL: Record<EspecieMascota, string> = {
  perro: "Perro",
  gato: "Gato",
  otra: "Otra",
};

export const TAMANO_LABEL: Record<TamanoMascota, string> = {
  pequeno: "Pequeño",
  mediano: "Mediano",
  grande: "Grande",
};

export const SEXO_LABEL: Record<SexoMascota, string> = {
  macho: "Macho",
  hembra: "Hembra",
};

export const RANGO_EDAD_OPTIONS: { value: RangoEdad; label: string }[] = [
  { value: "cachorro", label: "Cachorro (0 a 1 año)" },
  { value: "joven", label: "Joven (1 a 3 años)" },
  { value: "adulto", label: "Adulto (4 a 7 años)" },
  { value: "senior", label: "Senior (8+ años)" },
];

export function photoItemsFromPet(photos: PetPhotoRow[] = []): PetPhotoItem[] {
  return [...photos]
    .sort((a, b) => a.orden - b.orden)
    .map((photo, index) => ({
      id: photo.id,
      url: getPetPhotoPublicUrl(photo.storage_path),
      name: `Foto ${index + 1}`,
      storagePath: photo.storage_path,
      mimeType: photo.mime_type,
      tamanoBytes: photo.tamano_bytes,
    }));
}
