import React, { useState, useEffect } from "react";
import {
  Phone,
  Mail,
  MapPin,
  Car,
  HeartPulse,
  Wrench,
  ShieldAlert,
  CheckCircle2,
} from "lucide-react";
import { incidents, injuries, sosMail, recipients } from "./sos.js";
import "./sos.css";

const icons = [Car, HeartPulse, Wrench, ShieldAlert];
export default function SOS({ user, direct, api }) {
  const [call, confirmCall] = useState(false);
  const [incident, select] = useState("");
  const [injury, choose] = useState("");
  const [landmark, write] = useState("");
  const [position, locate] = useState(null);
  const [finding, wait] = useState(false);
  const [mail, preview] = useState(null);
  const review = !!mail;
  const [status, setStatus] = useState("");
  const [error, fail] = useState("");
  function gps() {
    wait(true);
    locate(null);
    const unavailable = () => wait(false);
    if (!navigator.geolocation) return unavailable();
    navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => {
        locate({
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
          time: timestamp,
        });
        wait(false);
      },
      unavailable,
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
    );
  }
  useEffect(() => {
    if (!position) return;
    const timer = setTimeout(
      () => {
        locate(null);
        preview(null);
        fail("Location expired. Refresh it or enter a landmark.");
      },
      Math.max(0, position.time + 295000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [position]);
  const details = { incident, injury, landmark, position };

  async function send() {
    if (status === "sending") return;
    setStatus("sending");
    try {
      await api("sos", { ...details, confirmed: true });
      setStatus("accepted");
    } catch (e) {
      fail(e.message);
      setStatus("fallback");
    }
  }
  return (
    <div className="sosPanel">
      {call ? (
        <>
          <strong>Open your phone to call 112?</strong>
          <small>
            India · Police, fire and ambulance. Complete the call in your phone
            app.
          </small>
          <a className="sosButton" href="tel:112">
            <Phone />
            Open dialer · 112
          </a>
          <button onClick={() => confirmCall(false)}>Go back</button>
        </>
      ) : (
        <>
          <button className="sosButton" onClick={() => confirmCall(true)}>
            <Phone />
            Call 112 · India
          </button>
          {status === "accepted" ? (
            <>
              <strong>
                <CheckCircle2 /> Email accepted for sending
              </strong>
              <small>
                Delivery is unconfirmed. This email does not dispatch emergency
                services.
              </small>
            </>
          ) : (
            <>
              <div className="sosLabel">
                <Mail />{" "}
                {review ? "Review SOS email" : "Email emergency contacts"}
              </div>
              <small>
                Email only alerts your contacts. For immediate danger, call
                emergency services.
              </small>
              {error && <small role="alert">{error}</small>}
              {!review ? (
                <>
                  <strong>What happened?</strong>
                  <div className="incidentGrid">
                    {incidents.map((item, i) => {
                      const Icon = icons[i];
                      return (
                        <button
                          key={item}
                          aria-pressed={incident === item}
                          onClick={() => {
                            select(item);
                            if (!incident) gps();
                          }}
                        >
                          <Icon />
                          {item}
                        </button>
                      );
                    })}
                  </div>
                  <strong>Is anyone injured?</strong>
                  <div className="injuryGrid">
                    {injuries.map((item) => (
                      <button
                        key={item}
                        aria-pressed={injury === item}
                        onClick={() => choose(item)}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                  <div className="sosLocation" role="status">
                    <MapPin />
                    {finding
                      ? "Getting current location…"
                      : position
                        ? "GPS · within about " +
                          Math.ceil(position.accuracy) +
                          " m"
                        : incident
                          ? "Enter location or retry GPS"
                          : "Selecting an incident requests GPS"}
                    {incident && !finding && (
                      <button
                        className="plain"
                        onClick={() => {
                          fail("");
                          gps();
                        }}
                      >
                        {position ? "Refresh" : "Retry"}
                      </button>
                    )}
                  </div>
                  <input
                    aria-label="Location details"
                    placeholder={
                      position
                        ? "Landmark or details (optional)"
                        : "Road, area or nearby landmark"
                    }
                    maxLength={120}
                    value={landmark}
                    onChange={(e) => write(e.target.value)}
                  />
                  <button
                    className="primary"
                    disabled={
                      !incident ||
                      !injury ||
                      (!position && !landmark.trim()) ||
                      finding
                    }
                    onClick={() => {
                      fail("");
                      try {
                        preview(sosMail(details, user));
                      } catch {
                        locate(null);
                        fail("Refresh your location or enter a landmark.");
                      }
                    }}
                  >
                    Review email
                  </button>
                </>
              ) : (
                mail && (
                  <>
                    <strong>To</strong>
                    <div>{recipients.join("\n")}</div>
                    <div className="sosPreview">{mail.text}</div>
                    {direct && status !== "fallback" ? (
                      <button
                        className="primary"
                        disabled={status === "sending"}
                        onClick={send}
                      >
                        {status === "sending"
                          ? "Sending…"
                          : "Confirm and send email"}
                      </button>
                    ) : (
                      <>
                        <small>
                          Open your email app and tap Send to finish. RoadFix
                          won’t send automatically.
                        </small>
                        <a
                          className="primary"
                          href={
                            "mailto:" +
                            recipients.join(",") +
                            "?subject=" +
                            encodeURIComponent(mail.subject) +
                            "&body=" +
                            encodeURIComponent(mail.text)
                          }
                        >
                          Open email app
                        </a>
                      </>
                    )}
                    <button
                      disabled={status === "sending"}
                      onClick={() => preview(null)}
                    >
                      Edit details
                    </button>
                  </>
                )
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
