import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { place, plasterSurface, type Mesh, type MeshAnalysis, type Rotation } from '../core/mesh.ts';
import type { CutDirection, CutThrough, Shown, ViewAngle } from '../data/view.ts';

/** Sizes in mm. */
export type SceneMould = { kind: 'box'; x: number; y: number; z: number } | { kind: 'cylinder'; radius: number; z: number };
export interface ScenePiece { mesh: Mesh; analysis: MeshAnalysis; rotation: Rotation; mmPerUnit: number; fillInside: boolean }

export const COLOURS = { plaster: '#dfe3e8', piece: '#ebbd9b', inside: '#8fb4d9' };

/** The mould stands on z = 0, centred, with the piece's opening level with the top. The cut removes the side facing the viewer. */
const CUTS = {
  front: { axis: 'y', normal: [0, 1, 0] },
  side: { axis: 'x', normal: [-1, 0, 0] },
  level: { axis: 'z', normal: [0, 0, -1] },
} as const;

/** Settles which surface is seen where two lie exactly together, such as the rim and the top of the plaster. */
const behind = (steps: number) => ({ polygonOffset: true, polygonOffsetFactor: steps, polygonOffsetUnits: steps * 8 });

export class MouldScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(35, 1, 1, 10000);
  private readonly controls: OrbitControls;
  private readonly plane = new THREE.Plane();
  private readonly watcher: ResizeObserver;
  private contents = new THREE.Group();
  private framed = '';
  private size: number[] = [];
  private queued = 0;

  /** `start` is the angle to open at, instead of the usual one. */
  constructor(private readonly holder: HTMLElement, private readonly start?: ViewAngle) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true });
    this.renderer.localClippingEnabled = true;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    holder.append(this.renderer.domElement);
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.addEventListener('change', this.draw);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#c3c8d1', 1.8));
    // The lamp travels with the viewer, up and to the left, so it always rakes across the surface and picks out its detail.
    const lamp = new THREE.DirectionalLight('#ffffff', 2.3);
    lamp.position.set(-1.6, 1.3, 0.8);
    this.camera.add(lamp, lamp.target);
    lamp.target.position.set(0, 0, -1);
    this.scene.add(this.camera);
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(holder);
    this.resize();
  }

  dispose() {
    cancelAnimationFrame(this.queued);
    this.watcher.disconnect();
    this.controls.dispose();
    this.clear();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /** Rebuilds the picture. `position` runs from 0 to 1 across the mould. */
  show(piece: ScenePiece, mould: SceneMould | undefined, shown: Shown, cut: CutDirection, through: CutThrough, position: number) {
    this.clear();
    const placed = place(piece.mesh, piece.rotation);
    const scale = piece.mmPerUnit;
    const height = placed.size[2] * scale;
    const lift = mould ? mould.z - height : 0;
    const showMould = mould !== undefined && shown !== 'piece';
    const showPiece = !showMould || shown === 'both';
    /** The piece stands whole in the cut mould. */
    const whole = showMould && showPiece && cut !== 'off' && through === 'mould';

    const smooth = (triangles: Uint32Array) => {
      const raw = new THREE.BufferGeometry();
      raw.setAttribute('position', new THREE.BufferAttribute(placed.points, 3));
      raw.setIndex(new THREE.BufferAttribute(triangles, 1));
      const shape = toCreasedNormals(raw, Math.PI / 6);
      raw.dispose();
      return shape;
    };
    const shape = smooth(piece.mesh.triangles);
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], order = 0) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = order;
      this.contents.add(mesh);
      return mesh;
    };
    const addPlaced = (geometry: THREE.BufferGeometry, material: THREE.Material, order = 0) => {
      const mesh = add(geometry, material, order);
      mesh.scale.setScalar(scale);
      mesh.position.z = lift;
    };

    // Cutting: everything on the viewer's side of the plane is left out.
    let face: THREE.BufferGeometry | undefined;
    let clippingPlanes: THREE.Plane[] = [];
    if (mould && cut !== 'off') {
      const { axis, normal } = CUTS[cut];
      const [low, high] = axis === 'z' ? [0, mould.z] : mould.kind === 'cylinder' ? [-mould.radius, mould.radius] : [-mould[axis] / 2, mould[axis] / 2];
      const at = low + (high - low) * Math.min(Math.max(position, 0.001), 0.999);
      const direction = new THREE.Vector3(...normal);
      this.plane.set(direction, -at * (direction.x + direction.y + direction.z));
      clippingPlanes = [this.plane];
      face = this.cutFace(mould, axis, at);
    } else {
      this.plane.set(new THREE.Vector3(0, 0, 1), 1e6);
    }
    const solid = (color: string, planes = clippingPlanes) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide, clippingPlanes: planes });

    if (showPiece) addPlaced(shape, solid(COLOURS.piece, whole ? [] : clippingPlanes));

    if (showMould && showPiece && !face) {
      // Uncut, the plaster is see-through so the piece can be seen in it.
      const block = this.block(mould);
      add(block, new THREE.MeshStandardMaterial({ color: COLOURS.plaster, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, roughness: 1, ...behind(1) }), 1);
      this.contents.add(new THREE.LineSegments(new THREE.EdgesGeometry(block, 30), new THREE.LineBasicMaterial({ color: '#7c8798' })));
    } else if (showMould) {
      const plaster = solid(COLOURS.plaster);
      plaster.setValues(behind(2));
      // The top is drawn separately, because it has the opening in it.
      const noTop = new THREE.MeshBasicMaterial({ visible: false });
      add(this.block(mould), mould.kind === 'box' ? [plaster, plaster, plaster, plaster, noTop, plaster] : [plaster, noTop, plaster]);
      if (cut !== 'level') add(this.cutFace(mould, 'z', mould.z), this.plasterMaterial(piece, lift, height, !showPiece || whole, 1), 1);
      if (!showPiece) {
        const hollow = piece.fillInside ? smooth(plasterSurface(piece.mesh, placed.points, piece.analysis)) : shape;
        addPlaced(hollow, solid(COLOURS.plaster));
      }
    }

    if (face) {
      // Mark where the cut goes through the piece: there, a line away from the viewer leaves its surface more often than it enters.
      const count = (side: THREE.Side, pass: THREE.StencilOp) => new THREE.MeshBasicMaterial({
        side, clippingPlanes, colorWrite: false, depthWrite: false, depthFunc: THREE.AlwaysDepth,
        stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: pass, stencilZFail: pass, stencilZPass: pass,
      });
      addPlaced(shape, count(THREE.BackSide, THREE.IncrementWrapStencilOp), 2);
      addPlaced(shape, count(THREE.FrontSide, THREE.DecrementWrapStencilOp), 2);
      const where = (stencilFunc: THREE.StencilFunc) => ({ stencilWrite: true, stencilRef: 0, stencilFunc });
      if (showMould) {
        const plaster = this.plasterMaterial(piece, lift, height, !showPiece || whole, 1);
        plaster.setValues(where(THREE.EqualStencilFunc));
        add(face, plaster, 3);
      }
      if (showPiece && !whole) add(face, new THREE.MeshBasicMaterial({ color: COLOURS.piece, side: THREE.DoubleSide, ...where(THREE.NotEqualStencilFunc) }), 4);
    }

    this.frame(!mould ? [placed.size[0] * scale, placed.size[1] * scale, height]
      : mould.kind === 'box' ? [mould.x, mould.y, mould.z] : [mould.radius * 2, mould.radius * 2, mould.z]);
    this.draw();
  }

  private block(mould: SceneMould): THREE.BufferGeometry {
    const geometry = mould.kind === 'box'
      ? new THREE.BoxGeometry(mould.x, mould.y, mould.z)
      : new THREE.CylinderGeometry(mould.radius, mould.radius, mould.z, 96).rotateX(Math.PI / 2);
    return geometry.translate(0, 0, mould.z / 2);
  }

  /** The part of the cutting plane that lies in the mould, built in place so the two layers drawn on it line up exactly. */
  private cutFace(mould: SceneMould, axis: 'x' | 'y' | 'z', at: number): THREE.BufferGeometry {
    if (axis === 'z') {
      const flat = mould.kind === 'box' ? new THREE.PlaneGeometry(mould.x, mould.y) : new THREE.CircleGeometry(mould.radius, 96);
      return flat.translate(0, 0, at);
    }
    const width = mould.kind === 'cylinder' ? 2 * Math.sqrt(Math.max(mould.radius ** 2 - at ** 2, 0)) : axis === 'y' ? mould.x : mould.y;
    const upright = new THREE.PlaneGeometry(width, mould.z).rotateX(Math.PI / 2);
    if (axis === 'x') upright.rotateZ(Math.PI / 2);
    return upright.translate(axis === 'x' ? at : 0, axis === 'y' ? at : 0, mould.z / 2);
  }

  /** For flat faces of the plaster. Colours in the inside of the piece point by point, or with `empty` leaves holes for it. */
  private plasterMaterial(piece: ScenePiece, lift: number, height: number, empty: boolean, stepsBehind: number): THREE.Material {
    const { count, inside } = piece.analysis.cells;
    const cells = new THREE.Data3DTexture(inside as Uint8Array<ArrayBuffer>, ...count);
    cells.format = THREE.RedFormat;
    cells.minFilter = cells.magFilter = THREE.LinearFilter;
    cells.unpackAlignment = 1;
    cells.needsUpdate = true;
    const [x, y] = piece.analysis.size.map(s => s * piece.mmPerUnit);
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      ...behind(stepsBehind),
      uniforms: {
        cells: { value: cells },
        low: { value: new THREE.Vector3(-x / 2, -y / 2, lift) },
        size: { value: new THREE.Vector3(x, y, height) },
        cut: { value: new THREE.Vector4(...this.plane.normal.toArray(), this.plane.constant) },
        plaster: { value: new THREE.Color(COLOURS.plaster) },
        inside: { value: new THREE.Color(COLOURS.inside) },
        empty: { value: empty },
        // Without filling, only the piece itself keeps plaster out. The cells store HOLLOW as 0.63 and SOLID as 1.
        least: { value: piece.fillInside ? 0.5 : 0.8 },
      },
      vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        precision highp sampler3D;
        uniform sampler3D cells; uniform vec3 low, size, plaster, inside; uniform vec4 cut; uniform bool empty; uniform float least;
        varying vec3 at;
        void main() {
          if (dot(cut.xyz, at) + cut.w < -0.001) discard;
          vec3 p = (at - low) / size;
          bool near = all(greaterThanEqual(p, vec3(-0.001))) && all(lessThanEqual(p, vec3(1.001)));
          bool isInside = near && texture(cells, p).r > least;
          if (empty && isInside) discard;
          gl_FragColor = vec4(isInside ? inside : plaster, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    material.addEventListener('dispose', () => cells.dispose());
    return material;
  }

  /** The angle as it is now, or undefined if nothing has been shown yet. */
  get angle(): ViewAngle | undefined {
    if (this.framed === '') return undefined;
    const { middle, radius, distance } = this.fit();
    const from = this.camera.position.clone().sub(this.controls.target);
    const round = (v: number) => Number(v.toFixed(4));
    return {
      distance: round(from.length() / distance),
      from: from.normalize().toArray().map(round),
      shift: this.controls.target.clone().sub(middle).divideScalar(radius).toArray().map(round),
    };
  }

  /** The middle of what is shown, and how far back everything can be seen from. */
  private fit() {
    const radius = Math.hypot(...this.size) / 2;
    const narrow = Math.min(this.camera.aspect, 1);
    return {
      middle: new THREE.Vector3(0, 0, this.size[2] / 2),
      radius,
      distance: radius / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2)) / narrow,
    };
  }

  /** Moves back far enough to see everything, but only when the size changes, so the view stays put while cutting. */
  private frame(size: [number, number, number]) {
    const key = size.map(Math.round).join();
    if (key === this.framed) return;
    // The picture may only just have appeared, so make sure its shape on the screen is known.
    this.resize();
    const first = this.framed === '';
    const start = first ? this.start : undefined;
    this.framed = key;
    this.size = size;
    const { middle, radius, distance } = this.fit();
    const from = start ? new THREE.Vector3(...start.from)
      : first ? new THREE.Vector3(0.55, -1.25, 0.7) : this.camera.position.clone().sub(this.controls.target);
    this.controls.target.copy(middle);
    if (start) this.controls.target.addScaledVector(new THREE.Vector3(...start.shift), radius);
    this.camera.position.copy(this.controls.target).addScaledVector(from.normalize(), distance * (start?.distance ?? 1));
    this.camera.near = distance / 20;
    this.camera.far = distance * 5;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.holder;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  /** Draws once, on the next frame. Nothing runs while the picture is still, to save battery. */
  private readonly draw = () => {
    if (this.queued) return;
    this.queued = requestAnimationFrame(() => {
      this.queued = 0;
      this.renderer.render(this.scene, this.camera);
    });
  };

  private clear() {
    this.contents.traverse(o => {
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
        o.geometry.dispose();
        for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
      }
    });
    this.scene.remove(this.contents);
    this.contents = new THREE.Group();
    this.scene.add(this.contents);
  }
}
