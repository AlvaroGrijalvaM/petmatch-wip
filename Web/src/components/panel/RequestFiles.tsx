import { useState } from "react";
import FileViewerDialog, { type ViewerFile } from "@/components/panel/FileViewerDialog";
import { DOCUMENT_TYPE_LABELS, type ShelterDocumentItem } from "@/services/superadmin.service";

const sizeLabel = (bytes: number) => {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
};

const mimeLabel = (mime: string) => {
  if (mime === "application/pdf") return "PDF";
  if (mime === "image/png") return "PNG";
  if (mime === "image/jpeg") return "JPG";
  return mime.toUpperCase();
};

const secondaryAction =
  "inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-extrabold transition-colors";

/* Documentos y fotos de la solicitud: cada archivo se puede ver en pantalla o descargar (RF-13, RNF-12). */
export default function RequestFiles({
  documents,
  photos,
}: {
  documents: ShelterDocumentItem[];
  photos: ShelterDocumentItem[];
}) {
  const [viewing, setViewing] = useState<ViewerFile | null>(null);

  return (
    <>
      <section aria-labelledby="docs-title">
        <h2 id="docs-title" className="font-heading text-2xl font-bold">
          Documentos
        </h2>
        {documents.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-white p-4 text-sm font-semibold text-ink/65">
            No hay documentos adjuntos en esta solicitud.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {documents.map((doc) => {
              const label = DOCUMENT_TYPE_LABELS[doc.tipo] ?? doc.tipo;
              const viewerKind: ViewerFile["kind"] = doc.mime_type.startsWith("image/")
                ? "image"
                : "pdf";
              return (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold">{label}</p>
                    <p className="truncate text-sm text-ink/65">
                      {doc.nombre_archivo} · {mimeLabel(doc.mime_type)} · {sizeLabel(doc.tamano_bytes)}
                    </p>
                  </div>
                  {doc.signedUrl ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setViewing({
                            title: label,
                            url: doc.signedUrl,
                            fileName: doc.nombre_archivo,
                            kind: viewerKind,
                          })
                        }
                        className={`${secondaryAction} bg-ink text-background hover:bg-ink/85`}
                      >
                        Ver<span className="sr-only"> {label}</span>
                      </button>
                      <a
                        href={doc.signedUrl}
                        download={doc.nombre_archivo}
                        target="_blank"
                        rel="noreferrer"
                        className={`${secondaryAction} bg-accent hover:bg-accent-warm`}
                      >
                        Descargar<span className="sr-only"> {label}</span>
                      </a>
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-ink/50">Archivo no disponible</span>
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
            No hay fotos adjuntas en esta solicitud.
          </p>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {photos.map((photo, index) => (
              <li key={photo.id} className="overflow-hidden rounded-2xl bg-white">
                {photo.signedUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      setViewing({
                        title: `Foto ${index + 1} del refugio`,
                        url: photo.signedUrl,
                        fileName: photo.nombre_archivo,
                        kind: "image",
                      })
                    }
                    className="group block w-full"
                  >
                    <img
                      src={photo.signedUrl}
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
                  <span className="text-xs font-bold text-ink/65">
                    {sizeLabel(photo.tamano_bytes)}
                  </span>
                  {photo.signedUrl ? (
                    <a
                      href={photo.signedUrl}
                      download={photo.nombre_archivo}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-extrabold underline underline-offset-4 hover:text-ink/70"
                    >
                      Descargar<span className="sr-only"> foto {index + 1}</span>
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <FileViewerDialog file={viewing} onClose={() => setViewing(null)} />
    </>
  );
}
