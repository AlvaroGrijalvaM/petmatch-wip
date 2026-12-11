import { env } from "../config/env";
import { mailer } from "../config/mailer";

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Envía un correo transaccional mediante SMTP gratuito (R-02, RF-57).
 */
export async function sendTransactionalEmail(payload: EmailPayload): Promise<boolean> {
  if (!mailer) {
    console.log(`📧 [SMTP Simulado] Para: ${payload.to} | Asunto: ${payload.subject}\n${payload.text}`);
    return true;
  }

  try {
    await mailer.sendMail({
      from: env.SMTP_FROM,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html ?? `<p>${payload.text.replace(/\n/g, "<br/>")}</p>`,
    });
    return true;
  } catch (error) {
    console.error(`❌ Error enviando correo a ${payload.to}:`, error);
    return false;
  }
}
