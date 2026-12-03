import * as THREE from "three";
import type { Scenery, TimeOfDay, ViewMode, Weather } from "../types";

/**
 * Temporary WebGL smoke-test scene.
 * Keep this deliberately simple until rendering is confirmed on desktop and iOS.
 * MeshBasicMaterial does not depend on lights, so visible geometry confirms that
 * the renderer, camera, scene and render loop are all working.
 */
const SCENERY_COLORS: Record<Scenery, { sky: number; ground: number }> = {
  forest: { sky: 0x8ecae6, ground: 0x5b8c55 },
  ocean: { sky: 0x9bd3df, ground: 0x287b91 },
  mountain: { sky: 0xb4c8d8, ground: 0x718477 },
  countryside: { sky: 0xc9d9a5, ground: 0x879b50 },
  "snow-village": { sky: 0xc9d9e8, ground: 0xe8edf0 },
  lake: { sky: 0xa8cbd0, ground: 0x477d79 },
};

const TIME_SKY: Record<TimeOfDay, number> = {
  morning: 0x8ecae6,
  day: 0x65b5e8,
  sunset: 0xe99a78,
  night: 0x172b49,
};

export class Experience {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
  private clock = new THREE.Clock();
  private raf = 0;
  private disposed = false;
  private cube!: THREE.Mesh;
  private ground!: THREE.Mesh;
  private scenery: Scenery = "forest";
  private timeOfDay: TimeOfDay = "morning";
  private viewMode: ViewMode = "real3d";
  private cameraYaw = 0;
  private cameraPitch = 0;
  private dragging = false;
  private lastPointer = { x: 0, y: 0 };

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
    this.cameraYaw = THREE.MathUtils.clamp(this.cameraYaw - dx * 0.002, -0.6, 0.6);
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.0015, -0.25, 0.25);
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
    this.renderer.setClearColor(TIME_SKY.morning, 1);
    this.renderer.domElement.className = "journey-canvas";
    this.renderer.domElement.setAttribute("aria-label", "Window Journey WebGL test scene");
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.host.appendChild(this.renderer.domElement);

    this.camera.position.set(0, 1.1, 8);
    this.camera.lookAt(0, 0, -3);

    // Bright, unlit geometry makes the first rendering test easy to recognize.
    this.cube = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 2.2, 2.2),
      new THREE.MeshBasicMaterial({ color: 0xff8a3d }),
    );
    this.cube.position.set(0, 0, -3);
    this.scene.add(this.cube);

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshBasicMaterial({ color: SCENERY_COLORS.forest.ground }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.set(0, -1.7, -20);
    this.scene.add(this.ground);

    const treeMaterial = new THREE.MeshBasicMaterial({ color: 0x245b45 });
    for (const x of [-5, -3.8, 3.8, 5]) {
      const tree = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.8, 5), treeMaterial);
      tree.position.set(x, -0.25, -7 - Math.abs(x) * 0.25);
      this.scene.add(tree);
    }

    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.addEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.addEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.addEventListener("pointercancel", this.onPointerUp);
    window.addEventListener("resize", this.resize);
    this.resize();
    this.tick();
  }

  setScenery(scenery: Scenery) {
    this.scenery = scenery;
    this.applyColors();
  }

  setWeather(_weather: Weather) {
    // Weather effects will be restored after the base scene renders reliably.
  }

  setTimeOfDay(time: TimeOfDay) {
    this.timeOfDay = time;
    this.applyColors();
  }

  setViewMode(mode: ViewMode) {
    this.viewMode = mode;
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
    (this.ground.material as THREE.MeshBasicMaterial).color.setHex(palette.ground);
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
    this.cube.rotation.x += dt * 0.22;
    this.cube.rotation.y += dt * 0.38;
    this.camera.position.x += (this.cameraYaw - this.camera.position.x) * 0.06;
    this.camera.position.y += (1.1 + this.cameraPitch - this.camera.position.y) * 0.06;
    this.camera.lookAt(this.cameraYaw * 0.25, this.cameraPitch, -3);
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
