import * as T from "three";
import { lightUniforms } from "./light.ts";

const QUAD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Bright, marked pixels only. Alpha holds how much a surface shines. */
const PICK = /* glsl */ `
uniform sampler2D map;
uniform vec2 texel;
varying vec2 vUv;
vec3 shine(vec2 at) {
  vec4 c = texture2D(map, at);
  return c.rgb * c.rgb * c.a;
}
void main() {
  gl_FragColor = vec4(0.25 * (shine(vUv + texel * vec2(-1.0, -1.0)) + shine(vUv + texel * vec2(1.0, -1.0))
    + shine(vUv + texel * vec2(-1.0, 1.0)) + shine(vUv + texel * vec2(1.0, 1.0))), 1.0);
}`;

const BLUR = /* glsl */ `
uniform sampler2D map;
uniform vec2 texel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(map, vUv).rgb * 0.227;
  c += (texture2D(map, vUv + texel * 1.385).rgb + texture2D(map, vUv - texel * 1.385).rgb) * 0.316;
  c += (texture2D(map, vUv + texel * 3.231).rgb + texture2D(map, vUv - texel * 3.231).rgb) * 0.0705;
  gl_FragColor = vec4(c, 1.0);
}`;

const JOIN = /* glsl */ `
uniform sampler2D map, near, wide;
uniform float strength;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(map, vUv).rgb;
  vec3 g = texture2D(near, vUv).rgb * 0.55 + texture2D(wide, vUv).rgb;
  // Screen blend: bright areas never burn out.
  gl_FragColor = vec4(1.0 - (1.0 - c) * (1.0 - min(g * strength, 0.9)), 1.0);
}`;

/** Draws the scene, straight to the canvas or through one glow pass. Materials
 * already grade their own pixels, so both paths give the same picture apart
 * from the glow, and changing between them compiles nothing. */
export function framePipeline(renderer: T.WebGLRenderer) {
  const target = (depthBuffer = false, samples = 0) =>
    new T.WebGLRenderTarget(1, 1, {
      depthBuffer,
      samples,
      // Nothing reads the depth, so do not copy it.
      resolveDepthBuffer: false,
      generateMipmaps: false,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
    });
  const main = target(true, 4),
    quarter = target(),
    small = [target(), target()] as const;
  const pass = (fragmentShader: string, uniforms: Record<string, T.IUniform>) =>
    new T.ShaderMaterial({
      vertexShader: QUAD_VERTEX,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
  const pick = pass(PICK, {
    map: { value: main.texture },
    texel: { value: new T.Vector2() },
  });
  const blur = pass(BLUR, {
    map: { value: null },
    texel: { value: new T.Vector2() },
  });
  const join = pass(JOIN, {
    map: { value: main.texture },
    near: { value: quarter.texture },
    wide: { value: small[1].texture },
    strength: { value: 0.5 },
  });
  // One triangle covers the screen without a diagonal seam.
  const triangle = new T.BufferGeometry();
  triangle.setAttribute(
    "position",
    new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const quad = new T.Mesh<T.BufferGeometry, T.Material>(triangle, join);
  quad.frustumCulled = false;
  const flat = new T.Scene(),
    eye = new T.Camera();
  flat.add(quad);
  flat.matrixWorldAutoUpdate = false;
  const size = new T.Vector2();
  function draw(material: T.Material, to: T.WebGLRenderTarget | null) {
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(flat, eye);
  }
  function soften(from: T.Texture, to: T.WebGLRenderTarget, x: number, y: number) {
    blur.uniforms.map!.value = from;
    blur.uniforms.texel!.value.set(x, y);
    // The same material is used twice in a row with other values.
    blur.uniformsNeedUpdate = true;
    draw(blur, to);
  }
  return {
    render(scene: T.Scene, camera: T.Camera, glow: number) {
      // Three counts a frame between sorting models and drawing shadows. Without
      // this step it takes the next picture's models for already uploaded, so
      // athletes and balls stay one frame behind after each shadow update.
      renderer.info.render.frame++;
      lightUniforms.uGlowPass.value = glow > 0 ? 1 : 0;
      if (glow <= 0) {
        this.rest();
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        return;
      }
      renderer.getDrawingBufferSize(size);
      if (main.width !== size.x || main.height !== size.y) {
        main.setSize(size.x, size.y);
        quarter.setSize(Math.ceil(size.x / 4), Math.ceil(size.y / 4));
        for (const t of small)
          t.setSize(Math.ceil(size.x / 8), Math.ceil(size.y / 8));
        pick.uniforms.texel!.value.set(1 / size.x, 1 / size.y);
      }
      renderer.setRenderTarget(main);
      renderer.render(scene, camera);
      const shadows = renderer.shadowMap.enabled;
      renderer.shadowMap.enabled = false;
      draw(pick, quarter);
      soften(quarter.texture, small[0], 1 / small[0].width, 0);
      soften(small[0].texture, small[1], 0, 1 / small[0].height);
      join.uniforms.strength!.value = glow;
      draw(join, null);
      renderer.shadowMap.enabled = shadows;
    },
    /** Compile the glow programs while loading. */
    warm() {
      draw(pick, quarter);
      soften(quarter.texture, small[0], 0, 0);
      soften(small[0].texture, small[1], 0, 0);
      renderer.setScissor(0, 0, 1, 1);
      renderer.setScissorTest(true);
      draw(join, null);
      renderer.setScissorTest(false);
    },
    /** Free the big buffers while the direct path is in use. */
    rest() {
      if (main.width === 1) return;
      for (const t of [main, quarter, ...small]) t.setSize(1, 1);
    },
    dispose() {
      for (const t of [main, quarter, ...small]) t.dispose();
      for (const m of [pick, blur, join]) m.dispose();
      triangle.dispose();
    },
  };
}
