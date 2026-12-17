import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { forgotPasswordSchema, resetPasswordSchema } from "@/lib/validation/schemas";
import { generateSessionToken, hashPassword, hashToken } from "@/lib/server/password";
import { sendEmail } from "@/lib/server/email";
import { getAppUrl } from "@/lib/env";
import { handleApiError } from "@/lib/server/auth";
import { logActivity } from "@/lib/server/audit";

export async function POST(req: Request) {
  try {
    const body = await req.json();

    // Handle reset submission if token is supplied
    if (body && typeof body.token === "string") {
      const parsedReset = resetPasswordSchema.safeParse(body);
      if (!parsedReset.success) {
        return NextResponse.json({ error: "Invalid reset token or password." }, { status: 400 });
      }

      const tokenHash = hashToken(parsedReset.data.token);
      const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
      if (!record || record.usedAt || record.expiresAt < new Date()) {
        return NextResponse.json({ error: "Reset token is invalid or expired." }, { status: 400 });
      }

      const { hash, salt } = await hashPassword(parsedReset.data.newPassword);
      await prisma.$transaction([
        prisma.user.update({
          where: { id: record.userId },
          data: { passwordHash: hash, passwordSalt: salt },
        }),
        prisma.passwordResetToken.update({
          where: { id: record.id },
          data: { usedAt: new Date() },
        }),
        prisma.session.deleteMany({ where: { userId: record.userId } }),
      ]);

      await logActivity({
        actorId: record.userId,
        action: "ACCOUNT_PASSWORD_RESET",
        targetType: "USER",
        targetId: record.userId,
        req,
      });

      return NextResponse.json({
        ok: true,
        message: "Account password updated. Note: your zero-knowledge Vault Passphrase remains unchanged.",
      });
    }

    // Handle forgot-password email request
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    let devResetToken: string | undefined;

    if (user) {
      const rawToken = generateSessionToken();
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      const origin = req.headers.get("origin") ?? undefined;
      const resetUrl = `${getAppUrl(origin)}/forgot-password?token=${rawToken}`;

      const emailResult = await sendEmail({
        to: user.email,
        subject: "[Dastavez] Reset Your Account Password",
        text: `Hello ${user.name},\n\nReset your Dastavez account password here: ${resetUrl}\n\nImportant: Resetting your account login password does NOT reset your zero-knowledge Vault Master Passphrase. Keep your Recovery Key safe.\n`,
        html: `<p>Hello <strong>${user.name}</strong>,</p><p>Click to reset your Dastavez login password: <a href="${resetUrl}">${resetUrl}</a></p><p><em>Important:</em> Because Dastavez is zero-knowledge, your Vault Master Passphrase cannot be reset by email—use your printable Recovery Key if needed.</p>`,
      });

      if (process.env.NODE_ENV !== "production" && emailResult.mode === "local-log") {
        devResetToken = rawToken;
      }
    }

    return NextResponse.json({
      ok: true,
      message: "If an account exists for that email, password reset instructions have been sent.",
      ...(devResetToken ? { devResetToken } : {}),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
