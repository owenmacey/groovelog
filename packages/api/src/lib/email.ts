/**
 * Sending email, through Resend (https://resend.com/docs/api-reference/emails/send-email).
 *
 * Needs RESEND_API_KEY, and mail.groovelog.live verified in Resend. Outside production a missing key
 * prints the email in the terminal instead, so links can be followed without sending anything.
 * In production a missing key is an error, never a silent skip.
 */
const FROM = "Groovelog <noreply@mail.groovelog.live>";

/** `idempotencyKey`: the same for every try at one email, so trying again can't send it twice. */
export async function sendEmail(message: { to: string; subject: string; text: string; html: string }, idempotencyKey: string): Promise<void> {
  const key = process.env["RESEND_API_KEY"];
  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set");
    console.log(`[email] not sent, no RESEND_API_KEY. To ${message.to}: ${message.subject}\n${message.text}`);
    return;
  }
  const attempt = () =>
    fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ from: FROM, ...message }),
      signal: AbortSignal.timeout(4000),
    });
  // One more go if Resend was busy or didn't answer. Any other refusal would only be refused again.
  let res = await attempt().catch(() => null);
  if (!res || res.status === 429 || res.status >= 500) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    res = await attempt();
  }
  if (!res.ok) throw new Error(`Resend said ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`);
}
