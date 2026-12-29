import * as T from "three";
import { ground } from "../field.ts";
import { cupLeader, freeBall, kickLines, kickThreat, LASER_RADIUS, type Ball } from "../game.ts";
import { laserOnRimPath } from "../game/rim.ts";
import { actionKit, cell } from "./action-kit.ts";
import { clearOfControls, findEdge, newSpot, onScreen } from "./edge.ts";
import type { Frame } from "./frame.ts";
import { gold, swatch } from "./parts.ts";
import type { Actor } from "./players.ts";
import { showLooseBallArrow } from "./sight.ts";
import { strikesView } from "./strikes.ts";

const BADGE_SECONDS = 1.4,
  /** Three large pictures are read at once. More are noise. */
  CUES = 3,
  /** Room between two cues in pixels. */
  APART = 84;

/** Round pictures at the edge of the screen for what is outside the view:
 * a kick, a car or a laser first, then a rival that the player's power hit, then
 * a crate, then a loose ball. Also the
 * crown over the cup leader and the bolt over a rival that bought a power. */
export function beaconsView(scene: T.Scene) {
  const kit = actionKit(scene);
  // This view draws last, so it also sends the signs of all others.
  kit.lateSigns();
  const strikes = strikesView(kit);
  const until = new Float64Array(16);
  const spots = Array.from({ length: CUES }, () => ({ x: 0, y: 0 }));
  /** A kick stays on screen until its ball has passed. */
  const swings = new Map<number, { x: number; z: number; until: number }>();
  let used = 0;
  const spot = newSpot(),
    screen = new T.Vector3();
  const boot = cell("boot"),
    car = cell("car"),
    laser = cell("laser"),
    ball = cell("ball"),
    present = cell("present"),
    arrow = cell("arrow"),
    crown = cell("crown"),
    bolt = cell("bolt");

  function point(frame: Frame, picture: number, target: { x: number; z: number }, danger: boolean, fromGround = false) {
    if (used >= CUES) return;
    const { width, height, elapsed, reduce } = frame;
    if (findEdge(frame, target, spot).inside) {
      if (!fromGround) return;
      // The ground can leave below the frame before its lifted projection.
      spot.y = height - (width > height ? 92 : Math.min(218, height * 0.3));
    }
    let { x, y } = spot;
    for (let i = 0; i < used; i++) {
      const other = spots[i]!;
      if (Math.abs(other.x - x) < APART && Math.abs(other.y - y) < APART) {
        x = Math.max(56, Math.min(width - 56, x + (x < width / 2 ? APART : -APART)));
        if (Math.abs(other.x - x) < APART) y -= APART;
      }
    }
    if (strikes.taken(x, y, 104)) x += x < width / 2 ? 112 : -112;
    const slot = spots[used++]!;
    slot.x = x;
    slot.y = y;
    clearOfControls(frame, slot);
    const beat = reduce ? 0 : Math.max(0, Math.sin(elapsed * (danger ? 11 : 5)));
    const size = (danger ? 78 : 62) + beat * (danger ? 12 : 5);
    // The arrow sits outside the picture and points at the thing itself.
    const { ax, ay } = spot;
    const reach = size * 0.5 + 11 + beat * 5;
    if (fromGround) {
      // Leave room for the whole arrow, even when the danger is far to one side.
      const half = size * 0.5;
      slot.x = T.MathUtils.clamp(slot.x, Math.max(half, 18 - ax * reach), width - Math.max(half, 18 + ax * reach));
      slot.y = T.MathUtils.clamp(slot.y, Math.max(half, 18 - ay * reach), height - Math.max(half, 18 + ay * reach));
    }
    ({ x, y } = slot);
    onScreen(kit, frame, arrow, x + ax * reach, y + ay * reach, 36, Math.atan2(-ax, -ay), swatch(danger ? "#ff4a38" : gold));
    onScreen(kit, frame, picture, x, y, size);
  }

  function threats(frame: Frame) {
    const { game, hero, elapsed } = frame;
    for (const p of game.players) {
      if (p.id === hero.id || !p.alive || p.windup <= 0) continue;
      if (!kickLines(p).some((d) => kickThreat(p, hero, d))) continue;
      let s = swings.get(p.id);
      if (!s) swings.set(p.id, (s = { x: 0, z: 0, until: 0 }));
      s.x = p.x;
      s.z = p.z;
      s.until = elapsed + p.windup + 0.45;
    }
    for (const [id, s] of swings) {
      if (s.until < elapsed) swings.delete(id);
      else point(frame, boot, s, true);
    }
    if (swings.size) return;
    const coming = (b: Ball) => {
      const dx = hero.x - b.x,
        dz = hero.z - b.z,
        speed = Math.hypot(b.vx, b.vz);
      const along = (dx * b.vx + dz * b.vz) / speed;
      return along > 0 && along < 24 && Math.abs(dx * b.vz - dz * b.vx) / speed < 2.2;
    };
    for (const b of game.balls)
      if (b.hot && b.owner !== hero.id && coming(b)) {
        point(frame, boot, b, true);
        return;
      }
  }

  return {
    strikes,
    /** Mark a rival that bought a power. */
    badge(player: number, elapsed: number) {
      if (player > 0 && player < until.length) until[player] = elapsed + BADGE_SECONDS;
    },
    reset() {
      until.fill(0);
      swings.clear();
      strikes.reset();
    },
    draw(frame: Frame, actors: Actor[]) {
      const { game, hero, camera, elapsed, height, reduce, show } = frame;
      used = 0;
      if (!show && game.winner === null) {
        if (hero.alive) {
          threats(frame);
          // Only a danger near the player hands its sign over to the edge.
          const handsOver: { x: number; z: number }[] = [];
          const warn = (picture: number, danger: { x: number; z: number }) => {
            handsOver.push(danger);
            if (kit.signs.outOfView(frame, danger.x, danger.z)) point(frame, picture, danger, true, true);
          };
          for (const s of game.shots)
            if (
              s.kind === "laser" &&
              (Math.hypot(s.tx - hero.x, s.tz - hero.z) < LASER_RADIUS + 6 ||
                laserOnRimPath(game, hero, s))
            ) {
              warn(laser, { x: s.tx, z: s.tz });
              break;
            }
          if (game.ice <= 0) {
            let near: { x: number; z: number } | null = null,
              best = 20;
            for (const c of game.cars) {
              const d = Math.hypot(c.x - hero.x, c.z - hero.z);
              if (c.warning > 0 || d >= best) continue;
              best = d;
              near = c;
            }
            if (near) warn(car, near);
          }
          kit.signs.ground(frame, (x, z) => handsOver.some((place) => place.x === x && place.z === z));
          used += strikes.marks(frame, CUES - used);
          const crate = game.crates[0];
          if (crate) point(frame, present, crate, false);
          const loose = hero.ball === null && game.players[0]?.alive ? freeBall(game, hero) : undefined;
          if (loose && showLooseBallArrow()) point(frame, ball, loose, false);
        }
        if (!hero.alive) kit.signs.ground(frame, () => false);
        const unit = (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) / height;
        for (let i = 1; i < actors.length; i++) {
          const rival = game.players[i],
            left = until[i]! - elapsed;
          if (!rival?.alive || left <= 0 || Math.hypot(rival.x - hero.x, rival.z - hero.z) >= 38) continue;
          const y = ground(rival.x, rival.z) + 2.3 * actors[i]!.body.scale.x + 0.8,
            pop = reduce ? 1 : Math.min(1, (BADGE_SECONDS - left) * 8, left * 6);
          screen.set(rival.x, y, rival.z);
          kit.signs.face(bolt, rival.x, y, rival.z, unit * 46 * pop * camera.position.distanceTo(screen), swatch("#ffcf3f"));
        }
        const leader = cupLeader(game);
        if (leader !== null && leader !== hero.id) {
          const p = game.players[leader]!,
            far = Math.hypot(p.x - hero.x, p.z - hero.z);
          // The crown on the head is enough from nearby.
          if (p.alive && far > 9) {
            const y = ground(p.x, p.z),
              size = T.MathUtils.clamp(far * 0.06, 0.8, 3.6),
              bob = reduce ? 0 : Math.sin(elapsed * 3) * 0.12;
            kit.cards.face(crown, p.x, y + 2.75 * actors[leader]!.body.scale.x + size * 0.5 + bob, p.z, size);
            kit.lights.column(p.x, y, p.z, 1.6, 9, swatch(gold), 0.3);
          }
        }
      }
      // The last strike of a round also ends it.
      if (!show && (game.winner !== null || !hero.alive)) strikes.marks(frame, CUES);
      kit.sendSigns();
    },
    dispose() {},
  };
}
