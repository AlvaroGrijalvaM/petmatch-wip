import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import FileViewerDialog, { type ViewerFile } from "@/components/panel/FileViewerDialog";
import {
  MIN_SHELTER_PHOTOS,
  REQUIRED_DOCUMENT_TYPES,
  SHELTER_DOC_LABELS,
  validateShelterFile,
  type ShelterDocumentType,
} from "@/services/shelterRequest.service";
import type { ShelterDocumentItem } from "@/services/superadmin.service";

function sizeLabel(bytes: number) {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

function useObjectUrls(files: File[]) {
  const urls = useMemo(() => {
    const map = new Map<File, string>();
    for (const file of files) {
      map.set(file, URL.createObjectURL(file));
    }
    return map;
  }, [files]);

  useEffect(() => {
    return () => {
      for (const url of urls.values()) {
        URL.revokeObjectURL(url);
      }
    };
  }, [urls]);

  return urls;
}

const smallBtn =
  "inline-flex cursor-pointer items-center justify-center rounded-full px-3.5 py-1.5 text-xs font-extrabold transition";

export default function ShelterRequestFilesEditor({
  documents,
  photos,
  documentReplacements,
  onDocumentReplace,
  onDocumentReset,
  photoReplacements,
  onPhotoReplace,
  onPhotoReplaceReset,
  addedPhotos,
  onAddPhotos,
  onRemoveAddedPhoto,
  removedPhotoIds,
  onToggleRemovePhoto,
  disabled = false,
}: {
  documents: ShelterDocumentItem[];
  photos: ShelterDocumentItem[];
  documentReplacements: Partial<Record<ShelterDocumentType, File>>;
  onDocumentReplace: (tipo: ShelterDocumentType, file: File) => void;
  onDocumentReset: (tipo: ShelterDocumentType) => void;
  photoReplacements: Record<string, File>;
  onPhotoReplace: (photoId: string, file: File) => void;
  onPhotoReplaceReset: (photoId: string) => void;
  addedPhotos: File[];
  onAddPhotos: (files: File[]) => void;
  onRemoveAddedPhoto: (index: number) => void;
  removedPhotoIds: string[];
  onToggleRemovePhoto: (photoId: string) => void;
  disabled?: boolean;
}) {
  const [fileError, setFileError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<ViewerFile | null>(null);

  const stagedFiles = useMemo(() => {
    const list: File[] = [...addedPhotos];
    for (const docFile of Object.values(documentReplacements)) {
      if (docFile) list.push(docFile);
    }
    for (const photoFile of Object.values(photoReplacements)) {
      if (photoFile) list.push(photoFile);
    }
    return list;
  }, [addedPhotos, documentReplacements, photoReplacements]);

  const objectUrls = useObjectUrls(stagedFiles);

  const finalPhotosCount =
    photos.filter((p) => !removedPhotoIds.includes(p.id)).length + addedPhotos.length;

  function handleDocChange(tipo: ShelterDocumentType, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const err = validateShelterFile(file, "document");
    if (err) {
      setFileError(err);
      return;
    }
    setFileError(null);
    onDocumentReplace(tipo, file);
  }

  function handlePhotoReplaceChange(photoId: string, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const err = validateShelterFile(file, "photo");
    if (err) {
      setFileError(err);
      return;
    }
    setFileError(null);
    onPhotoReplace(photoId, file);
  }

  function handleAddPhotosChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (selected.length === 0) return;

    const valid: File[] = [];
    for (const file of selected) {
      const err = validateShelterFile(file, "photo");
      if (err) {
        setFileError(err);
        return;
      }
      valid.push(file);
    }
    setFileError(null);
    onAddPhotos(valid);
  }

  return (
    <div className="space-y-6 border-t border-ink/15 pt-5">
      <div>
        <h4 className="font-heading text-lg font-bold">Documentos obligatorios</h4>
        <p className="mt-1 text-xs leading-5 text-ink/70">
          Reemplaza únicamente los documentos que necesiten corrección (PDF, JPG o PNG, máx. 5 MB).
        </p>

        {fileError && (
          <p role="alert" className="mt-3 rounded-xl border-2 border-ink/80 bg-white px-4 py-2.5 text-xs font-bold text-ink">
            ⚠ {fileError}
          </p>
        )}

        <ul className="mt-3 space-y-2.5">
          {REQUIRED_DOCUMENT_TYPES.map((tipo) => {
            const currentDoc = documents.find((d) => d.tipo === tipo);
            const replacement = documentReplacements[tipo];
            const label = SHELTER_DOC_LABELS[tipo];
            const previewUrl = replacement
              ? objectUrls.get(replacement) ?? ""
              : currentDoc?.signedUrl ?? "";
            const previewName = replacement ? replacement.name : currentDoc?.nombre_archivo ?? "";
            const previewKind: ViewerFile["kind"] = replacement
              ? replacement.type.startsWith("image/")
                ? "image"
                : "pdf"
              : currentDoc?.mime_type.startsWith("image/")
                ? "image"
                : "pdf";

            return (
              <li
                key={tipo}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-background/60 p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold">{label}</p>
                  {replacement ? (
                    <p className="mt-0.5 truncate text-xs font-bold text-ink">
                      Nuevo archivo: {replacement.name} ({sizeLabel(replacement.size)})
                    </p>
                  ) : currentDoc ? (
                    <p className="mt-0.5 truncate text-xs text-ink/70">
                      Actual: {currentDoc.nombre_archivo} ({sizeLabel(currentDoc.tamano_bytes)})
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs font-bold text-rose-700">
                      Falta adjuntar este documento
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {previewUrl && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        setViewing({
                          title: label,
                          url: previewUrl,
                          fileName: previewName,
                          kind: previewKind,
                        })
                      }
                      className={`${smallBtn} bg-white text-ink hover:bg-cards-2/50`}
                    >
                      Ver
                    </button>
                  )}
                  <label
                    className={`${smallBtn} bg-ink text-background hover:bg-ink/85 ${
                      disabled ? "pointer-events-none opacity-50" : ""
                    }`}
                  >
                    {currentDoc || replacement ? "Reemplazar" : "Subir"}
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      disabled={disabled}
                      onChange={(e) => handleDocChange(tipo, e)}
                      className="sr-only"
                    />
                  </label>
                  {replacement && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onDocumentReset(tipo)}
                      className={`${smallBtn} border border-ink/40 bg-white text-ink hover:bg-cards-2/40`}
                    >
                      Deshacer
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-heading text-lg font-bold">
              Fotos del refugio ({finalPhotosCount}/{MIN_SHELTER_PHOTOS} mín.)
            </h4>
            <p className="mt-1 text-xs leading-5 text-ink/70">
              Puedes reemplazar o agregar fotos de tus instalaciones (JPG o PNG, máx. 5 MB).
            </p>
          </div>
          <label
            className={`${smallBtn} bg-accent text-ink hover:bg-accent-warm ${
              disabled ? "pointer-events-none opacity-50" : ""
            }`}
          >
            + Agregar fotos
            <input
              type="file"
              accept=".jpg,.jpeg,.png"
              multiple
              disabled={disabled}
              onChange={handleAddPhotosChange}
              className="sr-only"
            />
          </label>
        </div>

        <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
          {photos.map((photo, index) => {
            const isRemoved = removedPhotoIds.includes(photo.id);
            const replacement = photoReplacements[photo.id];
            const previewUrl = replacement
              ? objectUrls.get(replacement) ?? ""
              : photo.signedUrl;

            return (
              <li
                key={photo.id}
                className={`overflow-hidden rounded-2xl border bg-background/70 ${
                  isRemoved ? "border-ink/40 opacity-60" : "border-ink/10"
                }`}
              >
                <div className="relative">
                  {previewUrl ? (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        setViewing({
                          title: `Foto ${index + 1} del refugio`,
                          url: previewUrl,
                          fileName: replacement ? replacement.name : photo.nombre_archivo,
                          kind: "image",
                        })
                      }
                      className="block w-full"
                    >
                      <img
                        src={previewUrl}
                        alt={`Foto ${index + 1} del refugio`}
                        className="aspect-4/3 w-full object-cover"
                      />
                    </button>
                  ) : (
                    <div className="flex aspect-4/3 w-full items-center justify-center bg-cards-2/40 text-xs font-bold text-ink/60">
                      Sin vista previa
                    </div>
                  )}
                  {replacement && !isRemoved && (
                    <span className="absolute left-2 top-2 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-extrabold text-ink">
                      Nueva
                    </span>
                  )}
                  {isRemoved && (
                    <span className="absolute left-2 top-2 rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-extrabold text-background">
                      Se eliminará
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 p-2.5">
                  {!isRemoved && (
                    <label
                      className={`${smallBtn} bg-ink text-background hover:bg-ink/85 ${
                        disabled ? "pointer-events-none opacity-50" : ""
                      }`}
                    >
                      Reemplazar
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png"
                        disabled={disabled}
                        onChange={(e) => handlePhotoReplaceChange(photo.id, e)}
                        className="sr-only"
                      />
                    </label>
                  )}

                  {replacement && !isRemoved && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onPhotoReplaceReset(photo.id)}
                      className={`${smallBtn} bg-white text-ink hover:bg-cards-2/40`}
                    >
                      Deshacer
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onToggleRemovePhoto(photo.id)}
                    className={`${smallBtn} border border-ink/30 bg-white text-ink hover:bg-cards-2/40`}
                  >
                    {isRemoved ? "Restaurar" : "Quitar"}
                  </button>
                </div>
              </li>
            );
          })}

          {addedPhotos.map((file, idx) => {
            const url = objectUrls.get(file) ?? "";
            return (
              <li
                key={`${file.name}-${file.size}-${idx}`}
                className="overflow-hidden rounded-2xl border border-ink/15 bg-background/70"
              >
                <div className="relative">
                  {url ? (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        setViewing({
                          title: file.name,
                          url,
                          fileName: file.name,
                          kind: "image",
                        })
                      }
                      className="block w-full"
                    >
                      <img src={url} alt={file.name} className="aspect-4/3 w-full object-cover" />
                    </button>
                  ) : null}
                  <span className="absolute left-2 top-2 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-extrabold text-ink">
                    Agregada
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 p-2.5">
                  <span className="truncate text-xs font-bold text-ink/70">{file.name}</span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onRemoveAddedPhoto(idx)}
                    className={`${smallBtn} border border-ink/30 bg-white text-ink hover:bg-cards-2/40`}
                  >
                    Quitar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <FileViewerDialog file={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}