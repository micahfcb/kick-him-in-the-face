import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { Difficulty } from "./game.ts";
import { teams } from "./cities.ts";
import { places, teamOrder, stepTeam } from "./atlas.ts";
import { Jersey } from "./Jersey.tsx";
import { Flame } from "./ui/pictures.tsx";
import { Icon } from "./ui/Icon.tsx";
import { focusMain } from "./ui/focus.ts";
import { LoadingPitch, usePart } from "./ui/PartScreen.tsx";
import { globePart, matchPart } from "./ui/screens.ts";
import { inverseTurn, presentationTurn } from "./orientation.ts";
import { voice } from "./voice.ts";
import "./atlas.css";

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const aliases: Record<string, string> = {
  USA: "usa us america united states",
  GBR: "uk britain united kingdom",
  ENG: "uk britain united kingdom",
  SCT: "uk britain united kingdom",
  KOR: "korea south korea",
  CIV: "ivory coast cote divoire",
  ARE: "uae emirates",
  TUR: "turkey turkiye",
  CZE: "czech czechia",
  BRA: "brasil",
  DEU: "germany deutschland",
};
const cityAliases: Record<string, string> = {
  MUN: "munchen",
  BOM: "bombay",
  CCU: "calcutta",
};
const searchTerms = teams.map((t, i) => {
  const p = places[i];
  return normalize(
    [
      t.name,
      t.country,
      p.country,
      p.city,
      aliases[p.iso],
      cityAliases[t.code],
    ].join(" "),
  );
});

const levels: { id: Difficulty; label: string }[] = [
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
];

function Chevron({ direction = 1 }: { direction?: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="26"
      height="26"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
    >
      <path d={direction === 1 ? "m9 5 7 7-7 7" : "m15 5-7 7 7 7"} />
    </svg>
  );
}
/** The globe is a picture only, so a failed download never blocks Let’s play. */
function GlobeView({ team }: { team: number }) {
  const { value, done, steps, failed } = usePart(globePart);
  if (value) return <value.Globe team={team} />;
  if (!failed) return <LoadingPitch done={done} steps={steps} />;
  return (
    <button
      className="globe-retry"
      aria-label="Load the globe again"
      onClick={() => void globePart.load()}
    >
      <Icon name="switch" />
    </button>
  );
}

export function TeamPicker({
  team,
  difficulty,
  onDifficulty,
  onTeam,
  onBack,
  onPlay,
  steering,
}: {
  team: number;
  difficulty: Difficulty;
  onDifficulty: (difficulty: Difficulty) => void;
  onTeam: (index: number) => void;
  onBack: () => void;
  onPlay: () => void;
  steering: ReactNode;
}) {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = useRef(team);
  selected.current = team;
  const drag = useRef<{
    x: number;
    y: number;
    id: number;
    axis: "x" | "y" | null;
  } | null>(null);
  useEffect(() => {
    focusMain("#kickoff");
    // Kickoff is the next tap. Do not wait for an idle moment.
    void matchPart.load();
    // After the screen shows. A second look covers a list that comes late.
    const looks = [300, 1400].map((ms) => setTimeout(voice.prepare, ms));
    return () => looks.forEach(clearTimeout);
  }, []);
  const level = levels.findIndex(({ id }) => id === difficulty);
  const place = places[team];
  const choose = (index: number) => {
    selected.current = index;
    onTeam(index);
  };
  const advance = (step: number) => choose(stepTeam(selected.current, step));
  const gestures = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (
        (e.target as Element).closest("button, select, input") ||
        !e.isPrimary ||
        e.button !== 0
      )
        return;
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        id: e.pointerId,
        axis: null,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const start = drag.current;
      if (!start || start.id !== e.pointerId || start.axis) return;
      const delta = inverseTurn(
        e.clientX - start.x,
        e.clientY - start.y,
        presentationTurn(),
      );
      if (Math.hypot(delta.x, delta.y) > 12)
        start.axis = Math.abs(delta.x) > Math.abs(delta.y) * 1.2 ? "x" : "y";
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const start = drag.current;
      drag.current = null;
      if (!start || start.id !== e.pointerId) return;
      const delta = inverseTurn(
        e.clientX - start.x,
        e.clientY - start.y,
        presentationTurn(),
      );
      if (
        start.axis !== "y" &&
        Math.abs(delta.x) >= 45 &&
        Math.abs(delta.x) > Math.abs(delta.y) * 1.3
      )
        advance(delta.x < 0 ? 1 : -1);
    },
    onPointerCancel: () => {
      drag.current = null;
    },
    onLostPointerCapture: () => {
      drag.current = null;
    },
  };
  useEffect(() => {
    if (searching) dialog.current?.showModal();
    else dialog.current?.close();
  }, [searching]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (
        searching ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement
      )
        return;
      let action: (() => void) | undefined;
      if (event.key === "ArrowLeft") action = () => advance(-1);
      if (event.key === "ArrowRight") action = () => advance(1);
      if (event.key === "Home") action = () => choose(teamOrder[0]);
      if (event.key === "End") action = () => choose(teamOrder.at(-1)!);
      if (event.key === "/") action = () => setSearching(true);
      if (action) {
        event.preventDefault();
        action();
      }
    };
    const cancel = () => {
      drag.current = null;
    };
    window.addEventListener("keydown", key);
    window.addEventListener("gameorientationchange", cancel);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("gameorientationchange", cancel);
    };
  });
  const needle = normalize(query);
  const results = teamOrder.filter((i) => searchTerms[i].includes(needle));
  return (
    <main className="atlas-screen screen" aria-label="Choose your city">
      <header className="atlas-heading">
        <button
          className="atlas-icon"
          aria-label="Back to title"
          onClick={onBack}
        >
          <Chevron direction={-1} />
        </button>
        <h1>Choose your city</h1>
        <label className="atlas-difficulty">
          <span>Difficulty</span>
          <select
            id="difficulty"
            value={difficulty}
            onChange={(event) => onDifficulty(event.target.value as Difficulty)}
          >
            {levels.map(({ id, label }, i) => (
              <option key={id} value={id}>
                {label} {"🔥".repeat(i + 1)}
              </option>
            ))}
          </select>
          {/* Lies over the closed list, which cannot show drawings. */}
          <span className="atlas-level" aria-hidden="true">
            <b>{levels[level].label}</b>
            {levels.map(({ id }, i) => (
              <i key={id} className={i <= level ? "is-lit" : ""}>
                <Flame />
              </i>
            ))}
          </span>
          <svg
            className="atlas-select-chevron"
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </label>
        <button
          aria-label="Find a city"
          className="atlas-search-toggle"
          onClick={() => setSearching(true)}
        >
          <svg
            aria-hidden="true"
            width="23"
            height="23"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="10" cy="10" r="6" />
            <path d="m15 15 6 6" />
          </svg>
          <span>Find a city</span>
        </button>
      </header>
      <div
        className="atlas-layout"
        role="region"
        aria-roledescription="carousel"
        aria-label="Home teams"
      >
        <section
          className="atlas-world"
          aria-label="Team location"
          {...gestures}
        >
          <div className="atlas-globe">
            <GlobeView team={team} />
          </div>
          <p className="atlas-region">
            {place.region} <span aria-hidden="true"> · Swipe to choose</span>
          </p>
        </section>
        <section className="atlas-team" aria-label="Your home team">
          <div className="atlas-identity" {...gestures}>
            <Jersey key={team} team={team} />
          </div>
          <div className="atlas-cities">
            <button
              className="atlas-icon"
              aria-label="Previous team"
              onClick={() => advance(-1)}
            >
              <Chevron direction={-1} />
            </button>
            <div className="atlas-city" aria-live="polite" aria-atomic="true">
              <h2
                className={
                  place.city.length > 11 ? "atlas-long-city" : undefined
                }
              >
                {place.city}
              </h2>
              <p>
                <span aria-hidden="true">{teams[team].flag}</span>{" "}
                {place.country}
              </p>
            </div>
            <button
              className="atlas-icon"
              aria-label="Next team"
              onClick={() => advance(1)}
            >
              <Chevron />
            </button>
          </div>
        </section>
      </div>
      <footer className="atlas-controls">
        {steering}
        <button
          id="kickoff"
          className="btn-primary atlas-kickoff"
          onClick={() => {
            voice.unlock();
            onPlay();
          }}
        >
          Let’s play{" "}
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="m7 4 13 8-13 8Z" />
          </svg>
        </button>
      </footer>
      <dialog
        className="atlas-search-dialog"
        ref={dialog}
        onClose={() => setSearching(false)}
        onCancel={() => setSearching(false)}
      >
        <div className="atlas-search-head">
          <label htmlFor="team-search">Find your home team</label>
          <button
            className="atlas-icon"
            aria-label="Close search"
            onClick={() => setSearching(false)}
          >
            ×
          </button>
        </div>
        <input
          id="team-search"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="City or country"
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <div className="atlas-results" aria-label="City teams">
          {results.map((i) => (
            <button
              key={i}
              data-team={i}
              aria-pressed={team === i}
              onClick={() => {
                choose(i);
                setSearching(false);
              }}
            >
              <span aria-hidden="true">{teams[i].flag}</span>
              <span>
                <b>{places[i].city}</b>
                <small>{places[i].country}</small>
              </span>
              {team === i && <span aria-hidden="true">✓</span>}
            </button>
          ))}
          {!results.length && <p>No city found. Try a country name.</p>}
        </div>
      </dialog>
    </main>
  );
}
