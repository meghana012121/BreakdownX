import { transport } from "./mailer.js";

if (!transport) {
  console.error("Set SMTP_USER and SMTP_PASS in .env and check SMTP_PORT.");
  process.exitCode = 1;
} else if (!transport.verify) {
  console.log(
    "HTTPS email selected. Sender and API key are configured. Credentials and delivery have not been verified.",
  );
} else {
  try {
    await transport.verify();
    console.log("SMTP connection and authentication succeeded. No email sent.");
  } catch (error) {
    console.error(
      "SMTP verification failed.",
      error.code || "",
      error.code === "EAUTH"
        ? "Check the sender address and app password."
        : "Check the SMTP host, port, TLS and outbound network access.",
    );
    process.exitCode = 1;
  } finally {
    transport.close();
  }
}
