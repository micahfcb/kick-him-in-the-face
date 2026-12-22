import * as T from "three";
import { ground } from "../field.ts";
import { cupLeader, freeBall, LASER_RADIUS, type Ball } from "../game.ts";
import { actionKit, cell } from "./action-kit.ts";
import type { Frame } from "./frame.ts";
import { gold, swatch } from "./parts.ts";
import type { Actor } from "./players.ts";

const BADGE_SECONDS = 1.4,
  /** Three large pictures are read at once. More are noise. */
  CUES = 3,
  /** Room between two cues in pixels. */
  APART = 84;

/** Round pictures at the edge of the screen for what is outside the view:
 * a kick, a car or a laser first, then a crate, then a loose ball. Also the
 * crown over the cup leader and the bolt over a rival that bought a power. */
export function beaconsView(scene: T.Scene) {
  const kit = actionKit(scene);
  // This view draws last, so it also sends the signs of all others.
  kit.lateSigns();
  const until = new Float64Array(16);
  const spots = Array.from({ length: CUES }, () => ({ x: 0, y: 0 }));
  /** A kick stays on screen until its ball has passed. */
  const swings = new Map<number, { x: number; z: number; until: number }>();
  let used = 0;
  const local = new T.Vector3(),
    screen = new T.Vector3(),
    place = new T.Vector3();
  const boot = cell("boot"),
    car = cell("car"),
    laser = cell("laser"),
    ball = cell("ball"),
    present = cell("present"),
    arrow = cell("arrow"),
    crown = cell("crown"),
    bolt = cell("bolt");

  function draw(frame: Frame, picture: number, px: number, py: number, size: number, spin: number, color?: T.Color) {
    const { camera, width, height } = frame;
    place.set((px / width) * 2 - 1, 1 - (py / height) * 2, 0.6).unproject(camera);
    const unit =
      (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(place)) / height;
    kit.signs.face(picture, place.x, place.y, place.z, unit * size, color, 1, spin);
  }

  function point(frame: Frame, picture: number, target: { x: number; z: number }, danger: boolean) {
    if (used >= CUES) return;
    const { camera, width, height, elapsed, reduce } = frame;
    const landscape = width > height;
    const top = landscape ? 104 : Math.min(235, height * 0.4),
      bottom = height - (landscape ? 92 : Math.min(218, height * 0.3));
    local.set(target.x, 1, target.z).applyMatrix4(camera.matrixWorldInverse);
    // Also what is only just in front of the lens, where the projection runs wild.
    const behind = local.z > -5;
    screen.set(target.x, ground(target.x, target.z) + 1, target.z).project(camera);
    const px = behind
      ? width / 2 + Math.max(-width * 0.35, Math.min(width * 0.35, local.x * 12))
      : ((screen.x + 1) * width) / 2;
    const py = behind ? bottom : ((1 - screen.y) * height) / 2;
    if (!behind && screen.z < 1 && px > 30 && px < width - 30 && py > top - 60 && py < height - 24) return;
    let x = Math.max(56, Math.min(width - 56, px)),
      y = Math.max(top, Math.min(Math.max(top + 20, bottom), py));
    for (let i = 0; i < used; i++) {
      const other = spots[i]!;
      if (Math.abs(other.x - x) < APART && Math.abs(other.y - y) < APART) {
        x = Math.max(56, Math.min(width - 56, x + (x < width / 2 ? APART : -APART)));
        if (Math.abs(other.x - x) < APART) y -= APART;
      }
    }
    // Keep clear of the drag pad and the buttons.
    if (landscape && y > height * 0.56) x = Math.max(190, Math.min(width - 270, x));
    const slot = spots[used++]!;
    slot.x = x;
    slot.y = y;
    const beat = reduce ? 0 : Math.max(0, Math.sin(elapsed * (danger ? 11 : 5)));
    const size = (danger ? 78 : 62) + beat * (danger ? 12 : 5);
    // The arrow sits outside the picture and points at the thing itself.
    let ax = behind ? local.x : px - width / 2,
      ay = behind ? 1.5 * Math.abs(local.x) + 1 : py - height / 2;
    const length = Math.hypot(ax, ay) || 1;
    ax /= length;
    ay /= length;
    const reach = size * 0.5 + 11 + beat * 5;
    draw(frame, arrow, x + ax * reach, y + ay * reach, 36, Math.atan2(-ax, -ay), swatch(danger ? "#ff4a38" : gold));
    draw(frame, picture, x, y, size, 0);
  }

  function threats(frame: Frame) {
    const { game, hero, elapsed } = frame;
    for (const p of game.players) {
      if (p.id === hero.id || !p.alive || p.windup <= 0 || !p.windupDir) continue;
      const d = p.windupDir,
        along = (hero.x - p.x) * d.x + (hero.z - p.z) * d.z,
        across = Math.abs((hero.x - p.x) * d.z - (hero.z - p.z) * d.x);
      if (along < 0 || along > 30 || across > 2.6) continue;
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
    /** Mark a rival that bought a power. */
    badge(player: number, elapsed: number) {
      if (player > 0 && player < until.length) until[player] = elapsed + BADGE_SECONDS;
    },
    reset() {
      until.fill(0);
      swings.clear();
    },
    draw(frame: Frame, actors: Actor[]) {
      const { game, hero, camera, elapsed, height, reduce, show } = frame;
      used = 0;
      if (!show && game.winner === null) {
        if (hero.alive) {
          threats(frame);
          for (const s of game.shots)
            if (s.kind === "laser" && Math.hypot(s.tx - hero.x, s.tz - hero.z) < LASER_RADIUS + 6) {
              point(frame, laser, { x: s.tx, z: s.tz }, true);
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
            if (near) point(frame, car, near, true);
          }
          const crate = game.crates[0];
          if (crate) point(frame, present, crate, false);
          const loose = hero.ball === null && game.players[0]?.alive ? freeBall(game, hero) : undefined;
          if (loose) point(frame, ball, loose, false);
        }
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
      kit.sendSigns();
    },
    dispose() {},
  };
}
