import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { env } from "../config/env";
import { supabaseAdmin } from "../config/supabase";
import { AppError } from "../middlewares/errorHandler";
import { sendTransactionalEmail } from "../services/email.service";

const registerShelterSchema = z.object({
  email: z.string().email("Correo inválido"),
  contactEmail: z.string().email("Correo de contacto inválido").optional(),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
  nombreResponsable: z.string().min(2),
  nombreRefugio: z.string().min(2),
  telefono: z.string().min(7),
  ciudad: z.string().min(2),
  direccion: z.string().min(5),
  descripcion: z.string().min(10),
});

const DOC_MIMES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const PHOTO_MIMES = new Set(["image/jpeg", "image/png"]);

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "archivo";
}

/**
 * RF-08, RN-03, RN-08: Registra una cuenta de representante de refugio asignando
 * el rol desde app_metadata en el servidor y creando el refugio en estado 'correo_por_confirmar'.
 */
export async function registerShelter(req: Request, res: Response, next: NextFunction) {
  let createdUserId: string | null = null;
  let createdRefugioId: string | null = null;
  const uploadedPaths: string[] = [];

  try {
    const body = registerShelterSchema.parse(req.body);
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const isMultipart = req.is("multipart/form-data") || Object.keys(files).length > 0;

    const itemsToUpload: {
      tipo: "identificacion" | "comprobante_domicilio" | "constancia_existencia" | "foto";
      file: Express.Multer.File;
    }[] = [];

    if (isMultipart) {
      const idFile = files.identification?.[0];
      const addrFile = files.addressProof?.[0];
      const exFile = files.existenceProof?.[0];
      const photos = files.photos ?? [];

      if (!idFile || !addrFile || !exFile) {
        throw new AppError("Debes adjuntar los 3 documentos obligatorios (RF-09).", 400);
      }
      if (photos.length < 3) {
        throw new AppError("Debes subir al menos 3 fotos del refugio (RF-09).", 400);
      }

      for (const f of [idFile, addrFile, exFile]) {
        if (!DOC_MIMES.has(f.mimetype)) {
          throw new AppError(`Formato inválido en "${f.originalname}". Solo PDF, JPG o PNG.`, 400);
        }
      }
      for (const p of photos) {
        if (!PHOTO_MIMES.has(p.mimetype)) {
          throw new AppError(`Formato inválido en "${p.originalname}". Solo JPG o PNG para fotos.`, 400);
        }
      }

      itemsToUpload.push({ tipo: "identificacion", file: idFile });
      itemsToUpload.push({ tipo: "comprobante_domicilio", file: addrFile });
      itemsToUpload.push({ tipo: "constancia_existencia", file: exFile });
      for (const p of photos) {
        itemsToUpload.push({ tipo: "foto", file: p });
      }
    }

    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email: body.email,
      password: body.password,
      email_confirm: false,
      app_metadata: { rol: "representante" },
      user_metadata: { nombre: body.nombreResponsable },
    });

    if (createErr || !created.user) {
      throw new AppError(createErr?.message ?? "No se pudo crear la cuenta.", 400);
    }
    createdUserId = created.user.id;

    const { data: refugio, error: refErr } = await supabaseAdmin
      .from("refugios")
      .insert({
        responsable_id: created.user.id,
        nombre: body.nombreRefugio,
        nombre_responsable: body.nombreResponsable,
        correo: body.contactEmail || body.email,
        telefono: body.telefono,
        ciudad: body.ciudad,
        direccion: body.direccion,
        descripcion: body.descripcion,
        estado: "correo_por_confirmar",
      })
      .select("id, estado")
      .single();

    if (refErr || !refugio) {
      throw new AppError(refErr?.message ?? "No se pudo registrar el refugio.", 400);
    }
    createdRefugioId = refugio.id;

    if (itemsToUpload.length > 0) {
      const docRows: {
        refugio_id: string;
        tipo: string;
        storage_path: string;
        nombre_archivo: string;
        mime_type: string;
        tamano_bytes: number;
      }[] = [];

      for (let i = 0; i < itemsToUpload.length; i++) {
        const { tipo, file } = itemsToUpload[i];
        const storagePath = `${refugio.id}/${tipo}_${i + 1}_${Date.now()}_${sanitizeFilename(file.originalname)}`;

        const { error: uploadErr } = await supabaseAdmin.storage
          .from("refugio-documentos")
          .upload(storagePath, file.buffer, {
            contentType: file.mimetype,
            upsert: false,
          });

        if (uploadErr) {
          throw new AppError(`Error al subir "${file.originalname}": ${uploadErr.message}`, 500);
        }

        uploadedPaths.push(storagePath);
        docRows.push({
          refugio_id: refugio.id,
          tipo,
          storage_path: storagePath,
          nombre_archivo: file.originalname,
          mime_type: file.mimetype,
          tamano_bytes: file.size,
        });
      }

      const { error: docsErr } = await supabaseAdmin.from("documentos_refugio").insert(docRows);
      if (docsErr) {
        throw new AppError(`Error al registrar los documentos: ${docsErr.message}`, 500);
      }
    }

    const webBaseUrl = env.WEB_URL.replace(/\/+$/, "");
    const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
      type: "signup",
      email: body.email,
      password: body.password,
      options: { redirectTo: `${webBaseUrl}/confirmar-correo` },
    });

    if (linkErr) {
      throw new AppError(`No se pudo generar el enlace de confirmación: ${linkErr.message}`, 500);
    }

    if (linkData?.properties?.action_link) {
      await sendTransactionalEmail({
        to: body.email,
        subject: "PetMatch: Confirma tu correo para enviar tu solicitud de refugio",
        text: `Hola ${body.nombreResponsable},\n\nConfirma tu correo electrónico en el siguiente enlace (válido por 1 hora):\n${linkData.properties.action_link}\n\nUna vez confirmado, tu solicitud será enviada al Super Admin para revisión.`,
        actionUrl: linkData.properties.action_link,
        actionText: "Confirmar mi correo",
      });
    }

    res.status(201).json({
      message: "Cuenta creada. Revisa tu correo para confirmar tu cuenta y enviar tu solicitud.",
      userId: created.user.id,
      refugioId: refugio.id,
      estado: refugio.estado,
    });
  } catch (err) {
    if (uploadedPaths.length > 0) {
      try {
        await supabaseAdmin.storage.from("refugio-documentos").remove(uploadedPaths);
      } catch {}
    }
    if (createdRefugioId) {
      try {
        await supabaseAdmin.from("refugios").delete().eq("id", createdRefugioId);
      } catch {}
    }
    if (createdUserId) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(createdUserId);
      } catch {}
    }
    next(err);
  }
}

/**
 * RF-09, RN-01: Envía la solicitud del refugio a 'pendiente_verificacion'
 * una vez que el correo está confirmado y la documentación (3 docs + 3 fotos) está completa.
 */
export async function submitShelterRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;

    const { data: refugio, error } = await supabaseAdmin
      .from("refugios")
      .select("id, estado")
      .eq("responsable_id", userId)
      .single();

    if (error || !refugio) {
      throw new AppError("Refugio no encontrado.", 404);
    }

    if (!["correo_por_confirmar", "informacion_adicional_requerida"].includes(refugio.estado)) {
      throw new AppError(`No puedes enviar la solicitud en el estado actual (${refugio.estado}).`, 400);
    }

    // Comprobar que la documentación esté completa (3 documentos y al menos 3 fotos) mediante la función RPC de la BD (RF-09, RN-18)
    const { data: isComplete, error: rpcErr } = await supabaseAdmin.rpc("refugio_documentacion_completa", {
      p_refugio: refugio.id,
    });

    if (rpcErr || !isComplete) {
      throw new AppError("Tu solicitud aún no cumple con la documentación obligatoria (3 documentos y al menos 3 fotos).", 400);
    }

    const { error: updErr } = await supabaseAdmin
      .from("refugios")
      .update({ estado: "pendiente_verificacion" })
      .eq("id", refugio.id);

    if (updErr) {
      throw new AppError(updErr.message, 400);
    }

    res.json({ ok: true, estado: "pendiente_verificacion" });
  } catch (err) {
    next(err);
  }
}

/**
 * Devuelve el perfil del usuario autenticado y, si aplica, su refugio.
 */
export async function getMe(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    let refugio = null;

    if (user.rol === "representante" || user.rol === "admin_refugio") {
      const { data } = await supabaseAdmin
        .from("refugios")
        .select("id, nombre, estado, motivo_estado, stripe_estado")
        .eq("responsable_id", user.id)
        .single();
      refugio = data;
    }

    res.json({ user, refugio });
  } catch (err) {
    next(err);
  }
}
