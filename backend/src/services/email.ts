import { settings } from "../config/index.js";

export async function sendVerificationEmail(
  toEmail: string,
  name: string | null,
  token: string,
): Promise<void> {
  const confirmUrl = `${settings.backendUrl}/api/auth/confirm/${token}`;
  const displayName = name || toEmail;

  if (!settings.brevoApiKey) {
    console.log("\n" + "=".repeat(80));
    console.log("BREVO_API_KEY is not set. Transactional email simulated.");
    console.log(`Recipient: ${toEmail} (${displayName})`);
    console.log(`Verification link: ${confirmUrl}`);
    console.log("=".repeat(80) + "\n");
    return;
  }

  const url = "https://api.brevo.com/v3/smtp/email";
  const headers = {
    "api-key": settings.brevoApiKey,
    "content-type": "application/json",
    accept: "application/json",
  };
  const senderEmail = settings.brevoSenderEmail || "no-reply@taskmanager.local";

  const payload = {
    sender: { name: "Task Manager App", email: senderEmail },
    to: [{ email: toEmail, name: displayName }],
    subject: "Confirm your email - Task Manager",
    htmlContent: `
      <html>
        <body style="font-family: sans-serif; line-height: 1.5; color: #333;">
          <h2>Hello ${displayName},</h2>
          <p>Thank you for registering at Task Manager!</p>
          <p>Please click the link below to confirm your email address and activate your private task space:</p>
          <p style="margin: 24px 0;">
            <a href="${confirmUrl}" style="padding: 12px 24px; background-color: #4f46e5; color: white; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Confirm Email</a>
          </p>
          <p>Or copy and paste this link into your browser:</p>
          <p style="background-color: #f3f4f6; padding: 12px; border-radius: 4px; word-break: break-all;">
            <a href="${confirmUrl}">${confirmUrl}</a>
          </p>
          <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 24px 0;"/>
          <p style="font-size: 12px; color: #6b7280;">If you did not request this email, you can safely ignore it.</p>
        </body>
      </html>
    `,
  };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(
        `SMTP API returned status ${res.status}: ${await res.text()}`,
      );
    }

    console.log(
      `Verification email successfully sent to ${toEmail} via Brevo API.`,
    );
  } catch (error) {
    console.error(`Error sending email to ${toEmail} via Brevo API:`, error);
    console.log(`FALLBACK LINK: ${confirmUrl}`);
  }
}
