/**
 * Cloudflare Turnstile: the "are you human" check on sign-up.
 * https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
 *
 * Needs TURNSTILE_SECRET_KEY (with NEXT_PUBLIC_TURNSTILE_SITE_KEY on the page). Outside
 * production, Cloudflare's published test secret is used, which accepts the test widget's
 * tokens, so local sign-up works with no setup. In production a missing key is an error,
 * never a skipped check.
 */

/** Cloudflare's documented always-pass test secret. Only ever used outside production. */
const TEST_SECRET = "1x0000000000000000000000000000000AA";

export type TurnstileResult = { ok: true } | { ok: false; reason: "unconfigured" | "failed" | "unreachable" };

function secretKey(): string | null {
  const key = process.env["TURNSTILE_SECRET_KEY"];
  if (key) return key;
  return process.env.NODE_ENV === "production" ? null : TEST_SECRET;
}

export async function verifyTurnstile(token: string, remoteIp?: string | null): Promise<TurnstileResult> {
  const secret = secretKey();
  if (!secret) {
    console.error("[turnstile] TURNSTILE_SECRET_KEY is not set; refusing sign-up.");
    return { ok: false, reason: "unconfigured" };
  }

  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);

  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (data.success) return { ok: true };
    console.warn("[turnstile] verification failed:", data["error-codes"]?.join(", "));
    return { ok: false, reason: "failed" };
  } catch (err) {
    console.error("[turnstile] couldn't reach Cloudflare:", err instanceof Error ? err.message : err);
    return { ok: false, reason: "unreachable" };
  }
}
