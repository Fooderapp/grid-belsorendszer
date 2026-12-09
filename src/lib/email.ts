import "server-only";

export const emailEnabled = () => !!process.env.RESEND_API_KEY;

export async function sendEmail(to: string, subject: string, text: string) {
  if (!emailEnabled()) return;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text }),
  });
  if (!res.ok) throw new Error(`E-mail ${res.status}: ${await res.text()}`);
}
