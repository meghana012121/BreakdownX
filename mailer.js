import nodemailer from "nodemailer";

const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
const port = Number(process.env.SMTP_PORT || 465);
const user = process.env.SMTP_USER?.trim();
const pass =
  host.toLowerCase() === "smtp.gmail.com"
    ? process.env.SMTP_PASS?.replace(/\s/g, "")
    : process.env.SMTP_PASS;
const from = process.env.SOS_FROM?.trim();
const resendKey = process.env.RESEND_API_KEY?.trim();
export const sender = from || user;
const smtp =
  user && pass && Number.isInteger(port) && port > 0 && port <= 65535
    ? nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        requireTLS: true,
        auth: { user, pass },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
        disableFileAccess: true,
        disableUrlAccess: true,
      })
    : null;

// Select one delivery path before sending. An uncertain response must never
// trigger an automatic second alert via the other provider.
export const transport =
  resendKey && from
    ? {
        async sendMail({ from, to, subject, text }) {
          const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + resendKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ from, to, subject, text }),
            signal: AbortSignal.timeout(10000),
          });
          if (!response.ok || !(await response.json()).id)
            throw Error("SOS submission failed");
          return { accepted: to };
        },
      }
    : smtp;
