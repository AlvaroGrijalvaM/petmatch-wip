import Stripe from "stripe";
import { env } from "../config/env";
import { stripe } from "../config/stripe";
import { supabaseAdmin } from "../config/supabase";
import { AppError } from "../middlewares/errorHandler";

function requireStripe(): Stripe {
  if (!stripe) {
    throw new AppError("Stripe no está configurado en el servidor.", 503);
  }
  return stripe;
}

function throwStripeApiError(err: unknown, fallback: string): never {
  if (err instanceof AppError) throw err;
  if (err instanceof Stripe.errors.StripeError) {
    if (err.type === "StripeAuthenticationError") {
      throw new AppError("La clave de Stripe configurada en el servidor es inválida.", 502);
    }
    if (err.code === "account_invalid" || err.statusCode === 404 || err.message?.includes("No such account")) {
      throw new AppError(
        "La cuenta de Stripe vinculada no existe o no pertenece al entorno actual de Stripe.",
        400
      );
    }
    throw new AppError(
      err.message || fallback,
      err.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 502
    );
  }
  throw err;
}

/**
 * Obtiene el refugio del administrador autenticado y verifica que esté Activo.
 */
async function getActiveShelterForAdmin(adminId: string) {
  const { data: refugio, error } = await supabaseAdmin
    .from("refugios")
    .select("id, nombre, correo, estado, stripe_account_id, stripe_estado")
    .eq("responsable_id", adminId)
    .single();

  if (error || !refugio) {
    throw new AppError("Refugio no encontrado para este administrador.", 404);
  }
  if (refugio.estado !== "activo") {
    throw new AppError("Solo los refugios en estado Activo pueden gestionar Stripe (RN-02).", 403);
  }
  return refugio;
}

/**
 * RF-47: Inicia o continúa el onboarding de Stripe Connect Express para el refugio.
 */
export async function createConnectOnboardingLink(adminId: string) {
  const client = requireStripe();
  const refugio = await getActiveShelterForAdmin(adminId);

  let accountId = refugio.stripe_account_id;

  try {
    if (!accountId) {
      const account = await client.accounts.create({
        type: "express",
        country: "MX",
        email: refugio.correo,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        metadata: {
          refugio_id: refugio.id,
        },
      });
      accountId = account.id;

      const { error: updError } = await supabaseAdmin
        .from("refugios")
        .update({
          stripe_account_id: accountId,
          stripe_estado: "en_proceso",
        })
        .eq("id", refugio.id);

      if (updError) {
        throw new AppError(`No se pudo guardar la cuenta de Stripe: ${updError.message}`, 500);
      }
    }

    const returnUrl = `${env.WEB_URL}/refugio/donaciones?stripe=return`;
    const refreshUrl = `${env.WEB_URL}/refugio/donaciones?stripe=refresh`;

    const accountLink = await client.accountLinks.create({
      account: accountId,
      refresh_url: refreshUrl,
      return_url: returnUrl,
      type: "account_onboarding",
    });

    return {
      url: accountLink.url,
      stripe_account_id: accountId,
      stripe_estado: refugio.stripe_estado === "sin_vincular" ? "en_proceso" : refugio.stripe_estado,
    };
  } catch (err) {
    throwStripeApiError(err, "No se pudo iniciar la vinculación con Stripe.");
  }
}

/**
 * Sincroniza el estado de la cuenta Connect Express consultando a Stripe.
 */
export async function syncConnectStatus(adminId: string) {
  const client = requireStripe();
  const refugio = await getActiveShelterForAdmin(adminId);

  if (!refugio.stripe_account_id) {
    return {
      stripe_estado: "sin_vincular",
      charges_enabled: false,
      details_submitted: false,
      stripe_account_last4: null,
    };
  }

  try {
    const account = await client.accounts.retrieve(refugio.stripe_account_id);
    const nuevoEstado = account.charges_enabled && account.details_submitted ? "vinculada" : "en_proceso";

    if (nuevoEstado !== refugio.stripe_estado) {
      await supabaseAdmin.from("refugios").update({ stripe_estado: nuevoEstado }).eq("id", refugio.id);
    }

    return {
      stripe_estado: nuevoEstado,
      charges_enabled: account.charges_enabled,
      details_submitted: account.details_submitted,
      stripe_account_last4: refugio.stripe_account_id.slice(-4),
    };
  } catch (err) {
    throwStripeApiError(err, "No se pudo consultar el estado de la cuenta en Stripe.");
  }
}

/**
 * RF-48, RN-09: Desvincula la cuenta de Stripe del refugio, borra el identificador
 * y cancela suscripciones activas en Stripe.
 */
export async function unlinkConnectAccount(adminId: string) {
  const client = requireStripe();
  const refugio = await getActiveShelterForAdmin(adminId);

  if (!refugio.stripe_account_id) {
    throw new AppError("El refugio no tiene ninguna cuenta de Stripe vinculada.", 400);
  }

  // Cancelar suscripciones activas en Stripe antes de desvincular
  const { data: apadrinamientos } = await supabaseAdmin
    .from("apadrinamientos")
    .select("id, stripe_subscription_id")
    .eq("refugio_id", refugio.id)
    .in("estado", ["pendiente", "activo"]);

  if (apadrinamientos) {
    for (const ap of apadrinamientos) {
      if (ap.stripe_subscription_id) {
        try {
          await client.subscriptions.cancel(ap.stripe_subscription_id);
        } catch (err) {
          console.warn(`No se pudo cancelar suscripción ${ap.stripe_subscription_id}:`, err);
        }
      }
    }
  }

  // El trigger trg_refugios_despues cancela en BD y notifica a los donantes (RF-48)
  const { error } = await supabaseAdmin
    .from("refugios")
    .update({
      stripe_account_id: null,
      stripe_estado: "sin_vincular",
    })
    .eq("id", refugio.id);

  if (error) {
    throw new AppError(`Error al desvincular cuenta: ${error.message}`, 500);
  }

  return { ok: true, stripe_estado: "sin_vincular" };
}

/**
 * Obtiene o crea un Customer en Stripe para el donante (RN-09).
 */
async function ensureStripeCustomer(donorId: string, email: string, name: string): Promise<string> {
  const client = requireStripe();

  const { data: perfil } = await supabaseAdmin
    .from("perfiles")
    .select("stripe_customer_id")
    .eq("id", donorId)
    .single();

  if (perfil?.stripe_customer_id) {
    return perfil.stripe_customer_id;
  }

  const customer = await client.customers.create({
    email,
    name,
    metadata: { usuario_id: donorId },
  });

  await supabaseAdmin
    .from("perfiles")
    .update({ stripe_customer_id: customer.id })
    .eq("id", donorId);

  return customer.id;
}

/**
 * RF-49, RF-51, RN-13, RN-14: Crea un PaymentIntent para donación única o post-adopción.
 * El 100% va a la cuenta Connect del refugio (RN-13).
 */
export async function createDonationPaymentIntent(params: {
  donorId: string;
  donorEmail: string;
  donorName: string;
  refugioId: string;
  mascotaId?: string;
  adopcionId?: string;
  tipo: "unica" | "post_adopcion";
  monto: number;
}) {
  const client = requireStripe();

  if (params.monto < 20 || params.monto > 10000) {
    throw new AppError("El monto debe estar entre $20 y $10,000 MXN (RN-13).", 400);
  }

  const { data: refugio, error: refErr } = await supabaseAdmin
    .from("refugios")
    .select("id, nombre, estado, stripe_estado, stripe_account_id")
    .eq("id", params.refugioId)
    .single();

  if (refErr || !refugio) {
    throw new AppError("Refugio no encontrado.", 404);
  }
  if (refugio.estado !== "activo" || refugio.stripe_estado !== "vinculada" || !refugio.stripe_account_id) {
    throw new AppError("Este refugio no está habilitado para recibir donaciones (RN-02, RN-13).", 400);
  }

  if (params.tipo === "post_adopcion") {
    if (!params.adopcionId) {
      throw new AppError("La donación post-adopción requiere el identificador de adopción (RN-14).", 400);
    }
    const { data: adop } = await supabaseAdmin
      .from("adopciones")
      .select("id")
      .eq("id", params.adopcionId)
      .eq("adoptante_id", params.donorId)
      .eq("refugio_id", params.refugioId)
      .single();

    if (!adop) {
      throw new AppError("La donación post-adopción solo aplica a una adopción tuya en ese refugio (RN-14).", 403);
    }
  }

  const customerId = await ensureStripeCustomer(params.donorId, params.donorEmail, params.donorName);
  const amountCentavos = Math.round(params.monto * 100);

  // Crear PaymentIntent hacia la cuenta conectada del refugio (100% al refugio, RN-13)
  const paymentIntent = await client.paymentIntents.create({
    amount: amountCentavos,
    currency: "mxn",
    customer: customerId,
    automatic_payment_methods: { enabled: true },
    transfer_data: {
      destination: refugio.stripe_account_id,
    },
    metadata: {
      tipo: params.tipo,
      donante_id: params.donorId,
      refugio_id: params.refugioId,
      mascota_id: params.mascotaId ?? "",
      adopcion_id: params.adopcionId ?? "",
    },
  });

  // Registrar donación pendiente en BD (RN-07: solo el webhook la pasa a exitosa)
  const { data: donacion, error: donErr } = await supabaseAdmin
    .from("donaciones")
    .insert({
      donante_id: params.donorId,
      refugio_id: params.refugioId,
      mascota_id: params.mascotaId ?? null,
      adopcion_id: params.adopcionId ?? null,
      tipo: params.tipo,
      monto: params.monto,
      moneda: "MXN",
      estado: "pendiente",
      stripe_payment_intent_id: paymentIntent.id,
    })
    .select("id")
    .single();

  if (donErr || !donacion) {
    throw new AppError(`Error registrando donación: ${donErr?.message}`, 500);
  }

  return {
    donacionId: donacion.id,
    paymentIntentId: paymentIntent.id,
    clientSecret: paymentIntent.client_secret,
    customerId,
  };
}

/**
 * RF-50, RN-09, RN-13: Crea una suscripción mensual (apadrinamiento) en Stripe.
 */
export async function createMonthlySponsorship(params: {
  donorId: string;
  donorEmail: string;
  donorName: string;
  refugioId: string;
  mascotaId?: string;
  monto: number;
}) {
  const client = requireStripe();

  if (params.monto < 20 || params.monto > 10000) {
    throw new AppError("El monto mensual debe estar entre $20 y $10,000 MXN (RN-13).", 400);
  }

  const { data: refugio } = await supabaseAdmin
    .from("refugios")
    .select("id, nombre, estado, stripe_estado, stripe_account_id")
    .eq("id", params.refugioId)
    .single();

  if (!refugio || refugio.estado !== "activo" || refugio.stripe_estado !== "vinculada" || !refugio.stripe_account_id) {
    throw new AppError("Este refugio no está habilitado para apadrinamientos (RN-02, RN-13).", 400);
  }

  const customerId = await ensureStripeCustomer(params.donorId, params.donorEmail, params.donorName);
  const amountCentavos = Math.round(params.monto * 100);

  // Crear registro pendiente en BD
  const { data: apad, error: apErr } = await supabaseAdmin
    .from("apadrinamientos")
    .insert({
      donante_id: params.donorId,
      refugio_id: params.refugioId,
      mascota_id: params.mascotaId ?? null,
      monto: params.monto,
      moneda: "MXN",
      estado: "pendiente",
    })
    .select("id")
    .single();

  if (apErr || !apad) {
    throw new AppError(`No se pudo crear el registro de apadrinamiento: ${apErr?.message}`, 500);
  }

  const product = await client.products.create({
    name: `Apadrinamiento mensual · ${refugio.nombre}`,
    metadata: { apadrinamiento_id: apad.id, refugio_id: refugio.id },
  });

  const subscription = await client.subscriptions.create({
    customer: customerId,
    items: [
      {
        price_data: {
          currency: "mxn",
          product: product.id,
          unit_amount: amountCentavos,
          recurring: { interval: "month" },
        },
      },
    ],
    payment_behavior: "default_incomplete",
    payment_settings: { save_default_payment_method: "on_subscription" },
    transfer_data: {
      destination: refugio.stripe_account_id,
    },
    metadata: {
      apadrinamiento_id: apad.id,
      donante_id: params.donorId,
      refugio_id: params.refugioId,
      mascota_id: params.mascotaId ?? "",
    },
    expand: ["latest_invoice.payment_intent"],
  });

  await supabaseAdmin
    .from("apadrinamientos")
    .update({ stripe_subscription_id: subscription.id })
    .eq("id", apad.id);

  const invoice = subscription.latest_invoice as Stripe.Invoice | null;
  const paymentIntent = invoice?.payment_intent as Stripe.PaymentIntent | null;

  return {
    apadrinamientoId: apad.id,
    subscriptionId: subscription.id,
    clientSecret: paymentIntent?.client_secret ?? null,
    customerId,
  };
}

/**
 * RF-50, RN-09: Cancela un apadrinamiento mensual del usuario autenticado.
 */
export async function cancelSponsorship(donorId: string, sponsorshipId: string, reason?: string) {
  const client = requireStripe();

  const { data: apad, error } = await supabaseAdmin
    .from("apadrinamientos")
    .select("id, donante_id, estado, stripe_subscription_id")
    .eq("id", sponsorshipId)
    .single();

  if (error || !apad) {
    throw new AppError("Apadrinamiento no encontrado.", 404);
  }
  if (apad.donante_id !== donorId) {
    throw new AppError("No tienes permiso para cancelar este apadrinamiento.", 403);
  }
  if (apad.estado === "cancelado") {
    return { ok: true, message: "El apadrinamiento ya estaba cancelado." };
  }

  if (apad.stripe_subscription_id) {
    try {
      await client.subscriptions.cancel(apad.stripe_subscription_id);
    } catch (err) {
      console.warn("Advertencia cancelando en Stripe:", err);
    }
  }

  await supabaseAdmin
    .from("apadrinamientos")
    .update({
      estado: "cancelado",
      cancelado_en: new Date().toISOString(),
      motivo_cancelacion: reason ?? "Cancelado por el donante.",
    })
    .eq("id", sponsorshipId);

  return { ok: true };
}

/**
 * RF-53, RN-07, RNF-11: Procesamiento idempotente de Webhooks de Stripe.
 */
export async function handleStripeWebhook(rawBody: Buffer, signature: string) {
  const client = requireStripe();

  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError("STRIPE_WEBHOOK_SECRET no configurada.", 500);
  }

  let event: Stripe.Event;
  try {
    event = client.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Firma inválida";
    throw new AppError(`Firma de webhook Stripe inválida: ${message}`, 400);
  }

  // Verificar idempotencia en stripe_eventos (RF-53, RNF-24)
  const { error: idempErr } = await supabaseAdmin.from("stripe_eventos").insert({
    id: event.id,
    tipo_evento: event.type,
    payload: event.data as unknown as Record<string, unknown>,
  });

  if (idempErr) {
    if (idempErr.code === "23505") {
      // Ya procesado anteriormente
      return { received: true, duplicate: true };
    }
    throw new AppError(`Error registrando evento Stripe: ${idempErr.message}`, 500);
  }

  switch (event.type) {
    case "account.updated": {
      const account = event.data.object as Stripe.Account;
      const nuevoEstado = account.charges_enabled && account.details_submitted ? "vinculada" : "en_proceso";
      await supabaseAdmin
        .from("refugios")
        .update({ stripe_estado: nuevoEstado })
        .eq("stripe_account_id", account.id);
      break;
    }

    case "payment_intent.succeeded": {
      const pi = event.data.object as Stripe.PaymentIntent;
      // RN-07: Solo el webhook confirma la donación como 'exitosa'
      await supabaseAdmin
        .from("donaciones")
        .update({
          estado: "exitosa",
          confirmada_en: new Date().toISOString(),
        })
        .eq("stripe_payment_intent_id", pi.id)
        .eq("estado", "pendiente");
      break;
    }

    case "payment_intent.payment_failed": {
      const pi = event.data.object as Stripe.PaymentIntent;
      await supabaseAdmin
        .from("donaciones")
        .update({
          estado: "fallida",
          motivo_fallo: pi.last_payment_error?.message ?? "Pago rechazado por Stripe.",
        })
        .eq("stripe_payment_intent_id", pi.id)
        .eq("estado", "pendiente");
      break;
    }

    case "invoice.payment_succeeded": {
      const invoice = event.data.object as Stripe.Invoice;
      if (invoice.subscription) {
        const subId = typeof invoice.subscription === "string" ? invoice.subscription : invoice.subscription.id;

        const { data: apad } = await supabaseAdmin
          .from("apadrinamientos")
          .select("id, donante_id, refugio_id, mascota_id, monto, estado")
          .eq("stripe_subscription_id", subId)
          .single();

        if (apad) {
          if (apad.estado === "pendiente") {
            await supabaseAdmin
              .from("apadrinamientos")
              .update({ estado: "activo" })
              .eq("id", apad.id);
          }

          const piId = typeof invoice.payment_intent === "string" ? invoice.payment_intent : invoice.payment_intent?.id;
          if (piId) {
            await supabaseAdmin.from("donaciones").upsert(
              {
                donante_id: apad.donante_id,
                refugio_id: apad.refugio_id,
                mascota_id: apad.mascota_id,
                apadrinamiento_id: apad.id,
                tipo: "mensual",
                monto: apad.monto,
                moneda: "MXN",
                estado: "exitosa",
                confirmada_en: new Date().toISOString(),
                stripe_payment_intent_id: piId,
              },
              { onConflict: "stripe_payment_intent_id" }
            );
          }
        }
      }
      break;
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      await supabaseAdmin
        .from("apadrinamientos")
        .update({
          estado: "cancelado",
          cancelado_en: new Date().toISOString(),
          motivo_cancelacion: "Suscripción cancelada en Stripe.",
        })
        .eq("stripe_subscription_id", sub.id)
        .neq("estado", "cancelado");
      break;
    }

    default:
      break;
  }

  return { received: true, duplicate: false };
}


