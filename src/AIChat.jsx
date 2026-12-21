import React, { useEffect, useRef, useState } from "react";
import {
  Phone,
  MessageCircle,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  BatteryCharging,
  CircleDot,
  Sparkles,
  Thermometer,
  Truck,
  Wrench,
  X,
  RotateCcw,
  Plus,
} from "lucide-react";

const starters = [
  [CircleDot, "Flat tyre", "I have a flat tyre."],
  [BatteryCharging, "Won’t start", "My vehicle won’t start."],
  [Thermometer, "Overheating", "My engine is overheating."],
  [Truck, "Need a tow", "I need help arranging a tow."],
];
export function AIIcon() {
  return (
    <span className="aiIcon">
      <img src="/gearup-icon.png?v=blue-road" alt="" />
    </span>
  );
}

export function ChatWithAI({
  active,
  user,
  api,
  ai,
  shops,
  back,
  handoff,
  preferred,
  areaName,
  radius,
}) {
  const [turns, update] = useState([]);
  const [loading, load] = useState(true);
  const [draft, write] = useState(""),
    [pending, wait] = useState(""),
    [error, fail] = useState(""),
    [picker, pick] = useState(false);
  const field = useRef(),
    log = useRef();
  const options = shops
    .filter((s) => s.chatable && s.status === "approved" && !s.inactive)
    .sort(
      (a, b) =>
        Number(b.id === preferred) - Number(a.id === preferred) ||
        Number(b.open) - Number(a.open),
    );
  const latest = turns.at(-1);
  const matches = latest?.service
    ? shops
        .filter(
          (s) =>
            s.status === "approved" &&
            !s.inactive &&
            s.km <= radius &&
            s.services.includes(latest.service) &&
            (!latest.vehicle || s.vehicles.includes(latest.vehicle)),
        )
        .sort((a, b) => Number(b.open) - Number(a.open) || a.km - b.km)
        .slice(0, 2)
    : [];
  const summary = turns
    .map((t) => t.question)
    .concat(draft.trim())
    .filter(Boolean)
    .join(" ")
    .slice(0, 1000);
  useEffect(() => {
    if (active && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [active, turns, pending, error]);
  useEffect(() => {
    const el = field.current;
    if (el && active) {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
    }
  }, [draft, active, picker]);
  async function send(message) {
    const text = message.trim();
    if (!text || !ai || pending || loading) return;
    wait(text);
    write("");
    fail("");
    try {
      const { answer, service, vehicle } = await api("ai", {
        task: "quick",
        text,
        history: turns.slice(-6).map(({ question, answer }) => ({
          question: question.slice(0, 700),
          answer: answer.slice(0, 750),
        })),
      });
      const next = [...turns, { question: text, answer, service, vehicle }];
      update(next);
    } catch (e) {
      fail(e.message);
      write(text);
    } finally {
      wait("");
      field.current?.focus();
    }
  }
  async function reset() {
    if (
      (turns.length || draft) &&
      !confirm("Clear this AI conversation and start again?")
    )
      return;
    load(true);
    try {
      await api("ai/clear", {});
      update([]);
    } catch (e) {
      fail(e.message);
      return;
    } finally {
      load(false);
    }
    write("");
    fail("");
    pick(false);
    field.current?.focus();
  }
  useEffect(() => {
    let live = true;
    load(true);
    api("ai/history")
      .then((rows) => {
        if (live) update(rows);
      })
      .catch((e) => {
        if (live) fail(e.message);
      })
      .finally(() => {
        if (live) load(false);
      });
    return () => {
      live = false;
    };
  }, [user.id]);
  return (
    <section
      hidden={!active}
      className="room aiRoom"
      aria-label="GearUp AI conversation"
    >
      <div className="roomHead">
        <button
          className="plain aiBack"
          aria-label="Back to messages"
          onClick={back}
        >
          <ArrowLeft />
        </button>
        <AIIcon />
        <div className="grow">
          <b>GearUp AI</b>
          <small>Powered by Gemini</small>
        </div>
        {turns.length > 0 && (
          <button
            disabled={!!pending || loading}
            title="New chat"
            className="newChat"
            aria-label="New chat"
            onClick={reset}
          >
            <Plus />
            <span>New chat</span>
          </button>
        )}
        <button
          className="talkButton"
          onClick={() => pick(!picker)}
          disabled={!!pending || loading}
          aria-expanded={picker}
        >
          <Wrench />
          Talk to a mechanic
        </button>
      </div>
      <div className="aiLog" role="log" ref={log} aria-live="polite">
        {!turns.length && !pending && !error && (
          <div className="aiWelcome">
            <AIIcon />
            <h2>What’s happening with your vehicle?</h2>
            <p>
              Tell me in your language, or pick a common problem to get started.
            </p>
            <div className="aiStarters">
              {starters.map(([Icon, label, text]) => (
                <button
                  key={label}
                  onClick={() => {
                    write(text);
                    field.current?.focus();
                  }}
                >
                  <Icon />
                  {label}
                  <ArrowUpRight />
                </button>
              ))}
            </div>
          </div>
        )}
        {turns.map(({ question, answer }, index) => (
          <React.Fragment key={index}>
            <div className="aiQuestion" dir="auto">
              {question}
            </div>
            <div className="aiAnswer">
              <AIIcon />
              <div dir="auto">{answer}</div>
            </div>
          </React.Fragment>
        ))}
        {latest?.service && !pending && !error && (
          <section className="aiMatches" aria-label="Suggested shops">
            <b>
              {[latest.vehicle, latest.service].filter(Boolean).join(" · ")}
            </b>
            <small>
              {matches.length ? "Within" : "No matching shops within"} {radius}{" "}
              km of {areaName}
              {!matches.length && ". Try expanding the search area in Explore."}
            </small>
            {matches.map((shop) => (
              <div key={shop.id}>
                <div className="grow">
                  <strong>{shop.name}</strong>
                  <small>
                    {shop.open ? "Open" : "Closed"} · {shop.km.toFixed(1)} km ·{" "}
                    {shop.address}
                  </small>
                </div>
                <a href={"tel:" + shop.phone} aria-label={"Call " + shop.name}>
                  <Phone />
                </a>
                {shop.chatable && (
                  <button
                    className="primary"
                    aria-label={"Request service from " + shop.name}
                    onClick={() => {
                      pick(false);
                      handoff(shop, summary);
                    }}
                  >
                    <MessageCircle /> Request service
                  </button>
                )}
              </div>
            ))}
          </section>
        )}
        {pending && (
          <>
            <div className="aiQuestion" dir="auto">
              {pending}
            </div>
            <div className="aiAnswer">
              <AIIcon />
              <div className="typing" role="status">
                Thinking…
              </div>
            </div>
          </>
        )}
        {error && (
          <div className="chatError error">
            {error}
            <button onClick={() => send(draft)} disabled={!draft.trim()}>
              <RotateCcw />
              Retry
            </button>
          </div>
        )}
      </div>
      {picker ? (
        <div className="pickMechanic">
          <div className="row">
            <b>Choose a mechanic</b>
            <button
              className="plain"
              aria-label="Close mechanic list"
              onClick={() => pick(false)}
            >
              <X />
            </button>
          </div>
          <small>
            {summary
              ? "Your messages will open in an editable draft. Only you can send it."
              : "Send a service request to a mechanic."}
          </small>
          {!options.length && (
            <p>No mechanics are available for chat right now.</p>
          )}
          {options.map((shop) => (
            <button
              key={shop.id}
              onClick={() => {
                pick(false);
                handoff(shop, summary);
              }}
            >
              <span>
                {shop.name}
                <small>{shop.address}</small>
              </span>
              <ArrowUpRight />
            </button>
          ))}
        </div>
      ) : (
        <div className="aiBottom">
          <form
            className="aiComposer"
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
          >
            <textarea
              aria-label="Message GearUp AI"
              ref={field}
              rows={1}
              value={draft}
              maxLength={1000}
              onChange={(e) => write(e.target.value)}
              dir="auto"
              placeholder="Message GearUp AI…"
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send(draft);
                }
              }}
            />
            <button
              className="primary"
              disabled={loading || !ai || !draft.trim() || !!pending}
              aria-label="Send to AI"
            >
              <ArrowUp />
            </button>
          </form>
          <small>
            {ai
              ? "AI can make mistakes. Keep personal details out of chat."
              : "Gemini isn’t configured. You can still talk to a mechanic."}
          </small>
        </div>
      )}
    </section>
  );
}
