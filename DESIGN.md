# Block Kick

2026-12-20. Choose a home team and play a three-city soccer survival cup. Allow time to find opponents before the ring closes in. One child plays seven bots on a phone or tablet. Everyone returns each round. No accounts, network play, ads or remote assets.

## Screens and controls

Design first for a child holding an 8-inch tablet sideways. Keep the two main actions near the thumbs and the pitch ahead clear. Allow for browser bars and safe areas. On mobile and in the installed app, keep the game in landscape. Request native landscape lock on the first gesture. If the viewport goes tall, rotate the same game surface and its dialogs to match the last landscape side. Keep the match, tilt calibration and camera framing. Remap the joystick and safe areas, and release held inputs after a turn. Desktop windows without touch keep their natural layout.

Use the available viewport to frame more of the pitch as the screen grows. Keep number 7, the matching ball and the next turn legible. Check a common opening scene on a wide phone, a small tablet, a large tablet and a computer. Keep the touch controls usable when a keyboard is connected.

## Flow and art direction

1. Full-bleed original cover.webp (1024 × 1536). Keep the central player, ball, and blue car visible. Use open sky for a tightly stacked, slightly tilted, enormous extruded BLOCK KICK wordmark, white then gold with thick midnight edges and blue depth. One tactile yellow Play button with triangle near bottom, quiet icon buttons for sound and how to play. Landscape is primary on phones and tablets. Split the cover between wordmark and artwork, keep controls by the thumbs and leave the view ahead clear. No marketing copy. Teach in place with short illustrated tips, including kicking and chasing.
2. A broad, gently rolling soccer pitch with stripes and white lines. Place the host city's architecture and landmarks outside play. Use the same terrain height for the pitch, player, ball and shadows. Weather by venue includes rain, snow, sun and sunset. Keep weather visual so the rules stay consistent. A number 7 in the chosen team colors with chunky dark curls, big cleats and white socks mirrors the cover. Exaggerated running limbs. In motion, keep the player in view, clearly marked, other jerseys distinct. Stylish short trails, shadows, cubic bursts. A close third-person camera follows behind the player. Drag up to run, sideways to steer, down to back up. Touch is the default. Tilt asks for motion access only from a user tap, centers on the first reading and uses small movements to turn. Tilt runs forward automatically and stops inside a safe goal while the device is level. A manual input overrides automatic movement. Leave motion and permission state out of saved settings. Show edge cues for danger outside the camera view. A fixed 7 and dark curls identify the player from behind. Your jersey color marks your ball, white dashes show where the kick goes, and gold dashes lead to a loose ball. Use red for danger. Let each knocked-out player spin and burst into colored cubes before covering the field with results. Safe areas and clear HUD for city, round, score, remaining, pause. Large lower-left drag pad, forgiving direction and auto-aim on Kick at lower right. If empty-handed, hold same button to chase nearest free ball. Offer charged powers through a lightning button opening a paused chooser. Auto-pause on background. On elimination, explain the cause and follow a survivor at normal speed. Offer a player switch and optional fast-forward.
3. Choose from 60 home cities. Each has a flag, country and two kit colors. Houston is the default. The 24 venue indices are stable and independent of team choice. Opponents keep their cities throughout the cup. Use a small rotating map with a yellow arrow for the current view, dots for other players and diamonds for live cars and a cyan net for the safe goal. Amber cars count down, red cars are dangerous and frozen cars are safe.
4. Show winner, standings and user's score at each break, next city action. After the third city award trophy to highest score and offer replay. Handle tied scores fairly, share trophy on exact ties. Save mute and best locally, build label in settings/help. Usable without storage. Show a clear recovery action on rendering error. Keep longest labels readable down to 320 px.

Bright, kinetic, playful. Both schemes midnight #09244c, white #ffffff, gold #ffdb34, blue #0877eb, orange #ff681f, pale #d2edff. Black Ops One display, Nunito 900 text. Beveled arcade controls, 64px minimum targets, crisp press within 100ms. Short synthesized kick, steal, pickup, knockout, victory sounds, mute toggle. Respect reduced motion. No copied assets.

## Rules and data contract

Tier 2, Vite React TS, Three.js. src/game.ts exports the following TypeScript API. Fields are required, extra internal fields allowed. All positions are world units on ground, x east and z south. A luminous boundary pulls players toward the center as the arena shrinks from radius 106 to 7. Camera forward is (sin(yaw), -cos(yaw)). Player radius ~0.65, model height ~2.1, ball radius 0.43. Car points along dx,dz. IDs equal array indices. Mutate in place. No DOM in game. Use explicit .ts extensions and erasable TS for node --test.

```ts
type Power =
  | "recall"
  | "magnet"
  | "ice"
  | "pulse"
  | "ghost"
  | "speed"
  | "shield"
  | "triple"
  | "thunder"
  | "lightning";
const powers: { id: Power; cost: number; name: string }[];
type Player = {
  id: number;
  team: number;
  magnet: number;
  ghost: number;
  name: string;
  color: string;
  x: number;
  z: number;
  dx: number;
  dz: number;
  moving: boolean;
  alive: boolean;
  score: number;
  energy: number;
  ball: number | null;
  shield: boolean;
  speed: number;
  freeze: number;
  armed: Power | null;
};
type Ball = {
  x: number;
  z: number;
  vx: number;
  vz: number;
  owner: number | null;
  holder: number | null;
  hot: boolean;
  giant: boolean;
};
type Car = {
  x: number;
  z: number;
  dx: number;
  dz: number;
  warning: number;
  target: number;
};
type Pickup = {
  x: number;
  z: number;
  kind: "gift" | "trap";
  arm?: number;
  life?: number;
};
type GameEvent = {
  kind: "kick" | "out" | "steal" | "power" | "trap" | "win" | "pickup";
  x: number;
  z: number;
  text: string;
  player: number;
};
type Game = {
  goal: { x: number; z: number; remaining: number } | null;
  watch: number;
  ice: number;
  route: number[];
  radius: number;
  yaw: number;
  round: number;
  time: number;
  players: Player[];
  balls: Ball[];
  cars: Car[];
  pickups: Pickup[];
  events: GameEvent[];
  winner: number | null;
  cause: string;
};
type Input = {
  x: number;
  z: number;
  kick: boolean;
  chase: boolean;
  auto?: boolean;
};
function createGame(round?: number, previous?: Game, team?: number): Game;
function step(game: Game, input: Input, dt: number): void;
function usePower(game: Game, power: Power, targets?: number[]): boolean;
function aim(game: Game): { x: number; z: number };
```

Example createGame(1) has time 0, player 0 representing Houston in orange #ff681f at (0,66), facing up (0,-1), score 0, energy 0, ball 0. Each new cup samples three distinct zero-based indices into src/cities.ts. For example, [0,1,2] visits Houston, Barcelona and London. Each entry includes name, country and flag. src/environment.ts creates a disposable Three.js group for each city. createGame(2,prev) carries points and energy. UI advances fixed 1/60 second steps, input normalized x,z, kick true for one tick, chase held. UI owns clearing events after renderer has seen them once per frame. Event player is affected player ID, text short feedback for player 0, empty for no message. cause explains user elimination. winner is survivor ID. Timers seconds remaining, aim is unit direction for user's next kick. The ten power costs and purchase checks live in src/game.ts. Ball Recall, Gift Magnet, Freeze Cars, Stun Pulse and Ghost Run join speed, shield, triple kick, thunderball and lightning. Lightning chooser can use jersey colors and names. No score cost.

src/scene.ts exports createScene(canvas:HTMLCanvasElement) returning {draw(game:Game,dt:number):void,dispose():void}. Scene handles resize, rendering, cues and visual effects. UI owns animation loop, scene lifetime, audio, overlays, and controls. UI calls draw with real seconds and dt 0 for paused redraws.

One round ends on one survivor (+3 points). Hits eliminate (+1 point and energy for shooter), car hits eliminate. Shoot forward with generous aim assistance, then physically retrieve. A free slow ball is stealable, previous owner loses one point and one unused energy once, each floored at zero. Make bots fallible and fun. Gifts appear across the field. Only moving cars drop traps. Each trap blinks harmlessly before it arms and expires after 16 seconds. The first player inside the goal starts a shared 11-second timer. Anyone inside is safe but cannot attack. The goal moves to a new edge after expiry and retires when the radius falls to 18. All rounds must converge via escalating pursuit. No premature time cutoff with multiple survivors.

## References

- Use contact pickups and recognizable traps per [item interactions](https://www.nintendo.com/eu/media/downloads/games_8/emanuals/nintendo_ds_21/Manual_NintendoDS_MarioKartDS_EN.pdf).
- Hits charge powers per [Supercell](https://support.supercell.com/brawl-stars/en/articles/brawler-traits-7.html).
- Use shapes as well as color for cues per [accessibility guidance](https://gameaccessibilityguidelines.com/give-a-clear-indication-that-interactive-elements-are-interactive/).
- Batch voxels per [Three.js](https://threejs.org/docs/pages/InstancedMesh.html) and cap resolution for mobile.
