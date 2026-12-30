import { apiClient } from "@/lib/apiClient";
import { supabase } from "@/lib/supabaseClient";
import type { ShelterDocumentItem } from "@/services/superadmin.service";
import type { EstadoRefugio, TipoDocumentoRefugio } from "@/types/database";

export type ShelterDocumentType = Exclude<TipoDocumentoRefugio, "foto">;

export const REQUIRED_DOCUMENT_TYPES: ShelterDocumentType[] = [
  "identificacion",
  "comprobante_domicilio",
  "constancia_existencia",
];

export const SHELTER_DOC_LABELS: Record<ShelterDocumentType, string> = {
  identificacion: "Identificación oficial del responsable",
  comprobante_domicilio: "Comprobante de domicilio del refugio",
  constancia_existencia: "Documento que respalde la existencia del refugio",
};

export const MAX_SHELTER_FILE_BYTES = 5 * 1024 * 1024;
export const DOC_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export const PHOTO_MIME_TYPES = ["image/jpeg", "image/png"] as const;
export const MIN_SHELTER_PHOTOS = 3;

export interface ShelterRequestRecord {
  id: string;
  nombre: string;
  nombre_responsable: string;
  correo: string;
  telefono: string;
  ciudad: string;
  direccion: string;
  descripcion: string;
  estado: EstadoRefugio;
  motivo_estado: string | null;
  enviada_en: string | null;
  creado_en: string;
}

export interface ShelterRequestDetails {
  shelter: ShelterRequestRecord;
  documents: ShelterDocumentItem[];
  photos: ShelterDocumentItem[];
}

export function validateShelterFile(file: File, kind: "document" | "photo"): string | null {
  const allowed: readonly string[] = kind === "document" ? DOC_MIME_TYPES : PHOTO_MIME_TYPES;
  const formats = kind === "document" ? "PDF, JPG o PNG" : "JPG o PNG";

  if (!allowed.includes(file.type)) {
    return `«${file.name}» no tiene un formato válido. Sube un archivo ${formats}.`;
  }
  if (file.size <= 0 || file.size > MAX_SHELTER_FILE_BYTES) {
    return `«${file.name}» supera el tamaño máximo de 5 MB. Sube una versión más ligera.`;
  }
  return null;
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "archivo";
}

function toSpanishStorageError(err: { message?: string } | null | undefined, fallback: string): string {
  const msg = (err?.message ?? "").toLowerCase();
  if (!msg) return fallback;
  if (msg.includes("row-level security") || msg.includes("permission denied")) {
    return "No tienes permiso para modificar los archivos en el estado actual de tu solicitud.";
  }
  if (msg.includes("payload too large") || msg.includes("maximum allowed size")) {
    return "Uno de los archivos supera el tamaño máximo permitido de 5 MB.";
  }
  if (msg.includes("mime type")) {
    return "El formato de uno de los archivos no está permitido.";
  }
  if (msg.includes("failed to fetch") || msg.includes("network")) {
    return "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";
  }
  return fallback;
}

export async function fetchMyShelterRequest(userId: string): Promise<ShelterRequestDetails | null> {
  const { data: shelter, error: shelterErr } = await supabase
    .from("refugios")
    .select(
      "id, nombre, nombre_responsable, correo, telefono, ciudad, direccion, descripcion, estado, motivo_estado, enviada_en, creado_en"
    )
    .eq("responsable_id", userId)
    .maybeSingle();

  if (shelterErr) {
    throw new Error("No pudimos cargar los datos de tu solicitud.");
  }

  if (!shelter) {
    return null;
  }

  const { data: docsRaw, error: docsErr } = await supabase
    .from("documentos_refugio")
    .select("id, tipo, storage_path, nombre_archivo, mime_type, tamano_bytes, subido_en")
    .eq("refugio_id", shelter.id)
    .order("subido_en", { ascending: true });

  if (docsErr) {
    throw new Error("No pudimos cargar los documentos y fotos de tu solicitud.");
  }

  const rows = (docsRaw ?? []) as Omit<ShelterDocumentItem, "signedUrl">[];
  const signedMap = new Map<string, string>();

  if (rows.length > 0) {
    const paths = rows.map((r) => r.storage_path);
    const { data: signedData } = await supabase.storage
      .from("refugio-documentos")
      .createSignedUrls(paths, 3600);

    if (signedData) {
      for (const item of signedData) {
        if (item.path && item.signedUrl) {
          signedMap.set(item.path, item.signedUrl);
        }
      }
    }
  }

  const withUrls: ShelterDocumentItem[] = rows.map((row) => ({
    ...row,
    signedUrl: signedMap.get(row.storage_path) ?? "",
  }));

  return {
    shelter: shelter as ShelterRequestRecord,
    documents: withUrls.filter((d) => d.tipo !== "foto"),
    photos: withUrls.filter((d) => d.tipo === "foto"),
  };
}

async function uploadAndInsertDocument(
  refugioId: string,
  tipo: TipoDocumentoRefugio,
  file: File
): Promise<string> {
  const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const storagePath = `${refugioId}/${tipo}_${uniqueSuffix}_${sanitizeFilename(file.name)}`;

  const { error: uploadErr } = await supabase.storage
    .from("refugio-documentos")
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadErr) {
    throw new Error(
      toSpanishStorageError(uploadErr, `No se pudo subir el archivo «${file.name}».`)
    );
  }

  const { error: insertErr } = await supabase.from("documentos_refugio").insert({
    refugio_id: refugioId,
    tipo,
    storage_path: storagePath,
    nombre_archivo: file.name,
    mime_type: file.type,
    tamano_bytes: file.size,
  });

  if (insertErr) {
    await supabase.storage.from("refugio-documentos").remove([storagePath]);
    throw new Error(
      toSpanishStorageError(insertErr, `No se pudo registrar el archivo «${file.name}».`)
    );
  }

  return storagePath;
}

async function removeDocuments(items: ShelterDocumentItem[]): Promise<void> {
  if (items.length === 0) return;

  const ids = items.map((item) => item.id);
  const { error: delErr } = await supabase.from("documentos_refugio").delete().in("id", ids);
  if (delErr) {
    throw new Error(
      toSpanishStorageError(delErr, "No se pudieron eliminar los archivos anteriores.")
    );
  }

  const paths = items.map((item) => item.storage_path).filter(Boolean);
  if (paths.length > 0) {
    await supabase.storage.from("refugio-documentos").remove(paths);
  }
}

export async function saveShelterCorrectionsAndResubmit(params: {
  refugioId: string;
  fields: {
    nombre: string;
    ciudad: string;
    direccion: string;
    telefono: string;
    descripcion: string;
  };
  documentReplacements: Partial<Record<ShelterDocumentType, File>>;
  existingDocuments: ShelterDocumentItem[];
  photoReplacements: Record<string, File>;
  addedPhotos: File[];
  removedPhotoIds: string[];
  existingPhotos: ShelterDocumentItem[];
}): Promise<void> {
  const {
    refugioId,
    fields,
    documentReplacements,
    existingDocuments,
    photoReplacements,
    addedPhotos,
    removedPhotoIds,
    existingPhotos,
  } = params;

  const { error: updErr } = await supabase
    .from("refugios")
    .update({
      nombre: fields.nombre.trim(),
      ciudad: fields.ciudad.trim(),
      direccion: fields.direccion.trim(),
      telefono: fields.telefono.trim(),
      descripcion: fields.descripcion.trim(),
    })
    .eq("id", refugioId);

  if (updErr) {
    throw new Error("No pudimos guardar los cambios de tu refugio.");
  }

  for (const tipo of REQUIRED_DOCUMENT_TYPES) {
    const newFile = documentReplacements[tipo];
    if (!newFile) continue;

    await uploadAndInsertDocument(refugioId, tipo, newFile);
    const oldDocs = existingDocuments.filter((doc) => doc.tipo === tipo);
    await removeDocuments(oldDocs);
  }

  for (const oldPhoto of existingPhotos) {
    if (removedPhotoIds.includes(oldPhoto.id)) continue;
    const replacement = photoReplacements[oldPhoto.id];
    if (!replacement) continue;

    await uploadAndInsertDocument(refugioId, "foto", replacement);
    await removeDocuments([oldPhoto]);
  }

  for (const file of addedPhotos) {
    await uploadAndInsertDocument(refugioId, "foto", file);
  }

  const photosToRemove = existingPhotos.filter((p) => removedPhotoIds.includes(p.id));
  await removeDocuments(photosToRemove);

  await apiClient.post("/auth/submit-shelter-request");
}