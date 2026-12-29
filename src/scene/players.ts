import * as T from "three";
import { athleteDetail, makeAthlete } from "../athlete.ts";
import { teams } from "../cities.ts";
import { reactionPose, stillPose, type Reaction } from "../comedy.ts";
import { KICK_ARC_TIME, type comicEffects } from "../effects.ts";
import { ground } from "../field.ts";
import { cupLeader, playerScale, type Player } from "../game.ts";
import {
  athleteShadows,
  contactGeometry,
  contactMaterial,
} from "../ground-contact.ts";
import { Batch } from "./batch.ts";
import { crownGeometry, dizzyGeometry, standRing } from "./cast-extras.ts";
import { facePicture } from "./cast-faces.ts";
import { advance, live, moves, notice, rejoice, tumble, type Moves } from "./cast-motion.ts";
import { AT } from "./cast-poses.ts";
import type { Frame } from "./frame.ts";
import type { Particles } from "./particles.ts";
import { gold, ringGeometry, ringMaterial, swatch, white } from "./parts.ts";
import { release } from "./release.ts";
import type { ShadowMaterials } from "./shadows.ts";
import { glass, inTheWay, letTumbleRead, LOOSE_BALL_DELAY, openSight } from "./sight.ts";
import { addHooks, inkMaterial, toon, type ToonMaterial } from "./toon.ts";

/** Beyond this distance from the camera an athlete is under 150 pixels tall. */
const FINE_DISTANCE = 17;
/** Beyond this one the silhouette line is thinner than half a pixel. */
const INK_DISTANCE = 58;

type Knockout = { age: number; burst: boolean; landed: boolean; scored: boolean; kind: Reaction };

/** One player on screen. `body.scale` and `pose` also drive the dribbled ball. */
export type Actor = ReturnType<typeof makeAthlete> & {
  root: T.Group;
  kit: string;
  moves: Moves;
  pose: Moves["pose"];
  nearby: boolean;
  knockout: Knockout | null;
  kickingFoot: T.Bone;
  boot: T.Vector3;
  bootAt: number;
  /** 0 is solid, 1 is see-through: this player hides the one we follow. */
  thin: T.IUniform<number>;
  /** Draw in front of the whole scene. */
  first: { value: boolean };
  /** For the ceremony: stand at this world height, upright, visible and full
   * size, also when knocked out. Yaw 0 looks toward -z. */
  stand(x: number, y: number, z: number, yaw: number): void;
};

export function playersView(
  scene: T.Scene,
  shadows: ShadowMaterials,
  comics: ReturnType<typeof comicEffects>,
  particles: Particles,
) {
  const actors: Actor[] = [];
  const outline = inkMaterial(),
    // A bold edge keeps the gold apart from a golden evening.
    crownEdge = inkMaterial({ width: 2.3, reach: 24 });
  const contacts = new Batch(
    scene,
    contactGeometry(),
    contactMaterial(),
    16,
    { name: "groundContact", renderOrder: 0.2 },
  );
  const standing = standRing();
  const rings = new Batch(
    scene,
    standing.geometry,
    standing.material,
    16,
    { name: "playerRing", renderOrder: 2, values: true },
  );
  const puffs = new Batch(
    scene,
    ringGeometry(0.9, 0.17),
    ringMaterial({ onTurf: true, transparent: true, valueIsOpacity: true }),
    16,
    { name: "puff", renderOrder: 2, values: true },
  );
  const crowns = new Batch(
    scene,
    crownGeometry(),
    toon({ vertexColors: true, gloss: 0.85, rim: 1.4, glow: "#ffae1a", glowPower: 0.22 }),
    1,
    { name: "crown", outline: crownEdge },
  );
  const dizzy = new Batch(
    scene,
    dizzyGeometry(),
    toon({ color: "#ffd640", gloss: 0.6, glow: "#ffb300", glowPower: 0.4 }),
    16,
    { name: "dizzyStars", outline },
  );
  const batches = [contacts, rings, puffs, crowns, dizzy];
  const spot = new T.Object3D();
  const gag = stillPose();
  const center = new T.Vector3(), boot = new T.Vector3();
  const sphere = new T.Sphere();
  let victoryStart = -1;

  function create(p: Player, accent: string): Actor {
    const root = new T.Group();
    const rig = makeAthlete(p.id, p.color, accent, outline);
    rig.mesh.customDepthMaterial = shadows.skinned;
    const thin = { value: 0 },
      first = { value: false };
    addHooks(rig.mesh.material as ToonMaterial, glass(thin));
    if (p.id === 0) inFront([rig.mesh, rig.hull], first);
    root.add(rig.body);
    // Skip the bones and nodes of everybody who is not drawn.
    const update = root.updateMatrixWorld;
    root.updateMatrixWorld = function (force) {
      if (root.visible) update.call(root, force);
    };
    scene.add(root);
    const memory = moves(p.id);
    return {
      ...rig,
      root,
      kit: p.color + accent,
      moves: memory,
      pose: memory.pose,
      nearby: true,
      knockout: null,
      kickingFoot: rig.mesh.skeleton.bones.filter((b) => b.name === "Ankle")[1]!,
      boot: new T.Vector3(),
      bootAt: Infinity,
      thin,
      first,
      stand(x, y, z, yaw) {
        root.visible = true;
        root.position.set(x, y, z);
        rig.body.position.set(0, 0, 0);
        rig.body.rotation.set(0, yaw, 0);
        rig.body.scale.setScalar(1);
        rig.hull.visible = true;
        athleteDetail(rig.mesh, true);
      },
    };
  }

  /** While `on`, models take the nearest slice of the depth range: they still
   * hide their own back, and nothing else can stand before them. */
  function inFront(models: T.Object3D[], on: { value: boolean }) {
    for (const m of models) {
      const before = m.onBeforeRender;
      m.onBeforeRender = (renderer, ...rest) => {
        before.call(m, renderer, ...rest);
        if (on.value) renderer.getContext().depthRange(0, 0.02);
      };
      m.onAfterRender = (renderer) => {
        if (on.value) renderer.getContext().depthRange(0, 1);
      };
    }
  }

  /** The body, its outline and one shadow material are shared by everybody. */
  function remove(actor: Actor) {
    scene.remove(actor.root);
    release(actor.root, new Set([outline, shadows.skinned, actor.mesh.geometry, facePicture()]));
  }

  function mark(
    batch: Batch,
    p: Player,
    y: number,
    scale: number,
    color?: T.Color,
    value?: number,
  ) {
    spot.position.set(p.x, y, p.z);
    spot.rotation.set(0, 0, 0);
    spot.scale.set(scale, 1, scale);
    spot.updateMatrix();
    batch.add(spot.matrix, color, value);
  }

  function fall(m: Actor, p: Player, { game, dt, reduce, show }: Frame) {
    const base = ground(p.x, p.z);
    let k = m.knockout;
    if (!k) {
      k = m.knockout = {
        age: 0,
        burst: false,
        landed: false,
        scored: p.id !== 0 && game.events.some((e) => e.kind === "out" && e.player === p.id && e.source === 0),
        kind: p.outBy ?? (p.lifted ? "plane" : "ball"),
      };
      if (!k.scored) comics.spawn("impact", p.x, base + 2.6, p.z);
    }
    k.age += Math.max(0, dt);
    reactionPose(k.age, k.kind, reduce, gag);
    m.root.visible = gag.t < 1;
    if (gag.t >= 1) return;
    m.root.position.set(p.x, base, p.z);
    m.body.rotation.set(
      gag.pitch,
      Math.atan2(-p.dx, -p.dz) + gag.spin,
      gag.roll,
      "YXZ",
    );
    const size = playerScale(p) * gag.scale;
    m.body.scale.setScalar(size);
    // Turn around the middle of the body, not around the boots.
    center.set(0, 1.1 * size, 0).applyEuler(m.body.rotation);
    const middle = 1.1 * size;
    m.body.position.set(-center.x, gag.height + middle - center.y, -center.z);
    tumble(m, k.kind, k.age, gag, reduce);
    if (gag.dizzy > 0) {
      spot.position.set(p.x, base + gag.height + 1.74 * size, p.z);
      spot.rotation.set(Math.sin(k.age * 5) * 0.16, k.age * 5.5, 0);
      spot.scale.setScalar(size * gag.dizzy * 1.35);
      spot.updateMatrix();
      dizzy.add(spot.matrix);
    }
    if (show) return;
    if (k.scored) letTumbleRead(k.age);
    if (gag.height < 1.2) mark(contacts, p, 0.035, size * (1 - gag.height * 0.6));
    const progress = Math.min(1, k.age / 0.5);
    if (!reduce && !k.scored && progress < 1)
      mark(puffs, p, 0.09, 1 + progress * 2.2, swatch(p.color), (1 - progress) * 0.85);
    if (!reduce && gag.sit > 0.98 && !k.landed && (!k.scored || k.age >= LOOSE_BALL_DELAY)) {
      k.landed = true;
      particles.burst(p.x, p.z, "#f4ead0", 7, 0.2);
    }
    if (!reduce && gag.t > 0.9 && !k.burst) {
      particles.burst(p.x, p.z, p.color, 14, k.kind === "plane" ? 9 : 0.8);
      particles.burst(p.x, p.z, white, 6, k.kind === "plane" ? 9 : 0.8);
      k.burst = true;
    }
  }

  function run(m: Actor, p: Player, frame: Frame, near: boolean) {
    const { game, hero, dt, elapsed, reduce, frustum, show } = frame;
    const scale = T.MathUtils.lerp(
      m.body.scale.x,
      playerScale(p),
      reduce ? 1 : 1 - Math.exp(-Math.max(0, dt) * 10),
    );
    m.body.scale.setScalar(scale);
    m.body.position.set(0, 0, 0);
    notice(m.moves, p, game);
    const yaw = advance(m.moves, p, p.x - m.root.position.x, p.z - m.root.position.z, dt);
    m.root.position.set(p.x, ground(p.x, p.z), p.z);
    m.body.rotation.set(0, yaw, 0);
    // Nobody sees the pose of a player outside the view and its shadows.
    sphere.center.copy(m.root.position);
    sphere.center.y += 1.12 * scale;
    sphere.radius = 2.6 * scale;
    m.root.visible = near || frustum.intersectsSphere(sphere);
    if (m.root.visible) {
      if (game.winner === p.id) {
        if (victoryStart < 0) {
          victoryStart = elapsed;
          comics.spawn("pickup", p.x, ground(p.x, p.z) + 2.5, p.z);
        }
        rejoice(m, m.moves, elapsed - victoryStart, reduce);
      } else {
        live(m, m.moves, p, game, dt, reduce, near);
        m.apply(m.moves.drag);
        const age = m.moves.kickTime;
        if (!show && age < KICK_ARC_TIME) {
          m.kickingFoot.localToWorld(boot.set(0, -0.045, -0.24));
          if (age <= m.bootAt || age - m.bootAt > 0.09) m.boot.copy(boot);
          if (age >= 0.018 || reduce) {
            if (!reduce && (m.bootAt < 0.018 || age <= m.bootAt)) comics.kickGrass(boot, scale);
            comics.kick(boot, m.boot, yaw, scale, age, reduce);
          }
          if (m.boot.distanceToSquared(boot) > 0.005 * scale * scale) m.boot.copy(boot);
          m.bootAt = age;
        }
      }
    }
    mark(contacts, p, 0.035, scale);
    if (show) return;
    const own = p.id === hero.id;
    mark(
      rings,
      p,
      0.065,
      (p.id === 0 ? 1.4 : 1) * (own ? 1.04 : 1) * scale,
      swatch(own ? gold : p.color),
      own ? 1 : 0,
    );
  }

  /** The crown rides on the head, tips with it, and grows a little with distance. */
  function crown(m: Actor, camera: T.Camera) {
    m.head.updateWorldMatrix(true, false);
    m.head.matrixWorld.decompose(spot.position, spot.quaternion, spot.scale);
    const far = camera.position.distanceTo(spot.position),
      size = spot.scale.y * Math.min(2, Math.max(1.4, far / 13));
    center.set(0, 0.375 * spot.scale.y, 0.012).applyQuaternion(spot.quaternion);
    spot.position.add(center);
    spot.scale.setScalar(size);
    spot.updateMatrix();
    crowns.add(spot.matrix);
  }

  return {
    actors,
    /** Dress everybody for a new round. A rig stays while its kit is the same. */
    cast(players: Player[]) {
      victoryStart = -1;
      while (actors.length > players.length) remove(actors.pop()!);
      players.forEach((p, i) => {
        const accent = teams[p.team]?.accent ?? white;
        const old = actors[i];
        if (old && old.kit !== p.color + accent) remove(old);
        if (!old || old.kit !== p.color + accent) {
          actors[i] = create(p, accent);
          return;
        }
        old.moves = moves(p.id);
        old.pose = old.moves.pose;
        old.knockout = null;
        old.bootAt = Infinity;
        old.body.scale.setScalar(1);
        old.body.position.set(0, 0, 0);
        old.body.rotation.set(0, 0, 0);
      });
    },
    draw(frame: Frame) {
      const { game, hero, camera, mood } = frame;
      openSight(frame);
      const { haze, edge, line, rim } = mood.figures;
      outline.line.value.z = line;
      outline.line.value.w = edge;
      for (const b of batches) b.begin();
      const leader = frame.show ? null : cupLeader(game), focus = game.winner ?? hero.id;
      for (const p of game.players) {
        const m = actors[p.id]!;
        // Hysteresis keeps shadows stable at the limit.
        const nearby =
          Math.hypot(p.x - hero.x, p.z - hero.z) < (m.nearby ? 33 : 29);
        if (m.nearby !== nearby) {
          m.nearby = nearby;
          athleteShadows(m.body, nearby);
        }
        if (p.alive) {
          m.knockout = null;
          run(m, p, frame, nearby);
        } else fall(m, p, frame);
        if (!m.root.visible) continue;
        // The child who is out has to see it, also behind the car that did it.
        m.first.value = !p.alive && p.id === hero.id && !frame.show;
        const { x, y, z } = m.root.position,
          tall = m.body.scale.y;
        const thin = (m.thin.value =
          p.id === focus ? 0 : inTheWay(x, y + m.body.position.y, z, 0.5 * tall, 2.2 * tall));
        const far = camera.position.distanceTo(m.root.position) / Math.max(1, m.body.scale.x);
        const { uHaze, uRimPower } = (m.mesh.material as ToonMaterial).toon;
        uHaze.value = haze;
        uRimPower.value = far < INK_DISTANCE ? 1 : rim;
        athleteDetail(m.mesh, far < FINE_DISTANCE);
        // Through a thin body its line would show the inside.
        m.hull.visible = far < INK_DISTANCE && thin < 0.1;
        if (p.alive && p.id === leader && thin < 0.5) crown(m, camera);
      }
      const winner = game.winner === null ? undefined : actors[game.winner];
      if (winner && !frame.show) {
        const lift = Math.max(0, winner.stance[AT.hip + 1]!) * winner.body.scale.y;
        openSight(frame, lift);
      }
      for (const b of batches) b.end();
    },
    dispose() {
      outline.dispose();
      crownEdge.dispose();
    },
  };
}
