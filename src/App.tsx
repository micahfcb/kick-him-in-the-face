import "./cover.css";
import { installButtonInput, keyboardInput } from "./buttonInput.ts";
import { inverseTurn, presentationTurn } from "./orientation.ts";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent, ReactNode } from "react";
import { buildId } from "./shell.js";
import { createStore } from "./store.js";
import {
  createGame,
  placementBonus,
  step,
  usePower,
  powers,
  powerBlock,
  inGoal,
  goalAt,
  LASER_RADIUS,
} from "./game.ts";
import type { Difficulty } from "./game.ts";
import { createSteering } from "./steering.ts";
import type { SteerMode } from "./steering.ts";
import { createScene } from "./scene.ts";
import { cities, teams } from "./cities.ts";
import { MiniMap } from "./MiniMap.tsx";
import { SteeringWheel } from "./SteeringWheel.tsx";
import { PowerIcon } from "./PowerIcon.tsx";
import { CompactJersey } from "./Jersey.tsx";
import { SportsIcon } from "./SportsIcon.tsx";
import { TeamPicker } from "./TeamPicker.tsx";
import {
  mountAudio,
  restartMatchMusic,
  setMusicState,
  setMuted,
  sound,
  unlockAudio,
} from "./audio.ts";

type ControlMode = SteerMode | "wheel";
type Game = ReturnType<typeof createGame>;
type Power = Parameters<typeof usePower>[1];
type Screen = "cover" | "team" | "play" | "result";
type Sheet = null | "help" | "pause" | "powers" | "targets";
const store = createStore(
  { muted: false, best: 0, team: 0, difficulty: "easy" as Difficulty },
  {
    validate: (value: {
      muted?: unknown;
      best?: unknown;
      team?: unknown;
      difficulty?: unknown;
    }) => ({
      difficulty:
        value.difficulty === "medium" || value.difficulty === "hard"
          ? value.difficulty
          : ("easy" as Difficulty),
      muted: value.muted === true,
      team:
        typeof value.team === "number" && teams[value.team] ? value.team : 0,
      best:
        typeof value.best === "number" && Number.isFinite(value.best)
          ? Math.max(0, value.best)
          : 0,
    }),
  },
);
const descriptions: Record<string, string> = {
  grow: "Grow big · block one hit · 8s",
  shrink: "Small and speedy · 8s",
  laser: "Hands zap the nearest rival",
  mini: "Hands shoot five mini balls",
  speed: "Run faster · 7s",
  shield: "Block one ball or car hit",
  triple: "Next kick: three balls",
  thunder: "Next kick: giant piercing ball",
  boomerang: "Next kick flies back to you",
  lightning: "Zap up to two rivals",
  recall: "Get a ball now",
  magnet: "Pull in nearby gifts · 10s",
  ice: "Freeze all cars · 7s",
  pulse: "Stun nearby rivals · 4s",
  ghost: "Pass through cars · 10s",
  clear: "Clear traps and incoming traps",
  armor: "Invincible · 8s",
  warp: "Jump into an unused safe goal",
  refill: "Two gifts appear farther away. Run to collect!",
  slow: "Slow rivals and hazards · 7s",
};
const powerMenu = [...powers].sort(
  (a, b) =>
    a.cost - b.cost ||
    Number(b.id === "speed" || b.id === "shield") -
      Number(a.id === "speed" || a.id === "shield"),
);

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
      {name === "bolt" ? (
        <path
          d="m13 2-9 12h7l-1 8L21 9h-8z"
          fill="currentColor"
          stroke="none"
        />
      ) : name === "switch" ? (
        <path d="M21 4v6h-6M20.5 10a8.5 8.5 0 1 0-1.5 7" />
      ) : name === "fast" ? (
        <path
          d="m4 5 8 7-8 7zm9 0 8 7-8 7z"
          fill="currentColor"
          stroke="none"
        />
      ) : name === "play" ? (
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
function placeLabel(place: number) {
  if (place === 1) return "1st";
  if (place === 2) return "2nd";
  if (place === 3) return "3rd";
  return place + "th";
}

function BallIcon() {
  return <SportsIcon name="ball" />;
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
    (keyboardInput()
      ? el.querySelector<HTMLElement>(".sheet-heading button")
      : el
    )?.focus({ preventScroll: true });
    el.scrollTop = 0;
  }, [title]);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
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
  useEffect(installButtonInput, []);
  const [saved, setSaved] = useState(() => store.load());
  const [steerMode, setSteerMode] = useState<ControlMode>("touch");
  const [steerMessage, setSteerMessage] = useState("");
  const steering = useRef<ReturnType<typeof createSteering> | null>(null);
  const steerModeRef = useRef<ControlMode>("touch");
  steerModeRef.current = steerMode;
  useEffect(() => {
    setSteerMode("touch");
    setSteerMessage("");
    steering.current = createSteering((mode, message) => {
      setSteerMode(mode);
      setSteerMessage(message);
    });
    return () => steering.current?.dispose();
  }, []);
  const [fastWatch, setFastWatch] = useState(false);
  const fastWatchRef = useRef(false);
  fastWatchRef.current = fastWatch;
  useEffect(() => mountAudio(), []);
  const [screen, setScreen] = useState<Screen>("cover");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [error, setError] = useState("");
  const [targets, setTargets] = useState<number[]>([]);
  const [tick, update] = useState(0);
  // Thumb motion follows pointer events directly, without rerendering the HUD.
  const stickThumb = useRef<HTMLSpanElement>(null);
  const stickPosition = useRef({ x: 0, z: 0 });
  const updateStick = (position: { x: number; z: number }) => {
    stickPosition.current = position;
    if (stickThumb.current)
      stickThumb.current.style.transform = `translate(calc(-50% + ${position.x * 28}px), calc(-50% + ${position.z * 28}px))`;
  };
  const [held, setHeld] = useState(false);
  const [keyboardHints, setKeyboardHints] = useState(
    () => window.matchMedia("(any-pointer: fine)").matches,
  );
  const [wheelKey, setWheelKey] = useState(0);
  const wheelActive = useRef(false);
  const [powerPreview, setPowerPreview] = useState("");
  const [feedback, setFeedback] = useState("");
  const [initialGame] = useState(() => createGame());
  const game = useRef<Game>(initialGame);
  const dirty = useRef(true);
  dirty.current = true;
  const input = useRef({ x: 0, z: 0, kick: false, chase: false, auto: false });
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
  useEffect(() => {
    setMusicState(screen !== "play" || error ? "stopped" : sheet ? "paused" : "playing");
  }, [screen, sheet, error]);
  const resetInput = () => {
    input.current = { x: 0, z: 0, kick: false, chase: false, auto: false };
    keys.current.clear();
    pointerMove.current = { x: 0, z: 0 };
    stickPointer.current = null;
    wheelActive.current = false;
    setWheelKey((n) => n + 1);
    kickPointer.current = null;
    updateStick({ x: 0, z: 0 });
    setHeld(false);
  };
  const openSheet = (value: Sheet) => {
    if (value === "powers") setPowerPreview("");
    resetInput();
    running.current = false;
    setSheet(value);
  };
  useEffect(() => {
    if (screen !== "play" && screen !== "result") return;
    let frame = 0,
      last = 0,
      finishTime = 0,
      lastHud = 0,
      messageUntil = 0,
      outTime = 0;
    try {
      engine.current = createScene(canvas.current!);
    } catch (error) {
      console.error(
        "Kick Him in the Face! stadium initialization failed",
        error,
      );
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
          const manual =
            x !== 0 ||
            z !== 0 ||
            stickPointer.current !== null ||
            wheelActive.current;
          input.current.chase =
            !inGoal(game.current, game.current.players[0]) &&
            (key.has(" ") || kickPointer.current !== null);
          const tilt =
            steerModeRef.current === "tilt" && !manual && !input.current.chase;
          input.current.auto = tilt;
          input.current.x = tilt
            ? (steering.current?.read() ?? 0)
            : x || z
              ? x / length
              : pointerMove.current.x;
          input.current.z = tilt
            ? -1
            : x || z
              ? z / length
              : pointerMove.current.z;
          const live = game.current;
          if (!live.players[0].alive) {
            outTime += dt;
            if (
              live.winner === null &&
              outTime > 1.45 &&
              (!live.players[live.watch]?.alive || live.watch === 0)
            ) {
              live.watch =
                live.players.find((p) => p.alive && p.id !== 0)?.id ?? 0;
            }
          } else outTime = 0;
          const speed = !live.players[0].alive && fastWatchRef.current ? 4 : 1;
          // Simulate through the actual presentation time. step() splits the
          // interval into collision checks no longer than 1/90 s. Quantizing
          // here to 60 Hz made every other frame repeat on 120 Hz displays.
          let remaining = dt * speed;
          while (remaining > 0 && live.winner === null) {
            const duration = Math.min(0.25, remaining);
            step(live, input.current, duration);
            input.current.kick = false;
            remaining -= duration;
          }
          for (const event of game.current.events) {
            if (
              event.player === 0 ||
              event.kind === "win" ||
              (event.kind === "out" &&
                (event.source === 0 || !game.current.players[0].alive))
            ) {
              if (event.kind !== "win")
                sound(
                  event.kind === "out" && event.source === 0
                    ? "hit"
                    : (event.power ?? event.kind),
                  event.kind === "out" && event.player === 0
                    ? live.players[0].outBy
                    : undefined,
                );
              if (event.text) {
                setFeedback(event.text);
                messageUntil = now + (event.kind === "out" ? 3600 : 2200);
              }
            }
          }
          if (now > messageUntil) setFeedback("");
          // Let the last knockout finish on the field before showing the standings.
          finishTime = game.current.winner === null ? 0 : finishTime + dt;
          if (finishTime >= 1.55) {
            running.current = false;
            setScreen("result");
            update((n) => n + 1);
            sound("win");
          }
        }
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
  }, [screen === "play" || screen === "result"]);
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
      if (
        event.key === "Enter" &&
        event.repeat &&
        (screen === "cover" || screen === "team")
      ) {
        event.preventDefault();
        return;
      }
      if (
        event.key === "Enter" &&
        !event.repeat &&
        event.target === document.body &&
        (screen === "cover" || screen === "team")
      ) {
        event.preventDefault();
        document
          .querySelector<HTMLButtonElement>(
            screen === "cover" ? "#start" : "#kickoff",
          )
          ?.click();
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
      if (
        event.target instanceof HTMLElement &&
        (event.target.closest(
          "input, select, textarea, [contenteditable=true]",
        ) ||
          (event.key === " " && event.target.closest("button")))
      )
        return;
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
        if (
          running.current &&
          !(
            event.target instanceof HTMLElement &&
            event.target.closest("button, input, select, textarea")
          )
        )
          event.preventDefault();
        input.current.chase = kickPointer.current !== null;
        setHeld(kickPointer.current !== null);
      }
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("blur", blur);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("pointerdown", pointer);
    window.addEventListener("gameorientationchange", resetInput);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("blur", blur);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointerdown", pointer);
      window.removeEventListener("gameorientationchange", resetInput);
    };
  }, [screen, sheet, error]);
  useEffect(() => {
    if (sheet) return;
    if (!keyboardInput()) {
      document.body.tabIndex = -1;
      document.body.focus({ preventScroll: true });
      return;
    }
    if (screen === "play") canvas.current?.focus({ preventScroll: true });
    else
      document
        .querySelector<HTMLElement>(
          screen === "cover"
            ? "#start"
            : screen === "team"
              ? "#kickoff"
              : ".result-panel .btn-primary",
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
    restartMatchMusic();
    resetInput();
    game.current = createGame(
      next ? g.round + 1 : 1,
      next ? g : undefined,
      saved.team,
      saved.difficulty,
    );
    setFastWatch(false);
    setFeedback("");
    setSheet(null);
    setScreen("play");
    update((n) => n + 1);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (stickPointer.current !== event.pointerId) return;
    const r = event.currentTarget.getBoundingClientRect(),
      point = inverseTurn(
        (event.clientX - r.left - r.width / 2) / (r.width * 0.32),
        (event.clientY - r.top - r.height / 2) / (r.height * 0.32),
        presentationTurn(),
      ),
      x = point.x,
      z = point.y,
      len = Math.max(1, Math.hypot(x, z));
    pointerMove.current = { x: x / len, z: z / len };
    updateStick({ x: x / len, z: z / len });
  };
  const releaseStick = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== stickPointer.current) return;
    stickPointer.current = null;
    pointerMove.current = { x: 0, z: 0 };
    updateStick({ x: 0, z: 0 });
  };
  const kick = (event: PointerEvent<HTMLButtonElement>) => {
    if (
      event.button !== 0 ||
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
      setFeedback(`${powers.find((p) => p.id === power)?.name} activated!`);
      setSheet(null);
      update((n) => n + 1);
    }
  };
  const steerControls = (
    <div className="steer-settings">
      <div className="steer-options" role="group" aria-label="Steering">
        <button
          id="steer-touch"
          aria-pressed={steerMode === "touch"}
          onClick={() => {
            resetInput();
            steering.current?.disable();
          }}
        >
          Touch
        </button>
        <button
          id="steer-tilt"
          aria-pressed={steerMode === "tilt"}
          disabled={steerMode === "waiting"}
          onClick={() => {
            resetInput();
            void steering.current?.enable();
          }}
        >
          Tilt
        </button>
        <button
          id="steer-wheel"
          aria-pressed={steerMode === "wheel"}
          onClick={() => {
            resetInput();
            steering.current?.disable();
            setSteerMode("wheel");
            setSteerMessage("");
          }}
        >
          Wheel
        </button>
        {steerMode === "tilt" && (
          <button id="steer-center" onClick={() => steering.current?.center()}>
            Center
          </button>
        )}
      </div>
      {(steerMessage || steerMode === "tilt" || steerMode === "wheel") && (
        <p
          className={`steer-hint ${!steerMessage ? "tilt-ready-hint" : ""}`}
          role="status"
        >
          {steerMessage ||
            (steerMode === "wheel"
              ? "Hold to go. Turn to steer. Upside down: reverse."
              : "Tilt to turn. Runs for you.")}
        </p>
      )}
    </div>
  );
  const safeGoal = goalAt(g, me);
  const safe = !!safeGoal;
  const city = cities[g.route[g.round - 1]];
  const activePowers = [
    ...(me.grow > 0 ? [`Giant ${Math.ceil(me.grow)}s`] : []),
    ...(me.shrink > 0 ? [`Tiny ${Math.ceil(me.shrink)}s`] : []),
    ...(me.armor > 0 ? [`Field ${Math.ceil(me.armor)}s`] : []),
    ...(g.slow > 0 ? [`Slow ${Math.ceil(g.slow)}s`] : []),
    ...(me.magnet > 0 ? [`Magnet ${Math.ceil(me.magnet)}s`] : []),
    ...(me.ghost > 0 ? [`Ghost ${Math.ceil(me.ghost)}s`] : []),
    ...(g.ice > 0 ? [`Freeze ${Math.ceil(g.ice)}s`] : []),
    ...(me.speed > 0 ? [`Speed ${Math.ceil(me.speed)}s`] : []),
    ...(me.shield ? ["Shield"] : []),
    ...(me.armed
      ? [
          me.armed === "triple"
            ? "Next kick ×3"
            : me.armed === "boomerang"
              ? "Next kick comes back"
              : "Next kick: giant",
        ]
      : []),
  ];
  const powerReady = powers.some((p) => !powerBlock(g, p.id));
  const nearbyCars = g.cars.filter(
    (c) => Math.hypot(c.x - me.x, c.z - me.z) < 24,
  );
  const carWait = Math.min(
    ...nearbyCars.filter((c) => c.warning > 0).map((c) => c.warning),
  );
  const laserDanger = g.shots.some(
    (s) =>
      s.kind === "laser" &&
      Math.hypot(s.tx - me.x, s.tz - me.z) < LASER_RADIUS + 5,
  );
  const nextCity = g.round < 3 ? cities[g.route[g.round]] : null;
  const standings = [...g.players].sort(
    (a, b) => b.score - a.score || a.id - b.id,
  );
  const cupPlace = 1 + standings.filter((p) => p.score > me.score).length;
  const tiedPlace = standings.some((p) => p.id !== 0 && p.score === me.score);
  const aliveCount = g.players.filter((p) => p.alive).length;
  const roundGain = me.score - me.roundStartScore;
  const finishBonus = placementBonus(me.place ?? 0);
  const champions = standings.filter((p) => p.score === standings[0].score);
  void tick;
  return (
    <>
      {screen === "cover" ? (
        <main className="cover screen">
          <img
            className="cover-art"
            src={`${import.meta.env.BASE_URL}cover.webp?v=match3`}
            width="1536"
            height="864"
            alt="Houston number 7 lines up a kick on the pitch, with rivals and a blue sports car ahead."
          />
          <div className="cover-shade" />
          <h1 className="wordmark" aria-label="Kick Him in the Face!">
            <span>KICK HIM</span>
            <span className="wordmark-link">IN THE</span>
            <span>FACE!</span>
          </h1>
          <div className="cover-bottom">
            <button
              id="start"
              className="btn-primary play-button"
              onClick={() => setScreen("team")}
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
      ) : screen === "team" ? (
        <TeamPicker
          team={saved.team}
          difficulty={saved.difficulty}
          onDifficulty={(difficulty) => setSaved({ ...saved, difficulty })}
          onTeam={(team) => setSaved({ ...saved, team })}
          onBack={() => setScreen("cover")}
          onPlay={() => start()}
          steering={steerControls}
        />
      ) : (
        <main
          style={{ "--team-color": me.color } as React.CSSProperties}
          className="game-screen screen"
          aria-label="Kick Him in the Face! arena"
        >
          <h1 className="sr-only">Kick Him in the Face!</h1>
          <canvas
            ref={canvas}
            tabIndex={-1}
            aria-label="Football survival arena. Drag up to run, sideways to turn, down to back up. Kick with the ball button."
          />
          <MiniMap game={g} />
          <header className="hud">
            <div className="city">
              <span className="eyebrow">City {g.round} / 3 · {city.country}</span>
              <strong>
                {city.flag} {city.name}
              </strong>
            </div>
            <button
              className="icon-button pause-button"
              aria-label="Pause game"
              onClick={() => openSheet("pause")}
            >
              <Icon name="pause" />
              <span className="pause-label">{keyboardHints ? "Esc" : "Pause"}</span>
            </button>
            <div className="score-strip">
              <span>
                <b>{me.score}</b> cup points
              </span>
              <span>
                <b>{aliveCount}</b> left
              </span>
            </div>
            <div
              className="game-message"
              role="status"
              hidden={screen === "result"}
            >
              {!me.alive ? (
                <>
                  <strong>
                    {me.place ? `FINISHED #${me.place}` : "YOU’RE OUT!"}
                    {me.place && me.place <= 3
                      ? ` · +${placementBonus(me.place)} BONUS`
                      : ""}
                  </strong>
                  <span>{g.cause || "A rival got you."}</span>
                  {g.watch !== 0 && feedback && feedback !== g.cause && (
                    <span className="watch-event">{feedback}</span>
                  )}
                </>
              ) : safe ? (
                <>
                  <strong className="safe-message">
                    SAFE · {Math.ceil(safeGoal?.remaining || 11)}s
                  </strong>
                  <span>Leave the goal to kick</span>
                </>
              ) : feedback ? (
                <strong>{feedback}</strong>
              ) : aliveCount <= 3 ? (
                <strong>FINAL {aliveCount} · Keep going!</strong>
              ) : null}
            </div>
          </header>
          {screen === "play" &&
            !me.alive &&
            g.watch !== 0 &&
            g.winner === null && (
              <section
                className="watch-panel"
                aria-label="Watch remaining players"
              >
                <div>
                  <b>Watching {g.players[g.watch].name}</b>
                  <span>
                    {`${teams[g.players[g.watch].team].flag} ${teams[g.players[g.watch].team].country}`}{" "}
                    · {fastWatch ? "4× speed" : "Normal speed"}
                  </span>
                </div>
                <button
                  id="watch-next"
                  onClick={() => {
                    const live = g.players.filter((p) => p.alive && p.id !== 0);
                    g.watch =
                      live[
                        (live.findIndex((p) => p.id === g.watch) + 1) %
                          live.length
                      ]?.id ?? 0;
                    update((n) => n + 1);
                  }}
                >
                  Switch player <Icon name="switch" />
                </button>
                <button
                  id="watch-speed"
                  aria-pressed={fastWatch}
                  onClick={() => setFastWatch(!fastWatch)}
                >
                  {fastWatch ? "Normal speed" : "Fast forward"}
                  <Icon name={fastWatch ? "play" : "fast"} />
                </button>
              </section>
            )}
          {screen === "play" && me.alive && !safe && g.winner === null && (
            <aside className="field-status" role="status">
              {laserDanger
                ? "⚠ Laser incoming — move!"
                : g.ice > 0
                  ? ""
                  : nearbyCars.some((c) => c.warning <= 0)
                    ? "⚠ Dodge the car"
                    : Number.isFinite(carWait)
                      ? `Cars start in ${Math.ceil(carWait)}s`
                      : ""}
            </aside>
          )}
          {screen === "play" && me.alive && g.winner === null && (
            <footer className={`controls ${!me.alive ? "spectating" : ""}`}>
              <div className="movement">
                {steerMode === "wheel" ? (
                  <SteeringWheel
                    key={wheelKey}
                    onChange={(x, z, held) => {
                      if (!running.current || !game.current.players[0].alive)
                        return;
                      wheelActive.current = held;
                      pointerMove.current = { x, z };
                    }}
                  />
                ) : (
                  <div
                    className="joystick"
                    role="group"
                    aria-label="Steer. Up runs, sideways turns, down backs up."
                    onPointerDown={(e) => {
                      if (
                        e.button !== 0 ||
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
                      ref={(node) => {
                        stickThumb.current = node;
                        if (node) updateStick(stickPosition.current);
                      }}
                    />
                  </div>
                )}
                <span className="control-label">
                  {steerMode === "wheel"
                    ? "Flip to reverse"
                    : keyboardHints
                      ? "WASD / arrows"
                      : steerMode === "tilt"
                        ? "Tilt or drag"
                        : "Move"}
                </span>
              </div>
              <div className="power-wrap">
                {activePowers.length > 0 && (
                  <span
                    className="active-power control-power"
                    role="status"
                    aria-label={`Active powers: ${activePowers.join(", ")}`}
                  >
                    {activePowers.slice(0, 2).map((power, index) => (
                      <span
                        className={index === 1 ? "power-second" : undefined}
                        key={power.split(" ")[0]}
                        aria-hidden="true"
                      >
                        {power}
                      </span>
                    ))}
                    {activePowers.length > 1 && (
                      <span className="power-more-compact" aria-hidden="true">
                        +{activePowers.length - 1}
                      </span>
                    )}
                    {activePowers.length > 2 && (
                      <span className="power-more-wide" aria-hidden="true">
                        +{activePowers.length - 2}
                      </span>
                    )}
                  </span>
                )}
                <button
                  id="powers-open"
                  className={`power-button ${powerReady ? "is-ready" : "is-empty"}`}
                  disabled={!me.alive}
                  onClick={() => openSheet("powers")}
                  aria-label={`Powers. ${me.energy} energy. ${powerReady ? "Power ready" : "Collect gifts or hit rivals to charge"}`}
                >
                  <span aria-hidden="true">
                    <Icon name="bolt" />
                  </span>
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
                    safe
                      ? "Leave the goal to kick"
                      : me.ball === null
                        ? "Hold to chase the nearest free ball"
                        : "Kick ball"
                  }
                  disabled={!me.alive || safe}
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
                  <b>{safe ? "Safe" : me.ball === null ? "Chase" : "Kick"}</b>
                </button>
                <span
                  className={`control-label ${!keyboardHints && me.ball !== null && g.time > 5 ? "hint-learned" : ""}`}
                >
                  {safe
                    ? ""
                    : keyboardHints
                      ? me.ball === null
                        ? "Hold Space"
                        : "Space"
                      : me.ball === null
                        ? held
                          ? "Chasing…"
                          : "Hold"
                        : "Tap to shoot"}
                </span>
              </div>
            </footer>
          )}
          {screen === "result" && (
            <section className="result-overlay" aria-live="polite">
              <div className="result-panel">
                <div className="result-summary">
                  <h2>
                    {g.round === 3 && <SportsIcon name="trophy" />}
                    {g.round === 3
                      ? cupPlace === 1
                        ? champions.length === 1
                          ? "You won the cup!"
                          : "Shared cup!"
                        : placeLabel(cupPlace) + " in the cup"
                      : g.winner === 0
                        ? "Round won!"
                        : placeLabel(me.place ?? g.players.length) + " place"}
                  </h2>
                  {!me.alive && g.cause && (
                    <p className="result-cause">{g.cause}</p>
                  )}
                  <p
                    className="cup-total"
                    aria-label={`${me.score} cup points. ${tiedPlace ? "Tied " : ""}Rank ${cupPlace} of ${g.players.length}. Gained ${roundGain} this round: ${roundGain - finishBonus} from hits, ${finishBonus} finish bonus.`}
                  >
                    <b>
                      {me.score}
                      <small>cup {me.score === 1 ? "point" : "points"}</small>
                    </b>
                    <span className="gain-pill" aria-hidden="true">
                      +{roundGain}
                    </span>
                  </p>
                  {g.round === 3 && cupPlace !== 1 && (
                    <p className="cup-winners">
                      {champions.length === 1
                        ? champions[0].name + " wins the cup"
                        : champions.length + " teams share the cup"}
                    </p>
                  )}
                </div>
                <ol
                  className="standings"
                  aria-label="Cup standings. Scroll for all teams."
                  tabIndex={0}
                >
                  {standings.map((p) => (
                    <li
                      key={p.id}
                      className={p.id === 0 ? "you-row" : ""}
                      aria-label={`${p.id === 0 ? "You, " : ""}${p.name}, ${teams[p.team].country}, ${p.score} points`}
                    >
                      <span>
                        {standings.filter((other) => other.score > p.score)
                          .length + 1}
                      </span>
                      <b>
                        {teams[p.team].flag} {p.name}
                      </b>
                      <strong>{p.score}</strong>
                    </li>
                  ))}
                </ol>
                <button
                  className="btn-primary"
                  aria-label={
                    nextCity
                      ? "Next round in " +
                        nextCity.name +
                        ", " +
                        nextCity.country
                      : "Play again"
                  }
                  onClick={() =>
                    g.round < 3 ? start(true) : setScreen("team")
                  }
                >
                  <span>
                    {g.round < 3
                      ? `${nextCity!.flag} ${nextCity!.name}`
                      : "Play again"}
                  </span>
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
                  ? "Zap up to 2 rivals"
                  : "Powers"
          }
          onClose={() => setSheet(null)}
        >
          {sheet === "help" ? (
            <>
              <div className="instructions">
                <p>
                  <SportsIcon name="move" />
                  <span>
                    <b>Move</b>Drag to run and turn. Try Tilt or Wheel in Pause.
                  </span>
                </p>
                <p>
                  <SportsIcon name="ball" />
                  <span>
                    <b>Kick</b>Face a rival. Tap Kick. Hold Chase to get a ball.
                  </span>
                </p>
                <p>
                  <SportsIcon name="gift" />
                  <span>
                    <b>Powers</b>Gifts give 2 energy. Hits give 1 point and 1
                    energy. Spend before the next round.
                  </span>
                </p>
                <p>
                  <SportsIcon name="goal" />
                  <span>
                    <b>Safe goals</b>Rest for 11 seconds. Leave to kick. Goals
                    move!
                  </span>
                </p>
                <p>
                  <SportsIcon name="warning" />
                  <span>
                    <b>Watch out</b>Dodge cars, traps, and red plane rings.
                  </span>
                </p>
                <p>
                  <SportsIcon name="trophy" />
                  <span>
                    <b>Win the cup</b>Top three earn 3, 2 or 1 extra points.
                    Most points after 3 rounds wins.
                  </span>
                </p>
              </div>
              {keyboardHints && (
                <p className="small-copy">
                  Arrows / WASD: move · Space: kick / chase · E: powers · Esc:
                  pause · M: map
                </p>
              )}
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
              {steerControls}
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
                Difficulty{" "}
                {g.difficulty[0].toUpperCase() + g.difficulty.slice(1)} · Best{" "}
                {saved.best} · Build {buildId()}
              </p>
            </>
          ) : sheet === "powers" ? (
            <>
              <p className="power-summary" role="status">
                <strong>
                  <Icon name="bolt" />
                  {me.energy}
                </strong>
                <span>
                  {powerPreview ||
                    (me.energy ? "Use it this round" : "Gifts +2 · hits +1")}
                </span>
              </p>
              <div className="power-list compact-powers">
                {powerMenu.map((p) => {
                  const block = powerBlock(g, p.id);
                  const label: Record<string, string> = {
                    grow: "Giant",
                    shrink: "Tiny",
                    laser: "Hand laser",
                    mini: "Mini balls",
                    recall: "Recall",
                    magnet: "Magnet",
                    ice: "Freeze",
                    pulse: "Stun",
                    ghost: "Ghost",
                    speed: "Speed",
                    shield: "Shield",
                    triple: "Triple",
                    thunder: "Thunder",
                    lightning: "Lightning",
                    boomerang: "Boomerang",
                    clear: "Sweep",
                    armor: "Force field",
                    warp: "Warp",
                    refill: "Gift rush",
                    slow: "Slow-mo",
                  };
                  return (
                    <button
                      key={p.id}
                      className={!block ? "power-ready" : "power-blocked"}
                      aria-disabled={!!block}
                      aria-label={`${p.name}. ${p.cost} energy. ${descriptions[p.id]}. ${block || "Ready"}`}
                      title={`${p.name}: ${descriptions[p.id]}${block ? `. ${block}` : ""}`}
                      onFocus={() =>
                        setPowerPreview(
                          `${p.name}: ${block || descriptions[p.id]}`,
                        )
                      }
                      onPointerEnter={(event) => {
                        if (event.pointerType === "mouse")
                          setPowerPreview(
                            `${p.name}: ${block || descriptions[p.id]}`,
                          );
                      }}
                      onClick={() => {
                        if (block) setPowerPreview(`${p.name}: ${block}`);
                        else activate(p.id);
                      }}
                    >
                      <PowerIcon name={p.id} />
                      <b>{label[p.id] || p.name}</b>
                      <strong>
                        {p.cost}
                        <Icon name="bolt" />
                      </strong>
                      {!block && (
                        <small
                          className="power-availability"
                          aria-hidden="true"
                        >
                          ✓
                        </small>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div
                className="target-grid"
                tabIndex={0}
                aria-label="Rivals. Scroll to see all targets."
              >
                {g.players
                  .filter((p) => p.id !== 0 && p.alive && !inGoal(g, p))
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
                      <CompactJersey team={p.team} player={p.id} />
                      <span>{p.name}</span>
                      {targets.includes(p.id) && <b>✓</b>}
                    </button>
                  ))}
              </div>
              <button
                className="btn-primary zap-action"
                disabled={!targets.length}
                onClick={() => {
                  if (usePower(g, "lightning", targets)) {
                    setSheet(null);
                    update((n) => n + 1);
                  }
                }}
              >
                <Icon name="bolt" />
                {targets.length
                  ? `Zap ${targets.length === 1 ? "rival" : "both rivals"}`
                  : "Pick a rival"}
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
