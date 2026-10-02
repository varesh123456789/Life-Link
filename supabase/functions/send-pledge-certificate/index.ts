import { createClient } from 'jsr:@supabase/supabase-js@2';

// Secure request interface - client provides ONLY certificate number and validation token
// Email and name come from server validation, NOT from client
interface PledgeEmailRequest {
  certificateNumber: string;
  emailToken: string;
}

interface EmailResponse {
  success: boolean;
  message: string;
  error?: string;
}

/**
 * Supabase Edge Function: send-pledge-certificate
 *
 * SECURITY: Token-validated email sending
 *
 * This function:
 * 1. Validates the one-time emailToken with the database
 * 2. Obtains email/fullName from SERVER (never trusts client input)
 * 3. Sends certificate email via Resend
 *
 * Attack Prevention:
 * - Cannot send emails to arbitrary addresses (token must match pledge)
 * - Cannot spoof recipient name (comes from DB after token validation)
 * - Token is one-time use (consumed after validation)
 * - Token expires after 5 minutes
 * - CORS: * is safe because token validation prevents abuse
 *
 * Triggered by: Frontend after create_pledge returns emailToken
 */

Deno.serve(async (req: Request): Promise<Response> => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
      },
    });
  }

  // Only allow POST requests
  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ success: false, error: "Method not allowed" }),
      {
        status: 405,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  }

  try {
    // Parse request body
    const body = (await req.json()) as PledgeEmailRequest;

    // Validate required fields
    if (!body.certificateNumber || !body.emailToken) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Missing required fields: certificateNumber, emailToken",
        }),
        {
          status: 400,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    // Get environment variables
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendApiKey = Deno.env.get("LifeLink");
    const appUrl = Deno.env.get("PUBLIC_APP_URL");
    const emailFrom = Deno.env.get("EMAIL_FROM") || "onboarding@resend.dev";

    if (!supabaseUrl || !supabaseServiceKey) {
      console.error("Supabase credentials not configured");
      return new Response(
        JSON.stringify({
          success: false,
          error: "Server configuration error",
        }),
        {
          status: 500,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    if (!resendApiKey) {
      console.error("LifeLink secret not configured");
      return new Response(
        JSON.stringify({
          success: false,
          error: "Email service not configured",
        }),
        {
          status: 500,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    if (!appUrl) {
      console.error("PUBLIC_APP_URL not configured");
      return new Response(
        JSON.stringify({
          success: false,
          error: "Application URL not configured",
        }),
        {
          status: 500,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    // Initialize Supabase client with service role key
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // CRITICAL SECURITY: Validate token and get pledge data from SERVER
    // This prevents arbitrary email sending - token must be valid, unexpired, and unused
    console.log('[PLEDGE_EMAIL] Validating token for certificate:', body.certificateNumber);

    const { data: validationResult, error: validationError } = await supabase
      .rpc('validate_email_token', {
        p_certificate_number: body.certificateNumber,
        p_email_token: body.emailToken,
      });

    if (validationError) {
      console.error('[PLEDGE_EMAIL] Token validation RPC error:', validationError);
      return new Response(
        JSON.stringify({
          success: false,
          error: "Token validation failed",
        }),
        {
          status: 500,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    // Check if validation succeeded
    if (!validationResult || validationResult.length === 0 || !validationResult[0]?.valid) {
      console.warn('[PLEDGE_EMAIL] Invalid, expired, or already-used token');
      return new Response(
        JSON.stringify({
          success: false,
          error: "Invalid or expired token",
        }),
        {
          status: 401,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    // Extract SERVER-VALIDATED data (never trust client input for email/name)
    const pledgeData = validationResult[0];
    const recipientEmail = pledgeData.email;
    const recipientName = pledgeData.full_name;
    const certificateNumber = pledgeData.certificate_number;

    console.log('[PLEDGE_EMAIL] Token validated successfully');
    console.log('[PLEDGE_EMAIL] Sending to:', recipientEmail);
    console.log('[PLEDGE_EMAIL] Recipient:', recipientName);
    console.log('[PLEDGE_EMAIL] Certificate:', certificateNumber);

    // Construct certificate URL
    const certificateUrl = `${appUrl}/pledge/certificate/${certificateNumber}`;

    // Prepare email content
    const emailHtml = `
<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8">
    <title>Your LifeLink Blood Donation Pledge Certificate</title>
    <style>
      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
        line-height: 1.6;
        color: #525252;
        background-color: #fafaf7;
      }
      .container {
        max-width: 600px;
        margin: 0 auto;
        background-color: #ffffff;
        border: 1px solid #ebebe7;
        border-radius: 8px;
        padding: 32px;
      }
      .header {
        text-align: center;
        margin-bottom: 24px;
        border-bottom: 2px solid #b91c1c;
        padding-bottom: 16px;
      }
      .logo {
        font-size: 24px;
        font-weight: bold;
        color: #b91c1c;
        margin-bottom: 8px;
      }
      .title {
        font-size: 20px;
        font-weight: bold;
        color: #1a1a1a;
        margin: 16px 0;
      }
      .content {
        margin: 24px 0;
      }
      .greeting {
        font-size: 16px;
        font-weight: 600;
        color: #1a1a1a;
        margin-bottom: 12px;
      }
      .certificate-section {
        background-color: #fef2f2;
        border: 1px solid #fecaca;
        border-radius: 8px;
        padding: 20px;
        margin: 20px 0;
        text-align: center;
      }
      .cert-label {
        font-size: 12px;
        font-weight: bold;
        text-transform: uppercase;
        letter-spacing: 1px;
        color: #737373;
        margin-bottom: 8px;
      }
      .cert-number {
        font-size: 18px;
        font-family: monospace;
        font-weight: bold;
        color: #1a1a1a;
      }
      .button {
        display: inline-block;
        background-color: #b91c1c;
        color: #ffffff;
        text-decoration: none;
        padding: 12px 24px;
        border-radius: 6px;
        font-weight: 600;
        text-align: center;
        margin: 20px 0;
      }
      .button:hover {
        background-color: #991b1b;
      }
      .footer {
        margin-top: 32px;
        padding-top: 16px;
        border-top: 1px solid #ebebe7;
        font-size: 12px;
        color: #737373;
        text-align: center;
      }
      .tagline {
        font-weight: 600;
        color: #1a1a1a;
        margin: 16px 0 8px 0;
      }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header">
        <div class="logo">❤️ LifeLink</div>
        <div class="title">Blood Donation Pledge Certificate</div>
      </div>

      <div class="content">
        <p class="greeting">Hi ${recipientName},</p>

        <p>Thank you for making a voluntary commitment to donate blood. Your LifeLink Blood Donation Pledge Certificate is ready.</p>

        <div class="certificate-section">
          <div class="cert-label">Certificate Number</div>
          <div class="cert-number">${certificateNumber}</div>
        </div>

        <p style="text-align: center;">
          <a href="${certificateUrl}" class="button">View My Certificate</a>
        </p>

        <p>Your certificate will remain available online through LifeLink. You can view, print, or save it anytime using the link above.</p>

        <div class="footer">
          <p class="tagline">Every Blood Has a Destination.</p>
          <p>LifeLink — Connecting people to blood when it matters.</p>
          <p style="margin-top: 16px; color: #a3a3a3;">
            This is an automated message from LifeLink. Please do not reply to this email.
          </p>
        </div>
      </div>
    </div>
  </body>
</html>
    `.trim();

    const emailText = `
Hi ${recipientName},

Thank you for making a voluntary commitment to donate blood. Your LifeLink Blood Donation Pledge Certificate is ready.

Certificate Number: ${certificateNumber}

View your certificate: ${certificateUrl}

Your certificate will remain available online through LifeLink. You can view, print, or save it anytime.

Every Blood Has a Destination.
— LifeLink
    `.trim();

    // Send email via Resend (using SERVER-VALIDATED email address)
    console.log(`[PLEDGE_EMAIL] Sending email via Resend`);
    console.log(`[PLEDGE_EMAIL] From: ${emailFrom}`);
    console.log(`[PLEDGE_EMAIL] Certificate URL: ${certificateUrl}`);

    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: emailFrom,
        to: recipientEmail,
        subject: `Your LifeLink Blood Donation Pledge Certificate ❤️`,
        html: emailHtml,
        text: emailText,
      }),
    });

    console.log(`[PLEDGE_EMAIL] Resend response status: ${resendResponse.status}`);

    if (!resendResponse.ok) {
      let resendError;
      try {
        resendError = await resendResponse.json();
      } catch (e) {
        resendError = await resendResponse.text();
      }
      console.error(`[PLEDGE_EMAIL] Resend API error (${resendResponse.status}):`, resendError);
      throw new Error(`Failed to send email via Resend: ${resendResponse.statusText} - ${JSON.stringify(resendError)}`);
    }

    const resendData = await resendResponse.json();
    console.log(`[PLEDGE_EMAIL] Email sent successfully via Resend:`, resendData);

    return new Response(
      JSON.stringify({
        success: true,
        message: "Certificate email sent successfully",
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  } catch (error) {
    console.error("Edge Function error:", error);

    const errorMessage = error instanceof Error ? error.message : "Unknown error";

    return new Response(
      JSON.stringify({
        success: false,
        error: errorMessage,
      }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  }
});
