import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { place, type Mesh, type MeshAnalysis, type Rotation } from '../core/mesh.ts';

/** Sizes in mm. */
export type SceneMould = { kind: 'box'; x: number; y: number; z: number } | { kind: 'cylinder'; radius: number; z: number };
export type CutDirection = 'off' | 'front' | 'side' | 'level';
export interface ScenePiece { mesh: Mesh; analysis: MeshAnalysis; rotation: Rotation; mmPerUnit: number; fillInside: boolean }

export const COLOURS = { plaster: '#dfe3e8', piece: '#b8613a', inside: '#8fb4d9' };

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
  private queued = 0;

  constructor(private readonly holder: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true });
    this.renderer.localClippingEnabled = true;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    holder.append(this.renderer.domElement);
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.addEventListener('change', this.draw);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#8a93a3', 2.2));
    const lamp = new THREE.DirectionalLight('#ffffff', 1.8);
    lamp.position.set(-1, -2, 3);
    this.scene.add(lamp);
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
  show(piece: ScenePiece, mould: SceneMould | undefined, cut: CutDirection, position: number) {
    this.clear();
    const placed = place(piece.mesh, piece.rotation);
    const scale = piece.mmPerUnit;
    const height = placed.size[2] * scale;
    const lift = mould ? mould.z - height : 0;

    const raw = new THREE.BufferGeometry();
    raw.setAttribute('position', new THREE.BufferAttribute(placed.points, 3));
    raw.setIndex(new THREE.BufferAttribute(piece.mesh.triangles, 1));
    const shape = toCreasedNormals(raw, Math.PI / 6);
    raw.dispose();
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, order = 0) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = order;
      this.contents.add(mesh);
      return mesh;
    };
    const addPiece = (material: THREE.Material, order = 0) => {
      const mesh = add(shape, material, order);
      mesh.scale.setScalar(scale);
      mesh.position.z = lift;
    };

    if (!mould || cut === 'off') {
      addPiece(new THREE.MeshStandardMaterial({ color: COLOURS.piece, roughness: 0.8, side: THREE.DoubleSide }));
      if (mould) {
        const block = this.block(mould);
        add(block, new THREE.MeshStandardMaterial({ color: COLOURS.plaster, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, roughness: 1, ...behind(1) }), 1);
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(block, 30), new THREE.LineBasicMaterial({ color: '#7c8798' }));
        this.contents.add(edges);
      }
    } else {
      const { axis, normal } = CUTS[cut];
      const [low, high] = axis === 'z' ? [0, mould.z] : mould.kind === 'cylinder' ? [-mould.radius, mould.radius] : [-mould[axis] / 2, mould[axis] / 2];
      const at = low + (high - low) * Math.min(Math.max(position, 0.001), 0.999);
      const direction = new THREE.Vector3(...normal);
      this.plane.set(direction, -at * (direction.x + direction.y + direction.z));
      const clippingPlanes = [this.plane];
      add(this.block(mould), new THREE.MeshStandardMaterial({ color: COLOURS.plaster, roughness: 1, clippingPlanes, side: THREE.DoubleSide, ...behind(2) }));
      // What is left of the piece, which shows as its rim and opening on top of the mould.
      addPiece(new THREE.MeshStandardMaterial({ color: COLOURS.piece, roughness: 0.8, clippingPlanes, side: THREE.DoubleSide }));
      if (axis !== 'z' && piece.fillInside) {
        const opening = this.faceMaterial(piece, lift, height, true);
        opening.setValues(behind(1));
        add(this.cutFace(mould, 'z', mould.z), opening, 1);
      }

      // The cut face: plaster and the piece's inside are coloured in point by point.
      const face = this.cutFace(mould, axis, at);
      const backing = this.faceMaterial(piece, lift, height);
      backing.setValues(behind(1));
      add(face, backing, 2);
      // Then the piece itself, wherever a line towards the viewer leaves its surface more often than it enters.
      const count = (side: THREE.Side, pass: THREE.StencilOp) => new THREE.MeshBasicMaterial({
        side, clippingPlanes, colorWrite: false, depthWrite: false, depthFunc: THREE.AlwaysDepth,
        stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: pass, stencilZFail: pass, stencilZPass: pass,
      });
      addPiece(count(THREE.BackSide, THREE.IncrementWrapStencilOp), 3);
      addPiece(count(THREE.FrontSide, THREE.DecrementWrapStencilOp), 3);
      add(face, new THREE.MeshBasicMaterial({
        color: COLOURS.piece, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc,
      }), 4);
    }

    const size: [number, number, number] = !mould ? [placed.size[0] * scale, placed.size[1] * scale, height]
      : mould.kind === 'box' ? [mould.x, mould.y, mould.z] : [mould.radius * 2, mould.radius * 2, mould.z];
    this.frame(size);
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

  private faceMaterial(piece: ScenePiece, lift: number, height: number, openingOnly = false): THREE.Material {
    const { count, inside } = piece.analysis.cells;
    const cells = new THREE.Data3DTexture(inside as Uint8Array<ArrayBuffer>, ...count);
    cells.format = THREE.RedFormat;
    cells.minFilter = cells.magFilter = THREE.LinearFilter;
    cells.unpackAlignment = 1;
    cells.needsUpdate = true;
    const [x, y] = piece.analysis.size.map(s => s * piece.mmPerUnit);
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        // For the opening: hide the plaster, and the part that has been cut away.
        openingOnly: { value: openingOnly },
        cut: { value: new THREE.Vector4(...this.plane.normal.toArray(), this.plane.constant) },
        cells: { value: cells },
        low: { value: new THREE.Vector3(-x / 2, -y / 2, lift) },
        size: { value: new THREE.Vector3(x, y, height) },
        plaster: { value: new THREE.Color(COLOURS.plaster) },
        // Without filling, plaster goes inside the piece too.
        inside: { value: new THREE.Color(piece.fillInside ? COLOURS.inside : COLOURS.plaster) },
      },
      vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        precision highp sampler3D;
        uniform sampler3D cells; uniform vec3 low, size, plaster, inside; varying vec3 at;
        uniform bool openingOnly; uniform vec4 cut;
        void main() {
          vec3 p = (at - low) / size;
          bool near = all(greaterThanEqual(p, vec3(-0.001))) && all(lessThanEqual(p, vec3(1.001)));
          bool isInside = near && texture(cells, p).r > 0.5;
          if (openingOnly && (!isInside || dot(cut.xyz, at) + cut.w < 0.0)) discard;
          gl_FragColor = vec4(isInside ? inside : plaster, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    material.addEventListener('dispose', () => cells.dispose());
    return material;
  }

  /** Moves back far enough to see everything, but only when the size changes, so the view stays put while cutting. */
  private frame(size: [number, number, number]) {
    const key = size.map(Math.round).join();
    if (key === this.framed) return;
    const radius = Math.hypot(...size) / 2;
    const first = this.framed === '';
    this.framed = key;
    const from = first ? new THREE.Vector3(0.55, -1.25, 0.7) : this.camera.position.clone().sub(this.controls.target);
    this.controls.target.set(0, 0, size[2] / 2);
    const narrow = Math.min(this.camera.aspect, 1);
    const distance = radius / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2)) / narrow;
    this.camera.position.copy(this.controls.target).addScaledVector(from.normalize(), distance);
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
        (o.material as THREE.Material).dispose();
      }
    });
    this.scene.remove(this.contents);
    this.contents = new THREE.Group();
    this.scene.add(this.contents);
  }
}
