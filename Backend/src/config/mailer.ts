import nodemailer from "nodemailer";
import { env } from "./env";

let transporter: nodemailer.Transporter | null = null;

if (env.SMTP_USER && env.SMTP_PASS) {
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
  console.log(`✅ Transporte SMTP configurado (${env.SMTP_HOST}:${env.SMTP_PORT}).`);
} else {
  console.warn("⚠️ Credenciales SMTP no configuradas. Los correos transaccionales no saldrán por SMTP.");
}

export const mailer = transporter;
