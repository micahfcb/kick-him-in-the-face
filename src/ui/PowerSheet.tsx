import { useState } from "react";
import { inGoal, powerBlock } from "../game.ts";
import { CompactJersey } from "../Jersey.tsx";
import { goalProgress, costsTooMuch } from "../loop/goal.ts";
import type { Match } from "../loop/match.ts";
import { PowerIcon } from "../PowerIcon.tsx";
import { voice } from "../voice.ts";
import { Icon } from "./Icon.tsx";
import { Modal } from "./Modal.tsx";
import { useHud } from "./useHud.ts";
import { Star } from "./pictures.tsx";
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
          const canSave = isGoal || costsTooMuch(game, p.id);
          const explain = () =>
            setPreview(`${p.name}: ${block || description}`);
          return (
            <button
              key={p.id}
              className={`${!block ? "power-ready" : "power-blocked"} ${isGoal ? "is-goal" : ""}`}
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

/** Lightning: pick one or two rivals. A third pick replaces the oldest. */
export function TargetSheet({
  match,
  onClose,
}: {
  match: Match;
  onClose: () => void;
}) {
  const [targets, setTargets] = useState<number[]>([]);
  const { game } = match;
  const toggle = (id: number) => {
    if (!targets.includes(id)) voice.say(game.players[id].name, "reply");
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
        tabIndex={0}
        aria-label="Rivals. Scroll to see all targets."
      >
        {game.players
          .filter((p) => p.id !== 0 && p.alive && !inGoal(game, p))
          .map((p) => (
            <button
              key={p.id}
              aria-pressed={targets.includes(p.id)}
              onClick={() => toggle(p.id)}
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
