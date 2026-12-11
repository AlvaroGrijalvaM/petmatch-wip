import Stripe from "stripe";
import { env } from "./env";

let stripeClient: Stripe | null = null;

if (env.STRIPE_SECRET_KEY) {
  if (!env.STRIPE_SECRET_KEY.startsWith("sk_test_")) {
    console.warn("⚠️ ADVERTENCIA (R-03): PetMatch debe operar únicamente en modo prueba de Stripe (sk_test_...).");
  }
  stripeClient = new Stripe(env.STRIPE_SECRET_KEY, {
    typescript: true,
  });
} else {
  console.warn("⚠️ STRIPE_SECRET_KEY no configurada. Las rutas de donaciones y Stripe Connect estarán deshabilitadas.");
}

export const stripe = stripeClient;
