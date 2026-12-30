/**
 * Sending email, through Resend (https://resend.com/docs/api-reference/emails/send-email).
 *
 * Needs RESEND_API_KEY, and mail.groovelog.live verified in Resend. Outside production a missing key
 * prints the email in the terminal instead, so links can be followed without sending anything.
 * In production a missing key is an error, never a silent skip.
 */
const FROM = "Groovelog <noreply@mail.groovelog.live>";

/** An email that is one link: a line saying why, a button, and a line underneath. Nothing is escaped, so never pass in what a member typed. */
export function linkEmail({ intro, button, link, outro }: { intro: string; button: string; link: string; outro: string }) {
  return {
    text: `${intro}\n\n${link}\n\n${outro}`,
    html: `<div style="max-width:480px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1e1c18">
<p>${intro}</p>
<p style="margin:24px 0"><a href="${link}" style="display:inline-block;padding:12px 20px;border-radius:4px;background:#d6a040;color:#0d0c0a;font-weight:bold;text-decoration:none">${button}</a></p>
<p>${outro}</p>
<p style="font-size:14px;color:#6b6656">If the button doesn’t work, copy this into your browser:<br><a href="${link}" style="color:#6b6656;word-break:break-all">${link}</a></p>
</div>`,
  };
}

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
