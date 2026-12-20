import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { Difficulty } from "./game.ts";
import { teams } from "./cities.ts";
import { places, countryGroups } from "./atlas.ts";
import { Globe } from "./Globe.tsx";
import { inverseTurn, presentationTurn } from "./orientation.ts";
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
function Jersey({ team }: { team: number }) {
  const t = teams[team];
  return (
    <svg className="atlas-jersey" viewBox="0 0 180 180" aria-hidden="true">
      <defs>
        <linearGradient id="kit-light" x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="white" stopOpacity=".2" />
          <stop offset=".5" stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="black" stopOpacity=".22" />
        </linearGradient>
      </defs>
      <path
        d="m54 22-39 26 17 36 26-12v83q32 11 64 0V72l26 12 17-36-39-26-22 8H76Z"
        fill={t.color}
        stroke={t.accent}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="m54 22 14 12M126 22l-14 12M24 65l14 6M142 71l14-6"
        stroke={t.accent}
        strokeWidth="8"
      />
      <path
        d="M75 27q15 24 30 0"
        fill="#07192b"
        stroke={t.accent}
        strokeWidth="5"
      />
      <path
        d="m54 22-39 26 17 36 26-12v83q32 11 64 0V72l26 12 17-36-39-26-22 8H76Z"
        fill="url(#kit-light)"
      />
      <path d="M64 144h52" stroke={t.accent} strokeWidth="3" opacity=".6" />
      <path d="M70 77h42v10l-25 42H72l26-40H70Z" fill={t.accent} />
      <path d="m108 51 10 3v9l-5 5-5-5z" fill={t.accent} />
    </svg>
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
  const remembered = useRef(new Map<number, number>());
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const groupIndex = Math.max(
    0,
    countryGroups.findIndex((group) => group.includes(team)),
  );
  const group = countryGroups[groupIndex];
  const place = places[team];
  const cityIndex = group.indexOf(team);
  remembered.current.set(groupIndex, team);
  const chooseCountry = (step: number) => {
    const next =
      (groupIndex + step + countryGroups.length) % countryGroups.length;
    onTeam(remembered.current.get(next) ?? countryGroups[next][0]);
  };
  const chooseCity = (step: number) =>
    onTeam(group[(cityIndex + step + group.length) % group.length]);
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
      if (event.key === "ArrowLeft") action = () => chooseCountry(-1);
      if (event.key === "ArrowRight") action = () => chooseCountry(1);
      if (event.key === "ArrowUp") action = () => chooseCity(-1);
      if (event.key === "ArrowDown") action = () => chooseCity(1);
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
  const results = teams.flatMap((t, i) =>
    normalize(
      `${t.name} ${t.country} ${places[i].country} ${places[i].city} ${aliases[places[i].iso] ?? ""} ${t.code === "MUN" ? "munchen" : t.code === "BOM" ? "bombay" : t.code === "CCU" ? "calcutta" : ""}`,
    ).includes(needle)
      ? [i]
      : [],
  );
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
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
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
      <div className="atlas-layout">
        <section
          className="atlas-world"
          aria-label="Explore countries"
          onPointerDown={(e) => {
            if ((e.target as Element).closest("button") || !e.isPrimary) return;
            drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={(e) => {
            const start = drag.current;
            drag.current = null;
            if (!start || start.id !== e.pointerId) return;
            const delta = inverseTurn(
              e.clientX - start.x,
              e.clientY - start.y,
              presentationTurn(),
            );
            if (
              Math.abs(delta.x) > 45 &&
              Math.abs(delta.x) > Math.abs(delta.y) * 1.3
            )
              chooseCountry(delta.x < 0 ? 1 : -1);
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
        >
          <div className="atlas-globe">
            <Globe team={team} />
          </div>
          <div className="atlas-country-nav">
            <button
              className="atlas-icon"
              aria-label="Previous country"
              onClick={() => chooseCountry(-1)}
            >
              <Chevron direction={-1} />
            </button>
            <div aria-live="polite">
              <h2>{place.country}</h2>
              <span>
                {place.region}
                <i> · Swipe to explore</i>
              </span>
            </div>
            <button
              className="atlas-icon"
              aria-label="Next country"
              onClick={() => chooseCountry(1)}
            >
              <Chevron />
            </button>
          </div>
        </section>
        <section className="atlas-team" aria-label="Your home team">
          <div className="atlas-identity">
            <Jersey team={team} />
            <div className="atlas-city" aria-live="polite">
              <span className="atlas-flag" aria-hidden="true">
                {teams[team].flag}
              </span>
              <h2>{place.city}</h2>
              <p>Your home team</p>
            </div>
          </div>
          <div
            className="atlas-cities"
            role="group"
            aria-label="Choose city in this country"
          >
            <button
              className="atlas-icon"
              aria-label="Previous city"
              disabled={group.length === 1}
              onClick={() => chooseCity(-1)}
            >
              <Chevron direction={-1} />
            </button>
            <span>
              {group.length > 1
                ? `City ${cityIndex + 1} of ${group.length}`
                : "One home city"}
            </span>
            <button
              className="atlas-icon"
              aria-label="Next city"
              disabled={group.length === 1}
              onClick={() => chooseCity(1)}
            >
              <Chevron />
            </button>
          </div>
          {steering}
          <button
            id="kickoff"
            className="btn-primary atlas-kickoff"
            onClick={onPlay}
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
        </section>
      </div>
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
                onTeam(i);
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
