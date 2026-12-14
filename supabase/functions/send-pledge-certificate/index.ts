import { createClient } from 'jsr:@supabase/supabase-js@2';
import { buildPledgeEmailContent } from './emailTemplate.ts';

interface PledgeEmailRequest {
  certificateNumber: string;
  emailToken: string;
}

const requestTracker = new Map<string, number>();
const ipWindowTracker = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute per certificate
const IP_RATE_LIMIT_MAX = 8; // max 8 email dispatches per minute per IP

Deno.serve(async (req: Request): Promise<Response> => {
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
    const body = (await req.json()) as PledgeEmailRequest;

    if (!body.certificateNumber || !body.emailToken) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Missing required fields",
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

    const now = Date.now();
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const ipEntry = ipWindowTracker.get(clientIp);
    if (ipEntry && now < ipEntry.resetAt) {
      if (ipEntry.count >= IP_RATE_LIMIT_MAX) {
        return new Response(
          JSON.stringify({ success: false, error: "Too many email requests from this network. Please wait a minute." }),
          {
            status: 429,
            headers: {
              "Content-Type": "application/json",
              "Access-Control-Allow-Origin": "*",
            },
          }
        );
      }
      ipEntry.count += 1;
    } else {
      ipWindowTracker.set(clientIp, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    }

    const lastRequest = requestTracker.get(body.certificateNumber) || 0;
    if (now - lastRequest < RATE_LIMIT_WINDOW) {
      return new Response(
        JSON.stringify({ success: false, error: "Too many requests. Please try again in a minute." }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }
    requestTracker.set(body.certificateNumber, now);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendApiKey = Deno.env.get("LifeLink");
    const appUrl = Deno.env.get("PUBLIC_APP_URL");
    const emailFrom = (Deno.env.get("EMAIL_FROM") || "").trim() || "onboarding@resend.dev";

    if (emailFrom === "onboarding@resend.dev") {
      console.warn("[PLEDGE_EMAIL] EMAIL_FROM is not configured with a verified domain; Resend sandbox sender only delivers to your own account.");
    }

    if (!supabaseUrl || !supabaseServiceKey || !resendApiKey || !appUrl) {
      console.error("Server configuration error");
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

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Step 1: Claim email delivery attempt (state: 'sending' with fencing UUID)
    console.log('[PLEDGE_EMAIL] Claiming delivery token for certificate:', body.certificateNumber);

    const { data: claimResult, error: claimError } = await supabase
      .rpc('claim_email_token', {
        p_certificate_number: body.certificateNumber,
        p_email_token: body.emailToken,
      });

    if (claimError || !claimResult || claimResult.length === 0 || !claimResult[0]?.valid) {
      console.warn('[PLEDGE_EMAIL] Token claim failed or already in flight/delivered');
      return new Response(
        JSON.stringify({
          success: false,
          error: "Invalid, expired, or already processed token",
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

    const pledgeData = claimResult[0];
    const recipientEmail = pledgeData.email;
    const recipientName = pledgeData.full_name;
    const certificateNumber = pledgeData.certificate_number;
    const deliveryAttemptId = pledgeData.delivery_attempt_id;
    const { html: emailHtml, text: emailText } = buildPledgeEmailContent({
      recipientName,
      certificateNumber,
      appUrl,
    });

    // Step 2: Send email via Resend with Idempotency Key
    const idempotencyKey = `lifelink-${certificateNumber}-${body.emailToken}`;
    let resendResponse;
    try {
      resendResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          from: emailFrom,
          to: recipientEmail,
          subject: `Your LifeLink Blood Donation Pledge Certificate ❤️`,
          html: emailHtml,
          text: emailText,
        }),
      });
    } catch (networkError) {
      console.error('[PLEDGE_EMAIL] Resend network error:', networkError);
      await supabase.rpc('fail_email_delivery', {
        p_certificate_number: certificateNumber,
        p_email_token: body.emailToken,
        p_delivery_attempt_id: deliveryAttemptId,
      });
      throw networkError;
    }

    if (!resendResponse.ok) {
      const errText = await resendResponse.text();
      console.error('[PLEDGE_EMAIL] Resend API error:', errText);
      await supabase.rpc('fail_email_delivery', {
        p_certificate_number: certificateNumber,
        p_email_token: body.emailToken,
        p_delivery_attempt_id: deliveryAttemptId,
      });
      return new Response(
        JSON.stringify({ success: false, error: "Failed to dispatch email service" }),
        {
          status: 502,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    // Step 3: Confirm successful delivery with attempt ID fencing
    await supabase.rpc('complete_email_delivery', {
      p_certificate_number: certificateNumber,
      p_email_token: body.emailToken,
      p_delivery_attempt_id: deliveryAttemptId,
    });

    return new Response(
      JSON.stringify({ success: true, message: "Certificate email sent successfully" }),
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
    return new Response(
      JSON.stringify({ success: false, error: "Internal server error" }),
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
