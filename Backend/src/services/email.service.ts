import { env } from "../config/env";
import { mailer } from "../config/mailer";

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html?: string;
  actionUrl?: string;
  actionText?: string;
}

function buildEmailHtml(subject: string, text: string, actionUrl?: string, actionText?: string): string {
  const formattedMsg = text.replace(/\n/g, "<br/>");
  const buttonHtml = actionUrl && actionText ? `
    <div style="margin: 24px 0; text-align: center;">
      <a href="${actionUrl}" style="background-color: #1a1a1a; color: #ffffff; padding: 12px 28px; border-radius: 9999px; text-decoration: none; font-weight: bold; font-size: 14px; display: inline-block;">
        ${actionText}
      </a>
    </div>
  ` : "";

  return `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <title>${subject}</title>
    </head>
    <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8f6f0; color: #1a1a1a; margin: 0; padding: 20px;">
      <div style="max-width: 560px; margin: 0 auto; background-color: #ffffff; border-radius: 20px; padding: 32px; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
        <div style="text-align: center; margin-bottom: 20px;">
          <h1 style="font-size: 24px; font-weight: 800; color: #1a1a1a; margin: 0;">PetMatch</h1>
          <p style="font-size: 13px; color: #666666; margin-top: 4px;">Plataforma de adopción de mascotas</p>
        </div>
        <hr style="border: none; border-top: 1px solid #eeeeee; margin: 20px 0;" />
        <h2 style="font-size: 18px; font-weight: 700; color: #1a1a1a; margin-top: 0;">${subject}</h2>
        <div style="font-size: 15px; line-height: 1.6; color: #333333;">
          ${formattedMsg}
        </div>
        ${buttonHtml}
        <hr style="border: none; border-top: 1px solid #eeeeee; margin: 24px 0 16px 0;" />
        <p style="font-size: 12px; color: #888888; text-align: center; margin: 0;">
          Este es un correo automático enviado por PetMatch. Si no solicitaste esta acción, puedes ignorarlo.
        </p>
      </div>
    </body>
    </html>
  `;
}

/**
 * Envía un correo transaccional mediante SMTP gratuito (R-02, RF-57, RNF-30).
 */
export async function sendTransactionalEmail(payload: EmailPayload): Promise<boolean> {
  const htmlContent = payload.html ?? buildEmailHtml(payload.subject, payload.text, payload.actionUrl, payload.actionText);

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
      html: htmlContent,
    });
    return true;
  } catch (error) {
    console.error(`❌ Error enviando correo a ${payload.to}:`, error);
    return false;
  }
}

