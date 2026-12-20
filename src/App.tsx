import { useEffect, useRef, useState } from "react";
import type { PointerEvent, ReactNode } from "react";
import { buildId } from "./shell.js";
import { createStore } from "./store.js";
import { createGame, step, usePower, powers } from "./game.ts";
import { createScene } from "./scene.ts";
import { cities } from "./cities.ts";
import { setMuted, sound, unlockAudio } from "./audio.ts";

type Game = ReturnType<typeof createGame>;
type Power = Parameters<typeof usePower>[1];
type Screen = "cover" | "play" | "result";
type Sheet = null | "help" | "pause" | "powers" | "targets";
const store = createStore(
  { muted: false, best: 0 },
  {
    validate: (value: { muted?: unknown; best?: unknown }) => ({
      muted: value.muted === true,
      best:
        typeof value.best === "number" && Number.isFinite(value.best)
          ? Math.max(0, value.best)
          : 0,
    }),
  },
);
const symbols: Record<string, string> = {
  speed: "»",
  shield: "⬡",
  triple: "✣",
  thunder: "●",
  lightning: "ϟ",
};
const descriptions: Record<string, string> = {
  speed: "Run super fast",
  shield: "Block one hit",
  triple: "Kick three balls",
  thunder: "Giant piercing ball",
  lightning: "Zap up to two rivals",
};

function Icon({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="28"
      height="28"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === "play" ? (
        <path fill="currentColor" stroke="none" d="m7 3 15 9-15 9z" />
      ) : name === "pause" ? (
        <>
          <path d="M8 5v14M16 5v14" />
        </>
      ) : name === "close" ? (
        <path d="m6 6 12 12M18 6 6 18" />
      ) : name === "help" ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.01" />
        </>
      ) : name === "mute" ? (
        <>
          <path d="M11 4 6 8H2v8h4l5 4zM16 9l6 6m0-6-6 6" />
        </>
      ) : (
        <>
          <path d="M11 4 6 8H2v8h4l5 4zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
        </>
      )}
    </svg>
  );
}
function BallIcon() {
  return (
    <svg className="ball-icon" viewBox="0 0 48 48" aria-hidden="true">
      <circle
        cx="24"
        cy="24"
        r="21"
        fill="var(--orange)"
        stroke="var(--ink)"
        strokeWidth="3"
      />
      <path
        d="m24 13 10 7-4 12H18l-4-12zM24 3v10M4 17l10 3M10 40l8-8m12 0 8 8m-4-20 10-3"
        fill="white"
        stroke="var(--ink)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
function Modal({
  children,
  title,
  onClose,
}: {
  children: ReactNode;
  title: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    const el = ref.current!;
    el.querySelector<HTMLButtonElement>(".sheet-heading button")?.focus({
      preventScroll: true,
    });
    el.scrollTop = 0;
  }, [title]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-labelledby="sheet-title"
    >
      <div className="sheet-heading">
        <h2 id="sheet-title">{title}</h2>
        <button className="icon-button" onClick={onClose} aria-label="Close">
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function App() {
  const [saved, setSaved] = useState(() => store.load());
  const [screen, setScreen] = useState<Screen>("cover");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [error, setError] = useState("");
  const [targets, setTargets] = useState<number[]>([]);
  const [tick, update] = useState(0);
  const [stick, setStick] = useState({ x: 0, z: 0 });
  const [held, setHeld] = useState(false);
  const [keyboardHints, setKeyboardHints] = useState(
    () => window.matchMedia("(any-pointer: fine)").matches,
  );
  const [feedback, setFeedback] = useState("");
  const [initialGame] = useState(() => createGame());
  const game = useRef<Game>(initialGame);
  const dirty = useRef(true);
  dirty.current = true;
  const input = useRef({ x: 0, z: 0, kick: false, chase: false });
  const keys = useRef(new Set<string>());
  const pointerMove = useRef({ x: 0, z: 0 });
  const running = useRef(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ReturnType<typeof createScene> | null>(null);
  const stickPointer = useRef<number | null>(null);
  const kickPointer = useRef<number | null>(null);
  const g = game.current,
    me = g.players[0];
  running.current = screen === "play" && sheet === null && !error;
  useEffect(() => {
    setMuted(saved.muted);
    store.save(saved);
  }, [saved]);
  const resetInput = () => {
    input.current = { x: 0, z: 0, kick: false, chase: false };
    keys.current.clear();
    pointerMove.current = { x: 0, z: 0 };
    stickPointer.current = null;
    kickPointer.current = null;
    setStick({ x: 0, z: 0 });
    setHeld(false);
  };
  const openSheet = (value: Sheet) => {
    resetInput();
    running.current = false;
    setSheet(value);
  };
  useEffect(() => {
    if (screen === "cover") return;
    let frame = 0,
      last = 0,
      accumulator = 0,
      finishTime = 0,
      lastHud = 0,
      messageUntil = 0;
    try {
      engine.current = createScene(canvas.current!);
    } catch (error) {
      console.error("Block Kick stadium initialization failed", error);
      setError("The stadium could not open. Try again to reload the game.");
      return;
    }
    const resized = () => {
      dirty.current = true;
    };
    window.addEventListener("resize", resized);
    const animate = (now: number) => {
      if (!running.current && !dirty.current) {
        last = now;
        frame = requestAnimationFrame(animate);
        return;
      }
      dirty.current = false;
      const dt = last ? Math.min((now - last) / 1000, 0.08) : 0;
      last = now;
      try {
        if (running.current) {
          const key = keys.current;
          const x =
            Number(key.has("arrowright") || key.has("d")) -
            Number(key.has("arrowleft") || key.has("a"));
          const z =
            Number(key.has("arrowdown") || key.has("s")) -
            Number(key.has("arrowup") || key.has("w"));
          const length = Math.max(1, Math.hypot(x, z));
          const steering = [...key].some((k) => k !== " ");
          input.current.x = steering ? x / length : pointerMove.current.x;
          input.current.z = steering ? z / length : pointerMove.current.z;
          input.current.chase = key.has(" ") || kickPointer.current !== null;
          const speed = game.current.players[0].alive ? 1 : 4;
          accumulator += dt * speed;
          let loops = 0;
          while (
            accumulator >= 1 / 60 &&
            loops++ < 24 &&
            game.current.winner === null
          ) {
            step(game.current, input.current, 1 / 60);
            input.current.kick = false;
            accumulator -= 1 / 60;
          }
          for (const event of game.current.events) {
            if (event.player === 0 || event.kind === "win") {
              if (event.kind !== "win") sound(event.kind);
              if (event.text) {
                setFeedback(event.text);
                messageUntil = now + 1800;
              }
            }
          }
          if (now > messageUntil) setFeedback("");
          // Let the last knockout finish on the field before showing the standings.
          finishTime = game.current.winner === null ? 0 : finishTime + dt;
          if (finishTime >= 0.85) {
            accumulator = 0;
            running.current = false;
            setScreen("result");
            update((n) => n + 1);
            sound("win");
          }
        } else accumulator = 0;
        engine.current?.draw(game.current, running.current ? dt : 0);
        game.current.events.length = 0;
        if (running.current && now - lastHud > 100) {
          update((n) => n + 1);
          lastHud = now;
        }
      } catch {
        running.current = false;
        setError("The stadium needs a fresh start. Your best score is safe.");
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resized);
      engine.current?.dispose();
      engine.current = null;
    };
  }, [screen === "cover"]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden && running.current) openSheet("pause");
    };
    const blur = () => {
      if (running.current) openSheet("pause");
      else resetInput();
    };
    const pointer = (event: globalThis.PointerEvent) => {
      setKeyboardHints(event.pointerType === "mouse");
    };
    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      setKeyboardHints(true);
      // Native dialog focus, Tab, Enter, Space and Escape stay with the dialog.
      if (sheet || error) {
        if (event.key === "Escape" && event.repeat) event.preventDefault();
        return;
      }
      if (event.key === "Escape" && screen === "play" && !event.repeat) {
        event.preventDefault();
        openSheet("pause");
        return;
      }
      if (
        event.key.toLowerCase() === "e" &&
        running.current &&
        !event.repeat &&
        game.current.players[0].alive
      ) {
        event.preventDefault();
        openSheet("powers");
        return;
      }
      if (!running.current) return;
      const k = event.key.toLowerCase();
      if (
        [
          "arrowup",
          "arrowdown",
          "arrowleft",
          "arrowright",
          " ",
          "w",
          "a",
          "s",
          "d",
        ].includes(k)
      ) {
        event.preventDefault();
        if (event.repeat && !keys.current.has(k)) return;
        keys.current.add(k);
        if (k === " ") {
          input.current.chase = true;
          if (!event.repeat) input.current.kick = true;
          setHeld(true);
        }
      }
    };
    const up = (event: KeyboardEvent) => {
      keys.current.delete(event.key.toLowerCase());
      if (event.key === " ") {
        if (running.current) event.preventDefault();
        input.current.chase = kickPointer.current !== null;
        setHeld(kickPointer.current !== null);
      }
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("blur", blur);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("pointerdown", pointer);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("blur", blur);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointerdown", pointer);
    };
  }, [screen, sheet, error]);
  useEffect(() => {
    if (sheet) return;
    if (screen === "play") canvas.current?.focus({ preventScroll: true });
    else
      document
        .querySelector<HTMLButtonElement>(
          screen === "cover" ? "#start" : ".result-panel .btn-primary",
        )
        ?.focus({ preventScroll: true });
  }, [screen, sheet]);
  useEffect(() => {
    if (screen !== "play" || sheet || error) return;
    let cancelled = false,
      lock: WakeLockSentinel | undefined;
    void navigator.wakeLock
      ?.request("screen")
      .then((value) => {
        if (cancelled) void value.release();
        else lock = value;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      void lock?.release();
    };
  }, [screen, sheet, error]);
  useEffect(() => {
    if (screen === "result" && g.round === 3)
      setSaved((s: typeof saved) => ({
        ...s,
        best: Math.max(s.best, me.score),
      }));
  }, [screen]);
  const start = (next = false) => {
    unlockAudio();
    resetInput();
    game.current = createGame(next ? g.round + 1 : 1, next ? g : undefined);
    setFeedback("");
    setSheet(null);
    setScreen("play");
    update((n) => n + 1);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (stickPointer.current !== event.pointerId) return;
    const r = event.currentTarget.getBoundingClientRect(),
      x = (event.clientX - r.left - r.width / 2) / (r.width * 0.32),
      z = (event.clientY - r.top - r.height / 2) / (r.height * 0.32),
      len = Math.max(1, Math.hypot(x, z));
    pointerMove.current = { x: x / len, z: z / len };
    setStick({ x: x / len, z: z / len });
  };
  const releaseStick = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== stickPointer.current) return;
    stickPointer.current = null;
    pointerMove.current = { x: 0, z: 0 };
    setStick({ x: 0, z: 0 });
  };
  const kick = (event: PointerEvent<HTMLButtonElement>) => {
    if (
      !running.current ||
      !game.current.players[0].alive ||
      kickPointer.current !== null
    )
      return;
    event.preventDefault();
    unlockAudio();
    kickPointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    input.current.kick = true;
    input.current.chase = true;
    setHeld(true);
  };
  const releaseKick = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerId !== kickPointer.current) return;
    input.current.chase = keys.current.has(" ");
    kickPointer.current = null;
    setHeld(keys.current.has(" "));
  };
  const activate = (power: Power) => {
    if (power === "lightning") {
      setTargets([]);
      setSheet("targets");
      return;
    }
    if (usePower(g, power)) {
      setFeedback(`${powers.find((p) => p.id === power)?.name} ready!`);
      setSheet(null);
      update((n) => n + 1);
    }
  };
  const city = cities[g.route[g.round - 1]];
  const activePowers = [
    ...(me.speed > 0 ? [`Speed ${Math.ceil(me.speed)}s`] : []),
    ...(me.shield ? ["Shield on"] : []),
    ...(me.armed
      ? [me.armed === "triple" ? "Next kick ×3" : "Next kick: giant"]
      : []),
  ];
  const powerReady = powers.some(
    (p) =>
      me.energy >= p.cost &&
      !(p.id === "shield" && me.shield) &&
      !(p.id === "speed" && me.speed > 0) &&
      !((p.id === "triple" || p.id === "thunder") && me.armed !== null),
  );
  const nextCity = g.round < 3 ? cities[g.route[g.round]] : null;
  const standings = [...g.players].sort(
    (a, b) => b.score - a.score || a.id - b.id,
  );
  const champions = standings.filter((p) => p.score === standings[0].score);
  void tick;
  return (
    <>
      {screen === "cover" ? (
        <main className="cover screen">
          <img
            className="cover-art"
            src={`${import.meta.env.BASE_URL}cover.webp`}
            width="1024"
            height="1536"
            alt="A curly-haired orange number 7 kicks a football through a bright block city, with a blue car behind."
          />
          <div className="cover-shade" />
          <h1 className="wordmark">
            <span>BLOCK</span>
            <span>KICK</span>
          </h1>
          <div className="cover-bottom">
            <button
              id="start"
              className="btn-primary play-button"
              onClick={() => start()}
            >
              <Icon name="play" />
              PLAY
            </button>
            <div className="cover-tools">
              <button
                className="icon-button"
                aria-label={saved.muted ? "Turn sound on" : "Mute sound"}
                onClick={() => {
                  unlockAudio();
                  setSaved({ ...saved, muted: !saved.muted });
                }}
              >
                <Icon name={saved.muted ? "mute" : "sound"} />
              </button>
              <span className="best rotate-tip">
                Turn sideways for a wider view
              </span>
              <span className="best cup-label">
                {saved.best > 0 ? `Best ${saved.best}` : "3 cities · 1 cup"}
              </span>
              <button
                className="icon-button"
                aria-label="How to play"
                onClick={() => openSheet("help")}
              >
                <Icon name="help" />
              </button>
            </div>
            {keyboardHints && (
              <p className="keyboard-intro">
                Enter to play · WASD / arrows to move
              </p>
            )}
          </div>
        </main>
      ) : (
        <main className="game-screen screen" aria-label="Block Kick arena">
          <h1 className="sr-only">Block Kick</h1>
          <canvas
            ref={canvas}
            tabIndex={-1}
            aria-label="Football survival arena. Drag up to run, sideways to turn, down to back up. Kick with the ball button."
          />
          <header className="hud">
            <div className="city">
              <span className="eyebrow">City {g.round} of 3</span>
              <strong>
                {city.flag} {city.name}
              </strong>
              {activePowers.length > 0 && (
                <span className="active-power city-power" role="status">
                  {activePowers.join(" · ")}
                </span>
              )}
            </div>
            <button
              className="icon-button pause-button"
              aria-label="Pause game"
              onClick={() => openSheet("pause")}
            >
              <Icon name="pause" />
              {keyboardHints && <small className="pause-key">Esc</small>}
            </button>
            <div className="score-strip">
              <span>
                <b>{me.score}</b>{" "}
                {Math.abs(me.score) === 1 ? "point" : "points"}
              </span>
              <span>
                <b>{g.players.filter((p) => p.alive).length}</b> left
              </span>
            </div>
            <div
              className="game-message"
              role="status"
              hidden={screen === "result"}
            >
              {!me.alive ? (
                <>
                  <strong>YOU’RE OUT!</strong>
                  <span>{g.cause || "A rival got you."}</span>
                </>
              ) : feedback ? (
                <strong>{feedback}</strong>
              ) : null}
            </div>
          </header>
          {screen === "play" && g.winner === null && (
            <footer className={`controls ${!me.alive ? "spectating" : ""}`}>
              <div className="movement">
                <div
                  className="joystick"
                  role="group"
                  aria-label="Steer. Up runs, sideways turns, down backs up."
                  onPointerDown={(e) => {
                    if (
                      !running.current ||
                      !me.alive ||
                      stickPointer.current !== null
                    )
                      return;
                    e.preventDefault();
                    stickPointer.current = e.pointerId;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    move(e);
                  }}
                  onPointerMove={move}
                  onPointerUp={releaseStick}
                  onPointerCancel={releaseStick}
                  onLostPointerCapture={releaseStick}
                >
                  <span className="pad-arrow north">▲</span>
                  <span className="pad-arrow east">▶</span>
                  <span className="pad-arrow south">▼</span>
                  <span className="pad-arrow west">◀</span>
                  <span
                    className="stick"
                    style={{
                      transform: `translate(calc(-50% + ${stick.x * 28}px), calc(-50% + ${stick.z * 28}px))`,
                    }}
                  />
                </div>
                <span className="control-label">
                  {keyboardHints ? "WASD / arrows" : "Move"}
                </span>
              </div>
              <div className="power-wrap">
                {activePowers.length > 0 && (
                  <span className="active-power control-power" role="status">
                    {activePowers.join(" · ")}
                  </span>
                )}
                <button
                  className={`power-button ${powerReady ? "is-ready" : "is-empty"}`}
                  disabled={!me.alive}
                  onClick={() => openSheet("powers")}
                  aria-label={`Powers. ${me.energy} energy. ${powerReady ? "Power ready" : "Collect gifts or hit rivals to charge"}`}
                >
                  <span aria-hidden="true">ϟ</span>
                  <b>{me.energy}</b>
                </button>
                <span className="control-label">
                  {keyboardHints
                    ? "E: powers"
                    : powerReady
                      ? "Ready!"
                      : "Powers"}
                </span>
              </div>
              <div className="kick-wrap">
                <button
                  className={`kick-button ${me.ball === null ? "is-chasing" : ""} ${held ? "is-held" : ""}`}
                  aria-label={
                    me.ball === null
                      ? "Hold to chase the nearest free ball"
                      : "Kick ball"
                  }
                  disabled={!me.alive}
                  onPointerDown={kick}
                  onPointerUp={releaseKick}
                  onPointerCancel={releaseKick}
                  onLostPointerCapture={releaseKick}
                  onClick={(e) => {
                    if (e.detail === 0 && running.current)
                      input.current.kick = true;
                  }}
                >
                  <span>
                    {me.ball === null ? (
                      <span className="chase-icon" aria-hidden="true">
                        ➜
                      </span>
                    ) : (
                      <BallIcon />
                    )}
                  </span>
                  <b>{me.ball === null ? "Chase" : "Kick"}</b>
                </button>
                <span
                  className={`control-label ${!keyboardHints && me.ball !== null && g.time > 5 ? "hint-learned" : ""}`}
                >
                  {keyboardHints
                    ? me.ball === null
                      ? "Hold Space"
                      : "Space"
                    : me.ball === null
                      ? held
                        ? "Chasing…"
                        : "Hold to get a ball"
                      : "Tap to shoot"}
                </span>
              </div>
            </footer>
          )}
          {screen === "result" && (
            <section className="result-overlay" aria-live="polite">
              <div className="result-panel">
                <span className="eyebrow">
                  {g.round === 3
                    ? "THREE CITY CUP"
                    : `${city.name}, ${city.country}`}
                </span>
                <div className="trophy" aria-hidden="true">
                  {g.round === 3 ? "🏆" : <BallIcon />}
                </div>
                <h2>
                  {g.round === 3
                    ? champions.some((p) => p.id === 0)
                      ? "YOU WON!"
                      : "GREAT CUP!"
                    : g.winner === 0
                      ? "YOU SURVIVED!"
                      : `${g.players[g.winner ?? 0].name.toUpperCase()} WINS THIS CITY!`}
                </h2>
                <p>
                  {g.round === 3
                    ? `${champions.map((p) => p.name).join(" & ")} ${champions.length > 1 ? "share the trophy" : champions[0].id === 0 ? "take the trophy" : "takes the trophy"}.`
                    : "Everyone returns in the next city."}{" "}
                  <strong>
                    Your cup total: {me.score}{" "}
                    {Math.abs(me.score) === 1 ? "point" : "points"}
                  </strong>
                </p>
                {g.round === 3 && (
                  <p className="cup-best">YOUR BEST: {saved.best}</p>
                )}
                <ol className="standings">
                  {standings.map((p, i) => (
                    <li key={p.id} className={p.id === 0 ? "you-row" : ""}>
                      <span>
                        {i > 0 && p.score === standings[i - 1].score
                          ? "="
                          : i + 1}
                      </span>
                      <i style={{ background: p.color }} />
                      <b>{p.name}</b>
                      <strong>{p.score}</strong>
                    </li>
                  ))}
                </ol>
                <button
                  className="btn-primary"
                  onClick={() => start(g.round < 3)}
                >
                  {g.round < 3
                    ? `NEXT: ${nextCity!.name.toUpperCase()}`
                    : "PLAY AGAIN"}
                  <Icon name="play" />
                </button>
              </div>
            </section>
          )}
        </main>
      )}
      {sheet && (
        <Modal
          title={
            sheet === "help"
              ? "How to play"
              : sheet === "pause"
                ? "Paused"
                : sheet === "targets"
                  ? "Pick up to 2 rivals"
                  : "Powers"
          }
          onClose={() => setSheet(null)}
        >
          {keyboardHints && (sheet === "help" || sheet === "pause") && (
            <p className="keyboard-guide">
              <b>Keyboard</b> WASD / arrows move. Space kicks. Hold it to chase.
              E opens powers. Escape pauses or closes a menu. Tab and Enter
              choose buttons.
            </p>
          )}
          {sheet === "help" ? (
            <>
              <div className="instructions">
                <p>
                  <span>✥</span>
                  <span>
                    <b>Move</b>Push up to run. Sides turn. Down backs up.
                  </span>
                </p>
                <p>
                  <span>
                    <BallIcon />
                  </span>
                  <span>
                    <b>Kick</b>Face a rival, then tap the orange ball.
                  </span>
                </p>
                <p>
                  <span>➜</span>
                  <span>
                    <b>Chase</b>Let go of Move. Hold Chase to get a ball.
                  </span>
                </p>
                <p>
                  <span>🚙</span>
                  <span>
                    <b>Dodge</b>Stay away from red danger marks.
                  </span>
                </p>
                <p>
                  <span>ϟ</span>
                  <span>
                    <b>Powers</b>Tap ϟ when it turns yellow.
                  </span>
                </p>
                <p>
                  <span>🎁</span>
                  <span>
                    <b>Grab gifts</b>Gifts +2 energy. Red traps freeze.
                  </span>
                </p>
              </div>
              <p className="small-copy">
                The magic circle pulls everyone in. Last player wins +3. Play 3
                random cities. Most points takes the cup.
              </p>
              <p className="small-copy">
                If someone steals your ball, you lose 1 point and 1 energy. Both
                stop at zero.
              </p>
              <button className="btn-primary" onClick={() => setSheet(null)}>
                Got it
                <Icon name="play" />
              </button>
              <p className="build-label">Build {buildId()}</p>
            </>
          ) : sheet === "pause" ? (
            <>
              <button className="btn-primary" onClick={() => setSheet(null)}>
                Keep playing
                <Icon name="play" />
              </button>
              <div className="pause-options">
                <button
                  onClick={() => {
                    unlockAudio();
                    setSaved({ ...saved, muted: !saved.muted });
                  }}
                >
                  <Icon name={saved.muted ? "mute" : "sound"} />
                  {saved.muted ? "Sound off" : "Sound on"}
                </button>
                <button onClick={() => setSheet("help")}>
                  <Icon name="help" />
                  How to play
                </button>
              </div>
              <button
                className="title-button"
                onClick={() => {
                  resetInput();
                  setSheet(null);
                  setScreen("cover");
                }}
              >
                Back to title
              </button>
              <p className="build-label">
                Best {saved.best} · Build {buildId()}
              </p>
            </>
          ) : sheet === "powers" ? (
            <>
              <p className="small-copy">
                <strong>{me.energy} ϟ</strong> · Game paused.{" "}
                {powerReady
                  ? "Choose a power."
                  : "Collect gifts or hit rivals to charge."}
              </p>
              <div className="power-list">
                {powers.map((p) => (
                  <button
                    key={p.id}
                    disabled={
                      me.energy < p.cost ||
                      !me.alive ||
                      (p.id === "shield" && me.shield) ||
                      (p.id === "speed" && me.speed > 0) ||
                      ((p.id === "triple" || p.id === "thunder") &&
                        me.armed !== null)
                    }
                    onClick={() => activate(p.id)}
                  >
                    <span className="power-symbol">{symbols[p.id]}</span>
                    <span>
                      <b>{p.name}</b>
                      <small>
                        {(p.id === "shield" && me.shield) ||
                        (p.id === "speed" && me.speed > 0) ||
                        me.armed === p.id
                          ? "Active"
                          : (p.id === "triple" || p.id === "thunder") &&
                              me.armed
                            ? "Use your powered kick first"
                            : me.energy < p.cost
                              ? `${p.cost - me.energy} more energy needed`
                              : descriptions[p.id]}
                      </small>
                    </span>
                    <strong>{p.cost} ϟ</strong>
                  </button>
                ))}
              </div>
              <p className="small-copy">
                Hit a rival to earn 1 energy. Keep it between cities.
              </p>
            </>
          ) : (
            <>
              <p className="small-copy">Tap jerseys, then Zap. Game paused.</p>
              <div className="target-grid">
                {g.players
                  .filter((p) => p.id !== 0 && p.alive)
                  .map((p) => (
                    <button
                      key={p.id}
                      aria-pressed={targets.includes(p.id)}
                      onClick={() =>
                        setTargets(
                          targets.includes(p.id)
                            ? targets.filter((id) => id !== p.id)
                            : targets.length < 2
                              ? [...targets, p.id]
                              : [targets[1], p.id],
                        )
                      }
                    >
                      <span style={{ color: p.color }}>▰</span>
                      {p.name}
                      {targets.includes(p.id) && <b>✓</b>}
                    </button>
                  ))}
              </div>
              <button
                className="btn-primary"
                disabled={!targets.length}
                onClick={() => {
                  if (usePower(g, "lightning", targets)) {
                    setSheet(null);
                    update((n) => n + 1);
                  }
                }}
              >
                ZAP {targets.length || ""} RIVALS ϟ
              </button>
            </>
          )}
        </Modal>
      )}
      {error && (
        <Modal title="QUICK PIT STOP" onClose={() => location.reload()}>
          <p>{error}</p>
          <button className="btn-primary" onClick={() => location.reload()}>
            TRY AGAIN
          </button>
        </Modal>
      )}
    </>
  );
}
