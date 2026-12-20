import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js/min";
import React, { useState, useEffect, useRef } from "react";
import {
  Plus,
  MapPin,
  Search,
  Store,
  Users,
  ArrowLeft,
  Clock,
  Phone,
  LocateFixed,
  Check,
  Archive,
  PenLine,
} from "lucide-react";
import L from "leaflet";
import { vehicles, services, shopErrors } from "./data";

const countries = getCountries().sort();
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const defaultRange = {
  first: "Mon",
  last: "Sat",
  opens: "09:00",
  closes: "18:00",
  allDay: false,
};
function readHours(hours) {
  if (!hours) return defaultRange;
  const [range, time] = hours.split(", ");
  const [first, last = first] = range.split(" - ");
  if (!days.includes(first) || !days.includes(last) || !time) return null;
  if (time === "24 hours")
    return { ...defaultRange, first, last, allDay: true };
  const [opens, closes] = time.replace(" (next day)", "").split(" - ");
  if (![opens, closes].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))
    return null;
  return { first, last, opens, closes, allDay: false };
}
function formatHours({ first, last, opens, closes, allDay }) {
  const range = first === last ? first : first + " - " + last;
  if (allDay) return range + ", 24 hours";
  if (!opens || !closes || opens === closes) return "";
  return (
    range +
    ", " +
    opens +
    " - " +
    closes +
    (opens > closes ? " (next day)" : "")
  );
}
function Picker({ edit, setEdit }) {
  const node = useRef(),
    map = useRef(),
    pin = useRef();
  useEffect(() => {
    const m = (map.current = L.map(node.current, {
      scrollWheelZoom: false,
      attributionControl: false,
    }).setView([edit.lat, edit.lng], 15));
    L.control.attribution({ prefix: false }).addTo(m);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '© <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    pin.current = L.marker([edit.lat, edit.lng], {
      icon: L.divIcon({ className: "position", iconSize: [20, 20] }),
    }).addTo(m);
    m.on("click", ({ latlng: p }) =>
      setEdit((prev) => ({
        ...prev,
        lat: +p.lat.toFixed(6),
        lng: +p.wrap().lng.toFixed(6),
      })),
    );
    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(node.current);
    return () => {
      observer.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    if (
      edit.lat !== "" &&
      edit.lng !== "" &&
      Math.abs(edit.lat) <= 90 &&
      Math.abs(edit.lng) <= 180
    ) {
      const position = [+edit.lat, +edit.lng];
      pin.current.setLatLng(position);
      if (!map.current.getBounds().contains(position))
        map.current.panTo(position);
    }
  }, [edit.lat, edit.lng]);
  return <div className="picker" ref={node} />;
}

export default function Manage({
  shops,
  user,
  api,
  refresh,
  run,
  center,
  locate,
  viewShop,
  openUsers,
  openInbox,
  messages = [],
  Choices,
  say,
}) {
  const admin = user.role === "admin";
  const [people, setPeople] = useState([]),
    [term, find] = useState(""),
    [filter, status] = useState("All"),
    [edit, setEdit] = useState(null),
    [busy, wait] = useState(false);
  const [attempted, validate] = useState(false);
  function openEditor(shop) {
    const parsed = parsePhoneNumberFromString(shop.phone || "", "IN");
    validate(false);
    setEdit({
      ...shop,
      range: readHours(shop.hours),
      country: parsed?.country || "IN",
      localNumber: parsed?.nationalNumber || shop.phone || "",
    });
  }
  const list = shops.filter((s) => admin || s.mine);
  const reload = async () => {
    if (admin) setPeople(await api("users"));
  };
  useEffect(() => {
    run(reload);
  }, []);
  useEffect(() => {
    if (admin) document.querySelector("dialog.management")?.scrollTo(0, 0);
    else if (edit) window.scrollTo(0, 0);
  }, [!!edit]);
  const resetList = () => {
    find("");
    status("All");
    setEdit(null);
  };
  const submit = (endpoint, body, message) =>
    run(async () => {
      if (busy) return;
      wait(true);
      try {
        const saved = await api(endpoint, body);
        const [updated] = await Promise.all([refresh(), reload()]);
        if (endpoint === "shops" || body.status === "approved") {
          const published = updated.shops.find(
            (s) =>
              s.id === (saved.id ?? body.id) &&
              s.status === "approved" &&
              !s.inactive,
          );
          if (published && admin) {
            viewShop(published);
            say(body.id ? "Shop updated" : "Shop published");
            return;
          }
        }
        if (edit) resetList();
        say(message);
      } finally {
        wait(false);
      }
    });
  const match = (values) =>
    values.join(" ").toLowerCase().includes(term.trim().toLowerCase());
  const rows = list
    .filter(
      (s) =>
        match([s.name, s.address, s.phone, ...s.services]) &&
        (filter === "All" ||
          (filter === s.status && (filter !== "approved" || !s.inactive))),
    )
    .sort(
      (a, b) =>
        (b.status === "pending") - (a.status === "pending") || b.id - a.id,
    );
  if (edit) {
    const country = edit.country || "IN";
    const local = edit.localNumber || "";
    const parsed = parsePhoneNumberFromString(local, country);
    const phone =
      parsed?.country === country && /^[0-9 ()-]+$/.test(local)
        ? parsed.number
        : "";
    const range = edit.range;
    const changeRange = (patch) =>
      setEdit({ ...edit, range: { ...range, ...patch } });
    const data = {
      ...edit,
      hours: range ? formatHours(range) : edit.hours,
      phone,
      lat: edit.lat === "" ? NaN : +edit.lat,
      lng: edit.lng === "" ? NaN : +edit.lng,
      vehicles: [
        ...new Set([
          ...edit.vehicles,
          ...(edit.customOpen ? [edit.customVehicle?.trim() || ""] : []),
        ]),
      ],
    };
    const errors = shopErrors(data);
    if (range && !data.hours)
      errors.hours =
        range.opens && range.closes
          ? "Choose different times or select 24 hours."
          : "Select both opening and closing times.";
    if (!local.trim()) errors.phone = "Enter a phone number.";
    else if (errors.phone)
      errors.phone =
        "Enter a valid number for " +
        country +
        " +" +
        getCountryCallingCode(country) +
        " without the country code.";
    const hint = (k) =>
      attempted &&
      errors[k] && (
        <small className="error" role="alert">
          {errors[k]}
        </small>
      );
    return (
      <>
        <button className="plain back" onClick={() => setEdit(null)}>
          <ArrowLeft />
          Back to shops
        </button>
        <form
          className="shopEditor"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            validate(true);
            if (Object.keys(errors).length) {
              const form = e.currentTarget;
              requestAnimationFrame(() =>
                form
                  .querySelector(".error")
                  ?.scrollIntoView({ block: "center" }),
              );
              return;
            }
            submit(
              "shops",
              data,
              admin ? "Shop saved" : "Submitted for approval",
            );
          }}
        >
          <h2>{edit.id ? "Edit shop" : "Create your shop"}</h2>
          <small>Help drivers find you and see what you repair.</small>
          <h3>
            <Store />
            Shop details
          </h3>
          {edit.demo && (
            <small>
              Sample listing. Calls stay disabled. Add a new shop for real
              contact details.
            </small>
          )}
          {admin && (
            <label>
              Managed by
              <select
                value={edit.ownerId || user.id}
                onChange={(e) => setEdit({ ...edit, ownerId: +e.target.value })}
              >
                <option value={user.id}>
                  No mechanic assigned · Calls only
                </option>
                {people
                  .filter((p) => p.role === "owner" && !p.disabled)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.email}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <div className="fields">
            {Object.entries({
              name: "Shop name",

              address: "Street address",
            }).map(([k, label]) => (
              <label key={k}>
                {label}
                <input
                  aria-invalid={!!(attempted && errors[k])}
                  placeholder={
                    {
                      name: "e.g. City Auto Care",

                      address: "Street, area and city",
                    }[k]
                  }
                  value={edit[k] || ""}
                  onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}
                />
                {hint(k)}
              </label>
            ))}
            <div>
              <label htmlFor="shopPhone">Phone number</label>
              <div className="phoneLine">
                <select
                  aria-label="Country code"
                  value={country}
                  onChange={(e) =>
                    setEdit({ ...edit, country: e.target.value })
                  }
                >
                  {countries.map((c) => (
                    <option key={c} value={c}>
                      {c} +{getCountryCallingCode(c)}
                    </option>
                  ))}
                </select>
                <input
                  id="shopPhone"
                  type="tel"
                  aria-invalid={!!(attempted && errors.phone)}
                  placeholder="Local number"
                  value={local}
                  onChange={(e) =>
                    setEdit({ ...edit, localNumber: e.target.value })
                  }
                />
              </div>
              {hint("phone")}
            </div>
          </div>
          <h3>
            <Clock />
            Opening hours
          </h3>
          {!range ? (
            <div className="row">
              <span>{edit.hours}</span>
              <button type="button" onClick={() => changeRange(defaultRange)}>
                Change hours
              </button>
            </div>
          ) : (
            <div className="scheduleBox">
              <div className="timeRange">
                {["first", "last"].map((k) => (
                  <label key={k}>
                    {k === "first" ? "From day" : "To day"}
                    <select
                      value={range[k]}
                      onChange={(e) => changeRange({ [k]: e.target.value })}
                    >
                      {days.map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <button
                type="button"
                className="switch"
                aria-pressed={range.allDay}
                onClick={() => changeRange({ allDay: !range.allDay })}
              >
                <span />
                24 hours on selected days
              </button>
              {!range.allDay && (
                <div className="timeRange">
                  {["opens", "closes"].map((k) => (
                    <label key={k}>
                      {k === "opens" ? "Opens at" : "Closes at"}
                      <input
                        type="time"
                        value={range[k]}
                        onChange={(e) => changeRange({ [k]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
              )}
              {data.hours ? (
                <output>{data.hours}</output>
              ) : (
                <small role="alert" className="error">
                  {errors.hours}
                </small>
              )}
            </div>
          )}
          <h3>
            <MapPin />
            Shop location
          </h3>
          <div className="fields">
            {["lat", "lng"].map((k) => (
              <label key={k}>
                {k === "lat" ? "Latitude" : "Longitude"}
                <input
                  type="number"
                  step="any"
                  value={edit[k]}
                  onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}
                />
                {hint(k)}
              </label>
            ))}
          </div>
          <Picker edit={edit} setEdit={setEdit} />
          <div className="row">
            <small>Tap the map to place the shop.</small>
            <button
              type="button"
              onClick={() =>
                locate((c) =>
                  setEdit(
                    (prev) =>
                      prev && { ...prev, lat: c.latitude, lng: c.longitude },
                  ),
                )
              }
            >
              <LocateFixed />
              Use GPS
            </button>
          </div>
          <h3>
            <Check />
            Vehicles you repair
          </h3>
          <Choices
            options={[...new Set([...vehicles, ...edit.vehicles])]}
            value={edit.vehicles}
            set={(v) => setEdit({ ...edit, vehicles: v })}
          />
          <button
            type="button"
            className="otherVehicle"
            aria-pressed={!!edit.customOpen}
            onClick={() => setEdit({ ...edit, customOpen: !edit.customOpen })}
          >
            {edit.customOpen ? "Remove other vehicle" : "+ Other vehicle"}
          </button>
          {edit.customOpen && (
            <label>
              Other vehicle
              <input
                placeholder="e.g. Caravan"
                value={edit.customVehicle || ""}
                onChange={(e) =>
                  setEdit({ ...edit, customVehicle: e.target.value })
                }
              />
            </label>
          )}
          {hint("vehicles")}
          <h3>
            <Check />
            Services offered
          </h3>
          <Choices
            options={services}
            value={edit.services}
            set={(v) => setEdit({ ...edit, services: v })}
          />
          {hint("services")}
          <button
            type="button"
            className="switch"
            aria-pressed={edit.open}
            onClick={() => setEdit({ ...edit, open: !edit.open })}
          >
            <span />
            {edit.open ? "Open now" : "Closed"}
          </button>
          <button disabled={busy} className="primary">
            {admin
              ? edit.id
                ? "Save changes"
                : "Publish shop"
              : "Submit for approval"}
          </button>
        </form>
      </>
    );
  }
  return (
    <>
      <div className="metrics">
        {[
          ["Shops", list.length],
          [
            "Published",
            list.filter((s) => s.status === "approved" && !s.inactive).length,
          ],
          ["Pending", list.filter((s) => s.status === "pending").length],
          ...(admin ? [["Accounts", people.length]] : []),
        ].map(([t, n]) => (
          <button
            key={t}
            onClick={() => {
              if (t === "Accounts") return openUsers();
              resetList();
              if (t === "Published") status("approved");
              if (t === "Pending") status("pending");
            }}
          >
            <b>{n}</b>
            {t}
          </button>
        ))}
      </div>
      <div className="row managebar">
        <div className="choices">
          <button className="selected" onClick={resetList}>
            <Store />
            Shops
          </button>
          {admin && (
            <button onClick={openUsers}>
              <Users />
              Accounts
            </button>
          )}
        </div>
        <button
          className="primary"
          onClick={() =>
            openEditor({
              lat: center[1],
              lng: center[2],
              open: true,
              services: [],
              vehicles: [],
            })
          }
        >
          <Plus />
          Add shop
        </button>
      </div>
      <div className="row">
        <label className="search">
          <Search />
          <input
            value={term}
            placeholder="Search shops"
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter records"
          value={filter}
          onChange={(e) => status(e.target.value)}
        >
          {[
            "All",
            "approved",
            "pending",
            "rejected",
            "suspended",
            "archived",
          ].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </div>
      {!rows.length && <p>No shops found.</p>}
      {rows.map((s) => {
        const set = (values) =>
          submit("status", { id: s.id, ...values }, "Shop updated");
        const locked = ["archived", "suspended"].includes(s.status);
        return (
          <section className="panel" key={s.id}>
            <div className="row">
              <b>{s.name}</b>
              <span className={"state " + s.status}>{s.status}</span>
            </div>
            <p>
              <MapPin />
              {s.address} · {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
            </p>
            <p>
              <Phone />
              {s.demo ? "Sample shop" : s.phone}
              <Clock />
              {s.hours} · {s.open ? "Open" : "Closed"}
            </p>
            {admin && (
              <p>
                Mechanic · {people.find((p) => p.id === s.ownerId)?.email}
                {s.inactive ? " (disabled)" : ""}
              </p>
            )}
            <small>
              {s.vehicles.join(", ")} · {s.services.join(", ")}
            </small>
            <div className="choices">
              {!admin && (
                <button className="selected" onClick={() => openInbox(s.id)}>
                  <Users />
                  Customers (
                  {
                    new Set(
                      messages
                        .filter((m) => m.shop === s.id)
                        .map((m) => m.driver),
                    ).size
                  }
                  )
                </button>
              )}
              {admin && s.status === "approved" && !s.inactive && (
                <button className="selected" onClick={() => viewShop(s)}>
                  <MapPin />
                  View on map
                </button>
              )}
              {(admin || !locked) && (
                <>
                  <button disabled={busy} onClick={() => openEditor(s)}>
                    <PenLine />
                    {admin ? "Edit" : "Edit shop"}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => set({ open: !s.open })}
                  >
                    {s.open ? "Mark closed" : "Mark open"}
                  </button>
                </>
              )}
              {admin &&
                (s.status === "archived" ? (
                  <button
                    disabled={busy}
                    onClick={() => set({ status: "pending" })}
                  >
                    Restore for review
                  </button>
                ) : (
                  <>
                    {s.status !== "approved" && (
                      <button
                        disabled={busy}
                        className="primary"
                        onClick={() => set({ status: "approved" })}
                      >
                        <Check />
                        Approve
                      </button>
                    )}
                    {s.status === "pending" && (
                      <button
                        disabled={busy}
                        onClick={() => set({ status: "rejected" })}
                      >
                        Reject
                      </button>
                    )}
                    {s.status === "approved" && (
                      <button
                        disabled={busy}
                        onClick={() => set({ status: "suspended" })}
                      >
                        Suspend
                      </button>
                    )}
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            "Remove this shop from search? You can restore it later.",
                          )
                        )
                          set({ status: "archived" });
                      }}
                    >
                      <Archive />
                      Archive
                    </button>
                  </>
                ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
