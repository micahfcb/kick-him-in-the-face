import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { restartMatchMusic, setMusicState, sound } from "../audio.ts";
import type { Difficulty } from "../game.ts";
import { createCommentary } from "../loop/commentary.ts";
import { createFeedback } from "../loop/feedback.ts";
import type { GraphicsState } from "../loop/loop.ts";
import { startLoop } from "../loop/loop.ts";
import { createMatch } from "../loop/match.ts";
import { MiniMap } from "../MiniMap.tsx";
import { createScene } from "../scene.ts";
import { voice } from "../voice.ts";
import { Controls } from "./Controls.tsx";
import { FieldStatus, Hud, WatchPanel } from "./Hud.tsx";
import { HelpSheet } from "./HelpSheet.tsx";
import { LoadingPitch } from "./PartScreen.tsx";
import { PauseSheet } from "./PauseSheet.tsx";
import { PowerSheet, TargetSheet } from "./PowerSheet.tsx";
import { Recovery } from "./Recovery.tsx";
import { Results } from "./Results.tsx";
import { resultLine } from "./resultFacts.ts";
import { focusMain } from "./focus.ts";
import { useMatchEvents } from "./useMatchEvents.ts";
import type { Preferences } from "./preferences.ts";
import type { Steering } from "./useSteering.ts";
import { useVoice } from "./useVoice.ts";
import { useWakeLock } from "./useWakeLock.ts";
import "./match.css";
import "./moments.css";
import "./results.css";
import "./paint.css";

export type MatchSheet = null | "help" | "pause" | "powers" | "targets";

/** One cup: three rounds, their menus and their results. */
export function MatchScreen({
  team,
  difficulty,
  steering,
  keyboardHints,
  saved,
  onMute,
  onCupScore,
  onLeave,
}: {
  team: number;
  difficulty: Difficulty;
  steering: Steering;
  keyboardHints: boolean;
  saved: Preferences;
  onMute: () => void;
  onCupScore: (score: number) => void;
  onLeave: (to: "cover" | "team") => void;
}) {
  const [match] = useState(() => createMatch(team, difficulty));
  const [phase, setPhase] = useState<"play" | "result">("play");
  const [sheet, setSheet] = useState<MatchSheet>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [graphics, setGraphics] = useState<GraphicsState>("ready");
  /** The best score before this cup, so the results can say "New best!". */
  const [bestBefore, setBestBefore] = useState(saved.best);
  /** The loading picture fades over a match that already takes touches. */
  const [curtain, setCurtain] = useState(true);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => setCurtain(false), 260);
    return () => clearTimeout(timer);
  }, [ready]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const loop = useRef<ReturnType<typeof startLoop> | null>(null);
  const steer = useRef(steering);
  const available = graphics === "ready" && !error;
  const active = phase === "play" && sheet === null && available;

  // Stop the simulation at once, before React shows the menu.
  const openSheet = (next: MatchSheet) => {
    match.running = false;
    match.input.reset();
    voice.stop();
    if (next === "powers") match.coach.did("power");
    setSheet(next);
  };
  const closeSheet = () => {
    if (sheet === "targets") match.clearLightningTargets();
    setSheet(null);
  };

  useLayoutEffect(() => {
    steer.current = steering;
    match.running = active;
    match.wheel = steering.mode === "wheel";
    loop.current?.redraw();
  });
  useEffect(() => {
    restartMatchMusic();
    return () => setMusicState("stopped");
  }, []);
  useEffect(() => {
    setMusicState(
      phase !== "play" || error ? "stopped" : active ? "playing" : "paused",
    );
  }, [phase, active, error]);
  useEffect(() => {
    const feedback = createFeedback(match);
    const comment = createCommentary(match, voice);
    const running = startLoop(match, {
      feedback(now) {
        feedback(now);
        comment(now);
      },
      createScene: () => createScene(canvas.current!),
      canvas: canvas.current!,
      onGraphics(state) {
        if (state === "lost") {
          match.running = false;
          setMusicState("paused");
          voice.stop();
        }
        if (state === "ready" && match.game.winner === null && document.hidden)
          setSheet((current) => current ?? "pause");
        setGraphics(state);
      },
      tilt: () => (steer.current.mode === "tilt" ? steer.current.read() : null),
      onReady: () => setReady(true),
      onFinish() {
        setPhase("result");
        sound("win");
      },
      onError(stage, cause) {
        console.error("Kick Him in the Face! stadium failed", stage, cause);
        setError(
          stage === "open"
            ? "The stadium could not open. Try again to reload the game."
            : "The stadium needs a fresh start. Your best score is safe.",
        );
      },
    });
    loop.current = running;
    return () => {
      loop.current = null;
      running.dispose();
    };
  }, [match]);
  useMatchEvents(match, {
    phase,
    sheet,
    error: error || (available ? "" : "graphics"),
    openSheet,
  });
  useWakeLock(active);
  useVoice(
    saved.muted,
    phase === "result" && available ? resultLine(match.game, match.tally, bestBefore) : null,
  );
  useEffect(() => {
    if (available && !sheet)
      focusMain(
        phase === "play" ? canvas.current : ".result-panel .btn-primary",
      );
  }, [phase, sheet, available]);
  useEffect(() => {
    if (phase === "result" && match.game.round === 3)
      onCupScore(match.game.players[0].score);
  }, [phase]);

  const play = (start: () => void) => () => {
    restartMatchMusic();
    voice.stop();
    start();
    setPhase("play");
  };
  return (
    <>
      <main
        style={
          {
            "--team-color": match.game.players[0].color,
          } as React.CSSProperties
        }
        className="game-screen screen"
        aria-label="Kick Him in the Face! arena"
      >
        <h1 className="sr-only">Kick Him in the Face!</h1>
        <canvas
          ref={canvas}
          tabIndex={-1}
          aria-label="Football survival arena. Drag up to run, sideways to turn, down to back up. Kick with the ball button."
        />
        {available && (
          <>
            <MiniMap match={match} />
            <Hud
              match={match}
              keyboardHints={keyboardHints}
              finished={phase === "result"}
              onPause={() => openSheet("pause")}
            />
            {phase === "play" && (
              <>
                <WatchPanel match={match} />
                <FieldStatus match={match} />
                <Controls
                  match={match}
                  steerMode={steering.mode}
                  keyboardHints={keyboardHints}
                  onPowers={() => openSheet("powers")}
                />
              </>
            )}
            {phase === "result" && (
              <Results
                game={match.game}
                tally={match.tally}
                bestBefore={bestBefore}
                onNext={play(match.nextRound)}
                onReplay={play(() => {
                  setBestBefore(saved.best);
                  match.newCup();
                })}
                onTeam={() => onLeave("team")}
              />
            )}
          </>
        )}
        {(!error && (graphics !== "ready" || curtain)) && (
          <div className={`loading-screen ${available && ready ? "is-leaving" : ""}`}>
            <LoadingPitch done={1} steps={1} />
          </div>
        )}
      </main>
      {available && sheet === "help" && (
        <HelpSheet keyboardHints={keyboardHints} onClose={closeSheet} />
      )}
      {available && sheet === "pause" && (
        <PauseSheet
          team={team}
          steering={steering}
          saved={saved}
          difficulty={match.game.difficulty}
          onMute={onMute}
          onHelp={() => setSheet("help")}
          onLeave={() => onLeave("cover")}
          onClose={closeSheet}
        />
      )}
      {available && sheet === "powers" && (
        <PowerSheet
          match={match}
          onTargets={() => {
            match.clearLightningTargets();
            setSheet("targets");
          }}
          onClose={closeSheet}
        />
      )}
      {available && sheet === "targets" && (
        <TargetSheet
          match={match}
          view={{
            width: canvas.current!.clientWidth,
            height: canvas.current!.clientHeight,
          }}
          onClose={closeSheet}
        />
      )}
      {(error || graphics === "failed") && (
        <Recovery message={error || "The picture stopped."} />
      )}
    </>
  );
}
