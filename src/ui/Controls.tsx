import { memo, useCallback, useRef, useSyncExternalStore } from "react";
import type { PointerEvent } from "react";
import { unlockAudio } from "../audio.ts";
import { goalAt, powerBlock, powers } from "../game.ts";
import type { Power } from "../game.ts";
import { coachCue } from "../loop/coach.ts";
import { goalProgress } from "../loop/goal.ts";
import type { Match } from "../loop/match.ts";
import { inverseTurn, presentationTurn } from "../orientation.ts";
import { PowerIcon } from "../PowerIcon.tsx";
import { SportsIcon } from "../SportsIcon.tsx";
import { SteeringWheel } from "../SteeringWheel.tsx";
import { activePowers } from "./activePowers.ts";
import { Coach } from "./Coach.tsx";
import { Icon } from "./Icon.tsx";
import { powerText } from "./powerText.ts";
import { Pop } from "./Pop.tsx";
import { useHud } from "./useHud.ts";
import type { ControlMode } from "./useSteering.ts";

/** The thumb controls. Each piece renders only when its own values change. */
export function Controls({
  match,
  steerMode,
  keyboardHints,
  onPowers,
}: {
  match: Match;
  steerMode: ControlMode;
  keyboardHints: boolean;
  onPowers: () => void;
}) {
  const g = useHud(match);
  const me = g.players[0];
  const held = useSyncExternalStore(match.input.subscribe, match.input.held);
  const hint = coachCue(match.coach.hint, held);
  const showRetapLine = match.coach.hint === "retap" && !held;
  if (!me.alive || g.winner !== null) return null;
  return (
    <footer className="controls">
      <Movement
        match={match}
        steerMode={steerMode}
        keyboardHints={keyboardHints}
      />
      <div className="power-wrap">
        <ActivePowers list={activePowers(g).join("|")} />
        <PowerButton
          energy={me.energy}
          goal={match.goal}
          ready={powers.some((p) => !powerBlock(g, p.id))}
          keyboardHints={keyboardHints}
          onOpen={onPowers}
        />
      </div>
      <KickButton
        match={match}
        safe={goalAt(g, me) !== undefined}
        hasBall={me.ball !== null}
        learned={g.time > 5 && !showRetapLine}
        keyboardHints={keyboardHints}
      />
      {hint && <Coach hint={hint} wheel={match.wheel} />}
    </footer>
  );
}

const Movement = memo(function Movement({
  match,
  steerMode,
  keyboardHints,
}: {
  match: Match;
  steerMode: ControlMode;
  keyboardHints: boolean;
}) {
  const { input } = match;
  const resets = useSyncExternalStore(input.subscribe, input.resets);
  const pad = useRef<HTMLDivElement>(null);
  const release = (event: PointerEvent) => input.releasePointer(event.pointerId);
  // A small thumb often lands beside the pad. The pad's column also covers the
  // empty corner around it (.pad-area in match.css) and takes those touches.
  const padEvents = {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (event.button !== 0 || !match.running || !pad.current) return;
      if (!input.pressPad(event.pointerId, padDirection(event, pad.current)))
        return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      if (pad.current)
        input.movePad(event.pointerId, padDirection(event, pad.current));
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  };
  const wheel = steerMode === "wheel";
  return (
    <div
      className={wheel ? "movement" : "movement pad-area"}
      {...(wheel ? undefined : padEvents)}
    >
      {wheel ? (
        <SteeringWheel
          key={resets}
          onChange={(x, z, held) => {
            if (match.running) input.turnWheel({ x, z }, held);
          }}
        />
      ) : (
        <Pad match={match} pad={pad} />
      )}
      <span className="control-label">
        {wheel
          ? "Flip to reverse"
          : keyboardHints
            ? "WASD / arrows"
            : steerMode === "tilt"
              ? "Tilt or drag"
              : "Move"}
      </span>
    </div>
  );
});

/** The direction from the pad's center, wherever the finger is. */
function padDirection(event: PointerEvent, pad: HTMLElement) {
  const r = pad.getBoundingClientRect(),
    point = inverseTurn(
      (event.clientX - r.left - r.width / 2) / (r.width * 0.32),
      (event.clientY - r.top - r.height / 2) / (r.height * 0.32),
      presentationTurn(),
    ),
    length = Math.max(1, Math.hypot(point.x, point.y));
  return { x: point.x / length, z: point.y / length };
}

function Pad({
  match,
  pad,
}: {
  match: Match;
  pad: React.RefObject<HTMLDivElement | null>;
}) {
  const { input } = match;
  // Thumb motion follows pointer events directly, without rerendering the HUD.
  const thumb = useCallback(
    (node: HTMLSpanElement | null) =>
      input.followDirection(
        node
          ? ({ x, z }) => {
              node.style.transform = `translate(calc(-50% + ${x * 28}px), calc(-50% + ${z * 28}px))`;
            }
          : undefined,
      ),
    [input],
  );
  return (
    <div
      ref={pad}
      className="joystick"
      role="group"
      aria-label="Steer. Up runs, sideways turns, down backs up."
    >
      <span className="pad-arrow north">▲</span>
      <span className="pad-arrow east">▶</span>
      <span className="pad-arrow south">▼</span>
      <span className="pad-arrow west">◀</span>
      <span className="stick" ref={thumb} />
    </div>
  );
}

const ActivePowers = memo(function ActivePowers({ list }: { list: string }) {
  if (!list) return null;
  const active = list.split("|");
  return (
    <span
      className="active-power control-power"
      role="status"
      aria-label={`Active powers: ${active.join(", ")}`}
    >
      {active.slice(0, 2).map((power, index) => (
        <span
          className={index === 1 ? "power-second" : undefined}
          key={power.split(" ")[0]}
          aria-hidden="true"
        >
          {power}
        </span>
      ))}
      {active.length > 1 && (
        <span className="power-more-compact" aria-hidden="true">
          +{active.length - 1}
        </span>
      )}
      {active.length > 2 && (
        <span className="power-more-wide" aria-hidden="true">
          +{active.length - 2}
        </span>
      )}
    </span>
  );
});

const PowerButton = memo(
  function PowerButton({
    energy,
    goal,
    ready: anyReady,
    keyboardHints,
    onOpen,
  }: {
    energy: number;
    goal: Power | null;
    /** At least one power can be bought now. */
    ready: boolean;
    keyboardHints: boolean;
    onOpen: () => void;
  }) {
    const saving = goal && { id: goal, ...goalProgress(energy, goal) };
    // While saving, only the chosen power makes the button call for a tap.
    const ready = saving ? saving.ready : anyReady;
    const state = saving
      ? `Saving for ${powerText[saving.id].label}: ${Math.min(energy, saving.cost)} of ${saving.cost}. ${ready ? "Ready" : "Collect more"}`
      : ready
        ? "Power ready"
        : "Collect gifts or hit rivals to charge";
    return (
      <>
        <button
          id="powers-open"
          className={`power-button ${ready ? "is-ready" : "is-empty"} ${saving ? "has-goal" : ""}`}
          onClick={onOpen}
          aria-label={`Powers. ${energy} energy. ${state}`}
        >
          {saving ? (
            <>
              <svg className="goal-ring" viewBox="0 0 64 64" aria-hidden="true">
                <circle cx="32" cy="32" r="28" pathLength="100" />
                <circle
                  className="goal-fill"
                  cx="32"
                  cy="32"
                  r="28"
                  pathLength="100"
                  strokeDasharray={`${saving.fill * 100} 100`}
                />
              </svg>
              <PowerIcon name={saving.id} />
            </>
          ) : (
            <span aria-hidden="true">
              <Icon name="bolt" />
            </span>
          )}
          <Pop value={energy} />
        </button>
        <span className="control-label">
          {keyboardHints ? "E: powers" : ready ? "Ready!" : "Powers"}
        </span>
      </>
    );
  },
  // onOpen only sets state, so an older copy does the same thing.
  (a, b) =>
    a.energy === b.energy &&
    a.goal === b.goal &&
    a.ready === b.ready &&
    a.keyboardHints === b.keyboardHints,
);

const KickButton = memo(function KickButton({
  match,
  safe,
  hasBall,
  learned,
  keyboardHints,
}: {
  match: Match;
  safe: boolean;
  hasBall: boolean;
  learned: boolean;
  keyboardHints: boolean;
}) {
  const { input } = match;
  const held = useSyncExternalStore(input.subscribe, input.held);
  const release = (event: PointerEvent) => input.releasePointer(event.pointerId);
  return (
    <div className="kick-wrap">
      <button
        className={`kick-button ${hasBall ? "" : "is-chasing"} ${held ? "is-held" : ""}`}
        aria-label={
          safe
            ? "Leave the goal to kick"
            : hasBall
              ? "Kick ball"
              : "Hold to chase the nearest free ball"
        }
        disabled={safe}
        onPointerDown={(e) => {
          if (e.button !== 0 || !match.running) return;
          if (!input.pressKick(e.pointerId)) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          unlockAudio();
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onClick={(e) => {
          if (e.detail === 0 && match.running) input.tapKick();
        }}
      >
        <span>
          {hasBall ? (
            <SportsIcon name="ball" />
          ) : (
            <svg className="chase-icon" viewBox="0 0 48 40" aria-hidden="true">
              <path d="M3 13h9M1 21h8M3 29h9" />
              <path d="M16 13h9V4l20 16-20 16v-9h-9Z" />
            </svg>
          )}
        </span>
        <b>{safe ? "Safe" : hasBall ? "Kick" : "Chase"}</b>
      </button>
      <span
        className={`control-label ${!keyboardHints && hasBall && learned ? "hint-learned" : ""}`}
      >
        {safe
          ? ""
          : keyboardHints
            ? hasBall
              ? "Space"
              : "Hold Space"
            : hasBall
              ? "Tap to shoot"
              : held
                ? "Chasing…"
                : "Hold"}
      </span>
    </div>
  );
});
