# Kick Him in the Face!

[Play on GitHub Pages](https://micahfcb.github.io/kick-him-in-the-face/)

A three-city football survival cup for phones and tablets. One player, 15 bots, and a city full of trouble. Choose one of 60 cities to represent. Each cup visits three different venues from 24 cities worldwide. The top corner shows where you are playing. The highest total score takes the trophy. Players who tie share it.

Hold your phone or tablet sideways. If the phone switches to portrait, the game keeps a landscape view and the round continues.

Swipe the globe or jersey to browse 60 teams from 33 football countries. The arrows and the left and right keys follow the same order. Follow a geographic loop that keeps each country's cities together. Houston is the default. From there, go left to Dallas or right to Miami. Gold marks the country, and the dot on the close-up map shows the city. Use **Find a city** to jump straight to a team.

Before kickoff, choose **Easy**, **Medium** or **Hard** under **Difficulty**. Easy gives you more time to dodge. Medium rivals aim ahead of moving players and avoid traps. Hard rivals react sooner, shoot more often and spot danger farther away. The level stays the same for the whole cup. The game remembers it next time.

At kickoff, an original instrumental called *Sunny Side of the Pitch* starts playing. Pause or open Powers to pause the music. The speaker button controls both music and sound effects.

All 15 rivals can collect gold presents and spend their own energy. A gold bolt appears above a nearby rival when they use a power. They can grow, shrink, shield themselves, sprint, attract presents, recall balls and kick powered shots. Their powers cost the same as yours and leave their scores intact. Only you can use Lightning Strike, Stun Pulse, Slow Motion, Hand Laser and Mini Balls.

Drag the blue pad up to run, sideways to turn, or down to back up. The camera follows behind your player. When you run into the edge, the game helps you turn along it. Your ball matches your team jersey. Follow the white line and tap **Kick** to shoot. Release the joystick and hold **Chase** to follow the gold path to a loose ball. Choose **Tilt** before playing or while paused to run automatically. Hold the device steady while it centers, then lower one side to turn. Tap **Center** to reset your grip. The pad still works. If the device has no usable motion sensor or permission is denied, use **Touch**.

Choose **Wheel** before kickoff or while paused. Hold the wheel to run, turn it with your thumb to steer, and turn the yellow marker to the bottom to back up. Let go to stop.

**Cup points** stay with you across all three cities. You earn one point for each knockout or vehicle you destroy. Finish first, second or third to earn an extra 3, 2 or 1 points. Getting hit or losing your ball never costs points.

**Energy** buys powers for the current city. Collect a gold present for two energy. A knockout or wreck gives you one energy too. Tap the lightning button to pause and choose a power. Spending energy keeps your score intact. Everyone starts the next city with zero energy and no active powers.

Cars count down in amber before turning red. Dodge vehicles and the traps they shoot. Planes drop traps and aim lasers. Move out of the warning circle before the beam lifts you off the pitch. Frozen cars are safe. A shrinking magic circle pulls everyone toward the action. Everyone returns in the next city.

The rolling field stays open. Buildings and landmarks sit beyond the sidelines. Each venue has sunshine, sunset, rain or snow. Clouds drift across the stadium unless you enable reduced motion. Three cyan goals offer shelter. Each gives everyone inside 11 seconds of shared safety from the first entry. Leave to kick. Used goals move, and fewer remain as the ring shrinks.

Watch for a flash at your boot when you kick. The cel-shaded players cartwheel after a ball hit, slip on traps and pedal their feet in midair after a car hit. Your device’s reduced motion setting turns off the big spins and jumps.

The yellow map arrow points forward. Dots are rivals, red diamonds are dangerous cars and blue nets are safe goals. Tap the map or press M to hide or show it. If you get knocked out, watch another team, switch players or fast-forward to the finish.

On a keyboard, use the arrows or WASD to move, Space to kick or chase, E to open the paused power chooser, and Escape to pause or close a menu. Hold Space to chase a loose ball. Tab and Enter choose menu buttons. Keyboard hints appear when you use a keyboard or mouse. Touching the screen hides them. Touch controls remain available with a keyboard connected. The game also pauses in the background. Sound and best score save locally when storage is available. No accounts, remote assets, ads, or network play.

The paused **Powers** menu shows all 20 powers in four rows of five. Sweep removes traps and incoming trap shots. Force Field protects you for eight seconds. Warp moves you to a fresh goal. Gift Rush places two extra presents on the pitch. Slow Motion slows rivals and hazards for seven seconds.

- **Boomerang** costs 3 energy. Kick as usual and the ball flies back to you. Only the outward kick can knock someone out. If you pick up another ball, the first one stops coming back.
- **Giant** costs 4 energy. Reach farther to collect gifts and balls. One hit brings you back to normal size.
- **Tiny** costs 2 energy. Run 25% faster and present a smaller target. Both size powers last up to eight seconds and replace each other.
- **Hand Laser** costs 4 energy. It locks onto the nearest rival in clear range. A goal can break the lock before the beam hits.
- **Mini Balls** costs 3 energy. Five shots spread out from your hands and can hit up to two rivals.

Hand shots fire when you tap the power. You can fire with or without a football and keep any ball you have.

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

Built with React, TypeScript, Vite, and Three.js. The title screen uses a still staged in the game’s 3D renderer. The artwork and fonts are bundled locally. Font licenses are included. See `DESIGN.md` for the rules and module contract.

The game loads the 64-second music loop on the first unmuted kickoff or when you enable sound during play. To regenerate the track, use the Node and FFmpeg commands in `scripts/stadium-groove.cjs`.

## Geography

The game bundles simplified [Natural Earth map units](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_map_units.geojson) and city coordinates from [Natural Earth populated places](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_populated_places_simple.geojson). Both datasets are [public domain](https://www.naturalearthdata.com/about/terms-of-use/). The map uses approximate borders and coastlines. England and Scotland have separate teams and highlights.

## Project files

| File                                    | Purpose                                                          |
| --------------------------------------- | ---------------------------------------------------------------- |
| `src/App.tsx`                           | Screens, input, fixed-step game loop, dialogs, local preferences |
| `src/buttonInput.ts`                     | Press feedback for touch, mouse and keyboard                   |
| `src/TeamPicker.tsx`, `src/atlas.css`    | Team carousel, swipe gestures and city search                    |
| `src/Globe.tsx`, `src/world.json`         | Rotating globe, country outlines and close-up map                   |
| `src/atlas.ts`                          | Team city coordinates, country groups and regions                |
| `src/game.ts`                           | Rules, bot decisions, scoring, powers, physics                   |
| `src/hand-shots.ts`                     | Hand laser and mini football effects                             |
| `src/visual-scale.ts`                   | Normal and giant ball dimensions                                  |
| `src/field.ts`, `src/navigation.ts`     | Pitch elevation, weather and boundary                            |
| `src/motion.ts`                         | Steering, edge assistance and distance-based strides             |
| `src/sky.ts`, `src/cel.ts`              | Drifting clouds, cel shading and player outlines               |
| `src/comedy.ts`, `src/effects.ts`       | Knockout poses, stars and kick arcs                               |
| `src/scene.ts`                          | Three.js city, players, cues, effects, rendering                 |
| `src/cities.ts`, `src/environment.ts`   | Teams, host cities and pitch scenery                             |
| `src/MiniMap.tsx`, `src/minimap.css`    | Rotating field map and visibility toggle                         |
| `src/orientation.ts`                    | Landscape lock, fallback rotation and input axes                 |
| `src/athlete.ts`, `src/kit.ts`          | Player skeleton, mesh, uniforms and animation                    |
| `src/Jersey.tsx`                         | Team shirt preview with matching colors and lettering           |
| `src/cover.css`                          | Title layout, cover crop and controls                            |
| `src/vehicles.ts`, `src/aerial.ts`      | Vehicles, aircraft, incoming shots and laser warnings            |
| `src/wheel.ts`, `src/SteeringWheel.tsx` | Wheel input and touch controls                                   |
| `src/steering.ts`                       | Optional motion controls and calibration                         |
| `src/PowerIcon.tsx`, `src/SportsIcon.tsx` | Power, help and trophy illustrations                             |
| `src/audio.ts`, `src/music.ts`          | Synthesized effects, shared sound controls and match music        |
| `src/styles.css`                        | Responsive sports UI and locally bundled fonts                   |
| `src/store.js`, `src/shell.js`          | Safe storage and build label helpers                             |
| `public/`                               | Original cover, icons, manifest, and font licenses               |
| `tests/`                                | Rules, movement, rendering, input and storage tests              |
| `docs/`                                 | Production build ready for static hosting                        |

## Saved data

Where the browser shares storage with the old URL, the game imports the previous save on first use. The new key `kick-him-in-the-face:v1` stores `{ muted, best, team, difficulty }`. Older saves default to Easy and keep the selected city, sound setting and best score. Best is the player's highest completed cup score. Active rounds restart after a reload. If browser storage is blocked, play and preferences work for the current session. Clearing site data resets the best score, selected team, difficulty and sound preference.
