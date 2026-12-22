import "./cover.css";
import { useEffect, useState } from "react";
import { mountAudio, unlockAudio } from "./audio.ts";
import { installButtonInput } from "./buttonInput.ts";
import { Cover } from "./ui/Cover.tsx";
import { focusMain } from "./ui/focus.ts";
import { HelpSheet } from "./ui/HelpSheet.tsx";
import { PartScreen } from "./ui/PartScreen.tsx";
import { usePreferences } from "./ui/preferences.ts";
import {
  loadLaterScreens,
  matchPart,
  pickerPart,
  whenCoverIsIdle,
} from "./ui/screens.ts";
import { SteerSettings } from "./ui/SteerSettings.tsx";
import { useKeyboardHints } from "./ui/useKeyboardHints.ts";
import { useSteering } from "./ui/useSteering.ts";

type Screen = "cover" | "team" | "match";

/** Chooses the screen and keeps what outlives one: settings and steering. */
export function App() {
  const { saved, change, recordScore } = usePreferences();
  const steering = useSteering();
  const keyboardHints = useKeyboardHints();
  const [screen, setScreen] = useState<Screen>("cover");
  const [visited, setVisited] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(installButtonInput, []);
  useEffect(() => mountAudio(), []);
  useEffect(() => whenCoverIsIdle(() => void loadLaterScreens()), []);
  useEffect(() => {
    if (screen === "cover" && !help) focusMain("#start");
  }, [screen, help]);
  useMenuEnter(screen, help);

  const toggleMute = () => {
    unlockAudio();
    change({ muted: !saved.muted });
  };
  if (screen === "cover")
    return (
      <>
        <Cover
          saved={saved}
          keyboardHints={keyboardHints}
          returning={visited}
          onPlay={() => {
            setVisited(true);
            setScreen("team");
            // Opening the sound device can block for half a second. Do it while
            // the child picks a team, not in the tap that starts the match.
            setTimeout(unlockAudio, 400);
          }}
          onMute={toggleMute}
          onHelp={() => setHelp(true)}
        />
        {help && (
          <HelpSheet
            keyboardHints={keyboardHints}
            onClose={() => setHelp(false)}
          />
        )}
      </>
    );
  if (screen === "team")
    return (
      <PartScreen key="team" part={pickerPart}>
        {({ TeamPicker }) => (
          <TeamPicker
            team={saved.team}
            difficulty={saved.difficulty}
            onDifficulty={(difficulty) => change({ difficulty })}
            onTeam={(team) => change({ team })}
            onBack={() => setScreen("cover")}
            onPlay={() => {
              // Browsers only allow sound that starts inside the tap itself.
              unlockAudio();
              setScreen("match");
            }}
            steering={<SteerSettings steering={steering} />}
          />
        )}
      </PartScreen>
    );
  return (
    <PartScreen key="match" part={matchPart}>
      {({ MatchScreen }) => (
        <MatchScreen
          team={saved.team}
          difficulty={saved.difficulty}
          steering={steering}
          keyboardHints={keyboardHints}
          saved={saved}
          onMute={toggleMute}
          onCupScore={recordScore}
          onLeave={setScreen}
        />
      )}
    </PartScreen>
  );
}

/** Enter presses the main button of a menu screen, even without focus on it. */
function useMenuEnter(screen: Screen, help: boolean) {
  useEffect(() => {
    if (screen === "match") return;
    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (help) {
        if (event.key === "Escape" && event.repeat) event.preventDefault();
        return;
      }
      if (event.key !== "Enter") return;
      if (event.repeat) event.preventDefault();
      else if (event.target === document.body) {
        event.preventDefault();
        document
          .querySelector<HTMLButtonElement>(
            screen === "cover" ? "#start" : "#kickoff",
          )
          ?.click();
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [screen, help]);
}
