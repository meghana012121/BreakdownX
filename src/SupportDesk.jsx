import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  CircleDot,
  Clock3,
  Inbox,
  LifeBuoy,
  MessageSquareText,
  RefreshCw,
  Search,
  Send,
  Ticket,
} from "lucide-react";
import "./support.css";

const stages = [
  ["All", Inbox, "all"],
  ["Open", CircleDot, "open"],
  ["In review", Clock3, "review"],
  ["Resolved", CheckCircle2, "resolved"],
];
const date = (time) =>
  new Date(time).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const role = { driver: "Driver", owner: "Shop owner", admin: "Admin" };

function Badge({ status }) {
  const [label, Icon, color] = stages.find(([label]) => label === status);
  return (
    <span className={"deskBadge " + color}>
      <Icon />
      {label}
    </span>
  );
}
function Reporter({ ticket }) {
  return (
    <div className="deskReporter">
      <span className={"userAvatar " + ticket.role}>
        {ticket.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((v) => v[0])
          .join("")
          .toUpperCase()}
      </span>
      <div>
        <b>{ticket.name}</b>
        <small>
          {role[ticket.role]} · {date(ticket.created)}
        </small>
      </div>
    </div>
  );
}

export default function SupportDesk({ api, say }) {
  const [reports, setReports] = useState(null),
    [stage, filter] = useState("All"),
    [search, find] = useState(""),
    [order, sort] = useState("Newest"),
    [selected, select] = useState(null),
    [drafts, edit] = useState({}),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function refresh() {
    wait(true);
    fail("");
    try {
      setReports(await api("tickets"));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  const tickets = reports || [];
  const results = tickets.filter(
    (t) =>
      (stage === "All" || t.status === stage) &&
      ["#" + t.id, t.name, role[t.role], t.issue]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  if (order === "Oldest") results.reverse();
  const ticket = results.find((t) => t.id === selected) || results[0];
  const draft =
    ticket &&
    (drafts[ticket.id] || { status: ticket.status, reply: ticket.reply || "" });
  const changed =
    ticket &&
    (draft.status !== ticket.status ||
      draft.reply.trim() !== (ticket.reply || ""));
  function update(patch) {
    edit((prev) => ({ ...prev, [ticket.id]: { ...draft, ...patch } }));
  }
  async function save(e) {
    e.preventDefault();
    if (!changed || busy) return;
    wait(true);
    fail("");
    try {
      const changes = {
        id: ticket.id,
        status: draft.status,
        reply: draft.reply.trim(),
      };
      await api("tickets", changes);
      setReports((rows) =>
        rows.map((t) => (t.id === ticket.id ? { ...t, ...changes } : t)),
      );
      edit((prev) => {
        const next = { ...prev };
        delete next[ticket.id];
        return next;
      });
      if (stage !== "All" && draft.status !== stage) select(null);
      say("Ticket #" + ticket.id + " updated");
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <main
      className={"wrap desk" + (selected && ticket ? " readingTicket" : "")}
    >
      <div className="deskHero">
        <div>
          <h1>Support tickets</h1>
          <span>
            {reports
              ? tickets.some((t) => t.status !== "Resolved")
                ? "Review reports and follow up with users."
                : "All caught up. No outstanding reports."
              : "Loading reports…"}
          </span>
        </div>
        <svg aria-hidden="true" className="deskRoute" viewBox="0 0 300 142">
          <path
            d="M0 150 C68 22 97 165 150 66 S237 84 300 -16"
            fill="none"
            stroke="currentColor"
            strokeWidth="34"
          />
          <path
            d="M0 150 C68 22 97 165 150 66 S237 84 300 -16"
            fill="none"
            stroke="white"
            strokeOpacity=".5"
            strokeWidth="2"
            strokeDasharray="9 10"
          />
        </svg>
        <div className="deskCounts">
          {stages.map(([label, Icon, color]) => (
            <button
              key={label}
              className={color}
              aria-pressed={stage === label}
              onClick={() => {
                filter(label);
                select(null);
              }}
            >
              <Icon />
              <b>
                {reports
                  ? label === "All"
                    ? tickets.length
                    : tickets.filter((t) => t.status === label).length
                  : "–"}
              </b>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="deskLayout">
        <section className="deskQueue" aria-label="Ticket inbox">
          <div className="deskBar">
            <h2>
              {stage === "All" ? "Inbox" : stage}{" "}
              <small>{results.length}</small>
            </h2>
            <select
              aria-label="Sort tickets"
              value={order}
              onChange={(e) => sort(e.target.value)}
            >
              <option>Newest</option>
              <option>Oldest</option>
            </select>
            <button
              aria-label="Refresh tickets"
              title="Refresh tickets"
              disabled={busy}
              onClick={refresh}
            >
              <RefreshCw />
            </button>
          </div>
          <label className="search">
            <Search />
            <input
              type="search"
              placeholder="Search ID, name, role or issue"
              value={search}
              onChange={(e) => {
                find(e.target.value);
                select(null);
              }}
            />
          </label>
          <div className="deskRows">
            {results.map((t) => (
              <button
                key={t.id}
                className="deskItem"
                aria-current={ticket === t}
                onClick={() => {
                  select(t.id);
                  fail("");
                  if (matchMedia("(max-width: 850px)").matches)
                    window.scrollTo(0, 0);
                }}
              >
                <span className="deskMeta">
                  <b>#{t.id}</b>
                  <span>{date(t.created)}</span>
                  <Badge status={t.status} />
                </span>
                <strong dir="auto">{t.issue}</strong>
                <span className="deskBy">
                  {t.name} · {role[t.role]}
                  {drafts[t.id] ? " · Draft" : t.reply ? " · Replied" : ""}
                </span>
              </button>
            ))}
            {!results.length && (
              <div className="deskEmpty">
                <Inbox />
                {!reports
                  ? "Loading…"
                  : !tickets.length
                    ? "No reports yet"
                    : "No matching tickets"}
                {(search || stage !== "All") && (
                  <button
                    onClick={() => {
                      filter("All");
                      find("");
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
        {ticket ? (
          <section className="deskDetail" aria-label="Ticket details">
            <button className="plain deskBack" onClick={() => select(null)}>
              <ArrowLeft />
              Back to tickets
            </button>
            <div className="deskBar">
              <Ticket />
              <h2>Ticket #{ticket.id}</h2>
              <Badge status={ticket.status} />
            </div>
            <Reporter ticket={ticket} />
            <div dir="auto" className="deskIssue">
              {ticket.issue}
            </div>
            <form onSubmit={save}>
              <label>
                <span>
                  <MessageSquareText />
                  {ticket.reply
                    ? "Edit support reply"
                    : "Reply to " + ticket.name}
                </span>
                <textarea
                  key={ticket.id}
                  dir="auto"
                  maxLength={1500}
                  disabled={busy}
                  aria-label="Support reply"
                  placeholder="Write a reply or update the status below…"
                  value={draft.reply}
                  onChange={(e) => update({ reply: e.target.value })}
                />
              </label>
              <small>
                {ticket.reply
                  ? "Saving replaces the current reply."
                  : "The reporter can read your reply in Support."}
                <span>{draft.reply.length}/1500</span>
              </small>
              <div className="deskActions">
                <label>
                  Status
                  <select
                    aria-label="Ticket status"
                    value={draft.status}
                    disabled={busy}
                    onChange={(e) => update({ status: e.target.value })}
                  >
                    {stages.slice(1).map(([s]) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <button className="primary" disabled={busy || !changed}>
                  {draft.reply.trim() !== (ticket.reply || "") ? (
                    <Send />
                  ) : (
                    <Check />
                  )}
                  Save changes
                </button>
              </div>
            </form>
          </section>
        ) : (
          <section className="deskDetail deskEmpty">
            <LifeBuoy />
            <h2>{reports ? "No ticket selected" : "Loading tickets…"}</h2>
            {tickets.length > 0 && "Choose another filter to view reports."}
          </section>
        )}
      </div>
    </main>
  );
}
