/**
 * Shared HTML-safe email builder for pledge confirmation emails.
 * Escapes HTML metacharacters and strips control/newline characters to prevent HTML
 * and fake-link injection via unverified donor-submitted names.
 */

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizePlainTextName(value: unknown): string {
  return String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "Friend";
}

export function buildPledgeEmailContent(params: {
  recipientName: unknown;
  certificateNumber: unknown;
  appUrl: string;
}): { html: string; text: string; certificateUrl: string } {
  const plainName = sanitizePlainTextName(params.recipientName);
  const rawCert = String(params.certificateNumber ?? "").trim();
  const normalizedAppUrl = params.appUrl.replace(/\/+$/, "");
  const certificateUrl = `${normalizedAppUrl}/pledge/certificate/${encodeURIComponent(rawCert)}`;

  const safeName = escapeHtml(plainName);
  const safeCert = escapeHtml(rawCert);
  const safeUrl = escapeHtml(certificateUrl);

  const html = `
<!DOCTYPE html>
<html lang="en">
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1c1917; line-height: 1.65; max-width: 560px; margin: 0 auto; padding: 24px; background-color: #ffffff;">
    <h2 style="color: #991b1b; margin: 0 0 16px;">Thank you for your blood donation pledge</h2>
    <p>Hi ${safeName},</p>
    <p>Your voluntary blood donation pledge has been recorded with LifeLink. You can view your official pledge certificate anytime using the certificate number below.</p>
    <div style="background: #faf7f0; border: 1px solid #d6cec0; padding: 14px 16px; border-radius: 6px; margin: 16px 0;">
      <div style="font-size: 12px; color: #57534e; margin-bottom: 4px;">Certificate Number</div>
      <div style="font-family: monospace; font-size: 16px; font-weight: 600; color: #1c1917;">${safeCert}</div>
    </div>
    <p style="margin: 22px 0;">
      <a href="${safeUrl}" style="background: #b91c1c; color: #ffffff; text-decoration: none; padding: 11px 20px; border-radius: 6px; font-weight: 600; display: inline-block;">
        View My Certificate
      </a>
    </p>
    <hr style="border: none; border-top: 1px solid #e7e5e4; margin: 24px 0 14px;" />
    <p style="font-size: 12px; color: #78716c; margin: 0;">
      You received this confirmation because this email address was submitted on the LifeLink Pledge page. If this was not you, you may safely ignore this message.
    </p>
  </body>
</html>
  `.trim();

  const text = [
    `Hi ${plainName},`,
    "",
    `Your LifeLink blood donation pledge certificate number is ${rawCert}.`,
    `View your certificate: ${certificateUrl}`,
    "",
    "If you did not submit this pledge, you may safely ignore this email.",
  ].join("\n");

  return { html, text, certificateUrl };
}
