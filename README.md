# Kick Him in the Face!

[Play on GitHub Pages](https://micahfcb.github.io/kick-him-in-the-face/)

A three-city football survival cup for phones and tablets. One player, 15 bots, and a city full of trouble. Choose one of 60 cities to represent. Each cup visits three different venues from 24 cities worldwide. The top corner shows where you are playing. The highest total score takes the trophy. Players who tie share it.

Hold your phone or tablet sideways. If the phone switches to portrait, the game keeps a landscape view and the round continues.

Swipe the globe or jersey to browse 60 teams from 33 football countries. The arrows and the left and right keys follow the same order. Follow a geographic loop that keeps each country's cities together. Houston is the default. From there, go left to Dallas or right to Miami. Gold marks the country, and the dot on the close-up map shows the city. Use **Find a city** to jump straight to a team.

Before kickoff, choose **Easy**, **Medium** or **Hard** under **Difficulty**. Easy gives you more time to dodge. Medium rivals aim ahead of moving players and avoid traps. Hard rivals react sooner, shoot more often and spot danger farther away. The level stays the same for the whole cup. The game remembers it next time.

At kickoff, an original instrumental called *Sunny Side of the Pitch* starts playing. Pause or open Powers to pause the music. The speaker button controls both music and sound effects.

All 15 rivals can collect gold presents and spend their own energy. A gold bolt appears above a nearby rival when they use a power. They can grow, shrink, shield themselves, sprint, attract presents, recall balls and kick powered shots. Their powers cost the same as yours and leave their scores intact. Only you can use Lightning Strike, Stun Pulse, Slow Motion, Hand Laser and Mini Balls.

Drag the blue pad up to run, sideways to turn, or down to back up. The camera follows behind your player. When you run into the edge, the game helps you turn along it. Your ball matches your team jersey. Follow the white line and tap **Kick** to shoot. Hold **Chase** to follow the gold path to a loose ball. Your other thumb can rest on the pad. Push the pad firmly in a new direction to take over. Choose **Tilt** before playing or while paused to run automatically. Hold the device steady while it centers, then lower one side to turn. Tap **Center** to reset your grip. The pad still works. If the device has no usable motion sensor or permission is denied, use **Touch**.

Choose **Wheel** before kickoff or while paused. Hold the wheel to run, turn it with your thumb to steer, and turn the yellow marker to the bottom to back up. Let go to stop.

**Cup points** stay with you across all three cities. You earn one point for each knockout or vehicle you destroy. Finish first, second or third to earn an extra 3, 2 or 1 points. Getting hit or losing your ball never costs points.

**Energy** buys powers for the current city. Collect a gold present for two energy. A knockout or wreck gives you one energy too. Tap the lightning button to pause and choose a power. Spending energy keeps your score intact. Everyone starts the next city with zero energy and no active powers.

Cars count down in amber before turning red. Dodge vehicles and the traps they shoot. A rival pulls the leg back for half a second before a kick, so step aside. Planes drop traps and aim lasers. If you keep running along the edge, a plane aims ahead of you. Move out of the warning circle before the beam lifts you off the pitch. Frozen cars are safe. A shrinking magic circle pulls everyone toward the action. Everyone returns in the next city.

The rolling field stays open. Buildings and landmarks sit beyond the sidelines. Each venue has sunshine, sunset, rain or snow. Clouds drift across the stadium unless you enable reduced motion. Three cyan goals offer shelter. Each gives everyone inside 11 seconds of shared safety from the first entry. Leave to kick. Used goals move, and fewer remain as the ring shrinks.

Watch for a flash at your boot when you kick. The cel-shaded players cartwheel after a ball hit, slip on traps and pedal their feet in midair after a car hit. Your device’s reduced motion setting turns off the big spins and jumps.

**Aim ahead.** A marker on the grass shows where a running rival will meet your ball. Turn toward it and kick when the aim turns gold.

**Watch the sky.** A parachute brings three presents early in every city, and more follow. The map shows where it will land.

**Save up.** Tap a power that costs too much to mark it with a star. The energy button fills up and lights when you can afford it.

The first time you need a control, a hand shows how to use it. If your device has an English voice installed, the game also says short hints and warnings.

From the second city, the cup leader wears a crown, and rivals chase them. Rivals also become a little gentler or sharper to match you, within the level you chose.

The yellow map arrow points forward. Dots are rivals, red diamonds are dangerous cars and blue nets are safe goals. Tap the map or press M to hide or show it. If you get knocked out, watch another team, switch players or press the big arrows to play eight times faster. A picture shows what knocked you out.

On a keyboard, use the arrows or WASD to move, Space to kick or chase, E to open the paused power chooser, and Escape to pause or close a menu. Hold Space to chase a loose ball. Tab and Enter choose menu buttons. Keyboard hints appear when you use a keyboard or mouse. Touching the screen hides them. Touch controls remain available with a keyboard connected. The game also pauses in the background. Sound and best score save locally when storage is available. No accounts, remote assets, ads, or network play.

The paused **Powers** menu shows all 20 powers in four rows of five. Sweep removes traps and incoming trap shots. Force Field protects you for eight seconds. Warp moves you to a fresh goal. Gift Rush places two extra presents on the pitch. Slow Motion slows rivals and hazards for seven seconds.

- **Boomerang** costs 3 energy. Kick as usual and the ball flies back to you. Only the outward kick can knock someone out. If you pick up another ball, the first one stops coming back.
- **Giant** costs 4 energy. Reach farther to collect gifts and balls. One hit brings you back to normal size.
- **Tiny** costs 2 energy. Run 25% faster and present a smaller target. Both size powers last up to eight seconds and replace each other.
- **Hand Laser** costs 4 energy. It locks onto the nearest rival in clear range. A goal can break the lock before the beam hits.
- **Mini Balls** costs 3 energy. Five shots spread out from your hands and can hit up to two rivals.

Hand shots fire when you tap the power. You can fire with or without a football and keep any ball you have.

## Development

Use the Node version in `.tool-versions`. `npm run power-icons` also needs `cwebp`.

```sh
npm install
npm run dev
npm test
npm run build
npm run icons
npm run power-icons
```

`npm run build` type-checks and writes `docs/`, the static site output. All paths support a repository subdirectory. No service worker is installed. The build label is in the help and pause dialogs.

Built with React, TypeScript, Vite, and Three.js. The title screen uses a still staged in the game’s 3D renderer. The artwork and fonts are bundled locally. Font licenses are included. See `DESIGN.md` for the rules and module contract.

The game loads the 64-second music loop on the first unmuted kickoff or when you enable sound during play. To regenerate the track, use the Node and FFmpeg commands in `scripts/stadium-groove.cjs`.

## Geography

The game bundles simplified [Natural Earth map units](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_map_units.geojson) and city coordinates from [Natural Earth populated places](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_populated_places_simple.geojson). Both datasets are [public domain](https://www.naturalearthdata.com/about/terms-of-use/). The map uses approximate borders and coastlines. England and Scotland have separate teams and highlights.

## Project files

| Path | Purpose |
| --- | --- |
| `src/App.tsx`, `src/main.tsx` | Chooses the screen and keeps settings and steering |
| `src/game.ts` | Public entry to the simulation |
| `src/game/` | Rules without rendering or DOM: one module per concern, such as `aiming`, `rivals`, `skill`, `crates`, `powers`, `shelters`, `cars` and `tick`. Types and power costs are in `types.ts` |
| `src/loop/` | Animation loop, match state, input, coach hints, voice lines and event feedback, without React |
| `src/ui/` | Cover, HUD, controls, power sheet, results, dialogs, loading of parts and preferences |
| `src/scene.ts` | Public entry to the 3D match |
| `src/scene/` core | `mood`, `light`, `toon`, `glsl`, `pipeline`, `quality`, `shadows`, `batch` and `warm-up`: one light, one material family, quality steps |
| `src/scene/venue*`, `pitch`, `weather`, `src/environment.ts`, `src/sky.ts` | Turf, stadium, crowd, landmarks, sky and weather |
| `src/scene/cast*`, `players`, `balls`, `src/athlete.ts`, `src/kit.ts`, `src/comedy.ts`, `src/gait.ts` | Footballers, kits, balls, strides and knockout poses |
| `src/scene/action*`, `cars`, `goals`, `guides`, `beacons`, `moments`, `camera` | Vehicles, effects, cues, camera and the trophy show |
| `src/vehicles.ts`, `src/aerial.ts`, `src/gift.ts`, `src/wreck.ts`, `src/hand-shots.ts`, `src/effects.ts` | Models and effects for vehicles, aircraft, presents and hand powers |
| `src/motion.ts`, `src/navigation.ts`, `src/field.ts` | Steering, edge assistance, boundary, terrain and weather by city |
| `src/TeamPicker.tsx`, `src/Globe.tsx`, `src/atlas.ts`, `src/world.json` | Team carousel, globe, city coordinates and country outlines |
| `src/PowerIcon.tsx`, `src/SportsIcon.tsx`, `src/Jersey.tsx`, `src/MiniMap.tsx`, `src/SteeringWheel.tsx` | Illustrations, shirt preview, field map and wheel |
| `src/voice.ts`, `src/audio.ts`, `src/music.ts` | Spoken lines, synthesized effects, sound controls and match music |
| `src/orientation.ts`, `src/steering.ts`, `src/wheel.ts`, `src/buttonInput.ts` | Landscape lock, tilt, wheel and press feedback |
| `src/store.js`, `src/shell.js` | Safe storage and build label helpers |
| `scripts/` | Icon sizes, power pictures for the pitch and the music generator |
| `public/` | Cover, icons, manifest, music and font licenses |
| `tests/` | Rules, movement, input, interface, rendering and storage tests |
| `docs/` | Production build for static hosting |

## Saved data

Where the browser shares storage with the old URL, the game imports the previous save on first use. The new key `kick-him-in-the-face:v1` stores `{ muted, best, team, difficulty }`. Older saves default to Easy and keep the selected city, sound setting and best score. Best is the player's highest completed cup score. Active rounds restart after a reload. If browser storage is blocked, play and preferences work for the current session. Clearing site data resets the best score, selected team, difficulty and sound preference.
