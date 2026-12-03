import * as THREE from "three";
import type { Scenery, TimeOfDay, ViewMode, Weather } from "../types";

const SCENERY_COLORS: Record<Scenery, { sky: number; ground: number; tree: number }> = {
  forest: { sky: 0x9bc9d8, ground: 0x66865a, tree: 0x315b43 },
  ocean: { sky: 0xa9d7df, ground: 0x397f8b, tree: 0x477d73 },
  mountain: { sky: 0xb8cbd8, ground: 0x7d8d83, tree: 0x536b59 },
  countryside: { sky: 0xcbd9a8, ground: 0x8c9d58, tree: 0x526f3f },
  "snow-village": { sky: 0xd4e1eb, ground: 0xe8edf0, tree: 0x738b8a },
  lake: { sky: 0xa9cbd0, ground: 0x56817d, tree: 0x456b59 },
};

const TIME_SKY: Record<TimeOfDay, number> = {
  morning: 0x9bc9d8,
  day: 0x70b9df,
  sunset: 0xe99a78,
  night: 0x1b2e4c,
};

export class Experience {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(58, 1, 0.1, 150);
  private clock = new THREE.Clock();
  private raf = 0;
  private disposed = false;
  private scenery: Scenery = "forest";
  private timeOfDay: TimeOfDay = "morning";
  private cameraYaw = 0;
  private cameraPitch = 0;
  private dragging = false;
  private lastPointer = { x: 0, y: 0 };
  private exteriorTrees: THREE.Group[] = [];
  private exteriorGround!: THREE.Mesh;

  private onPointerDown = (event: PointerEvent) => {
    this.dragging = true;
    this.lastPointer = { x: event.clientX, y: event.clientY };
    this.renderer.domElement.setPointerCapture?.(event.pointerId);
  };

  private onPointerMove = (event: PointerEvent) => {
    if (!this.dragging) return;
    const dx = event.clientX - this.lastPointer.x;
    const dy = event.clientY - this.lastPointer.y;
    this.lastPointer = { x: event.clientX, y: event.clientY };
    this.cameraYaw = THREE.MathUtils.clamp(this.cameraYaw - dx * 0.0012, -0.22, 0.22);
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.001, -0.12, 0.12);
  };

  private onPointerUp = () => {
    this.dragging = false;
  };

  constructor(private host: HTMLDivElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: "default",
      failIfMajorPerformanceCaveat: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.domElement.className = "journey-canvas";
    this.renderer.domElement.setAttribute("aria-label", "View from inside a train carriage");
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.host.appendChild(this.renderer.domElement);

    this.camera.position.set(0, 1.62, 5.2);
    this.camera.lookAt(0, 1.65, -8);

    this.buildCabin();
    this.buildExterior();
    this.applyColors();

    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.addEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.addEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.addEventListener("pointercancel", this.onPointerUp);
    window.addEventListener("resize", this.resize);
    this.resize();
    this.tick();
  }

  private box(
    parent: THREE.Object3D,
    width: number,
    height: number,
    depth: number,
    position: [number, number, number],
    color: number,
    roughness = 0.9,
  ) {
    const material = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(...position);
    parent.add(mesh);
    return mesh;
  }

  private buildCabin() {
    const cabin = new THREE.Group();
    this.scene.add(cabin);

    const warmWall = 0xc8b9a4;
    const darkTrim = 0x594b3d;
    const wood = 0x795b43;
    const floor = 0x6b5949;

    // Floor and ceiling establish the enclosed carriage.
    this.box(cabin, 8.4, 0.18, 17, [0, -0.12, 0], floor);
    this.box(cabin, 8.4, 0.16, 17, [0, 4.05, 0], 0xddd5c8);

    // Side walls.
    this.box(cabin, 0.16, 4.2, 17, [-4.12, 1.98, 0], warmWall);
    this.box(cabin, 0.16, 4.2, 17, [4.12, 1.98, 0], warmWall);

    // Front wall is built around a large panoramic window opening.
    const frontZ = -7.7;
    this.box(cabin, 1.0, 4.0, 0.22, [-3.7, 1.95, frontZ], warmWall);
    this.box(cabin, 1.0, 4.0, 0.22, [3.7, 1.95, frontZ], warmWall);
    this.box(cabin, 6.4, 0.65, 0.22, [0, 0.32, frontZ], warmWall);
    this.box(cabin, 6.4, 0.48, 0.22, [0, 3.72, frontZ], warmWall);

    // Window frame and sill.
    this.box(cabin, 6.45, 0.13, 0.32, [0, 0.68, -7.55], darkTrim);
    this.box(cabin, 6.45, 0.13, 0.32, [0, 3.48, -7.55], darkTrim);
    this.box(cabin, 0.13, 2.8, 0.32, [-3.2, 2.08, -7.55], darkTrim);
    this.box(cabin, 0.13, 2.8, 0.32, [3.2, 2.08, -7.55], darkTrim);
    this.box(cabin, 0.07, 2.66, 0.12, [0, 2.08, -7.48], 0x8c7964);

    // Long side benches with simple upholstered cushions and backrests.
    for (const side of [-1, 1]) {
      const x = side * 2.75;
      this.box(cabin, 1.45, 0.32, 3.4, [x, 0.58, 1.45], wood);
      this.box(cabin, 1.42, 0.72, 0.3, [x, 1.05, -0.1], darkTrim);
      this.box(cabin, 1.32, 0.18, 3.15, [x, 0.82, 1.45], 0x9b7760);
      this.box(cabin, 1.35, 0.16, 0.2, [x, 1.42, -0.12], 0xb18c70);
    }

    // Subtle floor strips add scale without expensive detail.
    for (let z = -7; z <= 7; z += 1.4) {
      this.box(cabin, 0.025, 0.012, 16.5, [0, -0.022, z], 0x927b65);
    }
  }

  private buildExterior() {
    const outside = new THREE.Group();
    this.scene.add(outside);

    this.exteriorGround = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 120),
      new THREE.MeshBasicMaterial({ color: SCENERY_COLORS.forest.ground }),
    );
    this.exteriorGround.rotation.x = -Math.PI / 2;
    this.exteriorGround.position.set(0, 0.05, -25);
    outside.add(this.exteriorGround);

    // A low, distant horizon and layered tree silhouettes are visible through the window.
    const farHill = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0x829c80 }),
    );
    farHill.scale.set(16, 2.1, 1.2);
    farHill.position.set(0, 1.4, -34);
    outside.add(farHill);

    for (let i = 0; i < 18; i++) {
      const treeGroup = new THREE.Group();
      const x = (i - 8.5) * 2.1;
      const z = -17 - (i % 4) * 3.2;
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.18, 1.7, 5),
        new THREE.MeshBasicMaterial({ color: 0x66513d }),
      );
      trunk.position.y = 0.85;
      treeGroup.add(trunk);
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(0.95 + (i % 3) * 0.18, 3.2 + (i % 2) * 0.5, 6),
        new THREE.MeshBasicMaterial({ color: SCENERY_COLORS.forest.tree }),
      );
      crown.position.y = 2.8;
      treeGroup.add(crown);
      treeGroup.position.set(x, 0, z);
      outside.add(treeGroup);
      this.exteriorTrees.push(treeGroup);
    }
  }

  setScenery(scenery: Scenery) {
    this.scenery = scenery;
    this.applyColors();
  }

  setWeather(_weather: Weather) {
    // Weather effects will be added after the cabin and window view are verified.
  }

  setTimeOfDay(time: TimeOfDay) {
    this.timeOfDay = time;
    this.applyColors();
  }

  setViewMode(mode: ViewMode) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mode === "scenic" ? 1 : 1.5));
    this.resize();
  }

  resetCamera() {
    this.cameraYaw = 0;
    this.cameraPitch = 0;
  }

  private applyColors() {
    const palette = SCENERY_COLORS[this.scenery];
    this.scene.background = new THREE.Color(this.timeOfDay === "morning" ? palette.sky : TIME_SKY[this.timeOfDay]);
    (this.exteriorGround.material as THREE.MeshBasicMaterial).color.setHex(palette.ground);
    this.exteriorTrees.forEach((tree, index) => {
      const crown = tree.children[1] as THREE.Mesh;
      (crown.material as THREE.MeshBasicMaterial).color.setHex(palette.tree);
      if (this.scenery === "snow-village") crown.scale.set(1.15, 0.72, 1.15);
      else crown.scale.set(1, 1, 1);
      if (index % 3 === 0 && this.scenery === "ocean") tree.visible = false;
      else tree.visible = true;
    });
  }

  private resize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  };

  private tick = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.exteriorTrees.forEach((tree, index) => {
      tree.position.x += Math.sin(performance.now() * 0.00008 + index) * dt * 0.025;
    });
    this.camera.position.x += (this.cameraYaw - this.camera.position.x) * 0.06;
    this.camera.position.y += (1.62 + this.cameraPitch - this.camera.position.y) * 0.06;
    this.camera.lookAt(this.cameraYaw * 0.35, 1.65 + this.cameraPitch, -8);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("pointerdown", this.onPointerDown);
    canvas.removeEventListener("pointermove", this.onPointerMove);
    canvas.removeEventListener("pointerup", this.onPointerUp);
    canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
    this.renderer.dispose();
    canvas.remove();
  }
}
