import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getBaseUrl(request) {
  const configured = process.env.PUBLIC_APP_URL;
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`.replace(/\/+$/, '');
  }
  return new URL(request.url).origin.replace(/\/+$/, '');
}

function jsonResponse(body, status = 200) {
  return Response.json(body, { status });
}

export async function OPTIONS() {
  return new Response(null, { status: 204 });
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    const certificateNumber = typeof body?.certificateNumber === 'string' ? body.certificateNumber.trim() : '';
    const emailToken = typeof body?.emailToken === 'string' ? body.emailToken.trim() : '';

    if (!certificateNumber || !emailToken) {
      return jsonResponse({ success: false, error: 'Missing required fields' }, 400);
    }

    const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const gmailUser = process.env.GMAIL_USER;
    const gmailAppPassword = process.env.GMAIL_APP_PASSWORD;

    if (!supabaseUrl || !supabaseServiceKey) {
      console.error('[PLEDGE_EMAIL] Missing Supabase server credentials');
      return jsonResponse({ success: false, error: 'Server configuration error' }, 500);
    }

    if (!gmailUser || !gmailAppPassword) {
      console.error('[PLEDGE_EMAIL] Missing GMAIL_USER or GMAIL_APP_PASSWORD');
      return jsonResponse(
        { success: false, error: 'Email service is not configured yet' },
        503
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    let usedClaimRpc = true;
    let { data: claimResult, error: claimError } = await supabase.rpc('claim_email_token', {
      p_certificate_number: certificateNumber,
      p_email_token: emailToken,
    });

    if (
      claimError &&
      (claimError.code === 'PGRST202' ||
        String(claimError.message || '').includes('claim_email_token'))
    ) {
      usedClaimRpc = false;
      const legacy = await supabase.rpc('validate_email_token', {
        p_certificate_number: certificateNumber,
        p_email_token: emailToken,
      });
      claimResult = legacy.data;
      claimError = legacy.error;
    }

    if (claimError || !claimResult || claimResult.length === 0 || !claimResult[0]?.valid) {
      console.error('[PLEDGE_EMAIL] Token validation failed or already processed', claimError?.message || '');
      return jsonResponse(
        { success: false, error: 'Invalid, expired, or already processed token' },
        401
      );
    }

    const pledgeData = claimResult[0];
    const recipientEmail = pledgeData.email;
    const recipientName = pledgeData.full_name;
    const resolvedCertNumber = pledgeData.certificate_number;
    const deliveryAttemptId = pledgeData.delivery_attempt_id || null;

    const appUrl = getBaseUrl(request);
    const certificateUrl = `${appUrl}/pledge/certificate/${encodeURIComponent(resolvedCertNumber)}`;

    const safeName = escapeHtml(recipientName);
    const safeCert = escapeHtml(resolvedCertNumber);
    const safeUrl = escapeHtml(certificateUrl);

    const emailHtml = `
<!DOCTYPE html>
<html>
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1c1917; line-height: 1.6; max-width: 560px; margin: 0 auto; padding: 24px;">
    <h2 style="color: #c8102e; margin-bottom: 12px;">LifeLink Blood Donation Pledge</h2>
    <p>Hi ${safeName},</p>
    <p>Thank you for pledging to donate blood and save lives. Your official certificate is ready.</p>
    <p style="background: #faf7f0; border: 1px solid #d6cec0; padding: 12px 16px; border-radius: 6px; font-family: monospace; font-size: 16px;">
      <strong>Certificate No:</strong> ${safeCert}
    </p>
    <p style="margin: 24px 0;">
      <a href="${safeUrl}" style="background: #c8102e; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 6px; font-weight: 600; display: inline-block;">
        View My Certificate
      </a>
    </p>
    <p style="font-size: 12px; color: #57534e;">Or open this link: <a href="${safeUrl}">${safeUrl}</a></p>
  </body>
</html>
    `.trim();

    const emailText = `Hi ${recipientName},\n\nThank you for your LifeLink blood donation pledge!\nCertificate No: ${resolvedCertNumber}\nView your certificate: ${certificateUrl}`;

    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: gmailUser,
        pass: gmailAppPassword.replace(/\s+/g, ''),
      },
    });

    try {
      await transporter.sendMail({
        from: `"LifeLink" <${gmailUser}>`,
        to: recipientEmail,
        subject: 'Your LifeLink Blood Donation Pledge Certificate',
        html: emailHtml,
        text: emailText,
      });
    } catch (smtpError) {
      console.error('[PLEDGE_EMAIL] Gmail SMTP error:', smtpError?.message || smtpError);
      if (usedClaimRpc && deliveryAttemptId) {
        await supabase.rpc('fail_email_delivery', {
          p_certificate_number: resolvedCertNumber,
          p_email_token: emailToken,
          p_delivery_attempt_id: deliveryAttemptId,
        });
      }
      return jsonResponse({ success: false, error: 'Failed to send certificate email' }, 502);
    }

    if (usedClaimRpc && deliveryAttemptId) {
      await supabase.rpc('complete_email_delivery', {
        p_certificate_number: resolvedCertNumber,
        p_email_token: emailToken,
        p_delivery_attempt_id: deliveryAttemptId,
      });
    }

    return jsonResponse({ success: true, message: 'Certificate email sent successfully' }, 200);
  } catch (error) {
    console.error('[PLEDGE_EMAIL] Unexpected handler error:', error?.message || error);
    return jsonResponse({ success: false, error: 'Internal server error' }, 500);
  }
}
