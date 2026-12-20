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
  const [feedback, setFeedback] = useState("");
  const [initialGame] = useState(() => createGame());
  const game = useRef<Game>(initialGame);
  const dirty = useRef(true);
  dirty.current = true;
  const input = useRef({ x: 0, z: 0, kick: false, chase: false });
  const keys = useRef(new Set<string>());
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
          if (key.size) {
            input.current.x =
              Number(key.has("arrowright") || key.has("d")) -
              Number(key.has("arrowleft") || key.has("a"));
            input.current.z =
              Number(key.has("arrowdown") || key.has("s")) -
              Number(key.has("arrowup") || key.has("w"));
          }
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
          if (game.current.winner !== null) {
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
    };
    const down = (event: KeyboardEvent) => {
      if (event.key === "Escape" && screen === "play") {
        openSheet(sheet ? null : "pause");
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
        input.current.chase = false;
        setHeld(false);
      }
      if (!keys.current.size) {
        input.current.x = 0;
        input.current.z = 0;
      }
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("blur", blur);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("blur", blur);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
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
    input.current.x = x / len;
    input.current.z = z / len;
    setStick({ x: x / len, z: z / len });
  };
  const releaseStick = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== stickPointer.current) return;
    stickPointer.current = null;
    input.current.x = 0;
    input.current.z = 0;
    setStick({ x: 0, z: 0 });
  };
  const kick = (event: PointerEvent<HTMLButtonElement>) => {
    if (!running.current) return;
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
    input.current.chase = false;
    kickPointer.current = null;
    setHeld(false);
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
              <span className="best rotate-tip">Turn sideways for a wider view</span>
              <span className="best cup-label">
                {saved.best > 0 ? `BEST ${saved.best}` : "18 CITIES · 1 CUP"}
              </span>
              <button
                className="icon-button"
                aria-label="How to play"
                onClick={() => openSheet("help")}
              >
                <Icon name="help" />
              </button>
            </div>
          </div>
        </main>
      ) : (
        <main className="game-screen screen" aria-label="Block Kick arena">
          <h1 className="sr-only">Block Kick</h1>
          <canvas
            ref={canvas}
            aria-label="Football survival arena. Drag up to run, sideways to turn, down to back up. Kick with the ball button."
          />
          <header className="hud">
            <div className="city">
              <span className="eyebrow">CITY {g.round} / 3</span>
              <strong>{city.name}</strong>
              <span className="country">
                {city.flag} {city.country}
              </span>
            </div>
            <button
              className="icon-button pause-button"
              aria-label="Pause game"
              onClick={() => openSheet("pause")}
            >
              <Icon name="pause" />
            </button>
            <div className="score-strip">
              <span>
                <b>{me.score}</b>{" "}
                {Math.abs(me.score) === 1 ? "POINT" : "POINTS"}
              </span>
              <span>
                <b>{g.players.filter((p) => p.alive).length}</b> IN PLAY
              </span>
            </div>
          </header>
          <div className="game-message" role="status">
            {!me.alive && g.winner === null ? (
              <>
                <strong>YOU’RE OUT!</strong>
                <span>
                  {g.cause || "A rival got you."} Finishing the round…
                </span>
              </>
            ) : feedback ? (
              <strong>{feedback}</strong>
            ) : g.time < 3.5 ? (
              <>
                <strong>LAST PLAYER WINS!</strong>
                <span>Kick a rival. Dodge the cars.</span>
              </>
            ) : null}
          </div>
          {screen === "play" && (
            <footer className={`controls ${!me.alive ? "spectating" : ""}`}>
              <div className="movement">
                <div
                  className="joystick"
                  role="group"
                  aria-label="Steer. Up runs, sideways turns, down backs up."
                  onPointerDown={(e) => {
                    if (!me.alive || stickPointer.current !== null) return;
                    stickPointer.current = e.pointerId;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    move(e);
                  }}
                  onPointerMove={move}
                  onPointerUp={releaseStick}
                  onPointerCancel={releaseStick}
                >
                  <span className="pad-arrow north">▲</span>
                  <span className="pad-arrow east">▶</span>
                  <span className="pad-arrow south">▼</span>
                  <span className="pad-arrow west">◀</span>
                  <span
                    className="stick"
                    style={{
                      transform: `translate(${stick.x * 30}px,${stick.z * 30}px)`,
                    }}
                  />
                </div>
                <span className="control-label">STEER + RUN</span>
              </div>
              <button
                className="power-button"
                disabled={!me.alive}
                onClick={() => openSheet("powers")}
                aria-label={`Powers. ${me.energy} energy`}
              >
                <span>ϟ</span>
                <b>{me.energy}</b>
              </button>
              <div className="kick-wrap">
                <button
                  className={`kick-button ${held ? "is-held" : ""}`}
                  aria-label={
                    me.ball === null
                      ? "Hold to chase the nearest free ball"
                      : "Kick ball"
                  }
                  disabled={!me.alive}
                  onPointerDown={kick}
                  onPointerUp={releaseKick}
                  onPointerCancel={releaseKick}
                  onClick={(e) => {
                    if (e.detail === 0 && running.current)
                      input.current.kick = true;
                  }}
                >
                  <span>{me.ball === null ? "➜" : "⚽"}</span>
                  <b>{me.ball === null ? "CHASE" : "KICK"}</b>
                </button>
                <span className="control-label">
                  {me.ball === null ? "HOLD TO CHASE" : "TAP TO SHOOT"}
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
                    : `${city.name} · ROUND COMPLETE`}
                </span>
                <div className="trophy" aria-hidden="true">
                  {g.round === 3 ? "🏆" : "⚽"}
                </div>
                <h2>
                  {g.round === 3
                    ? champions.some((p) => p.id === 0)
                      ? "YOU WON!"
                      : "GREAT CUP!"
                    : g.winner === 0
                      ? "YOU SURVIVED!"
                      : `${g.players[g.winner ?? 0].name.toUpperCase()} WINS!`}
                </h2>
                <p>
                  {g.round === 3
                    ? `${champions.map((p) => p.name).join(" & ")} ${champions.length > 1 ? "share the trophy" : champions[0].id === 0 ? "take the trophy" : "takes the trophy"}.`
                    : "Everyone returns in the next city."}{" "}
                  <strong>
                    You: {me.score}{" "}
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
              ? "HOW TO PLAY"
              : sheet === "pause"
                ? "HALF-TIME!"
                : sheet === "targets"
                  ? "PICK YOUR RIVALS"
                  : "POWER UP!"
          }
          onClose={() => setSheet(null)}
        >
          {sheet === "help" ? (
            <>
              <div className="instructions">
                <p>
                  <span>✥</span>
                  <span>
                    <b>Run + turn</b>Pad: up runs, sides turn, down backs up.
                  </span>
                </p>
                <p>
                  <span>⚽</span>
                  <span>
                    <b>Kick</b>Tap KICK. Aim toward a rival.
                  </span>
                </p>
                <p>
                  <span>➜</span>
                  <span>
                    <b>Chase</b>Hold CHASE. It steers to a free ball.
                  </span>
                </p>
                <p>
                  <span>🚙</span>
                  <span>
                    <b>Dodge</b>Cars and flying balls knock you out.
                  </span>
                </p>
                <p>
                  <span>ϟ</span>
                  <span>
                    <b>Power up</b>Hits earn points + energy. Tap ϟ.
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
                GOT IT
                <Icon name="play" />
              </button>
              <p className="build-label">Build {buildId()}</p>
            </>
          ) : sheet === "pause" ? (
            <>
              <p className="pause-copy">
                Catch your breath.
                <br />
                The city can wait.
              </p>
              <button className="btn-primary" onClick={() => setSheet(null)}>
                KEEP PLAYING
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
                BACK TO TITLE
              </button>
              <p className="build-label">
                Best {saved.best} · Build {buildId()}
              </p>
            </>
          ) : sheet === "powers" ? (
            <>
              <p className="small-copy">
                Game paused. You have <strong>{me.energy} energy</strong>.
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
                      me.armed === p.id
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
                          ? "Already active"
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
              <p className="small-copy">
                Tap up to two jerseys. Game stays paused.
              </p>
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
