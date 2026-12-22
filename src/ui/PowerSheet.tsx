import { useState } from "react";
import { powerBlock } from "../game.ts";
import { CompactJersey } from "../Jersey.tsx";
import { goalProgress, costsTooMuch } from "../loop/goal.ts";
import type { Match } from "../loop/match.ts";
import { halfView, side, whereabouts, type Whereabouts } from "../loop/whereabouts.ts";
import { PowerIcon } from "../PowerIcon.tsx";
import { voice } from "../voice.ts";
import { Icon } from "./Icon.tsx";
import { Modal } from "./Modal.tsx";
import { useHud } from "./useHud.ts";
import { ObstacleSign, Star } from "./pictures.tsx";
import { obstacle } from "./blocked.ts";
import { powerMenu, powerText } from "./powerText.ts";

/** The price as pictures: one bolt each, filled up to the player's energy. */
function CostBolts({ cost, energy }: { cost: number; energy: number }) {
  return (
    <span className="cost-bolts" aria-hidden="true">
      {Array.from({ length: cost }, (_, i) => (
        <i key={i} className={i < energy ? "is-full" : ""}>
          <Icon name="bolt" />
        </i>
      ))}
    </span>
  );
}

/** All 20 powers. The game is paused while this is open. */
export function PowerSheet({
  match,
  onTargets,
  onClose,
}: {
  match: Match;
  onTargets: () => void;
  onClose: () => void;
}) {
  const [preview, setPreview] = useState("");
  const game = useHud(match);
  const { goal } = match;
  const { energy } = game.players[0];
  const goalReady = goal !== null && goalProgress(energy, goal).ready;
  return (
    <Modal title="Powers" onClose={onClose}>
      <p className="power-summary" role="status">
        <strong>
          <Icon name="bolt" />
          {energy}
        </strong>
        <span>
          {preview ||
            (goalReady
              ? `${powerText[goal].label} is ready!`
              : energy
                ? "Use it this round"
                : "Gifts +2 · hits +1")}
        </span>
      </p>
      <div
        className={`power-list compact-powers ${goalReady ? "goal-is-ready" : ""}`}
      >
        {powerMenu.map((p) => {
          const block = powerBlock(game, p.id);
          const { label, description } = powerText[p.id];
          const isGoal = goal === p.id;
          const tooDear = costsTooMuch(game, p.id);
          const canSave = isGoal || tooDear;
          const explain = () =>
            setPreview(`${p.name}: ${block || description}`);
          return (
            <button
              key={p.id}
              className={`${!block ? "power-ready" : "power-blocked"} ${block && !tooDear ? "is-not-now" : ""} ${isGoal ? "is-goal" : ""}`}
              aria-disabled={!!block && !canSave}
              aria-pressed={canSave && block ? isGoal : undefined}
              aria-label={`${p.name}. ${p.cost} energy. ${description}. ${block || "Ready"}${isGoal ? ". Your goal" : canSave ? ". Tap to save for it" : ""}`}
              title={`${p.name}: ${description}${block ? `. ${block}` : ""}`}
              onFocus={explain}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") explain();
              }}
              onClick={() => {
                if (!block && p.id === "lightning") return onTargets();
                voice.say(label, "reply");
                if (!block) {
                  if (match.buy(p.id)) onClose();
                  return;
                }
                explain();
                if (canSave) match.toggleGoal(p.id);
              }}
            >
              <PowerIcon name={p.id} />
              {block && !tooDear && <ObstacleSign {...obstacle(block)} />}
              <b>{label}</b>
              <strong>
                {p.cost}
                <CostBolts cost={p.cost} energy={energy} />
              </strong>
              {isGoal ? (
                <span className="goal-star" aria-hidden="true">
                  <Star />
                </span>
              ) : (
                !block && (
                  <small className="power-availability" aria-hidden="true">
                    ✓
                  </small>
                )
              )}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

/** A small compass like the field map: the child is the dot, up is straight
 * ahead, and the pale wedge is what the child sees. A long arrow means far. */
function Compass({
  angle,
  reach,
  half,
}: Pick<Whereabouts, "angle" | "reach"> & { /** Half of the view, in radians. */ half: number }) {
  const x = 23 * Math.sin(half),
    y = -23 * Math.cos(half);
  const tip = { near: 13, halfway: 17, far: 22 }[reach];
  const arrow = `M0 0V${7 - tip}M-5.5 ${7.5 - tip}H5.5L0 ${-tip}Z`;
  return (
    <svg className="compass" viewBox="-26 -26 52 52" aria-hidden="true">
      <circle r="24.5" fill="#0b2c47" stroke="#071c32" strokeWidth="3" />
      <path d={`M0 0L${-x} ${y}A23 23 0 0 1 ${x} ${y}Z`} fill="#8fd6ee" fillOpacity=".42" />
      <g transform={`rotate(${(angle * 180) / Math.PI})`} strokeLinejoin="round">
        <path d={arrow} fill="#071c32" stroke="#071c32" strokeWidth="8" />
        <path d={arrow} fill="#ffd533" stroke="#ffd533" strokeWidth="3.6" />
      </g>
      <circle r="4.6" fill="#fff" stroke="#071c32" strokeWidth="2" />
    </svg>
  );
}

/** This rival is on the pitch in front of the child now. */
const Eye = () => (
  <svg className="in-view" viewBox="0 0 30 20" aria-hidden="true">
    <path
      d="M2 10Q15-4 28 10 15 24 2 10Z"
      fill="#fff"
      stroke="#071c32"
      strokeWidth="2.6"
      strokeLinejoin="round"
    />
    <circle cx="15" cy="10" r="5.4" fill="#071c32" />
    <circle cx="17" cy="8" r="1.7" fill="#fff" />
  </svg>
);

/** Lightning: pick one or two rivals. A third pick replaces the oldest. */
export function TargetSheet({
  match,
  view,
  onClose,
}: {
  match: Match;
  /** Size of the 3D picture in CSS pixels. */
  view: { width: number; height: number };
  onClose: () => void;
}) {
  const [targets, setTargets] = useState<number[]>([]);
  const { game } = match;
  // Fixed while the sheet is open, so no rival moves away from a finger.
  const [rivals] = useState(() => whereabouts(game, view.width, view.height));
  const half = halfView(view.width, view.height);
  const toggle = ({ id, angle, inView }: Whereabouts) => {
    if (!targets.includes(id)) {
      const { name } = game.players[id];
      voice.say(inView ? name : `${name}, ${side(angle)}`, "reply");
    }
    setTargets(
      targets.includes(id)
        ? targets.filter((other) => other !== id)
        : [...targets.slice(-1), id],
    );
  };
  return (
    <Modal title="Zap up to 2 rivals" onClose={onClose}>
      <div
        className="target-grid"
        role="group"
        tabIndex={0}
        aria-label="Rivals. The ones you can see come first. Scroll to see all targets."
      >
        {rivals.map((rival) => {
          const p = game.players[rival.id];
          const picked = targets.includes(p.id);
          return (
            <button
              key={p.id}
              className={`is-${rival.reach} ${rival.inView ? "is-in-view" : ""}`}
              aria-pressed={picked}
              aria-label={`${p.name}. ${rival.inView ? "In view" : "Out of view"}, ${rival.reach}, ${side(rival.angle)}${rival.guarded ? ". Protected by a shield" : ""}`}
              onClick={() => toggle(rival)}
            >
              <span className="target-shirt">
                <CompactJersey team={p.team} player={p.id} />
                {rival.guarded && <PowerIcon name="shield" />}
              </span>
              <Compass angle={rival.angle} reach={rival.reach} half={half} />
              <span className="target-name">{p.name}</span>
              {picked ? (
                <b aria-hidden="true">✓</b>
              ) : (
                rival.inView && <Eye />
              )}
            </button>
          );
        })}
      </div>
      <button
        className="btn-primary zap-action"
        disabled={!targets.length}
        onClick={() => {
          if (!match.buy("lightning", targets)) return;
          voice.say(powerText.lightning.label, "reply");
          onClose();
        }}
      >
        <Icon name="bolt" />
        {targets.length
          ? `Zap ${targets.length === 1 ? "rival" : "both rivals"}`
          : "Pick a rival"}
      </button>
    </Modal>
  );
}
