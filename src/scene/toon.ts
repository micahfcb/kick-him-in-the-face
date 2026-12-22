import * as T from "three";
import { FINISH_GLSL, GRADE_GLSL, LIGHT_GLSL, SHADE_GLSL, VERTEX_GLSL } from "./glsl.ts";
import { lightUniforms } from "./light.ts";

/** Your own shader lines for a material. Materials with the same lines share a
 * program, so put differences into uniforms, vertex attributes or `value`. */
export type Hooks = {
  uniforms?: Record<string, T.IUniform>;
  /** Attributes, uniforms, varyings and functions for the vertex code. */
  vertexHead?: string;
  /** Runs in model space, before skinning. May change `transformed`, `objectNormal`. */
  vertex?: string;
  /** Runs in world space. May change `world` (vec4) and, in `toon`, `haze` (its
   * share of the air, 0 to 1). `swayAt()` and `turfHeight()` help. */
  place?: string;
  /** Uniforms, varyings and functions for the pixel code. */
  surfaceHead?: string;
  /** May change `albedo`, `glow` (vec3), `gloss`, `rim`, `normal`, `alpha`,
   * `weathered`, and `coat`: how much shared frost and rain sheen it takes. */
  surface?: string;
  /** Runs after the light, in `toon` only. May change `c`, the lit color.
   * `normal`, `view` and `sun` (0 in a shadow) are known. */
  lit?: string;
};

export type ToonOptions = Omit<T.MeshBasicMaterialParameters, "fog"> & {
  /** 0 is matt cloth or grass, 1 is polished paint or glass. */
  gloss?: number;
  /** Strength of the sun-side edge light. Use 0 for flat ground. With `gloss` 0
   * as well, the highlight and the edge light are left out of the program. */
  rim?: number;
  /** Light the surface gives off itself. It also feeds the soft glow. */
  glow?: T.ColorRepresentation;
  glowPower?: number;
  /** Follow the hills: world y becomes the height above the grass. */
  onTurf?: boolean;
  /** How much frost and rain settle on it, 0 to 1. Ground and scenery: 1. */
  weathered?: number;
  /** Share of the haze that covers it, 0 to 1. */
  haze?: number;
  /** Ignore shade cast from nearer than this, toward the sun. For models too
   * fine for the shadow map, so that they do not shade themselves. */
  shadeFrom?: number;
  /** Compute the light at the corners only, for shapes of a few pixels such as
   * blades of grass. The `place` hook sets `albedo` and may set `weathered`;
   * the pixel hooks, the map and the coat of rain and frost are not used. */
  perCorner?: boolean;
  hooks?: Hooks;
};

type Uniforms = Record<string, T.IUniform>;

/** Give a stock material our programs. Three still supplies color, map,
 * vertex colors, skinning, instancing and batching. */
function program(
  material: T.Material,
  name: string,
  uniforms: Uniforms,
  hooks: Hooks,
  write: (shader: T.WebGLProgramParametersWithUniforms) => void,
) {
  // Joined on first use, after addHooks().
  let key = "";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lightUniforms, uniforms, hooks.uniforms);
    write(shader);
  };
  material.customProgramCacheKey = () =>
    (key ||= [
      name,
      hooks.vertexHead,
      hooks.vertex,
      hooks.place,
      hooks.surfaceHead,
      hooks.surface,
      hooks.lit,
    ].join("|"));
}

const VERTEX_START = /* glsl */ `
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <skinning_pars_vertex>
${VERTEX_GLSL}`;

const vertexMain = (hooks: Hooks, onTurf: boolean) => /* glsl */ `
  #include <uv_vertex>
  #include <color_vertex>
  #include <batching_vertex>
  #include <beginnormal_vertex>
  vec3 transformed = position;
  ${hooks.vertex ?? ""}
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  mat4 placing = modelMatrix;
  #ifdef USE_BATCHING
    placing = placing * batchingMatrix;
  #endif
  #ifdef USE_INSTANCING
    placing = placing * instanceMatrix;
  #endif
  vec4 world = placing * vec4(transformed, 1.0);
  ${onTurf ? "world.y += turfHeight(world.xz);" : ""}
  ${hooks.place ?? ""}
`;

/** Normals stay right under any scale without a matrix per copy. */
const WORLD_NORMAL = /* glsl */ `
  mat3 turning = mat3(placing);
  vec3 worldNormal = turning * (objectNormal /
    vec3(dot(turning[0], turning[0]), dot(turning[1], turning[1]), dot(turning[2], turning[2])));
`;

export type ToonMaterial = T.MeshBasicMaterial & {
  /** Change these per frame without a new program. */
  toon: {
    uGloss: { value: number };
    uRimPower: { value: number };
    uGlow: { value: T.Color };
    uWeathered: { value: number };
    uHaze: { value: number };
    uShadeFrom: { value: number };
  };
  /** The shader lines of this material. Change them with addHooks(). */
  hooks: Hooks;
};

/** Add shader lines to a finished `toon` material, after its own lines. Call it
 * before the material is drawn for the first time. */
export function addHooks({ hooks }: ToonMaterial, more: Hooks) {
  const { uniforms, ...lines } = more;
  hooks.uniforms = { ...hooks.uniforms, ...uniforms };
  for (const [name, code] of Object.entries(lines) as [Exclude<keyof Hooks, "uniforms">, string][])
    hooks[name] = `${hooks[name] ?? ""}\n${code}`;
}

/** The one lit material of the game: painted light bands, colored shade, cast
 * shadows, cloud shadows, a crisp highlight, rim light, haze and grading.
 * Works on meshes, skinned, instanced and batched meshes. */
export function toon(options: ToonOptions = {}): ToonMaterial {
  const {
    gloss = 0.12,
    rim = 1,
    glow = "#000000",
    glowPower = 1,
    onTurf = false,
    // Ground materials have no rim light.
    weathered = rim === 0 ? 1 : 0.25,
    haze = 1,
    shadeFrom = 0,
    perCorner = false,
    hooks: given = {},
    ...basic
  } = options;
  const hooks = { ...given };
  const material = new T.MeshBasicMaterial({
    ...basic,
    fog: false,
    toneMapped: false,
  }) as ToonMaterial;
  material.hooks = hooks;
  material.toon = {
    uGloss: { value: gloss },
    uRimPower: { value: rim },
    uGlow: { value: new T.Color(glow).multiplyScalar(glowPower) },
    uWeathered: { value: weathered },
    uHaze: { value: haze },
    uShadeFrom: { value: shadeFrom },
  };
  const matt = gloss === 0 && rim === 0;
  program(
    material,
    `toon-v2${onTurf ? "-turf" : ""}${matt ? "-matt" : ""}${perCorner ? "-corner" : ""}`,
    material.toon,
    hooks,
    (shader) => {
      const head = matt ? "#define MATT\n" : "";
      if (perCorner) {
        cornerLight(shader, hooks, onTurf, head);
        return;
      }
      shader.vertexShader = /* glsl */ `${VERTEX_START}
        varying vec3 vWorld;
        varying vec3 vWorldNormal;
        uniform float uHaze;
        ${hooks.vertexHead ?? ""}
        void main() {
          float haze = uHaze;
          ${vertexMain(hooks, onTurf)}
          ${WORLD_NORMAL}
          vWorldNormal = worldNormal;
          vWorld = world.xyz;
          vAir = airAt(world.xyz);
          vAir.a *= haze;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`;
      shader.fragmentShader = /* glsl */ `
        uniform vec3 diffuse, uGlow;
        uniform float opacity, uGloss, uRimPower, uWeathered, uShadeFrom;
        varying vec3 vWorld;
        varying vec3 vWorldNormal;
        ${head}
        #include <common>
        #include <color_pars_fragment>
        #include <uv_pars_fragment>
        #include <map_pars_fragment>
        #include <alphatest_pars_fragment>
        ${LIGHT_GLSL}
        ${FINISH_GLSL}
        ${hooks.surfaceHead ?? ""}
        void main() {
          vec4 diffuseColor = vec4(diffuse, opacity);
          #include <map_fragment>
          #include <color_fragment>
          #include <alphatest_fragment>
          vec3 albedo = diffuseColor.rgb;
          float alpha = diffuseColor.a;
          vec3 glow = uGlow;
          float gloss = uGloss, rim = uRimPower;
          float weathered = uWeathered, coat = uWeathered;
          vec3 normal = normalize(vWorldNormal);
          #ifdef DOUBLE_SIDED
            if (!gl_FrontFacing) normal = -normal;
          #endif
          ${hooks.surface ?? ""}
          vec3 view = normalize(cameraPosition - vWorld);
          float sun = castLight(vWorld + uSun * uShadeFrom, normal) * cloudLight(vWorld.xz);
          albedo = frosted(albedo, normal, vWorld.xz, coat);
          vec3 c = toonLight(albedo, normal, view, sun, gloss, rim, weathered) + glow;
          c += wetShine(normal, view, vWorld.xz, sun, coat);
          ${hooks.lit ?? ""}
          c = finish(mix(c, vAir.rgb, vAir.a));
          #ifdef OPAQUE
            // Without transparency, alpha tells the glow pass how much shines.
            alpha = shine(max(glow.r, max(glow.g, glow.b)));
          #endif
          gl_FragColor = vec4(c, alpha);
        }`;
    },
  );
  return material;
}

function cornerLight(
  shader: T.WebGLProgramParametersWithUniforms,
  hooks: Hooks,
  onTurf: boolean,
  head: string,
) {
  shader.vertexShader = /* glsl */ `${head}${VERTEX_START}
    uniform vec3 diffuse;
    uniform float uHaze, uGloss, uRimPower, uWeathered, uShadeFrom;
    varying mediump vec3 vLit;
    ${SHADE_GLSL}
    ${GRADE_GLSL}
    ${hooks.vertexHead ?? ""}
    void main() {
      float haze = uHaze, weathered = uWeathered;
      vec3 albedo = diffuse;
      ${vertexMain(hooks, onTurf)}
      ${WORLD_NORMAL}
      vec3 normal = normalize(worldNormal);
      float sun = castLight(world.xyz + uSun * uShadeFrom, normal) * cloudLight(world.xz);
      vec3 c = toonLight(albedo, normal, normalize(cameraPosition - world.xyz), sun, uGloss, uRimPower, weathered);
      vAir = airAt(world.xyz);
      gl_Position = projectionMatrix * viewMatrix * world;
      vLit = gradeAt(mix(c, vAir.rgb, vAir.a * haze), gl_Position.xy / gl_Position.w * 0.5);
    }`;
  shader.fragmentShader = /* glsl */ `
    uniform float uGlowPass;
    varying mediump vec3 vLit;
    void main() { gl_FragColor = vec4(vLit, 1.0 - uGlowPass); }`;
}

export type UnlitOptions = Omit<T.MeshBasicMaterialParameters, "fog"> & {
  onTurf?: boolean;
  /** Multiply the color into the soft glow, 0 to 1. */
  glows?: number;
  /** Take part in the haze. Turn off for signs. */
  haze?: boolean;
  /** Add light instead of covering what is behind. Implies transparency. */
  additive?: boolean;
  /** For `additive`: how much the light also covers what is behind, 0 to 1.
   * Without it gold light turns lime on grass. */
  covers?: number;
  /** Read `instanceValue` of a Batch as the opacity of each copy. */
  valueIsOpacity?: boolean;
  hooks?: Hooks;
};

/** Plain color without lighting, for markers, effects and beams. It gets the
 * same haze and grading as everything else. In `hooks.surface` the variables
 * are `albedo` and `alpha`. */
export function unlit(options: UnlitOptions = {}): T.MeshBasicMaterial {
  const {
    onTurf = false,
    glows = 0,
    haze = true,
    additive = false,
    covers = 0,
    valueIsOpacity = false,
    hooks = {},
    ...basic
  } = options;
  const see = additive || basic.transparent === true;
  const material = new T.MeshBasicMaterial({
    ...basic,
    transparent: see,
    ...(see ? { forceSinglePass: true, depthWrite: basic.depthWrite ?? false } : {}),
    fog: false,
    toneMapped: false,
  });
  if (see) {
    // Color blends as usual. The picture's alpha channel only collects glow.
    material.blending = T.CustomBlending;
    // Light arrives already multiplied, so its alpha can say how much it covers.
    material.blendSrc = additive ? T.OneFactor : T.SrcAlphaFactor;
    material.blendDst = T.OneMinusSrcAlphaFactor;
    material.blendSrcAlpha = glows > 0 ? T.OneFactor : T.ZeroFactor;
    material.blendDstAlpha = T.OneFactor;
  }
  const value = valueIsOpacity ? "varying float vValue;" : "";
  program(
    material,
    `unlit-v1${onTurf ? "-turf" : ""}${haze ? "-haze" : ""}${valueIsOpacity ? "-value" : ""}${see ? "-see" : ""}${additive ? "-add" : ""}`,
    { uGlows: { value: glows }, uCovers: { value: covers } },
    hooks,
    (shader) => {
      shader.vertexShader = /* glsl */ `${VERTEX_START}
        ${value}
        ${valueIsOpacity ? "attribute float instanceValue;" : ""}
        ${hooks.vertexHead ?? ""}
        void main() {
          ${vertexMain(hooks, onTurf)}
          ${valueIsOpacity ? "vValue = instanceValue;" : ""}
          vAir = ${haze ? "airAt(world.xyz)" : "vec4(0.0)"};
          gl_Position = projectionMatrix * viewMatrix * world;
        }`;
      shader.fragmentShader = /* glsl */ `
        uniform vec3 diffuse;
        uniform float opacity, uGlows, uCovers;
        ${value}
        #include <common>
        #include <color_pars_fragment>
        #include <uv_pars_fragment>
        #include <map_pars_fragment>
        ${FINISH_GLSL}
        ${hooks.surfaceHead ?? ""}
        void main() {
          vec4 diffuseColor = vec4(diffuse, opacity);
          #include <map_fragment>
          #include <color_fragment>
          vec3 albedo = diffuseColor.rgb;
          float alpha = diffuseColor.a ${valueIsOpacity ? "* vValue" : ""};
          ${hooks.surface ?? ""}
          vec3 c = finish(mix(albedo, vAir.rgb, vAir.a * 0.8));
          gl_FragColor = ${additive ? "vec4(c * alpha, alpha * uCovers)" : see ? "vec4(c, alpha)" : "vec4(c, shine(uGlows))"};
        }`;
    },
  );
  return material;
}

export type InkMaterial = T.MeshBasicMaterial & {
  /** Width, reach, least width far away, share of the haze. Change them freely. */
  line: { value: T.Vector4 };
};

/** Silhouette line: the back faces, pushed out along the normals. The line has
 * the same width on the screen at any distance up to `reach`, then gets thinner. */
export function inkMaterial(options: { width?: number; reach?: number; hooks?: Hooks } = {}): InkMaterial {
  const { width = 1.7, reach = 16, hooks = {} } = options;
  const material = new T.MeshBasicMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  }) as InkMaterial;
  material.line = { value: new T.Vector4(width, reach, 0.55, 1) };
  program(
    material,
    "ink-v3",
    { uLine: material.line },
    { ...hooks, surface: undefined, surfaceHead: undefined },
    (shader) => {
      shader.vertexShader = /* glsl */ `${VERTEX_START}
        uniform vec4 uLine;
        ${hooks.vertexHead ?? ""}
        void main() {
          ${vertexMain(hooks, false)}
          ${WORLD_NORMAL}
          vAir = airAt(world.xyz);
          vAir.a *= uLine.w;
          vec4 eye = viewMatrix * world;
          float far = max(0.1, -eye.z);
          // Width in pixels of a picture 1000 high, so every resolution agrees.
          float line = uLine.x * min(1.0, uLine.y / far);
          line = clamp(line, uLine.z, uLine.x) * 0.002 * far / projectionMatrix[1][1];
          eye.xyz += normalize(mat3(viewMatrix) * worldNormal) * line;
          gl_Position = projectionMatrix * eye;
        }`;
      shader.fragmentShader = /* glsl */ `
        #include <common>
        uniform vec3 uInk;
        ${FINISH_GLSL}
        void main() {
          gl_FragColor = vec4(finish(mix(uInk, vAir.rgb, vAir.a)), shine(0.0));
        }`;
    },
  );
  return material;
}

/** Draw a silhouette around a model. Skinned models share their skeleton.
 * For instanced models use the `outline` option of Batch instead. */
export function outline(mesh: T.Mesh, material: T.Material = inkMaterial()) {
  const known = mesh.getObjectByName("ink");
  if (known) return known as T.Mesh;
  let hull: T.Mesh;
  if (mesh instanceof T.SkinnedMesh) {
    const skinned = new T.SkinnedMesh(mesh.geometry, material);
    skinned.bind(mesh.skeleton, mesh.bindMatrix);
    // Leave the screen together with the body.
    skinned.boundingSphere = mesh.boundingSphere;
    skinned.frustumCulled = mesh.boundingSphere !== null;
    hull = skinned;
  } else hull = new T.Mesh(mesh.geometry, material);
  hull.name = "ink";
  hull.renderOrder = mesh.renderOrder + 1;
  mesh.add(hull);
  return hull;
}
