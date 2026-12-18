import { sosMail, recipients } from "./src/sos.js";

import { transport, sender } from "./mailer.js";
export const mailEnabled = !!transport;
const sent = new Map();
export function sosRoute(api, reject, canSendSOS) {
  api.post("/sos", async (req, res) => {
    if (!canSendSOS(req)) return reject(res, "Please sign in", 401);
    if (!mailEnabled) return reject(res, "Use your email app instead.", 503);
    if (req.body?.confirmed !== true)
      return reject(res, "Confirm the alert first.");
    let mail;
    try {
      mail = sosMail(req.body, req.user);
    } catch {
      return reject(res, "Check the incident and refresh your location.");
    }
    const now = Date.now();
    for (const [key, until] of sent) if (until <= now) sent.delete(key);
    const keys = ["ip:" + req.ip];
    if (req.user) keys.push("user:" + req.user.id);
    if (keys.some((k) => sent.has(k)))
      return reject(
        res,
        "Please wait a minute before sending another alert.",
        429,
      );
    for (const k of keys) sent.set(k, now + 60000);
    try {
      const result = await transport.sendMail({
        from: sender,
        to: recipients,
        ...mail,
      });
      if (result.accepted.length !== recipients.length) {
        return reject(
          res,
          "Only some contacts were accepted by the mail server. Call for help or use your email app.",
          502,
        );
      }
      res.json({ accepted: true });
    } catch {
      reject(
        res,
        "Could not confirm email submission. Try your email app or call for help.",
        502,
      );
    }
  });
}
