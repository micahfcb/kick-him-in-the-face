# Block Kick

A fast three-city football survival cup for phones and tablets. One player, seven bots, and a city full of trouble. Each cup picks three distinct destinations from 18 cities worldwide. Look for the city name and flag at the top of the screen. The highest total score takes the trophy. Players who tie share it.

Drag the blue pad up to run, sideways to turn, or down to back up. The camera follows behind your player. Your ball matches your orange jersey. Follow the white line and tap **Kick** to shoot. Release the joystick and hold **Chase** to follow the gold path to a loose ball. Use buildings for cover and watch for cars coming down the streets.

Each knockout earns one point and one energy. If someone steals your ball, you lose one point and one energy. Both stop at zero. Tap the lightning button to pause and choose a power. Cars and flying balls eliminate players. A shrinking magic circle pulls everyone toward the action. The last player earns three bonus points. Everyone returns in the next city.

On a keyboard, use the arrows or WASD to move, Space to kick or chase, E to open the paused power chooser, and Escape to pause or close a menu. Hold Space to chase a loose ball. Tab and Enter choose menu buttons. Keyboard hints appear when you use a keyboard or mouse; touching the screen hides them. Touch controls remain available with a keyboard connected. The game also pauses in the background. Sound and best score save locally when storage is available. No accounts, remote assets, ads, or network play.

## Development

Use the Node version in `.tool-versions`.

```sh
npm install
npm run dev
npm test
npm run build
npm run icons
```

`npm run build` type-checks and writes `docs/`, the static site output. All paths support a repository subdirectory. No service worker is installed. The build label is in the help and pause dialogs.

Built with React, TypeScript, Vite, and Three.js. Original cover art; locally bundled Black Ops One and Nunito fonts, with licenses included in their packages. See `DESIGN.md` for the rules and module contract.

## Project files

| File                           | Purpose                                                          |
| ------------------------------ | ---------------------------------------------------------------- |
| `src/App.tsx`                  | Screens, input, fixed-step game loop, dialogs, local preferences |
| `src/game.ts`                  | Rules, bot decisions, scoring, powers, physics                   |
| `src/streets.ts`, `src/navigation.ts` | City blocks, collisions and routes around buildings |
| `src/scene.ts`                 | Three.js city, players, cues, effects, rendering                 |
| `src/cities.ts`, `src/environment.ts` | Destinations, neighborhoods, landmarks and streets |
| `src/audio.ts`                 | Short synthesized game sounds                                    |
| `src/styles.css`               | Responsive arcade UI and locally bundled fonts                   |
| `src/store.js`, `src/shell.js` | Safe storage and build label helpers                             |
| `public/`                      | Original cover, icons, manifest, and font licenses               |
| `tests/`                       | Rules and storage tests                                          |
| `docs/`                        | Production build ready for static hosting                        |

## Saved data

One local storage key, `block-kick:v1`, stores `{ muted, best }`. Best is the player's highest completed cup score. Active rounds restart after a reload. If browser storage is blocked, play and preferences work for the current session. Clearing site data resets the best score and sound preference.
