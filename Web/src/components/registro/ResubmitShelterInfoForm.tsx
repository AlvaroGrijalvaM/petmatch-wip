import { useState, type FormEvent } from "react";
import { primaryButtonClass, secondaryButtonClass } from "@/components/auth/styles";
import type { ShelterInfo } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { apiRequest } from "@/lib/api";
import type { DocumentType, ShelterDocumentRecord } from "@/lib/types";

const MAX_BYTES = 5 * 1024 * 1024;
const DOC_MIMES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const PHOTO_MIMES = new Set(["image/jpeg", "image/png"]);

interface Props {
  shelter: ShelterInfo;
  documents: ShelterDocumentRecord[];
  onSuccess: () => Promise<void>;
  onCancel: () => void;
  onError: (msg: string) => void;
}

export default function ResubmitShelterInfoForm({
  shelter,
  documents,
  onSuccess,
  onCancel,
  onError,
}: Props) {
  const [phone, setPhone] = useState(shelter.telefono);
  const [city, setCity] = useState(shelter.ciudad);
  const [address, setAddress] = useState(shelter.direccion);
  const [description, setDescription] = useState(shelter.descripcion);
  const [docType, setDocType] = useState<DocumentType>("comprobante_domicilio");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    if (phone.trim().length < 7) {
      onError("Escribe un teléfono de contacto válido.");
      return;
    }
    if (city.trim().length < 2) {
      onError("Escribe una ciudad válida.");
      return;
    }
    if (address.trim().length < 5) {
      onError("Escribe la dirección del refugio (mínimo 5 caracteres).");
      return;
    }
    if (description.trim().length < 10) {
      onError("Escribe una descripción del refugio (mínimo 10 caracteres).");
      return;
    }

    if (docFile) {
      const allowed = docType === "foto" ? PHOTO_MIMES : DOC_MIMES;
      if (!allowed.has(docFile.type)) {
        onError(
          docType === "foto"
            ? "Las fotos del refugio deben estar en formato JPG o PNG."
            : "El documento debe estar en formato PDF, JPG o PNG.",
        );
        return;
      }
      if (docFile.size > MAX_BYTES) {
        onError(`El archivo «${docFile.name}» supera el tamaño máximo de 5 MB (RF-09).`);
        return;
      }
    }

    setBusy(true);
    try {
      if (docFile) {
        const safeName = docFile.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "archivo";
        const path = `${shelter.id}/${docType}_corr_${Date.now()}_${safeName}`;

        const { error: upErr } = await supabase.storage
          .from("refugio-documentos")
          .upload(path, docFile, { contentType: docFile.type });
        if (upErr) throw upErr;

        const { error: insErr } = await supabase.from("documentos_refugio").insert({
          refugio_id: shelter.id,
          tipo: docType,
          storage_path: path,
          nombre_archivo: docFile.name,
          mime_type: docFile.type,
          tamano_bytes: docFile.size,
        });
        if (insErr) {
          await supabase.storage.from("refugio-documentos").remove([path]).catch(() => {});
          throw insErr;
        }

        if (docType !== "foto") {
          const previousDocs = documents.filter((d) => d.tipo === docType);
          if (previousDocs.length > 0) {
            await supabase
              .from("documentos_refugio")
              .delete()
              .in(
                "id",
                previousDocs.map((d) => d.id),
              );
            await supabase.storage
              .from("refugio-documentos")
              .remove(previousDocs.map((d) => d.storage_path))
              .catch(() => {});
          }
        }
      }

      const { error: updErr } = await supabase
        .from("refugios")
        .update({
          telefono: phone.trim(),
          ciudad: city.trim(),
          direccion: address.trim(),
          descripcion: description.trim(),
        })
        .eq("id", shelter.id);
      if (updErr) throw updErr;

      await apiRequest("/auth/submit-shelter-request", { method: "POST" });
      await onSuccess();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Error al reenviar la solicitud.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-4 rounded-2xl bg-white p-6">
      <h3 className="font-heading text-xl font-bold">Corregir información y documentos</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-extrabold uppercase">Teléfono</label>
          <input
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-xl border border-ink/20 px-3 py-2 font-semibold"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-extrabold uppercase">Ciudad</label>
          <input
            required
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full rounded-xl border border-ink/20 px-3 py-2 font-semibold"
          />
        </div>
      </div>
      <div>
        <label className="mb-1 block text-xs font-extrabold uppercase">Dirección</label>
        <input
          required
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className="w-full rounded-xl border border-ink/20 px-3 py-2 font-semibold"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-extrabold uppercase">Descripción</label>
        <textarea
          required
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-xl border border-ink/20 px-3 py-2 font-semibold"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-extrabold uppercase">
            Documento a reemplazar o foto adicional
          </label>
          <select
            value={docType}
            onChange={(e) => {
              setDocType(e.target.value as DocumentType);
              setDocFile(null);
            }}
            className="w-full rounded-xl border border-ink/20 px-3 py-2 font-semibold"
          >
            <option value="identificacion">Identificación oficial</option>
            <option value="comprobante_domicilio">Comprobante de domicilio</option>
            <option value="constancia_existencia">Constancia de existencia</option>
            <option value="foto">Foto adicional del refugio</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-extrabold uppercase">
            Archivo ({docType === "foto" ? "JPG o PNG" : "PDF, JPG o PNG"}, máx. 5 MB)
          </label>
          <input
            key={docType}
            type="file"
            accept={docType === "foto" ? ".jpg,.jpeg,.png" : ".pdf,.jpg,.jpeg,.png"}
            onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
            className="w-full text-sm"
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-3 pt-2">
        <button type="submit" disabled={busy} className={`${primaryButtonClass} sm:w-auto disabled:opacity-50`}>
          {busy ? "Reenviando..." : "Reenviar a revisión"}
        </button>
        <button type="button" onClick={onCancel} className={`${secondaryButtonClass} sm:w-auto`}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
