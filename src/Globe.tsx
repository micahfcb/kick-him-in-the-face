import { useEffect, useRef } from "react";
import * as THREE from "three";
import { places } from "./atlas.ts";
import worldData from "./world.json";

type World = Record<string, number[][][]>;
const world = worldData as World;
const SIZE = 2048;
const HEIGHT = SIZE / 2;

/** Equirectangular coordinates match Three's sphere UV seam at the date line. */
function globePoint(lat: number, lon: number) {
  const latitude = (lat * Math.PI) / 180;
  const longitude = (lon * Math.PI) / 180;
  return new THREE.Vector3(
    Math.cos(latitude) * Math.cos(longitude),
    Math.sin(latitude),
    -Math.cos(latitude) * Math.sin(longitude),
  );
}

function countryPath(ctx: CanvasRenderingContext2D, polygons: number[][][]) {
  ctx.beginPath();
  for (const polygon of polygons) {
    for (const ring of polygon) {
      // Unwrap each ring, then draw its copies across the date-line seam.
      const points: [number, number][] = [];
      let previous = ring[0];
      for (let i = 0; i < ring.length; i += 2) {
        let longitude = ring[i];
        while (longitude - previous > 180) longitude -= 360;
        while (longitude - previous < -180) longitude += 360;
        points.push([
          ((longitude + 180) / 360) * SIZE,
          ((90 - ring[i + 1]) / 180) * HEIGHT,
        ]);
        previous = longitude;
      }
      for (const shift of [-SIZE, 0, SIZE]) {
        points.forEach(([x, y], i) =>
          i ? ctx.lineTo(x + shift, y) : ctx.moveTo(x + shift, y),
        );
        ctx.closePath();
      }
    }
  }
}

function makeBaseCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#123c55";
  ctx.fillRect(0, 0, SIZE, HEIGHT);
  ctx.strokeStyle = "#205168";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let lon = 0; lon < SIZE; lon += SIZE / 24) {
    ctx.moveTo(lon, 0);
    ctx.lineTo(lon, HEIGHT);
  }
  for (let lat = HEIGHT / 12; lat < HEIGHT; lat += HEIGHT / 12) {
    ctx.moveTo(0, lat);
    ctx.lineTo(SIZE, lat);
  }
  ctx.stroke();
  for (const polygons of Object.values(world)) {
    countryPath(ctx, polygons);
    ctx.fillStyle = "#4a9e99";
    ctx.fill("evenodd");
    ctx.strokeStyle = "#235d66";
    ctx.lineWidth = 0.95;
    ctx.stroke();
  }
  return canvas;
}

function makeTexture(selected: string, base: HTMLCanvasElement) {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(base, 0, 0);
  // Redraw the chosen country's border above its neighbours.
  if (world[selected]) {
    countryPath(ctx, world[selected]);
    ctx.fillStyle = "#ffc65a";
    ctx.fill("evenodd");
    ctx.strokeStyle = "#ffe8ad";
    ctx.lineWidth = 2.8;
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Overseas islands must not prevent a readable view of a small mainland.
function mainlandCoordinates(iso: string) {
  let largest: number[] = [];
  let largestArea = -1;
  for (const polygon of world[iso] ?? []) {
    const ring = polygon[0] ?? [];
    let area = 0;
    for (let i = 0; i < ring.length - 2; i += 2) {
      area += ring[i] * ring[i + 3] - ring[i + 2] * ring[i + 1];
    }
    if (Math.abs(area) > largestArea) {
      largestArea = Math.abs(area);
      largest = ring;
    }
  }
  return largest;
}

/** A close map view preserves a tiny country's shape without exaggerating its globe area. */
function paintMagnifier(
  canvas: HTMLCanvasElement,
  iso: string,
  lat: number,
  lon: number,
) {
  const polygons = world[iso];
  if (!polygons) return;
  const coordinates = mainlandCoordinates(iso);
  const lons = coordinates.filter((_, i) => i % 2 === 0);
  const lats = coordinates.filter((_, i) => i % 2 === 1);
  const minLon = Math.min(...lons),
    maxLon = Math.max(...lons);
  const minLat = Math.min(...lats),
    maxLat = Math.max(...lats);
  const centerX = (((minLon + maxLon) / 2 + 180) / 360) * SIZE;
  const centerY = ((90 - (minLat + maxLat) / 2) / 180) * HEIGHT;
  const correction = Math.cos((lat * Math.PI) / 180);
  const span = Math.max((maxLon - minLon) * correction, maxLat - minLat);
  const zoom = (320 * 0.55) / ((Math.max(span, 0.1) / 360) * SIZE);
  const ctx = canvas.getContext("2d")!;
  canvas.width = canvas.height = 320;
  ctx.fillStyle = "#123c55";
  ctx.fillRect(0, 0, 320, 320);
  ctx.translate(160, 160);
  ctx.scale(zoom * correction, zoom);
  ctx.translate(-centerX, -centerY);
  for (const [key, shapes] of Object.entries(world)) {
    countryPath(ctx, shapes);
    ctx.fillStyle = key === iso ? "#ffc65a" : "#4a9e99";
    ctx.fill("evenodd");
    ctx.strokeStyle = key === iso ? "#ffe8ad" : "#235d66";
    ctx.lineWidth = (key === iso ? 2.5 : 1) / zoom;
    ctx.stroke();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const x = 160 + (((lon + 180) / 360) * SIZE - centerX) * zoom * correction;
  const y = 160 + (((90 - lat) / 180) * HEIGHT - centerY) * zoom;
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#092338";
  ctx.stroke();
}

type GlobeController = { select: (team: number) => void };

/** A visual globe. The picker owns all input and accessible place information. */
export function Globe({ team }: { team: number }) {
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<GlobeController | null>(null);
  const currentTeam = useRef(team);
  currentTeam.current = team;

  useEffect(() => {
    const element = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
    } catch {
      return;
    }
    renderer.setClearColor(0, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    element.appendChild(renderer.domElement);
    renderer.domElement.style.cssText =
      "display:block;width:100%;height:100%;pointer-events:none";
    const magnifier = document.createElement("canvas");
    magnifier.style.cssText =
      "display:none;position:absolute;inset:auto 6% 8% auto;width:27%;height:auto;max-width:130px;min-width:64px;aspect-ratio:1;border-radius:50%;border:2px solid #ffe8ad;box-shadow:0 3px 18px #06142188;pointer-events:none";
    element.appendChild(magnifier);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20);
    camera.position.z = 3.7;
    const globe = new THREE.Group();
    scene.add(globe);
    const sphereGeometry = new THREE.SphereGeometry(1, 96, 64);
    const base = makeBaseCanvas();
    let texture: THREE.CanvasTexture | undefined;
    let selectedIso = "";
    const surface = new THREE.MeshStandardMaterial({
      roughness: 0.8,
      metalness: 0.05,
    });
    globe.add(new THREE.Mesh(sphereGeometry, surface));
    scene.add(new THREE.AmbientLight(0xc3efff, 1.65));
    const sunlight = new THREE.DirectionalLight(0xfff8e7, 2.1);
    sunlight.position.set(-3, 4, 6);
    scene.add(sunlight);
    const atmosphereGeometry = new THREE.SphereGeometry(1.027, 64, 48);
    const atmosphereMaterial = new THREE.ShaderMaterial({
      uniforms: {},
      vertexShader: `varying vec3 vNormal; varying vec3 vView; void main(){vec4 p=modelViewMatrix*vec4(position,1.0);vNormal=normalize(normalMatrix*normal);vView=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec3 vNormal; varying vec3 vView; void main(){float rim=pow(1.0-abs(dot(normalize(vNormal),normalize(vView))),3.0);gl_FragColor=vec4(0.25,0.78,0.92,rim*0.42);}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.Mesh(atmosphereGeometry, atmosphereMaterial));

    const marker = new THREE.Group();
    const haloGeometry = new THREE.RingGeometry(0.025, 0.037, 40);
    const haloMaterial = new THREE.MeshBasicMaterial({
      color: 0xfff5d6,
      side: THREE.DoubleSide,
      depthTest: true,
    });
    const halo = new THREE.Mesh(haloGeometry, haloMaterial);
    marker.add(halo);
    const discGeometry = new THREE.CircleGeometry(0.023, 32);
    const discMaterial = new THREE.MeshBasicMaterial({
      color: 0x092338,
      side: THREE.DoubleSide,
    });
    const disc = new THREE.Mesh(discGeometry, discMaterial);
    disc.position.z = 0.001;
    marker.add(disc);
    const coreGeometry = new THREE.CircleGeometry(0.011, 24);
    const coreMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    core.position.z = 0.002;
    marker.add(core);
    globe.add(marker);

    let frame = 0;
    let disposed = false;
    let visible = !document.hidden;
    let width = 0;
    let height = 0;
    let start = 0;
    let duration = 0;
    let fromDistance = 3.7;
    let targetDistance = 3.7;
    let initial = true;
    let selectedTeam = -1;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const from = new THREE.Quaternion();
    const target = new THREE.Quaternion();
    const forward = new THREE.Vector3(0, 0, 1);
    const draw = (now: number) => {
      frame = 0;
      if (disposed || !visible || !width || !height) return;
      const progress = duration
        ? Math.max(0, Math.min(1, (now - start) / duration))
        : 1;
      const eased = progress * progress * (3 - 2 * progress);
      globe.quaternion.slerpQuaternions(from, target, eased);
      // A small pull-back makes each country flight readable without losing the globe.
      camera.position.z =
        THREE.MathUtils.lerp(fromDistance, targetDistance, eased) +
        Math.sin(progress * Math.PI) * 0.24;
      renderer.render(scene, camera);
      if (progress < 1) frame = requestAnimationFrame(draw);
    };
    const redraw = () => {
      if (!frame && visible && !disposed) frame = requestAnimationFrame(draw);
    };
    const select = (index: number) => {
      if (index === selectedTeam) return;
      const place = places[index] ?? places[0];
      if (!place) return;
      selectedTeam = index;
      if (selectedIso !== place.iso) {
        const next = makeTexture(place.iso, base);
        texture?.dispose();
        texture = next;
        surface.map = texture;
        surface.needsUpdate = true;
        selectedIso = place.iso;
      }
      const bounds = mainlandCoordinates(place.iso);
      const lats = bounds.filter((_, i) => i % 2 === 1);
      const lons = bounds.filter((_, i) => i % 2 === 0);
      const span = Math.max(
        Math.max(...lats) - Math.min(...lats),
        Math.max(...lons) - Math.min(...lons),
      );
      fromDistance = camera.position.z;
      targetDistance = span < 20 && span >= 12 ? 3.35 : 3.7;
      magnifier.style.display = span < 12 ? "block" : "none";
      if (span < 12) paintMagnifier(magnifier, place.iso, place.lat, place.lon);
      const point = globePoint(place.lat, place.lon);
      marker.position.copy(point).multiplyScalar(1.008);
      marker.quaternion.setFromUnitVectors(forward, point);
      from.copy(globe.quaternion);
      target.setFromEuler(
        new THREE.Euler(
          THREE.MathUtils.degToRad(place.lat),
          THREE.MathUtils.degToRad(-place.lon - 90),
          0,
          "XYZ",
        ),
      );
      duration = initial || reduced.matches ? 0 : 850;
      initial = false;
      start = performance.now();
      redraw();
    };
    controller.current = { select };
    const resize = () => {
      width = element.clientWidth;
      height = element.clientHeight;
      if (!width || !height) {
        cancelAnimationFrame(frame);
        frame = 0;
        return;
      }
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // Preserve a generous full sphere even in a narrow parent.
      camera.fov = THREE.MathUtils.radToDeg(
        2 *
          Math.atan(
            Math.tan(THREE.MathUtils.degToRad(35 / 2)) /
              Math.min(1, camera.aspect),
          ),
      );
      camera.updateProjectionMatrix();
      redraw();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(element);
    const onVisibility = () => {
      visible = !document.hidden;
      if (visible) redraw();
      else {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    select(currentTeam.current);
    resize();
    return () => {
      disposed = true;
      controller.current = null;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      texture?.dispose();
      base.width = base.height = 1;
      sphereGeometry.dispose();
      surface.dispose();
      atmosphereGeometry.dispose();
      atmosphereMaterial.dispose();
      haloGeometry.dispose();
      haloMaterial.dispose();
      discGeometry.dispose();
      discMaterial.dispose();
      coreGeometry.dispose();
      coreMaterial.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      magnifier.remove();
    };
  }, []);

  useEffect(() => controller.current?.select(team), [team]);
  return (
    <div
      ref={host}
      aria-hidden="true"
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    />
  );
}
