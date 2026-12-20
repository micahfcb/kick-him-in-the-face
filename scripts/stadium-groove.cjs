/**
 * Sunny Side of the Pitch — original instrumental score for Micah's game.
 * Standard Node only. All instruments are synthesized; there are no samples.
 *
 * From the project root, reproduce the shipped master with:
 *   node scripts/stadium-groove.cjs /tmp/stadium-groove.wav
 *   ffmpeg -y -i /tmp/stadium-groove.wav -af volume=-4.34dB -ar 44100 \
 *     -c:a libmp3lame -b:a 160k -write_xing 1 -map_metadata -1 \
 *     -metadata title="Sunny Side of the Pitch" \
 *     -metadata artist="Original game score" public/stadium-groove.mp3
 *
 * The optional first argument sets the output WAV path. By default, it writes
 * stadium-groove.wav in the operating system's temporary directory.
 *
 * 120 BPM; 32 bars; 64 seconds; D major. Four eight-bar phrases include a
 * softer bridge. Positions in the score are beats, pitches are MIDI notes,
 * and durations passed to voice() are seconds. Seeded noise is reproducible.
 * Circular mixing wraps every instrument tail and delay across the seam.
 */
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const outputPath =
  process.argv[2] || path.join(os.tmpdir(), "stadium-groove.wav");
const sampleRate = 44100,
  bpm = 120,
  beat = 60 / bpm,
  bars = 32,
  seconds = bars * 4 * beat,
  frameCount = Math.round(sampleRate * seconds);
const left = new Float64Array(frameCount),
  right = new Float64Array(frameCount),
  sendLeft = new Float64Array(frameCount),
  sendRight = new Float64Array(frameCount);
let seed = 710247;
const random = () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
};
const frequency = (n) => 440 * 2 ** ((n - 69) / 12),
  TAU = 2 * Math.PI;
function voice(at, dur, vol, pan, send, fn) {
  let start = Math.round(at * sampleRate),
    n = Math.ceil(dur * sampleRate);
  const gl = Math.sqrt((1 - pan) / 2),
    gr = Math.sqrt((1 + pan) / 2);
  for (let i = 0; i < n; i++) {
    let t = i / sampleRate,
      x = fn(t, i) * vol * Math.min(1, (n - i) / (sampleRate * 0.018)),
      j = (((start + i) % frameCount) + frameCount) % frameCount;
    left[j] += x * gl;
    right[j] += x * gr;
    sendLeft[j] += x * gl * send;
    sendRight[j] += x * gr * send;
  }
}
function mallet(at, n, v = 0.19, pan = 0, long = false) {
  const f = frequency(n),
    d = long ? 0.63 : 0.39;
  voice(at, 1.5, v, pan, 0.32, (t) => {
    let e = (1 - Math.exp(-t * 650)) * Math.exp(-t / d);
    return (
      e *
      (Math.sin(
        TAU * f * t + 1.1 * Math.sin(TAU * f * 2 * t) * Math.exp(-t / 0.07),
      ) +
        0.25 * Math.sin(TAU * f * 2 * t) * Math.exp(-t / 0.15) +
        0.12 * Math.sin(TAU * f * 3 * t) * Math.exp(-t / 0.1))
    );
  });
}
function keys(at, notes, v = 0.07, pan = 0) {
  for (const [i, n] of notes.entries()) {
    let f = frequency(n);
    voice(at + i * 0.006, 1.15, v, pan, 0.3, (t) => {
      let env = (1 - Math.exp(-t * 320)) * Math.exp(-t / 0.32);
      return (
        env *
        (Math.sin(TAU * f * t) +
          0.27 * Math.sin(TAU * f * 2 * t + 0.4) +
          0.1 * Math.sin(TAU * f * 4 * t) * Math.exp(-t / 0.05))
      );
    });
  }
}
function bass(at, n, len = 0.29, v = 0.29) {
  let f = frequency(n);
  voice(at, len + 0.12, v, -0.025, 0.035, (t) => {
    let e =
      (1 - Math.exp(-t * 220)) *
      Math.min(1, Math.max(0, (len + 0.1 - t) / 0.12)) *
      Math.exp(-t * 1.5);
    return (
      e *
      (Math.sin(TAU * f * t) +
        0.23 * Math.sin(TAU * 2 * f * t) +
        0.065 * Math.sin(TAU * 3 * f * t))
    );
  });
}
function kick(at, v = 0.55) {
  voice(
    at,
    0.42,
    v,
    0,
    0.02,
    (t) =>
      (1 - Math.exp(-t * 1700)) *
      Math.exp(-t * 12) *
      (Math.sin(TAU * (48 * t + 4.1 * (1 - Math.exp(-t * 30)))) +
        0.035 * (random() * 2 - 1) * Math.exp(-t * 150)),
  );
}
function clap(at, v = 0.15) {
  let lp = 0;
  voice(at, 0.19, v, 0.1, 0.24, (t) => {
    let w = random() * 2 - 1;
    lp += 0.25 * (w - lp);
    let e = Math.exp(-t * 27) * (0.4 + 0.6 * (Math.sin(TAU * 90 * t) > 0.2));
    return (w - lp) * e;
  });
}
function shaker(at, v, pan) {
  let p = 0;
  voice(at, 0.09, v, pan, 0.08, (t) => {
    let w = random() * 2 - 1,
      hp = w - p;
    p = w;
    return hp * (1 - Math.exp(-t * 1800)) * Math.exp(-t * 64);
  });
}
function hat(at, v = 0.055, open = false) {
  let p = 0;
  voice(at, open ? 0.23 : 0.07, v, -0.3, 0.09, (t) => {
    let w = random() * 2 - 1,
      h = w - p;
    p = 0.55 * p + 0.45 * w;
    return h * Math.exp(-t / (open ? 0.067 : 0.017));
  });
}
function conga(at, n, v = 0.13, pan = 0.3) {
  const f = frequency(n);
  voice(at, 0.24, v, pan, 0.15, (t) => {
    let e = (1 - Math.exp(-t * 1600)) * Math.exp(-t * 22);
    return (
      e *
      (Math.sin(TAU * (f * t + 0.16 * (1 - Math.exp(-t * 100)))) +
        0.3 * Math.sin(TAU * f * 1.59 * t) * Math.exp(-t * 20) +
        0.08 * (random() * 2 - 1) * Math.exp(-t * 120))
    );
  });
}
function rim(at, v = 0.065) {
  voice(
    at,
    0.09,
    v,
    0.42,
    0.22,
    (t) =>
      Math.exp(-t * 70) *
      (Math.sin(TAU * 930 * t) + 0.45 * Math.sin(TAU * 1430 * t)),
  );
}
// Warm wide pad: gentle attack and release keep it behind the foreground.
function pad(at, notes) {
  for (let i = 0; i < notes.length; i++) {
    let f = frequency(notes[i]);
    voice(at, 2.3, 0.026, (i - 1.5) * 0.31, 0.32, (t) => {
      let e =
        Math.min(1, t / 0.16) * Math.min(1, Math.max(0, (2.3 - t) / 0.35));
      return (
        e *
        (Math.sin(TAU * f * t) + 0.15 * Math.sin(TAU * f * 2 * t)) *
        (0.85 + 0.15 * Math.sin(TAU * 0.7 * t))
      );
    });
  }
}
const D = { root: 38, fifth: 45, ch: [62, 66, 69, 76] },
  Bm = { root: 35, fifth: 42, ch: [62, 66, 69, 73] },
  G = { root: 31, fifth: 38, ch: [59, 62, 66, 69] },
  A = { root: 33, fifth: 40, ch: [61, 64, 66, 71] },
  Em = { root: 40, fifth: 47, ch: [62, 64, 67, 71] };
const progression = [
  D,
  D,
  Bm,
  Bm,
  G,
  G,
  A,
  A,
  D,
  D,
  Bm,
  Bm,
  G,
  G,
  A,
  A,
  Em,
  Em,
  A,
  A,
  D,
  D,
  Bm,
  Bm,
  G,
  G,
  A,
  A,
  D,
  Bm,
  G,
  A,
];
// Each phrase leaves rests; softer answers sit below the headline hook.
const hook = [
  [
    [0.5, 78],
    [1.25, 81],
    [1.75, 83],
    [2.5, 81],
    [3.25, 78],
  ],
  [
    [0.25, 76],
    [1, 78],
    [2.5, 74],
  ],
  [],
  [],
  [
    [0.5, 78],
    [1.25, 81],
    [1.75, 83],
    [2.5, 86],
    [3.25, 83],
  ],
  [
    [0.25, 81],
    [1, 78],
    [2, 76],
    [3.25, 73],
  ],
  [],
  [],
];
for (let b = 0; b < bars; b++) {
  let at = b * 2,
    c = progression[b],
    section = Math.floor(b / 8),
    k = b % 8,
    light = section === 2;
  pad(at, c.ch);
  // Skipping some offbeats opens space around the tune.
  for (const p of [0.75, 1.5, 2.75, 3.5])
    if (!(light && p === 1.5))
      keys(
        at + p * beat,
        c.ch,
        light ? 0.047 : 0.06,
        p === 0.75 ? -0.33 : 0.26,
      );
  const bp = [
    [0, c.root, 0.31],
    [0.75, c.root, 0.18],
    [1.5, c.fifth, 0.23],
    [2.25, c.root + 12, 0.18],
    [3, c.root, 0.22],
    [3.5, c.fifth, 0.18],
  ];
  for (let j = 0; j < bp.length; j++) {
    let [p, n, l] = bp[j];
    if (light && j === 1) continue;
    if (b % 4 === 3 && j === 5) n = progression[(b + 1) % 32].root + -1;
    bass(at + p * beat, n, l, 0.25 * (j === 0 ? 1.12 : 0.95));
  }
  kick(at, 0.54);
  if (!light || k > 3) kick(at + 1, 0.44);
  kick(at + 0.75, 0.36);
  if (b % 2 === 0) kick(at + 1.625, 0.38);
  clap(at + 0.5, 0.18);
  clap(at + 1.5, 0.175);
  for (let j = 0; j < 16; j++) {
    if (light && j % 2 === 0) continue;
    const swing = j % 2 ? 0.017 : 0;
    shaker(
      at + j * 0.125 + swing,
      (j % 4 === 2 ? 0.052 : j % 2 ? 0.029 : 0.039) * (0.88 + 0.24 * random()),
      j % 2 ? 0.48 : -0.48,
    );
  }
  for (let j = 0; j < 4; j++)
    hat(at + (j + 0.5) * 0.5, 0.045, j === 3 && b % 4 === 3);
  for (const [p, n, v] of [
    [0.5, 58, 0.09],
    [1.75, 62, 0.11],
    [2.5, 58, 0.1],
    [3.25, 65, 0.085],
  ])
    if (!(light && p < 2)) conga(at + p * beat, n, v, p < 2 ? -0.48 : 0.42);
  if (b % 2 === 1) {
    rim(at + 1.375);
    conga(at + 1.875, 62, 0.075, -0.3);
  }
  let melody = hook[k];
  if (section === 2)
    melody =
      k === 0
        ? [
            [0.5, 79],
            [1.25, 78],
            [2, 76],
            [3.25, 78],
          ]
        : k === 1
          ? [
              [0.25, 79],
              [1, 83],
              [2.5, 81],
            ]
          : k === 4
            ? [
                [0.5, 81],
                [1.25, 78],
                [2.5, 76],
                [3.25, 74],
              ]
            : k === 5
              ? [
                  [0.5, 73],
                  [1.5, 74],
                  [2.5, 78],
                ]
              : [];
  if (section === 1 && k === 4)
    melody = [
      [0.5, 78],
      [1.25, 81],
      [2, 83],
      [2.75, 81],
      [3.5, 78],
    ];
  if (section === 3 && k === 5)
    melody = [
      [0.25, 81],
      [1, 78],
      [2, 76],
      [3.25, 74],
    ];
  for (const [p, n] of melody)
    mallet(at + p * beat, n, 0.15 * (0.9 + 0.15 * random()), -0.08, true);
  if ([2, 6].includes(k)) {
    const ans =
      k === 2
        ? [78, 74, 73, 71]
        : section === 3
          ? [76, 74, 73, 69]
          : [76, 73, 71, 69];
    [1.25, 1.75, 2.5, 3.25].forEach((p, i) =>
      mallet(at + p * beat, ans[i], 0.087, 0.35),
    );
  }
  if (k === 7) {
    [2.5, 3, 3.5, 3.75].forEach((p, i) =>
      conga(
        at + p * beat,
        [58, 62, 65, 62][i],
        0.07 + i * 0.008,
        (i - 1.5) * 0.25,
      ),
    );
  }
}
// Quiet stereo space and tempo-synced echoes, accumulated with circular addressing.
for (let i = 0; i < frameCount; i++) {
  for (const [delay, g, cross] of [
    [0.1875, 0.16, 0],
    [0.375, 0.16, 1],
    [0.5625, 0.1, 0],
    [0.743, 0.07, 1],
    [1.013, 0.045, 0],
  ]) {
    let j = (i + Math.round(delay * sampleRate)) % frameCount;
    left[j] += (cross ? sendRight[i] : sendLeft[i]) * g;
    right[j] += (cross ? sendLeft[i] : sendRight[i]) * g;
  }
}
// Gentle saturation. Keep unmastered headroom for loudness normalization.
let peak = 0,
  sumSquares = 0;
for (let i = 0; i < frameCount; i++) {
  left[i] = Math.tanh(left[i] * 1.08);
  right[i] = Math.tanh(right[i] * 1.08);
  peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  sumSquares += left[i] ** 2 + right[i] ** 2;
}
const gain = 0.89 / peak,
  wav = Buffer.alloc(44 + frameCount * 4);
wav.write("RIFF");
wav.writeUInt32LE(wav.length - 8, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(2, 22);
wav.writeUInt32LE(sampleRate, 24);
wav.writeUInt32LE(sampleRate * 4, 28);
wav.writeUInt16LE(4, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(frameCount * 4, 40);
for (let i = 0; i < frameCount; i++) {
  wav.writeInt16LE(Math.round(left[i] * gain * 32767), 44 + i * 4);
  wav.writeInt16LE(Math.round(right[i] * gain * 32767), 46 + i * 4);
}
fs.writeFileSync(outputPath, wav);
console.log({
  bpm,
  bars,
  seconds,
  peak: peak,
  rms: 20 * Math.log10(Math.sqrt(sumSquares / (frameCount * 2)) * gain),
  gain,
});
