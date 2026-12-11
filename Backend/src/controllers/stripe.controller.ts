import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middlewares/errorHandler";
import * as stripeService from "../services/stripe.service";

const createDonationSchema = z.object({
  refugioId: z.string().uuid(),
  mascotaId: z.string().uuid().optional(),
  adopcionId: z.string().uuid().optional(),
  tipo: z.enum(["unica", "post_adopcion"]),
  monto: z.number().min(20).max(10000),
});

const createSponsorshipSchema = z.object({
  refugioId: z.string().uuid(),
  mascotaId: z.string().uuid().optional(),
  monto: z.number().min(20).max(10000),
});

const cancelSponsorshipSchema = z.object({
  motivo: z.string().max(300).optional(),
});

export async function startConnectOnboarding(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await stripeService.createConnectOnboardingLink(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getConnectStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await stripeService.syncConnectStatus(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function unlinkConnect(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await stripeService.unlinkConnectAccount(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function createDonation(req: Request, res: Response, next: NextFunction) {
  try {
    const body = createDonationSchema.parse(req.body);
    const result = await stripeService.createDonationPaymentIntent({
      donorId: req.user!.id,
      donorEmail: req.user!.email,
      donorName: req.user!.nombre,
      refugioId: body.refugioId,
      mascotaId: body.mascotaId,
      adopcionId: body.adopcionId,
      tipo: body.tipo,
      monto: body.monto,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function createSponsorship(req: Request, res: Response, next: NextFunction) {
  try {
    const body = createSponsorshipSchema.parse(req.body);
    const result = await stripeService.createMonthlySponsorship({
      donorId: req.user!.id,
      donorEmail: req.user!.email,
      donorName: req.user!.nombre,
      refugioId: body.refugioId,
      mascotaId: body.mascotaId,
      monto: body.monto,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function cancelSponsorship(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const body = cancelSponsorshipSchema.parse(req.body ?? {});
    const result = await stripeService.cancelSponsorship(req.user!.id, id, body.motivo);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function stripeWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const signature = req.headers["stripe-signature"];
    if (!signature || typeof signature !== "string") {
      throw new AppError("Cabecera stripe-signature faltante.", 400);
    }
    if (!Buffer.isBuffer(req.body)) {
      throw new AppError("El cuerpo del webhook debe recibirse como raw Buffer.", 400);
    }

    const result = await stripeService.handleStripeWebhook(req.body, signature);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
