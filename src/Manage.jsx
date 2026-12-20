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
import { vehicles, services } from "./data";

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
  if (edit)
    return (
      <>
        <button className="plain back" onClick={() => setEdit(null)}>
          <ArrowLeft />
          Back to shops
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(
              "shops",
              { ...edit, lat: +edit.lat, lng: +edit.lng },
              admin ? "Shop saved" : "Submitted for approval",
            );
          }}
        >
          <b>{edit.id ? "Edit shop" : "New shop"}</b>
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
              address: "Address",
              phone: "Phone with country code",
              hours: "Opening hours",
              lat: "Latitude",
              lng: "Longitude",
            }).map(([k, v]) => (
              <label key={k}>
                {v}
                <input
                  required
                  type={["lat", "lng"].includes(k) ? "number" : "text"}
                  step="any"
                  value={edit[k] ?? ""}
                  onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}
                />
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
          <b>Vehicles</b>
          <Choices
            options={vehicles}
            value={edit.vehicles}
            set={(v) => setEdit({ ...edit, vehicles: v })}
          />
          <b>Services</b>
          <Choices
            options={services}
            value={edit.services}
            set={(v) => setEdit({ ...edit, services: v })}
          />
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
            setEdit({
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
                  <button disabled={busy} onClick={() => setEdit(s)}>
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
