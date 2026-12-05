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
<html lang="en">
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1c1917; line-height: 1.65; max-width: 560px; margin: 0 auto; padding: 24px; background-color: #ffffff;">
    <h2 style="color: #991b1b; margin: 0 0 16px;">Thank you for your blood donation pledge</h2>
    <p>Hi ${safeName},</p>
    <p>Your voluntary blood donation pledge has been recorded with LifeLink. You can view, print, or save a PDF copy of your official pledge certificate anytime using your certificate number below.</p>
    <div style="background: #faf7f0; border: 1px solid #d6cec0; padding: 14px 16px; border-radius: 6px; margin: 16px 0;">
      <div style="font-size: 12px; color: #57534e; margin-bottom: 4px;">Certificate Number</div>
      <div style="font-family: monospace; font-size: 16px; font-weight: 600; color: #1c1917;">${safeCert}</div>
    </div>
    <p style="margin: 22px 0;">
      <a href="${safeUrl}" style="background: #b91c1c; color: #ffffff; text-decoration: none; padding: 11px 20px; border-radius: 6px; font-weight: 600; display: inline-block;">
        View Pledge Certificate
      </a>
    </p>
    <p style="font-size: 13px; color: #57534e;">
      You can also open LifeLink and enter certificate number <strong>${safeCert}</strong> in the certificate lookup on the Pledge page.
    </p>
    <hr style="border: none; border-top: 1px solid #e7e5e4; margin: 24px 0 14px;" />
    <p style="font-size: 12px; color: #78716c; margin: 0;">
      You received this confirmation because this email address was submitted on the LifeLink Pledge page. If this was not you, you may safely ignore this message.
    </p>
  </body>
</html>
    `.trim();

    const emailText = [
      `Hi ${recipientName},`,
      '',
      'Thank you for recording your voluntary blood donation pledge with LifeLink.',
      `Certificate Number: ${resolvedCertNumber}`,
      '',
      `View your certificate: ${certificateUrl}`,
      '',
      'You received this email because a pledge was submitted with this address on LifeLink.',
    ].join('\n');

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
      const info = await transporter.sendMail({
        from: `"LifeLink" <${gmailUser}>`,
        replyTo: gmailUser,
        to: recipientEmail,
        subject: `LifeLink Pledge Certificate (${resolvedCertNumber})`,
        html: emailHtml,
        text: emailText,
      });
      console.log('[PLEDGE_EMAIL] Sent via Gmail SMTP:', info?.messageId || 'ok');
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
