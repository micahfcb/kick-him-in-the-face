import * as T from "three";

const everywhere = new T.Sphere(new T.Vector3(), 1e6);

/** Many copies of one model in a single draw. Fill it again on each frame:
 * begin(), add() per copy, end(). Storage grows by doubling and is then reused. */
export class Batch {
  readonly mesh: T.InstancedMesh;
  private capacity: number;
  private used = 0;
  private readonly values: boolean;
  private readonly hull: T.InstancedMesh | null;

  constructor(
    parent: T.Object3D,
    geometry: T.BufferGeometry,
    material: T.Material,
    capacity: number,
    options: {
      name?: string;
      renderOrder?: number;
      /** Give each copy one extra number, read as `instanceValue` in the shader. */
      values?: boolean;
      /** Draw a silhouette around each copy: one more draw for the whole batch. */
      outline?: T.Material;
    } = {},
  ) {
    this.capacity = capacity;
    this.values = options.values ?? false;
    this.mesh = new T.InstancedMesh(geometry, material, capacity);
    this.mesh.name = options.name ?? "";
    this.mesh.renderOrder = options.renderOrder ?? 0;
    // Copies surround the player, so culling the whole batch never pays.
    this.mesh.frustumCulled = false;
    this.mesh.boundingSphere = everywhere;
    this.mesh.matrixAutoUpdate = false;
    this.hull = options.outline
      ? new T.InstancedMesh(smoothShell(geometry), options.outline, 0)
      : null;
    if (this.hull) {
      this.hull.name = `${this.mesh.name}Ink`;
      this.hull.renderOrder = this.mesh.renderOrder + 1;
      this.hull.frustumCulled = false;
      this.hull.boundingSphere = everywhere;
      this.hull.matrixAutoUpdate = false;
      this.hull.visible = false;
      parent.add(this.hull);
    }
    this.allocate();
    this.mesh.count = 0;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  private allocate() {
    const { mesh, capacity } = this;
    const matrices = new T.InstancedBufferAttribute(
      new Float32Array(capacity * 16),
      16,
    );
    // White from the start: adding colors later would compile another program.
    const colors = new T.InstancedBufferAttribute(
      new Float32Array(capacity * 3).fill(1),
      3,
    );
    mesh.instanceMatrix = matrices.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor = colors.setUsage(T.DynamicDrawUsage);
    if (this.hull) this.hull.instanceMatrix = mesh.instanceMatrix;
    if (this.values)
      mesh.geometry.setAttribute(
        "instanceValue",
        new T.InstancedBufferAttribute(
          new Float32Array(capacity),
          1,
        ).setUsage(T.DynamicDrawUsage),
      );
  }

  private grow() {
    const { mesh } = this;
    const matrices = mesh.instanceMatrix.array;
    const colors = mesh.instanceColor!.array;
    const values = mesh.geometry.getAttribute("instanceValue")?.array;
    // Free the old GPU buffers before the arrays are replaced.
    mesh.dispose();
    if (this.values) mesh.geometry.dispose();
    this.capacity *= 2;
    this.allocate();
    mesh.instanceMatrix.array.set(matrices);
    mesh.instanceColor!.array.set(colors);
    if (this.values)
      mesh.geometry.getAttribute("instanceValue").array.set(values!);
  }

  get size() {
    return this.used;
  }

  begin() {
    this.used = 0;
  }

  add(matrix: T.Matrix4, color?: T.Color, value = 0) {
    if (this.used === this.capacity) this.grow();
    const i = this.used++;
    matrix.toArray(this.mesh.instanceMatrix.array, i * 16);
    if (color) color.toArray(this.mesh.instanceColor!.array, i * 3);
    if (this.values)
      this.mesh.geometry.getAttribute("instanceValue").array[i] = value;
  }

  /** Leave out the silhouette of this frame. Call it after end(). */
  bare() {
    if (this.hull) this.hull.visible = false;
  }

  end() {
    const { mesh, used } = this;
    mesh.count = used;
    mesh.visible = used > 0;
    if (this.hull) {
      this.hull.count = used;
      this.hull.visible = mesh.visible;
    }
    if (!used) return;
    upload(mesh.instanceMatrix, used * 16);
    upload(mesh.instanceColor!, used * 3);
    if (this.values)
      upload(
        mesh.geometry.getAttribute("instanceValue") as T.BufferAttribute,
        used,
      );
  }
}

/** Send only the part in use. */
function upload(attribute: T.BufferAttribute, count: number) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count);
  attribute.needsUpdate = true;
}

/** Corners and triangles of a model with one corner per place, so that its
 * faces share normals. Looks places up by number: this runs for every model
 * while the game loads. */
export function weld(geometry: T.BufferGeometry, grid = 1e-3) {
  const position = geometry.getAttribute("position"),
    index = geometry.index;
  const total = index?.count ?? position?.count ?? 0;
  const points: number[] = [],
    cells: number[] = [],
    triangles: number[] = [];
  /** The latest corner with this hash, and the one before it. */
  const latest = new Map<number, number>(),
    before: number[] = [];
  const known = new Int32Array(position?.count ?? 0).fill(-1);
  for (let i = 0; i < total; i++) {
    const v = index ? index.getX(i) : i;
    let corner = known[v]!;
    if (corner < 0) {
      const x = position.getX(v),
        y = position.getY(v),
        z = position.getZ(v);
      const a = Math.round(x / grid),
        b = Math.round(y / grid),
        c = Math.round(z / grid);
      const hash =
        Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791);
      corner = latest.get(hash) ?? -1;
      while (
        corner >= 0 &&
        (cells[corner * 3] !== a || cells[corner * 3 + 1] !== b || cells[corner * 3 + 2] !== c)
      )
        corner = before[corner]!;
      if (corner < 0) {
        corner = before.length;
        before.push(latest.get(hash) ?? -1);
        latest.set(hash, corner);
        points.push(x, y, z);
        cells.push(a, b, c);
      }
      known[v] = corner;
    }
    triangles.push(corner);
  }
  const welded = new T.BufferGeometry();
  welded.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  welded.setIndex(triangles);
  return welded;
}

/** A closed copy of a faceted model with averaged normals, so that its
 * silhouette has no gaps at hard edges. */
export function smoothShell(geometry: T.BufferGeometry) {
  const shell = weld(geometry);
  shell.computeVertexNormals();
  return shell;
}
