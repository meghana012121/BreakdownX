import { ChatWithAI } from "./AIChat";
const roleLabels = { driver: "Driver", owner: "Mechanic", admin: "Admin" };
import SupportDesk from "./SupportDesk";
import UserManagement from "./UserManagement";
import SOS from "./SOS.jsx";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Sparkles,
  Users,
  Sun,
  Moon,
  Wrench,
  MapPin,
  ChevronDown,
  Search,
  Car,
  SteeringWheel,
  SlidersHorizontal,
  Map as MapIcon,
  List,
  Bookmark,
  MessageCircle,
  Phone,
  Star,
  Navigation,
  LocateFixed,
  X,
  LifeBuoy,
  Store,
  ArrowRight,
  ArrowUpDown,
  UserRound,
  Compass,
  Clock,
  LogOut,
  Settings,
  Truck,
  Bike,
  Zap,
  Gauge,
  Cog,
  Drill,
  Disc3,
  Pencil,
  Check,
  Mail,
  ShieldCheck,
  BadgeCheck,
} from "lucide-react";
import "@fontsource-variable/inter";
import Manage from "./Manage";
import ShopMap from "./Map";
import { places, vehicles, services } from "./data";
import "./style.css";
import Messages, { Tickets } from "./Messages";

const roleIcons = { driver: SteeringWheel, owner: Wrench, admin: ShieldCheck };

let googleScript;
function GoogleLogin({ clientId, submit, registering, switchMode }) {
  const target = useRef(null),
    [role, setRole] = useState(null),
    latest = useRef(submit);
  latest.current = (credential) =>
    submit(registering ? { credential, role, register: true } : { credential });
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!clientId) return;
    let active = true;
    googleScript ??= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
    googleScript
      .then(() => {
        if (!active) return;
        const identity = window.google.accounts.id;
        identity.initialize({
          client_id: clientId,
          callback: ({ credential }) => {
            if (active) latest.current(credential);
          },
        });
        identity.renderButton(target.current, {
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "pill",
          width: Math.min(340, Math.floor(window.innerWidth * 0.92) - 48),
        });
      })
      .catch(() => {
        googleScript = null;
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [clientId]);
  return (
    <>
      <div className="authSwitch" role="group" aria-label="Account type">
        {["Existing user", "New user"].map((label, index) => {
          const selected = registering === Boolean(index);
          return (
            <button
              key={label}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                if (!selected) {
                  setRole(null);
                  switchMode();
                }
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
      {!registering && (
        <p className="authHint">Use the Google account you signed up with.</p>
      )}
      {registering && (
        <fieldset className="rolePicker">
          <legend>How will you use GearUp?</legend>
          <div>
            {["driver", "owner"].map((value) => {
              const Icon = roleIcons[value];
              return (
                <label key={value}>
                  <input
                    type="radio"
                    name="newRole"
                    value={value}
                    checked={value === role}
                    onChange={() => {
                      setRole(value);
                    }}
                  />
                  <Icon aria-hidden="true" />
                  <strong>{roleLabels[value]}</strong>
                  <small>
                    {value === "driver"
                      ? "Find roadside help"
                      : "Manage your shop"}
                  </small>
                  <Check aria-hidden="true" />
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      <div
        hidden={registering && !role}
        style={{
          display: registering && !role ? "none" : "flex",
          justifyContent: "center",
        }}
      >
        <div ref={target} style={{ alignSelf: "center" }} />
        {!clientId && <button disabled>Continue with Google</button>}
      </div>
      {!clientId && <small>Google sign-in is awaiting configuration.</small>}
      {error && (
        <small role="alert">
          Google couldn't load. Check your connection and reopen sign-in.
        </small>
      )}
    </>
  );
}

function AccountMenu({ user, openProfile, logout }) {
  const [open, toggle] = useState(false);
  const root = useRef(null);
  const Icon = roleIcons[user.role] || UserRound;
  useEffect(() => {
    if (!open) return;
    const outside = (e) => {
      if (!root.current?.contains(e.target)) toggle(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  return (
    <div
      ref={root}
      className="accountMenu"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          toggle(false);
          root.current.firstElementChild.focus();
        }
      }}
    >
      <button
        className="login signedIn"
        aria-expanded={open}
        title={user.name}
        onClick={() => toggle(!open)}
      >
        <Icon aria-hidden="true" />
        <strong>{user.name.trim().split(/\s+/)[0]}</strong>
        <ChevronDown aria-hidden="true" />
      </button>
      {open && (
        <div className="accountDropdown">
          <button
            onClick={() => {
              toggle(false);
              root.current.firstElementChild.focus();
              openProfile();
            }}
          >
            <UserRound />
            My Profile
          </button>
          <button
            onClick={() => {
              toggle(false);
              logout();
            }}
          >
            <LogOut />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function Profile({ user, updated }) {
  const [events, setEvents] = useState(null);
  useEffect(() => {
    let live = true;
    api("account-history")
      .then((rows) => {
        if (live) setEvents(rows);
      })
      .catch(() => {
        if (live) setEvents(false);
      });
    return () => {
      live = false;
    };
  }, [user.id]);
  const [editing, edit] = useState(false);
  const [name, setName] = useState(user.name);
  const [busy, saving] = useState(false);
  const [error, setError] = useState("");
  const Icon = roleIcons[user.role] || UserRound;
  async function saveName(e) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    saving(true);
    try {
      const result = await api("profile", { name: name.trim() });
      updated(result);
      setName(result.name);
      edit(false);
    } catch (e) {
      setError(e.message);
    } finally {
      saving(false);
    }
  }
  return (
    <section className="profileDetails">
      <div>
        <UserRound />
        {editing ? (
          <form onSubmit={saveName}>
            <label>
              Name
              <input
                autoFocus
                required
                disabled={busy}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {error && <small role="alert">{error}</small>}
            <div className="actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setName(user.name);
                  edit(false);
                  setError("");
                }}
              >
                Cancel
              </button>
              <button className="primary" disabled={busy || !name.trim()}>
                {busy ? "Saving?" : "Save"}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div>
              <small>Name</small>
              <strong>{user.name}</strong>
            </div>
            <button
              className="plain"
              aria-label="Edit name"
              onClick={() => edit(true)}
            >
              <Pencil />
              Edit
            </button>
          </>
        )}
      </div>
      <div>
        <Icon />
        <div>
          <small>Role</small>
          {roleLabels[user.role]}
        </div>
      </div>
      <div>
        <Mail />
        <div>
          <small>Email address</small>
          {user.email}
        </div>
      </div>
      <details className="loginHistory">
        <summary>Recent sign-in activity</summary>
        {events === false
          ? "Activity unavailable"
          : !events
            ? "Loading..."
            : !events.length
              ? "No activity recorded yet"
              : events.map(({ event, created }, i) => (
                  <div className="row" key={i}>
                    <span>{event}</span>
                    <small>{new Date(created).toLocaleString()}</small>
                  </div>
                ))}
      </details>
    </section>
  );
}

async function api(path, data) {
  const multipart = data instanceof FormData;
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: {
            ...(!multipart && { "Content-Type": "application/json" }),
            "X-RoadFix": "1",
          },
          body: multipart ? data : JSON.stringify(data),
        }
      : {},
  );
  const result = await r.json();
  if (!r.ok) throw Error(result.error);
  return result;
}
function distance([, lat, lng], s) {
  const rad = Math.PI / 180;
  return (
    12742 *
    Math.asin(
      Math.sqrt(
        Math.sin(((lat - s.lat) * rad) / 2) ** 2 +
          Math.cos(lat * rad) *
            Math.cos(s.lat * rad) *
            Math.sin(((lng - s.lng) * rad) / 2) ** 2,
      ),
    )
  );
}
function Logo({ s }) {
  const Icon =
    [Gauge, Settings, Zap, Truck, Car, Disc3, Cog, Bike, Drill, Wrench][
      s.logo
    ] || Wrench;
  return (
    <div className={"logo l" + s.logo}>
      <Icon strokeWidth={2.4} />
    </div>
  );
}
function Select({ value, set, options, icon: Icon }) {
  return (
    <label className="select">
      {Icon && <Icon />}
      {value}
      <ChevronDown size={15} />
      <select
        aria-label={options[0]}
        value={value}
        onChange={(e) => set(e.target.value)}
      >
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
function Choices({ options, value, set }) {
  return (
    <div className="choices">
      {options.map((x) => (
        <button
          type="button"
          key={x}
          aria-pressed={value.includes(x)}
          className={value.includes(x) ? "selected" : ""}
          onClick={() =>
            set(
              value.includes(x) ? value.filter((v) => v !== x) : [...value, x],
            )
          }
        >
          {x}
        </button>
      ))}
    </div>
  );
}

const guestSections = {
  Home: [
    "Roadside assistance",
    "Car trouble?",
    "Let's talk.",
    "Tell a nearby mechanic what happened, even if all you know is that it sounds funny. Ask for an estimate and book a visit where you are.",
    "Find a mechanic",
  ],
  About: [
    "About GearUp",
    "Local help.",
    "Real people.",
    "GearUp connects drivers with nearby repair shops. Compare services, describe the problem and decide together whether you need a visit.",
    "Get started",
  ],
  Services: [
    "Our services",
    "Flat tyre?",
    "Dead battery?",
    "Find shops for tyre repair, battery issues, towing and more. Share your location with your chosen shop and review an estimate in chat.",
    "Find a mechanic",
  ],
  "For Mechanics": [
    "For mechanics",
    "Your shop.",
    "Your schedule.",
    "List your services and opening hours. Review requests, send estimates and confirm visits with drivers. Choose Mechanic when you register.",
    "Join as a mechanic",
  ],
  Support: [
    "Support",
    "Need help?",
    "We're here.",
    "Sign in and choose Report an issue to contact support and track replies. For emergencies in India, use SOS to open the 112 dialer.",
    "Sign in for support",
  ],
};
function Welcome({ section, signIn }) {
  const [tag, title, accent, copy, action] = guestSections[section];
  return (
    <main className="welcome">
      <svg
        className="guestWaves"
        viewBox="0 0 1600 900"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="wave" x1="0" y1="0" x2="0.68" y2="1">
            <stop stopColor="#01132f" />
            <stop offset=".68" stopColor="#031936" />
            <stop offset=".93" stopColor="#09459a" />
            <stop offset="1" stopColor="#247cec" />
          </linearGradient>
          <linearGradient id="crest" x2=".3" y2="1">
            <stop stopColor="#072151" />
            <stop offset="1" stopColor="#2678e2" />
          </linearGradient>
        </defs>
        <path
          fill="url(#wave)"
          d="M0 0H1290C850 192 890 553 632 741S256 804 0 945Z"
        />
        <path fill="url(#crest)" d="M0 940Q690 673 1150 908Z" />
        <path
          fill="url(#crest)"
          opacity=".73"
          d="M1600 85Q1310 137 1112 366L1600 270Z"
        />
      </svg>
      <div className="welcomeHero">
        <section key={section} className="welcomeCopy" aria-live="polite">
          <div className="welcomeTag">
            <MapPin />
            {tag}
          </div>
          <h1>
            {title}
            <br />
            <em>{accent}</em>
          </h1>
          <p>{copy}</p>
          <button className="primary" onClick={signIn}>
            {action}
            <ArrowRight />
          </button>
        </section>
        <div className="roadScene">
          <div className="photoFrame">
            <img
              src="/roadside.webp"
              alt="A mechanic checking a car engine by the roadside"
              fetchPriority="high"
            />
          </div>
        </div>
      </div>
    </main>
  );
}
function App() {
  const [section, setSection] = useState("Home");
  const [guestLight, setGuestLight] = useState(
    () => localStorage.getItem("roadfix-theme") === "light",
  );
  const [registering, setRegistering] = useState(true);
  const [shopFilter, selectShop] = useState("");
  const [allShops, setShops] = useState([]),
    [account, setAccount] = useState({}),
    [modal, show] = useState(""),
    [error, fail] = useState(""),
    [notice, say] = useState("");
  const [center, setCenter] = useState(places[0]),
    [view, setView] = useState("Map"),
    [term, search] = useState(""),
    [vehicle, choose] = useState("All vehicles"),
    [open, toggle] = useState(false),
    [filters, filter] = useState([]),
    [sort, order] = useState("Nearest"),
    [radius, range] = useState(10);
  const [hover, highlight] = useState(null),
    [saved, save] = useState([]),
    [page, go] = useState("Explore"),
    [thread, chat] = useState(null),
    [messages, inbox] = useState([]),
    [loaded, ready] = useState(false),
    [area, setArea] = useState("");
  const { user, demo } = account,
    key = "saved-" + (user?.id || "guest");

  const mechanic = user?.role === "owner";
  const shops = useMemo(
    () => (mechanic ? allShops.filter((s) => s.mine) : allShops),
    [mechanic, allShops],
  );
  const conversationKey = (m) => m.shop + "-" + m.driver;
  const unread = (m) => m.sender !== user?.id && !m.seen;
  useEffect(() => {
    if (!user || !thread || thread.ai || page !== "Messages") return;
    const k = conversationKey(thread);
    const last = messages.findLast(
      (m) => conversationKey(m) === k && unread(m),
    );
    if (!last) return;
    let active = true;
    api("messages/read", { id: last.id })
      .then(() => {
        if (active)
          inbox((rows) =>
            rows.map((m) =>
              conversationKey(m) === k && m.id <= last.id
                ? { ...m, seen: true }
                : m,
            ),
          );
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [messages, thread, page, user]);
  const dialog = useRef();
  const refresh = async () => {
    const a = await api("me");
    const b = a.user ? await api("shops") : [];
    setAccount(a);
    setShops(b);
    ready(true);
    if (a.user && (!loaded || !user)) {
      const requested = Number(
        new URLSearchParams(window.location.search).get("shop"),
      );
      const published = b.filter((s) => s.status === "approved" && !s.inactive);
      const initial = requested
        ? published.find((s) => s.id === requested)
        : (published.findLast((s) => !s.demo && s.mine) ??
          (published.some((s) => distance(places[0], s) <= 10)
            ? null
            : published[0]));
      if (initial) setCenter([initial.name, initial.lat, initial.lng]);
      else if (requested) say("This shop is no longer published.");
    }
    return { ...a, shops: b };
  };
  async function run(fn) {
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e.message);
    }
  }
  useEffect(() => {
    run(refresh);
  }, []);
  useEffect(() => {
    if (!user) return;
    const update = () => {
      if (document.visibilityState === "visible")
        api("shops")
          .then(setShops)
          .catch((e) => fail(e.message));
    };
    const interval = setInterval(update, 30000);
    return () => clearInterval(interval);
  }, [user?.id]);
  useEffect(() => {
    save(
      user
        ? shops.filter((s) => s.saved).map((s) => s.id)
        : JSON.parse(localStorage.getItem(key) || "[]"),
    );
  }, [key, shops]);
  useEffect(() => {
    if (modal) dialog.current.showModal();
    else dialog.current?.close();
    fail("");
  }, [modal]);
  useEffect(() => {
    const t = setTimeout(() => say(""), 3800);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (!user || user.role === "admin") return;
    let active = true;
    const poll = async () => {
      if (document.hidden) return;
      try {
        const data = await api("messages");
        if (active) inbox(data);
      } catch (error) {
        if (active && page === "Messages") fail(error.message);
      }
    };
    poll();
    const interval = setInterval(poll, page === "Messages" ? 2000 : 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [page === "Messages", user?.id]);
  useEffect(() => {
    if (modal) dialog.current.scrollTop = 0;
  }, [modal]);
  function change(position, shopId) {
    const url = new URL(window.location.href);
    if (shopId) url.searchParams.set("shop", shopId);
    else url.searchParams.delete("shop");
    history.replaceState(null, "", url);
    setCenter(position);
  }
  function viewShop(shop) {
    reset();
    order("Nearest");
    go("Explore");
    setView("Map");
    show("");
    change([shop.name, shop.lat, shop.lng], shop.id);
    document.querySelector(".cards")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }
  const matches = useMemo(
    () =>
      shops
        .filter(
          (s) =>
            s.status === "approved" &&
            !s.inactive &&
            (page !== "Saved" || saved.includes(s.id)) &&
            (!open || s.open) &&
            (vehicle === "All vehicles" || s.vehicles.includes(vehicle)) &&
            filters.every((x) => s.services.includes(x)) &&
            [s.name, s.address, ...s.services]
              .join(" ")
              .toLowerCase()
              .includes(term.toLowerCase().trim()),
        )
        .map((s) => ({ ...s, km: distance(center, s) }))

        .sort((a, b) =>
          sort === "Nearest" ? a.km - b.km : (b.rating || 0) - (a.rating || 0),
        ),
    [shops, page, saved, open, vehicle, filters, term, center, sort, radius],
  );
  const results = useMemo(
    () => matches.filter((s) => page === "Saved" || s.km <= radius),
    [matches, radius, page],
  );
  const distant =
    page === "Explore" && term.trim()
      ? matches.filter((s) => s.km > radius)
      : [];
  function reset() {
    search("");
    choose("All vehicles");
    filter([]);
    toggle(false);
    range(10);
  }
  function locate(callback) {
    if (!navigator.geolocation)
      return fail("Location unavailable. Choose a map location instead.");
    navigator.geolocation.getCurrentPosition(
      (p) => callback(p.coords),
      () =>
        fail(
          "Unable to get location. Allow location access or choose a point on the map.",
        ),
      { timeout: 10000, enableHighAccuracy: true },
    );
  }
  function start(s) {
    if (!user) {
      chat(s ? { shop: s.id, title: s.name } : { inbox: true });
      show("Sign in");
      return;
    }
    chat(s ? { shop: s.id, title: s.name, driver: user.id } : null);
    show("");
    go("Messages");
  }
  function actions(s, detail) {
    return (
      <div className="actions">
        {s.demo ? (
          detail ? null : (
            <button className="primary" onClick={() => show(s)}>
              <Store />
              Details
            </button>
          )
        ) : (
          <a className="primary" href={"tel:" + s.phone}>
            <Phone />
            Call
          </a>
        )}
        {user?.role !== "admin" && s.chatable && (
          <button
            onClick={() => start(user?.role === "driver" || !user ? s : null)}
          >
            <MessageCircle />
            {messages.some((m) => m.shop === s.id)
              ? "View request"
              : "Request service"}
          </button>
        )}
      </div>
    );
  }
  function card(s, detail = false) {
    const marked = saved.includes(s.id);
    return (
      <article
        key={s.id}
        className={detail ? "detail" : "card"}
        onMouseEnter={() => highlight(s.id)}
        onMouseLeave={() => highlight(null)}
      >
        <div className="identity">
          <Logo s={s} />
          <div className="grow">
            <button className="title" onClick={() => show(s)}>
              {s.name}
              {s.demo ? (
                <small className="sample">Sample</small>
              ) : (
                <BadgeCheck className="verified" />
              )}
            </button>
            <div className="meta">
              {s.rating ? (
                <>
                  <Star size={15} fill="#ffb020" color="#ffb020" />
                  <b>{s.rating}</b> ({s.reviews})
                </>
              ) : (
                <>New listing</>
              )}
              <i /> <Navigation size={14} />
              {s.km.toFixed(1)} km
              <i />
              <strong className={s.open ? "green" : ""}>
                {s.open ? "Open now" : "Closed"}
              </strong>
            </div>
          </div>
          {user?.role !== "admin" && (
            <button
              className="plain bookmark"
              aria-label={marked ? "Unsave shop" : "Save shop"}
              onClick={() => {
                const updated = marked
                  ? saved.filter((x) => x !== s.id)
                  : [...saved, s.id];
                save(updated);
                if (user)
                  run(async () => {
                    try {
                      await api("bookmark", { id: s.id, saved: !marked });
                      setShops((prev) =>
                        prev.map((shop) =>
                          shop.id === s.id ? { ...shop, saved: !marked } : shop,
                        ),
                      );
                    } catch (e) {
                      save(saved);
                      throw e;
                    }
                  });
                else localStorage.setItem(key, JSON.stringify(updated));
              }}
            >
              <Bookmark fill={marked ? "currentColor" : "none"} />
            </button>
          )}
        </div>
        <p className="address">
          <MapPin />
          {s.address}
        </p>
        <div className="tags">
          {s.services.map((v) => (
            <span key={v}>{v}</span>
          ))}
        </div>
        {detail && (
          <>
            <p>
              <Clock />
              {s.hours}
            </p>
            <p>
              <Car />
              {s.vehicles.join(", ")}
            </p>
            {s.demo ? (
              <p className="note">
                Sample shop · Calls are disabled. Use fictional details for
                testing.
              </p>
            ) : (
              <p>
                <Phone />
                {s.phone}
              </p>
            )}
            {!s.demo && user?.role === "driver" && (
              <div className="rating">
                Your rating{" "}
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    className="plain"
                    aria-label={"Rate " + n}
                    onClick={() =>
                      run(async () => {
                        await api("rate", { id: s.id, stars: n });
                        await refresh();
                        say("Rating saved");
                      })
                    }
                  >
                    <Star
                      color="#ef9d17"
                      fill={n <= s.stars ? "#ef9d17" : "none"}
                    />
                  </button>
                ))}
              </div>
            )}
            {!s.demo && (
              <a
                className="directions"
                href={
                  "https://www.google.com/maps/dir/?api=1&destination=" +
                  s.lat +
                  "," +
                  s.lng
                }
                target="_blank"
                rel="noreferrer"
              >
                <Navigation />
                Get directions
              </a>
            )}
          </>
        )}
        {actions(s, detail)}
      </article>
    );
  }
  const manage =
    user?.role === "owner"
      ? "My shops"
      : user?.role === "admin"
        ? "Admin"
        : null;
  const tabs = mechanic
    ? [
        ["My shops", Store],
        ["Messages", MessageCircle],
      ]
    : [
        ["Explore", Compass],
        ...(user?.role === "admin"
          ? [
              ["Users", Users],
              ["Tickets", LifeBuoy],
            ]
          : [
              ["Saved", Bookmark],
              ["AI Chat", Sparkles],
              ["Messages", MessageCircle],
            ]),
        ...(manage ? [[manage, Store]] : []),
      ];
  const locations = [
    ...places,
    ...shops
      .filter((s) => s.status === "approved" && !s.inactive)
      .map((s) => [s.name + " · " + s.address, s.lat, s.lng]),
  ].filter(([label]) =>
    label.toLowerCase().includes(area.toLowerCase().trim()),
  );
  const coords = area.split(",").map((v) => v.trim());
  if (
    coords.length === 2 &&
    coords.every(Boolean) &&
    Math.abs(+coords[0]) <= 90 &&
    Math.abs(+coords[1]) <= 180
  )
    locations.unshift(["Map location", ...coords.map(Number)]);
  const selected =
    typeof modal === "object"
      ? shops.find((s) => s.id === modal.id && s.status === "approved")
      : null;

  const title =
    typeof modal === "object"
      ? "Shop details"
      : modal === "Support"
        ? "Report an issue"
        : modal;
  async function auth(data) {
    const { id } = await api("auth", data);
    const current = await refresh();
    if (thread?.support) {
      chat(null);
      if (current.user.role === "admin") {
        show("");
        go("Tickets");
      } else show("Support");
      return;
    }
    if (current.user.role === "admin") {
      chat(null);
      go("Explore");
      show("Admin");
      return;
    }
    if (current.user.role === "owner" && !thread?.inbox) {
      chat(null);
      show("");
      go("Explore");
      return;
    }
    if (thread?.inbox) {
      chat(null);
      show("");
      go("Messages");
    } else if (thread && current.user.role === "driver") {
      chat({ ...thread, driver: id });
      show("");
      go("Messages");
    } else
      show(
        current.user.role === "admin"
          ? "Admin"
          : current.user.role === "owner"
            ? "My shops"
            : "",
      );
  }

  if (!loaded)
    return (
      <main className="sessionCheck" role="status">
        <img className="accountLogo" src="/gearup.webp?v=blue-road" alt="GearUp" />
        {error ? (
          <>
            <strong>We couldn't load GearUp.</strong>
            <button className="primary" onClick={() => run(refresh)}>
              Try again
            </button>
          </>
        ) : (
          <strong>Loading GearUp...</strong>
        )}
      </main>
    );
  return (
    <>
      <header
        className={!user ? "guestBar" + (guestLight ? " guestLight" : "") : ""}
      >
        <div className="wrap bar">
          <button
            className="brand"
            onClick={() => {
              if (!user) setSection("Home");
              go("Explore");
              reset();
            }}
          >
            <img src="/gearup.webp?v=blue-road" alt="GearUp" />
          </button>
          {!user && (
            <div
              className="guestLinks"
              role="navigation"
              aria-label="Main navigation"
            >
              {Object.keys(guestSections).map((label) => (
                <button
                  key={label}
                  aria-current={section === label ? "page" : undefined}
                  onClick={() => setSection(label)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {user && (
            <nav>
              {tabs.map(([t, Icon]) => (
                <button
                  key={t}
                  aria-label={t}
                  className={
                    (mechanic && page !== "Messages" ? "My shops" : page) === t
                      ? "active"
                      : ""
                  }
                  onClick={() => {
                    if (t === "Messages") {
                      selectShop("");
                      start();
                    } else if (mechanic) {
                      chat(null);
                      go("Explore");
                    } else if (t === manage) show(t);
                    else {
                      reset();
                      go(t);
                      setView(t === "Saved" ? "List" : "Map");
                    }
                  }}
                >
                  <Icon />
                  {t}
                  {t === "Messages" && messages.some(unread) && (
                    <span className="unread" title="New messages" />
                  )}
                </button>
              ))}
            </nav>
          )}
          <div className="account-actions">
            {(!user || user.role === "driver") && (
              <button
                className="sosButton"
                onClick={() => show("Emergency SOS")}
              >
                SOS
              </button>
            )}
            <button
              className="theme-toggle"
              onClick={() => {
                const next = (
                  !user
                    ? !guestLight
                    : document.documentElement.dataset.theme === "dark"
                )
                  ? "light"
                  : "dark";
                setGuestLight(next === "light");
                localStorage.setItem("roadfix-theme", next);
                window.applyTheme();
              }}
            >
              <span className="night-mode" title="Switch to dark theme">
                <Moon />
                <span>Switch to dark theme</span>
              </span>
              <span className="day-mode" title="Switch to light theme">
                <Sun />
                <span>Switch to light theme</span>
              </span>
            </button>
            {user ? (
              <AccountMenu
                user={user}
                openProfile={() => show("My Profile")}
                logout={() =>
                  run(async () => {
                    await api("logout", {});

                    selectShop("");
                    inbox([]);
                    chat(null);
                    await refresh();
                    show("");
                    go("Explore");
                  })
                }
              />
            ) : (
              <button
                className="login"
                onClick={() => {
                  setRegistering(true);
                  chat(null);
                  show("Sign in");
                }}
              >
                <UserRound />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
      </header>
      {!user ? (
        <Welcome
          section={section}
          signIn={() => {
            setRegistering(section !== "Support");
            chat(section === "Support" ? { support: true } : null);
            show("Sign in");
          }}
        />
      ) : page === "Tickets" && user?.role === "admin" ? (
        <SupportDesk api={api} say={say} />
      ) : page === "Users" && user?.role === "admin" ? (
        <UserManagement {...{ user, api, refresh, say }} />
      ) : page === "AI Chat" && user.role === "driver" ? (
        <main className="mail reading assistantPage">
          <ChatWithAI
            active
            user={user}
            api={api}
            ai={account.ai}
            shops={shops.map((s) => ({ ...s, km: distance(center, s) }))}
            preferred={thread?.shop}
            areaName={center[0]}
            radius={radius}
            back={() => start()}
            handoff={(s, summary) => {
              chat({
                shop: s.id,
                title: s.name,
                driver: user.id,
                starter: summary,
              });
              go("Messages");
            }}
          />
        </main>
      ) : page === "Messages" && user && user.role !== "admin" ? (
        <>
          <Messages
            {...{
              user,
              shopFilter,
              selectShop,
              messages: mechanic
                ? messages.filter((m) => shops.some((s) => s.id === m.shop))
                : messages,
              thread:
                mechanic &&
                thread &&
                !messages.some(
                  (m) => m.shop === thread.shop && m.driver === thread.driver,
                )
                  ? null
                  : thread,
              chat,
              api,
              inbox,
              ai: account.ai,
              shops: shops.map((s) => ({ ...s, km: distance(center, s) })),

              locate,
              unread,
              go,
            }}
          />
          {error && !modal && <div className="toast">{error}</div>}
        </>
      ) : mechanic ? (
        <main className="wrap management shopHome">
          <h1>My shops</h1>
          <Manage
            {...{
              user,
              shops,
              api,
              run,
              refresh,
              locate,
              center,
              Choices,
              say,
              messages,
            }}
            openInbox={(id) => {
              selectShop(String(id));
              chat(null);
              go("Messages");
            }}
          />
          {error && <div className="error">{error}</div>}
        </main>
      ) : (
        <main className="wrap">
          <div className="heading">
            <div>
              <h1>
                {page === "Saved" ? "Saved mechanics" : "Nearby mechanics"}
                {demo && <small className="demo">Demo</small>}
              </h1>
              <button
                className="location"
                onClick={() => {
                  setArea("");
                  show("Search location");
                }}
              >
                <MapPin />
                {center[0]}
                <ChevronDown size={16} />
              </button>
            </div>
          </div>
          <div className="toolbar">
            <label className="search">
              <Search />
              <input
                placeholder="Search mechanics or services"
                value={term}
                onChange={(e) => search(e.target.value)}
              />
              {term && (
                <button className="plain" onClick={() => search("")}>
                  <X />
                </button>
              )}
            </label>
            <Select
              icon={Car}
              value={vehicle}
              set={choose}
              options={[
                "All vehicles",
                ...new Set([...vehicles, ...shops.flatMap((s) => s.vehicles)]),
              ]}
            />
            <button
              className="switch"
              aria-pressed={open}
              onClick={() => toggle(!open)}
            >
              <span />
              Open now
            </button>
            <button onClick={() => show("Filters")}>
              <SlidersHorizontal />
              Filters{filters.length > 0 && " (" + filters.length + ")"}
            </button>
            <div className="views">
              {[
                ["Map", MapIcon],
                ["List", List],
              ].map(([v, Icon]) => (
                <button
                  key={v}
                  aria-label={v}
                  className={v === view ? "primary" : ""}
                  onClick={() => setView(v)}
                >
                  <Icon />
                  {v}
                </button>
              ))}
            </div>
          </div>
          {error && !modal && <p className="error">{error}</p>}
          <div className={"layout " + view}>
            <section className="results">
              <div className="summary">
                <b>
                  {results.length}{" "}
                  {results.length === 1 ? "mechanic" : "mechanics"}
                  {page === "Saved" ? " saved" : " within " + radius + " km"}
                </b>
                <Select
                  icon={ArrowUpDown}
                  options={["Nearest", "Top rated"]}
                  value={sort}
                  set={order}
                />
              </div>
              <div className="cards">
                {!loaded && (
                  <div className="empty">Finding nearby mechanics…</div>
                )}
                {results.map((s) => card(s))}
                {!!distant.length && (
                  <section className="empty">
                    <b>Outside your {radius} km search area</b>
                    {distant.map((s) => (
                      <button key={s.id} onClick={() => viewShop(s)}>
                        <MapPin />
                        {s.name} · {Math.round(s.km)} km
                      </button>
                    ))}
                  </section>
                )}
                {loaded && !results.length && !distant.length && (
                  <div className="empty">
                    {page === "Saved" && !saved.length
                      ? "Tap a bookmark to save a shop on this device."
                      : "No matches. Try another area or adjust your filters."}
                    <button
                      onClick={() => {
                        reset();
                        if (
                          !shops.some(
                            (s) =>
                              s.status === "approved" &&
                              distance(center, s) <= radius,
                          )
                        )
                          change(places[0]);
                        go("Explore");
                        setView("Map");
                      }}
                    >
                      Explore mechanics
                    </button>
                  </div>
                )}
              </div>
            </section>
            {view === "Map" && (
              <ShopMap
                center={center}
                change={change}
                shops={results}
                select={show}
                hover={hover}
              />
            )}
          </div>
        </main>
      )}
      {user && page !== "Tickets" && !modal && (
        <button
          className={
            "supportFloat" +
            (page === "AI Chat" || (page === "Messages" && thread)
              ? " inThread"
              : "")
          }
          aria-label={
            user?.role === "admin" ? "View tickets" : "Report an issue"
          }
          title={user?.role === "admin" ? "View tickets" : "Report an issue"}
          onClick={() => {
            if (user?.role === "admin") {
              go("Tickets");
              window.scrollTo(0, 0);
            } else if (user) show("Support");
            else {
              chat({ support: true });
              show("Sign in");
            }
          }}
        >
          <LifeBuoy />
          <span>{user?.role === "admin" ? "Tickets" : "Report an issue"}</span>
        </button>
      )}
      <dialog
        aria-labelledby="sheetTitle"
        className={
          modal === "Sign in"
            ? "authCard"
            : manage && modal === manage
              ? "management"
              : ""
        }
        ref={dialog}
        onCancel={() => show("")}
        onClick={(e) => {
          if (e.target === dialog.current) show("");
        }}
      >
        <div className="sheet">
          <div className="row">
            <h2 id="sheetTitle">
              {modal === "Sign in" ? (
                <>
                  <img
                    className="accountLogo"
                    src="/gearup.webp?v=blue-road"
                    alt="GearUp"
                  />
                  {registering ? "Join GearUp" : "Welcome back"}
                </>
              ) : (
                title
              )}
            </h2>
            <button
              className="plain"
              aria-label="Close"
              onClick={() => show("")}
            >
              <X />
            </button>
          </div>
          {modal === "Emergency SOS" &&
            (user ? (
              <SOS user={user} direct={account.sosMail} api={api} />
            ) : (
              <div className="sosPanel">
                <strong>Emergency services in India</strong>
                <small>
                  For police, fire or ambulance assistance, open your phone app
                  and confirm the call.
                </small>
                <a className="sosButton" href="tel:112">
                  <Phone /> Call 112
                </a>
              </div>
            ))}
          {typeof modal === "object" &&
            (selected
              ? card({ ...selected, km: modal.km }, true)
              : "This shop is no longer available.")}
          {modal === "Search location" && (
            <>
              <button
                className="primary"
                onClick={() =>
                  locate((c) => {
                    change(["Current location", c.latitude, c.longitude]);
                    show("");
                  })
                }
              >
                <LocateFixed />
                Use current location
              </button>
              <input
                placeholder="Area, shop address or latitude, longitude"
                value={area}
                onChange={(e) => setArea(e.target.value)}
              />
              <small>
                Search listed areas or drag the map to search anywhere.
              </small>
              {locations.map((p, index) => (
                <button
                  key={index}
                  onClick={() => {
                    change(p);
                    show("");
                  }}
                >
                  {p[0]}
                </button>
              ))}
              {!locations.length && (
                <p>No matching areas. Try coordinates or use the map.</p>
              )}
            </>
          )}
          {modal === "Filters" && (
            <>
              <b>Services</b>
              <Choices options={services} value={filters} set={filter} />
              {page !== "Saved" && (
                <>
                  <b>Within {radius} km</b>
                  <input
                    type="range"
                    min="1"
                    max="100"
                    value={radius}
                    onChange={(e) => range(+e.target.value)}
                  />
                </>
              )}
              <button onClick={reset}>Clear filters</button>
              <button className="primary" onClick={() => show("")}>
                Show {results.length} results
              </button>
            </>
          )}
          {modal === "Sign in" && (
            <>
              {thread?.support && (
                <small>Sign in to report an issue and track replies.</small>
              )}
              <GoogleLogin
                registering={registering}
                switchMode={() => {
                  fail("");
                  setRegistering(!registering);
                }}
                clientId={account.googleClientId}
                submit={(data) => run(() => auth(data))}
              />
            </>
          )}
          {modal === "My Profile" && user && (
            <Profile
              user={user}
              updated={(result) =>
                setAccount((a) =>
                  a.user?.id === result.id
                    ? { ...a, user: { ...a.user, name: result.name } }
                    : a,
                )
              }
            />
          )}
          {user && modal === "Support" && <Tickets user={user} api={api} />}
          {modal === manage && manage && (
            <Manage
              {...{
                user,
                shops,
                api,
                run,
                refresh,
                locate,
                center,
                viewShop,
                openUsers: () => {
                  show("");
                  go("Users");
                },
                Choices,
                say,
              }}
            />
          )}
          {error && <div className="error feedback">{error}</div>}
          {notice && modal && <small className="feedback">{notice}</small>}
        </div>
      </dialog>
      {notice && !modal && <div className="toast">{notice}</div>}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
