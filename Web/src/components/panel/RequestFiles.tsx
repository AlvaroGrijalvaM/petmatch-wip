import { useState } from "react";
import FileViewerDialog, { type ViewerFile } from "@/components/panel/FileViewerDialog";
import { DOCUMENT_TYPE_LABEL, mapEnumLabel } from "@/lib/mappers";
import type { DocumentType } from "@/lib/types";

export interface RequestFileItem {
  id: string;
  tipo: DocumentType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string | null;
  downloadUrl?: string | null;
}

const sizeLabel = (bytes: number) => {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
};

const formatLabel = (mimeType: string) => {
  if (mimeType === "application/pdf") return "PDF";
  if (mimeType === "image/jpeg") return "JPG";
  if (mimeType === "image/png") return "PNG";
  return mimeType;
};

const secondaryAction =
  "inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-extrabold transition-colors";

/* Documentos y fotos de la solicitud: cada archivo se puede ver en pantalla o descargar (RF-13). */
export default function RequestFiles({
  documents,
  photos,
}: {
  documents: RequestFileItem[];
  photos: RequestFileItem[];
}) {
  const [viewing, setViewing] = useState<ViewerFile | null>(null);

  return (
    <>
      <section aria-labelledby="docs-title">
        <h2 id="docs-title" className="font-heading text-2xl font-bold">
          Documentos <span className="text-ink/50">({documents.length})</span>
        </h2>
        {documents.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-white p-4 text-sm font-semibold text-ink/65">
            No hay documentos adjuntos en esta solicitud.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {documents.map((doc) => {
              const kindLabel = mapEnumLabel(DOCUMENT_TYPE_LABEL, doc.tipo);
              const viewerKind: ViewerFile["kind"] = doc.mimeType === "application/pdf" ? "pdf" : "image";
              const dlUrl = doc.downloadUrl ?? doc.url;
              return (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold">{kindLabel}</p>
                    <p className="truncate text-sm text-ink/65">
                      {doc.fileName} · {formatLabel(doc.mimeType)} · {sizeLabel(doc.sizeBytes)}
                    </p>
                  </div>
                  {doc.url ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setViewing({ title: kindLabel, url: doc.url!, fileName: doc.fileName, kind: viewerKind })
                        }
                        className={`${secondaryAction} cursor-pointer bg-ink text-background hover:bg-ink/85`}
                      >
                        Ver<span className="sr-only"> {kindLabel}</span>
                      </button>
                      <a
                        href={dlUrl ?? doc.url}
                        download={doc.fileName}
                        target="_blank"
                        rel="noreferrer"
                        className={`${secondaryAction} bg-accent hover:bg-accent-warm`}
                      >
                        Descargar<span className="sr-only"> {kindLabel}</span>
                      </a>
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-ink/55">Archivo no disponible</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="photos-title" className="mt-10">
        <h2 id="photos-title" className="font-heading text-2xl font-bold">
          Fotos del refugio <span className="text-ink/50">({photos.length})</span>
        </h2>
        {photos.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-white p-4 text-sm font-semibold text-ink/65">
            No hay fotografías adjuntas en esta solicitud.
          </p>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {photos.map((photo, index) => {
              const dlUrl = photo.downloadUrl ?? photo.url;
              return (
                <li key={photo.id} className="overflow-hidden rounded-2xl bg-white">
                  {photo.url ? (
                    <button
                      type="button"
                      onClick={() =>
                        setViewing({
                          title: `Foto ${index + 1} del refugio`,
                          url: photo.url!,
                          fileName: photo.fileName,
                          kind: "image",
                        })
                      }
                      className="group block w-full cursor-pointer"
                    >
                      <img
                        src={photo.url}
                        alt={`Foto ${index + 1} del refugio`}
                        loading="lazy"
                        className="aspect-4/3 w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </button>
                  ) : (
                    <div className="flex aspect-4/3 w-full items-center justify-center bg-cards-2/40 px-3 text-center text-xs font-bold text-ink/60">
                      Vista previa no disponible
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="text-xs font-bold text-ink/65">{sizeLabel(photo.sizeBytes)}</span>
                    {dlUrl ? (
                      <a
                        href={dlUrl}
                        download={photo.fileName}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm font-extrabold underline underline-offset-4 hover:text-ink/70"
                      >
                        Descargar<span className="sr-only"> foto {index + 1}</span>
                      </a>
                    ) : (
                      <span className="text-xs text-ink/50">—</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <FileViewerDialog file={viewing} onClose={() => setViewing(null)} />
    </>
  );
}
