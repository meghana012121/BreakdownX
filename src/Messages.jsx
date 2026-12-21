import L from "leaflet";
import { conditions } from "./data";
import { ChatPhoto, PhotoPreview, preparePhoto } from "./ChatPhoto";
import React, { useState, useEffect, useRef } from "react";
import {
  Radio,
  Maximize2,
  ImagePlus,
  ArrowLeft,
  MessageCircle,
  Send,
  MapPin,
  Sparkles,
  Languages,
  ReceiptText,
  Plus,
  Trash2,
  Printer,
  Check,
  Clock,
  Store,
  X,
  ChevronDown,
  ClipboardList,
} from "lucide-react";
import "./messages.css";
import { phrases, starterTranslation } from "./phrases";

const money = (paise) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    paise / 100,
  );
const date = (iso) =>
  new Date(iso).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const same = (a, b) => a.shop === b.shop && a.driver === b.driver;
const transition = (events) =>
  events.findLast(
    (m) =>
      m.current_owner !== false &&
      ["request", "approved", "declined"].includes(m.kind) &&
      m.details?.previous != null,
  );
const stateOf = (events) => {
  const step = transition(events);
  if (step?.kind === "request") return "Pending";
  if (step?.kind === "declined") return "Declined";
  if (
    step?.kind === "approved" &&
    !events.some((m) => m.id > step.id && m.kind === "status")
  )
    return "Approved";
  const last = events.findLast((m) => m.kind === "status");
  return last?.body === "Resolved" && events.at(-1) !== last
    ? "Open"
    : last?.body || "Open";
};
const isLocation = (text) =>
  /^My location: https:\/\/www\.google\.com\/maps\?q=-?[\d.]+,-?[\d.]+$/.test(
    text,
  );
const languages = [
  "English",
  "Hindi",
  "Kannada",
  "Tamil",
  "Telugu",
  "Malayalam",
  "Marathi",
  "Bengali",
  "Gujarati",
  "Punjabi",
  "Urdu",
  "Arabic",
  "French",
  "Spanish",
  "German",
  "Japanese",
  "Chinese",
];

export function Tickets({ user, api, reporter, onChange }) {
  const endpoint = reporter ? "tickets?reporter=" + reporter : "tickets";
  const [rows, load] = useState([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const admin = user.role === "admin";
  useEffect(() => {
    api(endpoint)
      .then(load)
      .catch((e) => fail(e.message));
  }, []);
  async function save(e, id) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    wait(true);
    fail("");
    try {
      await api("tickets", { id, ...Object.fromEntries(new FormData(form)) });
      load(await api(endpoint));
      if (onChange) await onChange();
      if (!id) form.reset();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      {!admin && (
        <form onSubmit={(e) => save(e)}>
          <label>
            What went wrong?
            <textarea
              name="issue"
              required
              maxLength="1500"
              placeholder="Describe the issue for the admin. Include a shop name if relevant."
            />
          </label>
          <small>
            Only your report is shared with support. Keep private details out of
            it.
          </small>
          <button className="primary" disabled={busy}>
            Submit ticket
          </button>
        </form>
      )}
      {error && <p className="error">{error}</p>}
      <b>
        {reporter ? "Support tickets" : admin ? "All reports" : "Your tickets"}{" "}
        · {rows.length}
      </b>
      {rows.map((t) => (
        <section key={t.id} className="panel">
          <div className="row">
            <b>
              #{t.id} ·{" "}
              {admin && !reporter
                ? t.name + " (" + t.role + ")"
                : date(t.created)}
            </b>
            <span className="state">{t.status}</span>
          </div>
          <p>{t.issue}</p>
          {admin ? (
            <form onSubmit={(e) => save(e, t.id)}>
              <textarea
                aria-label="Reply"
                name="reply"
                maxLength="1500"
                defaultValue={t.reply || ""}
                placeholder="Reply to this report"
              />
              <div className="row">
                <select name="status" defaultValue={t.status}>
                  {["Open", "In review", "Resolved"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <button disabled={busy}>Update</button>
              </div>
            </form>
          ) : (
            t.reply && <p>Support · {t.reply}</p>
          )}
        </section>
      ))}
    </>
  );
}

function Receipt({ m, print }) {
  const d = m.details;
  return (
    <section className="paper">
      <div className="row">
        <b>
          {m.kind === "invoice" ? "Invoice" : "Estimate"} #{m.id}
        </b>
        <small>{new Date(m.created).toLocaleDateString()}</small>
      </div>
      <strong>{d.business}</strong>
      <small>
        {d.address} {d.phone}
      </small>
      <p>For {d.customer}</p>
      {d.items.map((item, i) => (
        <div key={i} className="row">
          <span>{item.label}</span>
          <span>{money(item.paise)}</span>
        </div>
      ))}
      <div className="row">
        <b>Total</b>
        <b>{money(d.total)}</b>
      </div>
      {print && (
        <button onClick={() => print(m)}>
          <Printer />
          Print / Save PDF
        </button>
      )}
    </section>
  );
}

function Bill({ initial, kind, send, close, busy }) {
  const [items, update] = useState(
    initial?.map((i) => ({ label: i.label, amount: i.paise / 100 })) || [
      { label: "", amount: "" },
    ],
  );
  const name = kind === "invoice" ? "invoice" : "estimate";
  function set(i, fields) {
    update(items.map((it, j) => (j === i ? { ...it, ...fields } : it)));
  }
  const lines = items.map((i) => ({
    label: i.label,
    paise: Math.round(Number(i.amount) * 100),
  }));
  return (
    <form
      className="bill"
      onSubmit={(e) => {
        e.preventDefault();
        send({ kind, items: lines });
      }}
    >
      <div className="row">
        <b>New {name}</b>
        <button
          className="plain"
          type="button"
          onClick={close}
          aria-label="Cancel document"
        >
          <X />
        </button>
      </div>
      {items.map((it, i) => (
        <div key={i} className="row">
          <input
            required
            aria-label="Description"
            placeholder="Part or labour"
            maxLength="90"
            value={it.label}
            onChange={(e) => set(i, { label: e.target.value })}
          />
          <input
            type="number"
            aria-label="Amount"
            placeholder="₹"
            required
            min=".01"
            max="1000000"
            step=".01"
            value={it.amount}
            onChange={(e) => set(i, { amount: e.target.value })}
          />
          <button
            className="plain"
            disabled={items.length === 1}
            type="button"
            aria-label="Remove item"
            onClick={() => update(items.filter((_, j) => j !== i))}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <div className="row">
        <button
          type="button"
          disabled={items.length >= 12}
          onClick={() => update([...items, { label: "", amount: "" }])}
        >
          <Plus />
          Add item
        </button>
        <b>{money(lines.reduce((n, i) => n + i.paise, 0))}</b>
      </div>
      <small>
        Review before sending. This document stays in the conversation.
      </small>
      <button className="primary" disabled={busy}>
        Send {name}
      </button>
    </form>
  );
}

function useChatLanguage(events, user, ai, api) {
  const key = "roadfix-read-" + user.id;
  const [lang, setLang] = useState(() => localStorage.getItem(key) || "");
  const [cache, store] = useState({});
  const [failure, failed] = useState("");
  const [originals, reveal] = useState({});
  const translated = {};
  const missing = [];
  if (lang) {
    for (const m of events) {
      if (
        !["text", "photo", "request"].includes(m.kind) ||
        !m.body ||
        isLocation(m.body) ||
        m.details
      )
        continue;
      const text = starterTranslation(m.body, lang) || cache[lang]?.[m.id];
      if (!text) missing.push([m.id, m.body]);
      else if (text !== m.body) translated[m.id] = text;
    }
  }
  // Polling replaces the events array. Stabilize the current batch until it finishes.
  const inFlight = useRef(null);
  const next = [];
  let size = 0;
  for (let i = missing.length - 1; i >= 0 && next.length < 20; i--) {
    size += missing[i][1].length;
    if (size > 3500) break;
    next.unshift(missing[i]);
  }
  const batch = ai && next.length && !failure ? JSON.stringify(next) : "";
  useEffect(() => {
    if (!batch || inFlight.current) return;
    const current = JSON.parse(batch);
    const ticket = {};
    inFlight.current = ticket;
    api("ai", {
      task: "translate",
      language: lang,
      texts: current.map(([, body]) => body),
    })
      .then(({ translations }) => {
        if (inFlight.current !== ticket) return;
        inFlight.current = null;
        const values = Object.fromEntries(
          current.map(([id], i) => [id, translations[i]]),
        );
        store((prev) => ({ ...prev, [lang]: { ...prev[lang], ...values } }));
      })
      .catch((e) => {
        if (inFlight.current !== ticket) return;
        inFlight.current = null;
        failed(e.message);
      });
  }, [batch, lang, api, cache]);
  function choose(value) {
    inFlight.current = null;
    setLang(value);
    failed("");
    reveal({});
    localStorage.setItem(key, value);
  }
  return {
    lang,
    choose,
    translated,
    originals,
    reveal,
    failure,
    retry: () => failed(""),
    pending: missing.length,
  };
}

function ReadLanguage({ reading, ai }) {
  const { lang, choose, pending, failure, retry } = reading;
  const [custom, edit] = useState(false);
  const options = ai ? languages : Object.keys(phrases);
  return (
    <div className="readLanguage">
      <label>
        <Languages /> Read in
        <select
          aria-label="Read in"
          value={custom ? "other" : lang}
          onChange={(e) => {
            const value = e.target.value;
            edit(value === "other");
            if (value !== "other" && value !== lang) choose(value);
          }}
        >
          <option value="">Original</option>
          {lang && !options.includes(lang) && <option>{lang}</option>}
          {options.map((l) => (
            <option key={l}>{l}</option>
          ))}
          {ai && <option value="other">Other language…</option>}
        </select>
      </label>
      {custom ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const name = e.target.elements.language.value.trim();
            if (name.length >= 2) {
              choose(name);
              edit(false);
            }
          }}
        >
          <input
            autoFocus
            name="language"
            aria-label="Other language"
            placeholder="Language name"
            required
            maxLength={45}
            pattern={String.raw`['’\p{L} ]{2,45}`}
          />
          <button>Apply</button>
        </form>
      ) : (
        <small role="status">
          {!ai ? (
            "Starters only · Gemini offline"
          ) : failure ? (
            <>
              Translation paused{" "}
              <button className="plain" title={failure} onClick={retry}>
                Retry
              </button>
            </>
          ) : pending ? (
            "Translating…"
          ) : lang ? (
            "Auto · Gemini"
          ) : (
            "Auto-translate with Gemini"
          )}
        </small>
      )}
    </div>
  );
}

function RequestForm({ shop, initial, send, busy, error, back }) {
  const [vehicle, pick] = useState(
    shop.vehicles.length === 1 ? shop.vehicles[0] : "",
  );
  const [issues, change] = useState([]),
    [notes, write] = useState((initial || "").slice(0, 500));
  const [location, share] = useState(null),
    [finding, wait] = useState(false),
    [warning, warn] = useState("");
  function gps() {
    warn("");
    share(null);
    if (!navigator.geolocation)
      return warn(
        "Location is unavailable. Use a browser with location access.",
      );
    wait(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        share({ lat: coords.latitude, lng: coords.longitude });
        wait(false);
      },
      () => {
        wait(false);
        warn(
          "Allow location access in your browser and try again. Your location is required.",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }
  return (
    <form
      className="requestForm"
      onSubmit={(e) => {
        e.preventDefault();
        if (!vehicle) return warn("Select your vehicle.");
        if (!issues.length) return warn("Select at least one condition.");
        if (issues.includes("Other") && !notes.trim())
          return warn("Tell the mechanic what happened.");
        if (!location) return warn("Add your current location before sending.");
        warn("");
        send({ kind: "request", vehicle, issues, notes, location });
      }}
    >
      <div className="row">
        <button type="button" className="plain" onClick={back}>
          <ArrowLeft />
          Back
        </button>
        <small>{shop.name}</small>
      </div>
      <h2>Request service</h2>
      <label>
        Vehicle
        <select value={vehicle} onChange={(e) => pick(e.target.value)}>
          <option value="">Choose your vehicle</option>
          {shop.vehicles.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>What happened?</legend>
        <div className="choices">
          {conditions.map((c) => (
            <button
              type="button"
              key={c}
              aria-pressed={issues.includes(c)}
              className={issues.includes(c) ? "selected" : ""}
              onClick={() =>
                change(
                  issues.includes(c)
                    ? issues.filter((v) => v !== c)
                    : [...issues, c],
                )
              }
            >
              {c}
            </button>
          ))}
        </div>
      </fieldset>
      <label>
        {issues.includes("Other")
          ? "Describe the problem"
          : "More details (optional)"}
        <textarea
          rows={2}
          maxLength={500}
          placeholder="What did you notice?"
          value={notes}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <div className="requestLocation">
        <button type="button" disabled={finding || busy} onClick={gps}>
          <MapPin />
          {finding
            ? "Locating..."
            : location
              ? "Refresh location"
              : "Use my location"}
        </button>
        <small>
          {location ? "Location ready. " : "Location required. "}Sending shares
          this location with {shop.name}. Chat opens after approval.
        </small>
      </div>
      {(warning || error) && (
        <small role="alert" className="error">
          {warning || error}
        </small>
      )}
      <button className="primary" disabled={busy || finding}>
        <Send />
        {busy ? "Sending..." : "Send request"}
      </button>
    </form>
  );
}

function VisitMap({ mine, peer, driver, large = false }) {
  const node = useRef(),
    map = useRef();
  useEffect(() => {
    const m = (map.current = L.map(node.current, {
      scrollWheelZoom: false,
      dragging: large,
      touchZoom: large,
      doubleClickZoom: large,
      keyboard: large,
      zoomControl: large,
      attributionControl: false,
    }));
    L.control.attribution({ prefix: false }).addTo(m);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
    }).addTo(m);
    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(node.current);
    return () => {
      observer.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    const m = map.current,
      group = L.featureGroup().addTo(m);
    [mine, peer].forEach((p, i) => {
      if (!p) return;
      const isDriver = i ? !driver : driver;
      const title = isDriver ? "Driver" : "Mechanic";
      L.marker(p, {
        title,
        alt: title,
        interactive: false,
        icon: L.divIcon({
          className: "visitPin " + (isDriver ? "driverPin" : "mechanicPin"),
          iconSize: [34, 34],
          iconAnchor: [17, 17],
          html: isDriver ? "D" : "M",
        }),
      }).addTo(group);
    });
    if (mine && peer)
      L.polyline([mine, peer], {
        color: "#2781fc",
        weight: 3,
        dashArray: "4 7",
      }).addTo(group);
    if (!large || !m._loaded)
      m.fitBounds(group.getBounds(), {
        padding: [32, 32],
        maxZoom: 16,
        animate: false,
      });
    return () => group.remove();
  }, [mine, peer, driver]);
  return <div className="visitMap" ref={node} aria-label="Live visit map" />;
}

function LiveVisit({ approval, driver, api, finish, busy }) {
  const [sharing, share] = useState(false),
    [mine, setMine] = useState(null),
    [peer, setPeer] = useState(null),
    [error, fail] = useState(""),
    [expanded, expand] = useState(false),
    [updated, stamp] = useState(null);
  const viewer = useRef(null);
  useEffect(() => {
    if (expanded) viewer.current?.showModal();
  }, [expanded]);
  useEffect(() => {
    if (!sharing) return;
    const timeout = setTimeout(() => {
      share(false);
      setMine(null);
      fail("Sharing ended after 15 minutes.");
    }, 900000);
    return () => clearTimeout(timeout);
  }, [sharing]);
  useEffect(() => {
    let active = true,
      waiting = false;
    function hide() {
      if (document.hidden) {
        share(false);
        setMine(null);
        setPeer(null);
      } else sync();
    }
    async function sync() {
      if (!active || document.hidden || waiting) return;
      waiting = true;
      try {
        let point;
        if (sharing) {
          const pos = await new Promise((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 9000,
              maximumAge: 3000,
            }),
          );
          point = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        }
        if (!active || document.hidden) return;
        const data = await api("messages/live", { approval, point });
        if (active && !document.hidden) {
          setMine(point || null);
          setPeer(data.peer);
          stamp(new Date());
          if (sharing) fail("");
        }
      } catch (e) {
        if (active) {
          setPeer(null);
          setMine(null);
          share(false);
          fail(
            e.code ? "Allow location access and try sharing again." : e.message,
          );
        }
      } finally {
        waiting = false;
      }
    }
    sync();
    const timer = setInterval(sync, 5000);
    document.addEventListener("visibilitychange", hide);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      if (sharing)
        api("messages/live", { approval, stop: true }).catch(() => {});
    };
  }, [sharing, approval, api]);
  const metres = mine && peer ? L.latLng(mine).distanceTo(peer) : null;

  const live = !!(mine || peer);
  const distance =
    metres !== null
      ? (metres < 1000
          ? Math.round(metres) + " m"
          : (metres / 1000).toFixed(1) + " km") + " apart (straight line)"
      : peer
        ? "Share your location to see the distance."
        : sharing && !mine
          ? "Finding your location..."
          : "Waiting for the " +
            (driver ? "mechanic" : "driver") +
            " to share.";
  const toggleSharing = () => {
    fail("");
    setMine(null);
    share(!sharing);
  };
  const legend = (
    <span className="visitLegend">
      <b>D</b>Driver<b>M</b>Mechanic
    </span>
  );
  return (
    <article
      className={"locationCard" + (mine && !peer ? " outgoingFix" : "")}
      aria-label="Visit location"
    >
      {live ? (
        <VisitMap {...{ mine, peer, driver }} />
      ) : (
        <header>
          <MapPin />
          Visit booked
        </header>
      )}
      <section className="fixInfo">
        <span className="fixTitle">
          <Radio />
          {live ? "Live location" : "Location sharing"}
          {live && updated && (
            <time>
              {updated.toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              })}
            </time>
          )}
        </span>
        {live && legend}
        <small>{distance}</small>
        {sharing && (
          <small>Sharing for up to 15 minutes while this chat is open.</small>
        )}
        {error && (
          <small className="error" role="alert">
            {error}
          </small>
        )}
      </section>
      {live && (
        <button className="expandFix" onClick={() => expand(true)}>
          <Maximize2 />
          View live location
        </button>
      )}
      <footer>
        <button onClick={toggleSharing}>
          {sharing ? "Stop sharing" : "Share live location"}
        </button>
        <button
          disabled={busy}
          onClick={() => {
            if (
              confirm("End this visit for both people and stop live sharing?")
            )
              finish();
          }}
        >
          End visit
        </button>
      </footer>
      {expanded && (
        <dialog
          className="visitViewer"
          ref={viewer}
          aria-label="Live location"
          onClose={() => expand(false)}
        >
          <section className="row">
            <strong>Live location</strong>
            <button
              className="plain"
              onClick={() => viewer.current.close()}
              aria-label="Close location"
            >
              <X />
            </button>
          </section>
          {live && <VisitMap large {...{ mine, peer, driver }} />}
          {legend}
          <p>{distance}</p>
          <button onClick={toggleSharing}>
            {sharing ? "Stop sharing" : "Share live location"}
          </button>
        </dialog>
      )}
    </article>
  );
}

function Booking({ events, step, user, send, busy, api, driver }) {
  const recent = events.filter((m) => m.id > step.id);
  if (
    recent.some(
      (m) =>
        m.kind === "visit_end" ||
        (m.kind === "status" && m.body === "Resolved"),
    )
  )
    return null;
  const confirmed = new Set(
    recent
      .filter(
        (m) => m.kind === "visit_confirm" && m.details?.approval === step.id,
      )
      .map((m) => m.sender),
  );
  if (confirmed.size === 2)
    return (
      <LiveVisit
        {...{ driver, api, busy }}
        approval={step.id}
        finish={() => send({ kind: "visit_end", approval: step.id })}
      />
    );
  const mine = confirmed.has(user.id);
  return (
    <div className="visitBar">
      <strong>
        {mine
          ? "Waiting for the " +
            (driver ? "mechanic" : "driver") +
            " to confirm"
          : confirmed.size
            ? "Confirm the visit"
            : "Book a mechanic visit"}
      </strong>
      <small>
        {driver
          ? "The mechanic will visit your requested location."
          : "You will visit the driver's requested location."}{" "}
        Both must confirm. Live sharing is optional while this chat is open.
      </small>
      <div className="choices">
        <button
          disabled={busy}
          className={mine ? "" : "primary"}
          onClick={() =>
            send({
              kind: mine ? "visit_end" : "visit_confirm",
              approval: step.id,
            })
          }
        >
          {mine ? "Cancel booking" : "Confirm booking"}
        </button>
      </div>
    </div>
  );
}

function Room({
  thread,
  events,
  user,
  shops,
  api,
  refresh,
  locate,
  back,
  ai,
  initial,
  print,
}) {
  const driver = user.role === "driver",
    shop = shops.find((s) => s.id === thread.shop),
    status = stateOf(events);
  const step = transition(events);
  const [reason, setReason] = useState("");
  const visitAnchor = useRef(null);
  const confirmations =
    step?.kind === "approved"
      ? events.filter(
          (m) => m.kind === "visit_confirm" && m.details?.approval === step.id,
        )
      : [];
  const bookedAt =
    confirmations.length === 2 &&
    !events.some(
      (m) =>
        m.id > step.id &&
        (m.kind === "visit_end" ||
          (m.kind === "status" && m.body === "Resolved")),
    )
      ? confirmations[1].id
      : null;
  const firstRequest = driver && !events.some((m) => m.current_owner !== false);
  const attachment = useRef();
  const [photo, attach] = useState(null);
  const [draft, write] = useState(initial || ""),
    [panel, setPanel] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [advice, recommend] = useState("");
  const log = useRef(),
    field = useRef();
  const unavailable =
    !shop?.chatable || shop.status !== "approved" || (!driver && !shop.mine);
  const previous = events
    .slice(
      events.findLastIndex(
        (m) => m.kind === "status" && m.body === "Resolved",
      ) + 1,
    )
    .findLast((m) => m.kind === "estimate");
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [events.length, panel]);
  function toggle(name) {
    fail("");
    setPanel(panel === name ? "" : name);
  }
  async function execute(fn) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  function send(data) {
    execute(async () => {
      const payload = { shop: thread.shop, driver: thread.driver, ...data };
      if (photo && !data.kind) {
        const form = new FormData();
        for (const [key, value] of Object.entries(payload))
          form.append(key, value);
        form.append("photo", photo, "photo.jpg");
        await api("messages", form);
        attach(null);
      } else await api("messages", payload);
      if (!data.kind || data.kind === "request") write("");
      setPanel("");
      await refresh();
    });
  }
  const reading = useChatLanguage(events, user, ai, api);
  const { lang: language, translated, originals, reveal } = reading;
  const suggestions = (phrases[language] || phrases.English).slice(
    driver ? 0 : 4,
    driver ? 4 : 8,
  );
  const context = events
    .slice(
      events.findLastIndex(
        (m) => m.kind === "status" && m.body === "Resolved",
      ) + 1,
    )
    .filter((m) => m.kind === "text" && !isLocation(m.body))
    .slice(-10)
    .map(
      (m) => (m.sender === thread.driver ? "Driver: " : "Mechanic: ") + m.body,
    )
    .join("\n")
    .slice(-4800);
  const title = driver ? thread.title : thread.contact;
  if (driver && !unavailable && (firstRequest || panel === "request"))
    return (
      <section className="room">
        <RequestForm
          shop={shop}
          initial={draft}
          send={send}
          busy={busy}
          error={error}
          back={() => (panel === "request" ? setPanel("") : back())}
        />
      </section>
    );
  return (
    <section className="room">
      <div className="roomHead">
        <button className="plain" aria-label="Back to messages" onClick={back}>
          <ArrowLeft />
        </button>
        <div className="grow">
          <b>{title}</b>
          <small>
            {driver
              ? shop?.open
                ? "Open now"
                : "Currently closed"
              : thread.title}
          </small>
        </div>
        <button
          className="statusBtn"
          disabled={
            !events.length ||
            unavailable ||
            ["Pending", "Declined"].includes(status)
          }
          onClick={() => toggle("status")}
        >
          {status}
          <ChevronDown />
        </button>
      </div>
      {bookedAt && !unavailable && (
        <button
          className="jumpVisit"
          onClick={() =>
            visitAnchor.current?.scrollIntoView({ block: "center" })
          }
        >
          <MapPin />
          Visit booked | Location
        </button>
      )}
      {!bookedAt && step?.kind === "approved" && !unavailable && (
        <Booking
          key={step.id}
          {...{ events, step, user, send, busy, api, driver }}
        />
      )}
      <ReadLanguage reading={reading} ai={ai} />
      {panel === "status" && (
        <div className="choices tray">
          {["Open", "In progress", "Resolved"].map((v) => (
            <button
              disabled={v === status || busy}
              key={v}
              onClick={() => send({ kind: "status", body: v })}
            >
              {v === "Resolved" && <Check />}
              {v}
            </button>
          ))}
        </div>
      )}
      <div className="conversation" ref={log} aria-live="polite">
        {!events.length && (
          <div className="hello">
            <div className="logo">
              <MessageCircle />
            </div>
            <h2>Start a conversation</h2>
            <p>
              Describe your vehicle and what happened, or choose a starter
              below.
            </p>
            {shop?.demo && (
              <small>Sample inbox · Avoid sharing personal details.</small>
            )}
          </div>
        )}
        {events.map((m) =>
          m.id === bookedAt && !unavailable ? (
            <section className="visitAnchor" ref={visitAnchor} key={m.id}>
              <Booking {...{ events, step, user, send, busy, api, driver }} />
            </section>
          ) : ["status", "visit_confirm", "visit_end"].includes(m.kind) ? (
            <div className="event" key={m.id}>
              {m.body} · {date(m.created)}
            </div>
          ) : (
            <div
              className={"bubble " + (m.sender === user.id ? "mine" : "")}
              key={m.id}
            >
              {m.kind === "request" && (
                <strong style={{ display: "block" }}>Service request</strong>
              )}
              {m.kind === "photo" && <ChatPhoto id={m.id} />}
              {m.kind === "request" && m.details?.location ? (
                <div className="requestSummary">
                  <b>{m.details.vehicle}</b>
                  <span>{m.details.issues.join(", ")}</span>
                  {m.details.notes && <span>{m.details.notes}</span>}
                  <a
                    href={
                      "https://www.google.com/maps?q=" +
                      m.details.location.lat +
                      "," +
                      m.details.location.lng
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MapPin />
                    View location
                  </a>
                </div>
              ) : ["estimate", "invoice"].includes(m.kind) && m.details ? (
                <Receipt m={m} print={print} />
              ) : isLocation(m.body) ? (
                <a
                  className="directions"
                  href={m.body.slice(13)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MapPin />
                  View location
                </a>
              ) : (
                <span dir="auto">
                  {originals[m.id] ? m.body : translated[m.id] || m.body}
                </span>
              )}
              <footer>
                <time>{date(m.created)}</time>
                {translated[m.id] && (
                  <button
                    className="plain"
                    onClick={() =>
                      reveal((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                    }
                  >
                    {originals[m.id] ? "Show translation" : "Show original"}
                  </button>
                )}
              </footer>
            </div>
          ),
        )}
      </div>
      {error && <div className="error chatError">{error}</div>}
      {unavailable ? (
        <p className="tray">
          Read-only history · This mechanic is unavailable.
        </p>
      ) : status === "Pending" ? (
        <div className="decision">
          {driver ? (
            <>
              <strong>Waiting for shop approval</strong>
              <small>
                You can leave this page. Check Messages for a reply.
              </small>
            </>
          ) : (
            <>
              <strong>Can you take this request?</strong>
              {panel === "decline" && (
                <input
                  aria-label="Decline reason"
                  placeholder="Reason for declining (optional)"
                  maxLength={240}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              )}
              <div className="choices">
                {panel === "decline" ? (
                  <>
                    <button disabled={busy} onClick={() => setPanel("")}>
                      Cancel
                    </button>
                    <button
                      disabled={busy}
                      className="declineRequest"
                      onClick={() => {
                        send({ kind: "declined", requestId: step.id, reason });
                        setReason("");
                      }}
                    >
                      Confirm decline
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        send({ kind: "approved", requestId: step.id })
                      }
                    >
                      <Check />
                      Approve
                    </button>
                    <button disabled={busy} onClick={() => setPanel("decline")}>
                      Decline
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      ) : status === "Declined" ? (
        <div className="decision">
          <strong>Request declined</strong>
          {driver && (
            <button className="primary" onClick={() => setPanel("request")}>
              New request
            </button>
          )}
        </div>
      ) : status === "Resolved" ? (
        <div className="decision">
          {driver && (
            <button className="primary" onClick={() => setPanel("request")}>
              New request
            </button>
          )}
          <button
            className="tray"
            disabled={busy}
            onClick={() => send({ kind: "status", body: "Open" })}
          >
            Reopen conversation
          </button>
        </div>
      ) : (
        <>
          {!["estimate", "invoice"].includes(panel) && (
            <div className="chatTools">
              {driver && (
                <button
                  className={panel === "request" ? "selected" : ""}
                  disabled={!!photo}
                  onClick={() => {
                    toggle("request");
                    field.current?.focus();
                  }}
                >
                  <ClipboardList />
                  Request service
                </button>
              )}
              <button onClick={() => toggle("cost")}>
                <ReceiptText />
                Estimate
              </button>
              {!driver && (
                <button onClick={() => toggle("invoice")}>
                  <ClipboardList />
                  Invoice
                </button>
              )}
              {!shop.demo && (
                <button
                  onClick={() =>
                    locate((c) =>
                      write(
                        "My location: https://www.google.com/maps?q=" +
                          c.latitude +
                          "," +
                          c.longitude,
                      ),
                    )
                  }
                >
                  <MapPin />
                  Location
                </button>
              )}
            </div>
          )}
          {panel === "cost" && (
            <div className="tray">
              <div className="choices">
                <button
                  onClick={() => {
                    if (driver) {
                      write(suggestions.at(-1));
                      setPanel("");
                      field.current.focus();
                    } else setPanel("estimate");
                  }}
                >
                  {driver ? "Ask for a quote" : "Create estimate"}
                </button>
                {ai && (
                  <button
                    disabled={!context || busy}
                    onClick={() =>
                      execute(async () =>
                        recommend(
                          (await api("ai", { task: "estimate", text: context }))
                            .answer,
                        ),
                      )
                    }
                  >
                    <Sparkles />
                    Get AI estimate
                  </button>
                )}
              </div>
              {ai && (
                <small>
                  AI uses up to 10 recent text messages with Gemini. Only the
                  mechanic can confirm pricing.
                </small>
              )}
              {advice && <p>{advice}</p>}
            </div>
          )}
          {["estimate", "invoice"].includes(panel) ? (
            <Bill
              key={panel}
              kind={panel}
              initial={panel === "invoice" ? previous?.details.items : null}
              busy={busy}
              send={send}
              close={() => toggle(panel)}
            />
          ) : (
            <>
              {photo && (
                <PhotoPreview
                  photo={photo}
                  remove={() => attach(null)}
                  busy={busy}
                />
              )}
              {!photo && !draft && !panel && events.length < 5 && (
                <div className="starters">
                  {suggestions.map((v) => (
                    <button
                      key={v}
                      onClick={() => {
                        write(v);
                        field.current.focus();
                      }}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              )}
              <form
                className="compose"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (photo || draft.trim()) send({ body: draft });
                }}
              >
                <input
                  type="file"
                  ref={attachment}
                  hidden
                  accept="image/jpeg,image/png,image/webp"
                  aria-label="Choose chat photo"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file)
                      execute(async () => attach(await preparePhoto(file)));
                  }}
                />
                <button
                  type="button"
                  className="attachPhoto"
                  aria-label="Attach photo"
                  title="Attach photo"
                  disabled={busy}
                  onClick={() => attachment.current.click()}
                >
                  <ImagePlus />
                </button>
                <input
                  dir="auto"
                  ref={field}
                  placeholder={
                    photo ? "Add a caption (optional)" : "Type a message"
                  }
                  maxLength={1000}
                  disabled={busy}
                  value={draft}
                  onChange={(e) => write(e.target.value)}
                />
                <button
                  className="primary"
                  aria-label="Send"
                  disabled={(!photo && !draft.trim()) || busy}
                >
                  <Send />
                </button>
              </form>
            </>
          )}
        </>
      )}
    </section>
  );
}

export default function Messages({
  user,
  messages,
  thread,
  chat,
  api,
  inbox,
  shopFilter,
  selectShop,
  ai,
  shops,
  locate,
  unread,
  go,
}) {
  const [requestsOnly, filterRequests] = useState(false);
  const [history, archive] = useState(false),
    [receipt, print] = useState(null);
  const driver = user.role === "driver";
  const groups = new Map();
  for (const m of messages) {
    if (!driver && shopFilter && String(m.shop) !== shopFilter) continue;
    const key = m.shop + "-" + m.driver;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  const rows = [...groups.values()]
    .reverse()
    .sort((a, b) => b.at(-1).id - a.at(-1).id);
  const selected = thread
    ? groups.get(thread.shop + "-" + thread.driver) || []
    : [];
  const list = rows.filter(
    (events) =>
      (stateOf(events) === "Resolved") === history &&
      (!requestsOnly || events.some((m) => m.kind === "request")),
  );
  function choose(m) {
    chat(m);
  }
  function doPrint(m) {
    print(m);
    setTimeout(() => {
      window.print();
      print(null);
    }, 100);
  }
  return (
    <div className={"mail " + (thread ? "reading" : "")}>
      <aside>
        <div className="row">
          <h2>{driver ? "Messages" : "Customers"}</h2>
        </div>
        {!driver && (
          <>
            <select
              aria-label="Shop inbox"
              value={shopFilter}
              onChange={(e) => {
                selectShop(e.target.value);
                choose(null);
              }}
            >
              <option value="">All my shops</option>
              {shops.map((s) => (
                <option value={s.id} key={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              aria-pressed={requestsOnly}
              className={requestsOnly ? "selected" : ""}
              onClick={() => {
                filterRequests(!requestsOnly);
                choose(null);
              }}
            >
              Service requests only
            </button>
          </>
        )}
        <div className="mailTabs">
          <button
            className={!history ? "selected" : ""}
            onClick={() => archive(false)}
          >
            Active
          </button>
          <button
            className={history ? "selected" : ""}
            onClick={() => archive(true)}
          >
            <Clock />
            History
          </button>
        </div>
        {!list.length && (
          <div className="emptyInbox">
            <p>
              {history
                ? "Resolved conversations appear here."
                : driver
                  ? "Your mechanic chats will appear here."
                  : "No active conversations yet."}
            </p>
            {driver && !history && (
              <button className="plain" onClick={() => go("Explore")}>
                <Store />
                Find a mechanic
              </button>
            )}
          </div>
        )}
        {list.map((events) => {
          const m = events.at(-1);
          return (
            <button
              key={m.id}
              className={
                "threadRow " + (thread && same(m, thread) ? "current" : "")
              }
              onClick={() => choose(m)}
            >
              <span className="thread">
                <b>
                  {events.some(unread) && <span className="unread" />}
                  {driver ? m.title : m.contact}
                  {!driver && events.some((v) => v.kind === "request") && (
                    <small>Service request</small>
                  )}
                </b>
                <small>
                  {driver ? "" : m.title + " · "}
                  {m.kind === "photo"
                    ? m.body
                      ? "Photo · " + m.body
                      : "Photo"
                    : m.body}
                </small>
                <small>
                  {date(m.created)} · {stateOf(events)}
                </small>
              </span>
            </button>
          );
        })}
      </aside>
      {thread ? (
        <Room
          key={thread.shop + "-" + thread.driver}
          {...{
            thread,
            events: selected,
            user,
            shops,
            api,
            locate,
            ai,
            print: doPrint,
          }}
          initial={thread.starter || ""}
          refresh={async () => inbox(await api("messages"))}
          back={() => {
            archive(stateOf(selected) === "Resolved");
            choose(null);
          }}
        />
      ) : (
        <section className="idle">
          <div className="logo">
            <MessageCircle />
          </div>
          <h2>{driver ? "How can we help?" : "Your shop inbox"}</h2>
          <p>
            {driver
              ? "Choose a conversation or start with a nearby mechanic."
              : "Select a driver to reply, share a quote or issue an invoice."}
          </p>
          {driver && (
            <button className="primary" onClick={() => go("Explore")}>
              <Store />
              Find a mechanic
            </button>
          )}
        </section>
      )}
      {receipt && (
        <div id="print-document">
          <img src="/gearup.webp?v=blue-road" width="144" alt="GearUp" />
          <Receipt m={receipt} />
        </div>
      )}
    </div>
  );
}
