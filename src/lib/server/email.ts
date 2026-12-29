import nodemailer from "nodemailer";
import { getEnv } from "@/lib/env";

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailSendResult {
  delivered: boolean;
  mode: "smtp" | "local-log" | "unconfigured";
  messageId?: string;
}

export async function sendEmail(payload: EmailPayload): Promise<EmailSendResult> {
  const env = getEnv();

  if (!env.SMTP_HOST) {
    if (env.NODE_ENV === "production") {
      console.warn(
        `[Dastavez Email] SMTP_HOST is not configured in production; email to ${payload.to} (${payload.subject}) was not delivered.`
      );
      return {
        delivered: false,
        mode: "unconfigured",
      };
    }

    console.info(
      `[Dastavez Email Dev Mode] To: ${payload.to} | Subject: ${payload.subject}\n${payload.text}`
    );
    return {
      delivered: true,
      mode: "local-log",
      messageId: `local-${Date.now()}`,
    };
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth:
      env.SMTP_USER && env.SMTP_PASS
        ? {
            user: env.SMTP_USER,
            pass: env.SMTP_PASS,
          }
        : undefined,
  });

  const info = await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: payload.to,
    subject: payload.subject,
    html: payload.html,
    text: payload.text,
  });

  return {
    delivered: true,
    mode: "smtp",
    messageId: info.messageId,
  };
}
