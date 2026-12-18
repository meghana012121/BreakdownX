import React, { useState, useEffect, useRef } from "react";
import {
  Users,
  UserCheck,
  UserX,
  LifeBuoy,
  Search,
  UserPlus,
  ChevronRight,
  RefreshCw,
  ArrowLeft,
  Clock,
  ShieldCheck,
  X,
} from "lucide-react";
import { Tickets } from "./Messages";
import "./users.css";

const roles = { driver: "Driver", owner: "Shop owner", admin: "Admin" };
function Avatar({ person }) {
  return (
    <span className={"userAvatar " + person.role}>
      {person.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
function Status({ person }) {
  return (
    <span className={"accountState" + (person.disabled ? " off" : "")}>
      {person.disabled ? "Disabled" : "Active"}
    </span>
  );
}
export default function UserManagement({ api, user, refresh, say }) {
  const [people, setPeople] = useState(null),
    [selected, select] = useState(null),
    [search, find] = useState(""),
    [filter, setFilter] = useState("All users"),
    [role, filterRole] = useState(""),
    [error, fail] = useState(""),
    [revision, bump] = useState(0),
    [busy, wait] = useState(false);
  const add = useRef();
  async function load() {
    setPeople(await api("users?stats=1"));
  }
  async function run(action) {
    wait(true);
    fail("");
    try {
      await action();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    run(load);
  }, []);
  const list = people || [];
  const summaries = [
    ["All users", Users, () => true],
    ["Active", UserCheck, (p) => !p.disabled],
    ["Disabled", UserX, (p) => p.disabled],
    ["With open tickets", LifeBuoy, (p) => p.openTickets > 0],
  ];
  const rows = list
    .filter(summaries.find(([label]) => label === filter)[2])
    .filter(
      (p) =>
        (!role || role === p.role) &&
        [p.name, p.email, "#" + p.id]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    );
  const person = list.find((p) => p.id === selected) || rows[0];
  function reset() {
    select(null);
    find("");
    filterRole("");
    setFilter("All users");
  }
  async function save(values, message) {
    await run(async () => {
      const saved = await api("users", values);
      add.current.close();
      reset();
      select(saved.id);
      await Promise.all([load(), refresh()]);
      say(message);
    });
  }
  return (
    <main className={"wrap directory" + (selected ? " showPerson" : "")}>
      <div className="directoryTitle">
        <h1>User management</h1>
        <button
          title="Refresh users"
          aria-label="Refresh users"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await load();
              bump((v) => v + 1);
            })
          }
        >
          <RefreshCw />
        </button>
        <button
          className="primary"
          onClick={() => {
            fail("");
            add.current.showModal();
          }}
        >
          <UserPlus />
          Add user
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="userSummary">
        {summaries.map(([label, Icon, match]) => (
          <button
            key={label}
            aria-pressed={filter === label}
            onClick={() => {
              select(null);
              setFilter(label);
            }}
          >
            <Icon />
            <span>
              {label}
              <b>{people ? list.filter(match).length : "…"}</b>
            </span>
          </button>
        ))}
      </div>
      <div className="userColumns">
        <section className="directoryList">
          <div className="userFilters">
            <label className="search">
              <Search />
              <input
                type="search"
                placeholder="Search name, email or ID"
                value={search}
                onChange={(e) => {
                  find(e.target.value);
                  select(null);
                }}
              />
            </label>
            <select
              aria-label="Filter by role"
              value={role}
              onChange={(e) => {
                filterRole(e.target.value);
                select(null);
              }}
            >
              <option value="">All roles</option>
              {Object.entries(roles).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="userLine userLabels">
            <span>Account · {rows.length}</span>
            <span>Role</span>
            <span>Status</span>
            <span>Tickets</span>
          </div>
          {rows.map((p) => (
            <button
              key={p.id}
              className="userLine"
              aria-current={p === person}
              onClick={() => {
                select(p.id);
                fail("");
                if (matchMedia("(max-width: 850px)").matches)
                  window.scrollTo(0, 0);
              }}
            >
              <span className="userIdentity">
                <Avatar person={p} />
                <span>
                  <b>{p.name}</b>
                  <small>{p.email}</small>
                  <small className="mobileRole">
                    {roles[p.role]} · {p.tickets}{" "}
                    {p.tickets === 1 ? "ticket" : "tickets"}
                  </small>
                </span>
              </span>
              <span>{roles[p.role]}</span>
              <Status person={p} />
              <span>{p.tickets}</span>
              <ChevronRight />
            </button>
          ))}
          {!rows.length && (
            <div className="noPeople">
              {people ? "No matching users" : "Loading users…"}
              {people && <button onClick={reset}>Clear filters</button>}
            </div>
          )}
        </section>
        {person && (
          <section className="personDetails">
            <button
              className="plain directoryBack"
              onClick={() => select(null)}
            >
              <ArrowLeft />
              All users
            </button>
            <Profile
              key={person.id + "-" + person.role}
              {...{ person, user, save, busy }}
            />
            <div className="personTickets">
              <Tickets
                key={person.id + "-" + revision}
                user={user}
                api={api}
                reporter={person.id}
                onChange={load}
              />
              {!person.tickets && <small>No reports from this user.</small>}
            </div>
          </section>
        )}
      </div>
      <dialog
        ref={add}
        aria-label="Add user"
        onClose={(e) => {
          e.target.querySelector("form").reset();
          fail("");
        }}
      >
        <form
          className="sheet"
          onSubmit={(e) => {
            e.preventDefault();
            save(Object.fromEntries(new FormData(e.target)), "Account created");
          }}
        >
          <div className="row">
            <h2>Add user</h2>
            <button
              type="button"
              className="plain"
              aria-label="Cancel"
              onClick={() => add.current.close()}
            >
              <X />
            </button>
          </div>
          <label>
            Full name
            <input name="name" required maxLength={80} />
          </label>
          <label>
            Email
            <input type="email" name="email" required />
          </label>
          <label>
            Role
            <select name="role">
              <option value="driver">Driver</option>
              <option value="owner">Shop owner</option>
            </select>
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
            />
          </label>
          {error && <small role="alert">{error}</small>}
          <button className="primary" disabled={busy}>
            Create account
          </button>
        </form>
      </dialog>
    </main>
  );
}
function Profile({ person: p, user, save, busy }) {
  const [role, change] = useState(p.role);
  function changeAccess() {
    const message = [
      `Change ${p.name} to ${roles[role]}? They will be signed out.`,
      role === "admin" &&
        "They will be able to manage all users, shops and support tickets.",
      p.shops > 0 &&
        `All ${p.shops} assigned shops will move to your admin account. They will be call-only until you assign another mechanic.`,
    ]
      .filter(Boolean)
      .join("\n");
    if (confirm(message))
      save({ id: p.id, role, transferShops: p.shops }, "Role updated");
  }
  return (
    <>
      <div className="profileHead">
        <Avatar person={p} />
        <div>
          <small>USER #{p.id}</small>
          <h2>{p.name}</h2>
          <small>{p.email}</small>
        </div>
        <Status person={p} />
      </div>
      <small className="lastLogin">
        <Clock />
        Last sign-in ·{" "}
        {p.lastLogin
          ? new Date(p.lastLogin).toLocaleString([], {
              dateStyle: "medium",
              timeStyle: "short",
            })
          : "No record"}
      </small>
      <div className="userStats">
        {[
          ["Shops", p.shops],
          ["Saved", p.saved],
          ["Ratings", p.ratings],
          ["Open tickets", p.openTickets],
        ].map(([k, v]) => (
          <span key={k}>
            <b>{v}</b>
            {k}
          </span>
        ))}
      </div>
      {p.id === user.id ? (
        <div className="lastLogin">
          <ShieldCheck /> Your admin account
        </div>
      ) : (
        <>
          <div className="accessControls">
            <select
              value={role}
              aria-label="Account role"
              disabled={busy || p.disabled}
              onChange={(e) => change(e.target.value)}
            >
              {Object.entries(roles).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
            <button
              className="primary"
              disabled={busy || role === p.role || p.disabled}
              onClick={changeAccess}
            >
              Save role
            </button>
            {p.role !== "admin" && (
              <button
                disabled={busy}
                className={p.disabled ? "" : "disableAccount"}
                onClick={() => {
                  if (
                    p.disabled ||
                    confirm(
                      "Disable " +
                        p.name +
                        "? They will be signed out and their shops hidden.",
                    )
                  )
                    save(
                      { id: p.id, disabled: !p.disabled },
                      p.disabled ? "Account enabled" : "Account disabled",
                    );
                }}
              >
                {p.disabled ? "Enable" : "Disable"}
              </button>
            )}
          </div>
          {p.disabled && <small>Enable this user to change their role.</small>}
          {role !== p.role && p.shops > 0 && (
            <small>
              Changing roles moves {p.shops} shops to your admin account and
              pauses new mechanic chats until you reassign them.
            </small>
          )}
        </>
      )}
    </>
  );
}
