# Block Kick

2026-12-20. Open and start a three-city soccer survival cup in one tap and finish in about two minutes. One child plays seven bots on a phone or tablet. Everyone returns each round. No accounts, network play, ads or remote assets.

## Screens and controls

Design first for a child holding an 8-inch tablet sideways. Keep the two main actions near the thumbs and the street ahead clear. Allow for browser bars and safe areas. The installed app requests landscape. In a browser, portrait stays playable and rotation keeps the current round.

Use the available viewport to frame more of the street as the screen grows. Keep number 7, the orange ball and the next turn legible. Check a common opening scene on a wide phone, a small tablet, a large tablet and a computer. Keep the touch controls usable when a keyboard is connected.

## Flow and art direction

1. Full-bleed original cover.webp (1024 × 1536). Keep the central player, ball, and blue car visible. Use open sky for a tightly stacked, slightly tilted, enormous extruded BLOCK KICK wordmark, white then gold with thick midnight edges and blue depth. One tactile yellow Play button with triangle near bottom, quiet icon buttons for sound and how to play. Landscape is primary on phones and tablets. Split the cover between wordmark and artwork, keep controls by the thumbs and leave the view ahead clear. Suggest turning sideways on portrait touchscreens. No marketing copy. Teach in place with short illustrated tips, including kicking and chasing.
2. Full-bleed, sunny, chunky 3D city. Three intersecting avenues in each direction form 16 solid blocks around a central soccer plaza. Each city has its own ground patterns, street-level architecture, landmarks and skyline. Buildings provide cover. Cars chase down the streets and turn at corners. Cut away any building between the player and the camera. An orange number 7 with chunky dark curls, big cleats and white socks mirrors the cover. Exaggerated running limbs. In motion, keep the player in view, clearly marked, other jerseys distinct. Stylish short trails, shadows, cubic bursts. A close third-person camera follows behind the player. Drag up to run, sideways to steer, down to back up. Show edge cues for danger outside the camera view. A fixed 7 and dark curls identify the player from behind. Orange marks your ball, white dashes show where the kick goes, and gold dashes lead to a loose ball. Use red for danger. Let each knocked-out player spin and burst into colored cubes before covering the field with results. Safe areas and clear HUD for city, round, score, remaining, pause. Large lower-left drag pad, forgiving direction and auto-aim on Kick at lower right. If empty-handed, hold same button to chase nearest free ball. Offer charged powers through a lightning button opening a paused chooser. Auto-pause on background. On elimination state cause and fast-forward remaining bots to avoid waiting.
3. Show winner, standings and user's score at each break, next city action. After the third city award trophy to highest score and offer replay. Handle tied scores fairly, share trophy on exact ties. Save mute and best locally, build label in settings/help. Usable without storage. Show a clear recovery action on rendering error. Keep longest labels readable down to 320 px.

Bright, kinetic, playful. Both schemes midnight #09244c, white #ffffff, gold #ffdb34, blue #0877eb, orange #ff681f, pale #d2edff. Black Ops One display, Nunito 900 text. Beveled arcade controls, 64px minimum targets, crisp press within 100ms. Short synthesized kick, steal, pickup, knockout, victory sounds, mute toggle. Respect reduced motion. No copied assets.

## Rules and data contract

Tier 2, Vite React TS, Three.js. src/game.ts exports the following TypeScript API. Fields are required, extra internal fields allowed. All positions are world units on ground, x east and z south. A luminous boundary pulls players toward the center as the arena shrinks from radius 40 to 7. Camera forward is (sin(yaw), -cos(yaw)). Player radius ~0.65, model height ~2.1, ball radius 0.43. Car points along dx,dz. IDs equal array indices. Mutate in place. No DOM in game. Use explicit .ts extensions and erasable TS for node --test.

```ts
type Power = 'speed'|'shield'|'triple'|'thunder'|'lightning'
const powers: {id:Power, cost:number, name:string}[]
type Player = {id:number,name:string,color:string,x:number,z:number,dx:number,dz:number,moving:boolean,alive:boolean,score:number,energy:number,ball:number|null,shield:boolean,speed:number,freeze:number,armed:Power|null}
type Ball = {x:number,z:number,vx:number,vz:number,owner:number|null,holder:number|null,hot:boolean,giant:boolean}
type Car = {x:number,z:number,dx:number,dz:number,warning:number,target:number}
type Pickup = {x:number,z:number,kind:'gift'|'trap'}
type GameEvent = {kind:'kick'|'out'|'steal'|'power'|'trap'|'win'|'pickup',x:number,z:number,text:string,player:number}
type Game = {route:number[],radius:number,yaw:number,round:number,time:number,players:Player[],balls:Ball[],cars:Car[],pickups:Pickup[],events:GameEvent[],winner:number|null,cause:string}
type Input = {x:number,z:number,kick:boolean,chase:boolean}
function createGame(round?:number,previous?:Game):Game
function step(game:Game,input:Input,dt:number):void
function usePower(game:Game,power:Power,targets?:number[]):boolean
function aim(game:Game):{x:number,z:number}
```
Example createGame(1) has time 0, player 0 named You, orange #ff681f at (0,22), facing up (0,-1), score 0, energy 0, ball 0. Each new cup samples three distinct zero-based indices into src/cities.ts. For example, [0,1,2] visits Houston, Barcelona and London. Each entry includes name, country and flag. src/environment.ts creates a disposable Three.js group for each city. createGame(2,prev) carries points and energy. UI advances fixed 1/60 second steps, input normalized x,z, kick true for one tick, chase held. UI owns clearing events after renderer has seen them once per frame. Event player is affected player ID, text short feedback for player 0, empty for no message. cause explains user elimination. winner is survivor ID. Timers seconds remaining, aim is unit direction for user's next kick. Power costs 1/2/3/4/6 per order above. Speed burst, one-hit shield, triple shot, giant piercing shot, pick up to two live rivals for instant lightning. Lightning chooser can use jersey colors and names. No score cost.

src/scene.ts exports createScene(canvas:HTMLCanvasElement) returning {draw(game:Game,dt:number):void,dispose():void}. Scene handles resize, rendering, cues and visual effects. UI owns animation loop, scene lifetime, audio, overlays, and controls. UI calls draw with real seconds and dt 0 for paused redraws. Coordinate changes via manager.

One round ends on one survivor (+3 points). Hits eliminate (+1 point and energy for shooter), car hits eliminate. Shoot forward with generous aim assistance, then physically retrieve. A free slow ball is stealable, previous owner loses one point and one unused energy once, each floored at zero. Make bots fallible and fun. Visible gifts and distinct trap pickups, avoid instant unfair losses. All rounds must converge via escalating pursuit. No premature time cutoff with multiple survivors.

## References
- Use contact pickups and recognizable traps per [item interactions](https://www.nintendo.com/eu/media/downloads/games_8/emanuals/nintendo_ds_21/Manual_NintendoDS_MarioKartDS_EN.pdf).
- Hits charge powers per [Supercell](https://support.supercell.com/brawl-stars/en/articles/brawler-traits-7.html).
- Use shapes as well as color for cues per [accessibility guidance](https://gameaccessibilityguidelines.com/give-a-clear-indication-that-interactive-elements-are-interactive/).
- Batch voxels per [Three.js](https://threejs.org/docs/pages/InstancedMesh.html) and cap resolution for mobile.
