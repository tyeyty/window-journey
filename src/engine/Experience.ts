import * as THREE from "three";
import type { Scenery, TimeOfDay, ViewMode, Weather } from "../types";

type TreeSeed = { x: number; z: number; scale: number; lean: number };

const PALETTES: Record<Scenery, { ground: number; far: number; near: number; water: number; tree: number }> = {
  forest: { ground: 0x526b4b, far: 0x526c61, near: 0x304c3d, water: 0x526f70, tree: 0x34533d },
  ocean: { ground: 0xc5b28a, far: 0x9bb8c1, near: 0x5d8792, water: 0x397d91, tree: 0x47745f },
  mountain: { ground: 0x71806d, far: 0x788b9a, near: 0x526575, water: 0x66828a, tree: 0x3e5949 },
  countryside: { ground: 0x87915c, far: 0x9caa80, near: 0x6d8154, water: 0x6d8b83, tree: 0x557149 },
  "snow-village": { ground: 0xcbd4d8, far: 0xaebfca, near: 0x879eac, water: 0x7895a5, tree: 0x526d70 },
  lake: { ground: 0x647b61, far: 0x849a9a, near: 0x526e70, water: 0x477d88, tree: 0x3e5b49 },
};

const SKY: Record<TimeOfDay, { background: number; fog: number; ambient: number; sun: number; intensity: number }> = {
  morning: { background: 0xa7c5d1, fog: 0xa7c5d1, ambient: 0xb9c8d0, sun: 0xffd5a1, intensity: 1.45 },
  day: { background: 0x8eb6d0, fog: 0x9abed0, ambient: 0xd4e1e8, sun: 0xfff1d0, intensity: 1.8 },
  sunset: { background: 0xd18b72, fog: 0xd9a18b, ambient: 0xb9a0a0, sun: 0xffad78, intensity: 1.15 },
  night: { background: 0x182b45, fog: 0x26394f, ambient: 0x58677d, sun: 0x91a8d0, intensity: 0.48 },
};

export class Experience {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(48, 1, 0.1, 900);
  private clock = new THREE.Clock();
  private raf = 0;
  private disposed = false;
  private world = new THREE.Group();
  private forest = new THREE.Group();
  private trees: TreeSeed[] = [];
  private ground!: THREE.Mesh;
  private farRidge!: THREE.Mesh;
  private nearRidge!: THREE.Mesh;
  private water!: THREE.Mesh;
  private rain!: THREE.Points;
  private snow!: THREE.Points;
  private ambient!: THREE.HemisphereLight;
  private sun!: THREE.DirectionalLight;
  private cabinLights: THREE.PointLight[] = [];
  private scenery: Scenery = "forest";
  private weather: Weather = "clear";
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
    this.cameraYaw = THREE.MathUtils.clamp(this.cameraYaw - dx * 0.0022, -0.24, 0.24);
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.0015, -0.12, 0.12);
  };
  private onPointerUp = () => { this.dragging = false; };

  constructor(private host: HTMLDivElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = false;
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(host.clientWidth, host.clientHeight);
    this.renderer.domElement.className = "journey-canvas";
    this.renderer.domElement.setAttribute("aria-label", "Interactive view from inside a moving train");
    host.appendChild(this.renderer.domElement);

    this.camera.position.set(0, 1.55, 4.15);
    this.camera.lookAt(0, 1.65, -35);
    this.scene.fog = new THREE.Fog(0xa7c5d1, 70, 360);

    this.ambient = new THREE.HemisphereLight(0xb9c8d0, 0x554538, 1.1);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(0xffd5a1, 1.45);
    this.sun.position.set(-25, 38, -45);
    this.scene.add(this.sun);

    this.buildCabin();
    this.buildWorld();
    this.buildWeather();
    this.applyPalette();
    this.applyTime();
    this.applyWeather();

    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.addEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.addEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.addEventListener("pointercancel", this.onPointerUp);
    window.addEventListener("resize", this.resize);
    this.tick();
  }

  private pixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    const pixels = Math.max(1, this.host.clientWidth * this.host.clientHeight);
    const budgetRatio = Math.sqrt(2_400_000 / pixels);
    return Math.max(1, Math.min(dpr, 1.5, budgetRatio));
  }

  private material(color: number, roughness = 0.82, metalness = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
  }

  private addBox(parent: THREE.Object3D, size: [number, number, number], position: [number, number, number], color: number, material?: THREE.Material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material ?? this.material(color));
    mesh.position.set(...position);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  }

  private buildCabin() {
    const wood = this.material(0x5b4032);
    const darkWood = this.material(0x302a29);
    const brass = this.material(0xb28a50, 0.35, 0.65);
    const upholstery = this.material(0x6d5145);
    const floor = this.addBox(this.scene, [7.4, 0.18, 12], [0, 0.03, 0], 0, wood);
    floor.position.y = -0.04;
    this.addBox(this.scene, [7.4, 0.22, 12], [0, 4.15, 0], 0, darkWood);
    this.addBox(this.scene, [0.18, 4.1, 12], [-3.7, 2.05, 0], 0, darkWood);
    this.addBox(this.scene, [0.18, 4.1, 12], [3.7, 2.05, 0], 0, darkWood);

    // A wide opening framed by timber; the open aperture keeps the outside view unobstructed.
    this.addBox(this.scene, [7.4, 0.42, 0.28], [0, 0.34, -3.45], 0, wood);
    this.addBox(this.scene, [7.4, 0.48, 0.28], [0, 3.84, -3.45], 0, wood);
    this.addBox(this.scene, [0.34, 3.1, 0.28], [-3.53, 2.05, -3.45], 0, wood);
    this.addBox(this.scene, [0.34, 3.1, 0.28], [3.53, 2.05, -3.45], 0, wood);
    this.addBox(this.scene, [0.09, 3.05, 0.18], [0, 2.05, -3.39], 0, brass);
    this.addBox(this.scene, [6.8, 0.08, 0.18], [0, 0.58, -3.39], 0, brass);
    this.addBox(this.scene, [6.8, 0.08, 0.18], [0, 3.52, -3.39], 0, brass);

    // Facing benches establish a quiet vintage compartment.
    for (const z of [-1.55, 2.1]) {
      this.addBox(this.scene, [5.8, 0.5, 1.25], [0, 0.65, z], 0, upholstery);
      this.addBox(this.scene, [5.8, 1.15, 0.38], [0, 1.35, z + (z < 0 ? -0.48 : 0.48)], 0, upholstery);
      for (const x of [-2.5, 2.5]) this.addBox(this.scene, [0.18, 0.55, 0.18], [x, 0.25, z], 0, darkWood);
    }

    for (const x of [-3.1, 3.1]) {
      const lamp = new THREE.PointLight(0xffc98c, 0.0, 9, 2);
      lamp.position.set(x, 3.35, 0.1);
      this.scene.add(lamp);
      this.cabinLights.push(lamp);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.22, 12), this.material(0xc7a16b, 0.5, 0.2));
      shade.position.set(x, 3.52, 0.1);
      this.scene.add(shade);
    }
  }

  private buildWorld() {
    this.world.position.z = 0;
    this.scene.add(this.world);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 420), this.material(0x526b4b));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.set(0, -0.22, -190);
    this.world.add(this.ground);

    this.farRidge = this.makeRidge(0x526c61, 170, 70, -210);
    this.nearRidge = this.makeRidge(0x304c3d, 120, 36, -130);
    this.world.add(this.farRidge, this.nearRidge);

    this.water = new THREE.Mesh(new THREE.PlaneGeometry(240, 250), this.material(0x526f70, 0.28, 0.1));
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(0, -0.05, -180);
    this.world.add(this.water);

    const trunkGeometry = new THREE.CylinderGeometry(0.12, 0.18, 1.5, 5);
    const crownGeometry = new THREE.ConeGeometry(0.85, 2.8, 6);
    const trunkMaterial = this.material(0x594638);
    const crownMaterial = this.material(0x34533d);
    const count = 100;
    const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, count);
    const crowns = new THREE.InstancedMesh(crownGeometry, crownMaterial, count);
    this.trees = [];
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (5.5 + ((i * 37) % 46) / 10);
      const z = -16 - ((i * 53) % 190);
      const scale = 0.65 + ((i * 17) % 60) / 100;
      const lean = ((i * 19) % 10 - 5) * 0.012;
      this.trees.push({ x, z, scale, lean });
      dummy.position.set(x, 0.6 * scale, z);
      dummy.scale.set(scale, scale, scale);
      dummy.rotation.z = lean;
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 2.25 * scale, z);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    this.forest.add(trunks, crowns);
    this.world.add(this.forest);
  }

  private makeRidge(color: number, width: number, height: number, z: number) {
    const points: THREE.Vector2[] = [];
    const segments = 32;
    for (let i = 0; i <= segments; i++) {
      const x = -width / 2 + (width * i) / segments;
      const wave = Math.sin(i * 1.73) * 0.55 + Math.sin(i * 0.49) * 0.45;
      points.push(new THREE.Vector2(x, 4 + Math.max(0.5, (wave + 1.2) * height * 0.28)));
    }
    const shape = new THREE.Shape();
    shape.moveTo(points[0].x, -4);
    for (const point of points) shape.lineTo(point.x, point.y);
    shape.lineTo(width / 2, -4);
    shape.closePath();
    const geometry = new THREE.ShapeGeometry(shape, 1);
    const mesh = new THREE.Mesh(geometry, this.material(color));
    mesh.position.set(0, 0, z);
    return mesh;
  }

  private buildWeather() {
    const count = 360;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = Math.random() * 9;
      positions[i * 3 + 2] = -Math.random() * 150;
    }
    const rainGeometry = new THREE.BufferGeometry();
    rainGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.rain = new THREE.Points(rainGeometry, new THREE.PointsMaterial({ color: 0xb9d7e8, size: 0.045, transparent: true, opacity: 0.0 }));
    this.scene.add(this.rain);

    const snowPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 18;
      snowPositions[i * 3 + 1] = Math.random() * 9;
      snowPositions[i * 3 + 2] = -Math.random() * 150;
    }
    const snowGeometry = new THREE.BufferGeometry();
    snowGeometry.setAttribute("position", new THREE.BufferAttribute(snowPositions, 3));
    this.snow = new THREE.Points(snowGeometry, new THREE.PointsMaterial({ color: 0xffffff, size: 0.085, transparent: true, opacity: 0.0 }));
    this.scene.add(this.snow);
  }

  setScenery(scenery: Scenery) {
    this.scenery = scenery;
    this.applyPalette();
  }

  setWeather(weather: Weather) {
    this.weather = weather;
    this.applyWeather();
  }

  setTimeOfDay(time: TimeOfDay) {
    this.timeOfDay = time;
    this.applyTime();
  }

  setViewMode(mode: ViewMode) {
    this.viewMode = mode;
    this.renderer.setPixelRatio(mode === "scenic" ? Math.min(1, this.pixelRatio()) : this.pixelRatio());
  }

  resetCamera() {
    this.cameraYaw = 0;
    this.cameraPitch = 0;
  }

  private applyPalette() {
    const palette = PALETTES[this.scenery];
    (this.ground.material as THREE.MeshStandardMaterial).color.setHex(palette.ground);
    (this.farRidge.material as THREE.MeshStandardMaterial).color.setHex(palette.far);
    (this.nearRidge.material as THREE.MeshStandardMaterial).color.setHex(palette.near);
    (this.water.material as THREE.MeshStandardMaterial).color.setHex(palette.water);
    this.forest.visible = ["forest", "mountain", "countryside", "snow-village", "lake"].includes(this.scenery);
    this.water.visible = ["ocean", "lake"].includes(this.scenery);
  }

  private applyTime() {
    const tone = SKY[this.timeOfDay];
    this.scene.background = new THREE.Color(tone.background);
    (this.scene.fog as THREE.Fog).color.setHex(tone.fog);
    this.ambient.color.setHex(tone.ambient);
    this.ambient.intensity = this.timeOfDay === "night" ? 0.72 : 1.1;
    this.sun.color.setHex(tone.sun);
    this.sun.intensity = tone.intensity;
    this.cabinLights.forEach((light) => { light.intensity = this.timeOfDay === "night" ? 1.8 : this.timeOfDay === "sunset" ? 0.5 : 0.08; });
  }

  private applyWeather() {
    const fog = this.scene.fog as THREE.Fog;
    fog.near = this.weather === "fog" ? 12 : 70;
    fog.far = this.weather === "fog" ? 125 : this.weather === "storm" ? 180 : 360;
    (this.rain.material as THREE.PointsMaterial).opacity = ["rain", "storm"].includes(this.weather) ? (this.weather === "storm" ? 0.8 : 0.48) : 0;
    (this.snow.material as THREE.PointsMaterial).opacity = this.weather === "snow" ? 0.9 : 0;
  }

  private resize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(this.viewMode === "scenic" ? Math.min(1, this.pixelRatio()) : this.pixelRatio());
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.fov = width < height ? 55 : 45;
    this.camera.updateProjectionMatrix();
  };

  private tick = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.forest.position.z += dt * 5.8;
    if (this.forest.position.z > 190) this.forest.position.z = 0;
    this.water.position.z += dt * 0.35;
    if (this.water.position.z > -80) this.water.position.z = -180;
    this.camera.position.x += (this.cameraYaw * 2.4 - this.camera.position.x) * 0.06;
    this.camera.position.y += (1.55 + this.cameraPitch * 2.2 - this.camera.position.y) * 0.06;
    this.camera.lookAt(this.camera.position.x * 0.28, 1.65 + this.cameraPitch, -35);
    this.updateParticles(this.rain, dt, 13);
    this.updateParticles(this.snow, dt, 2.3);
    this.renderer.render(this.scene, this.camera);
  };

  private updateParticles(points: THREE.Points, dt: number, speed: number) {
    const attribute = points.geometry.getAttribute("position") as THREE.BufferAttribute;
    const array = attribute.array as Float32Array;
    for (let i = 0; i < array.length; i += 3) {
      array[i + 1] -= dt * speed;
      array[i + 2] += dt * speed * 0.55;
      if (array[i + 1] < 0 || array[i + 2] > 5) {
        array[i] = (Math.random() - 0.5) * 18;
        array[i + 1] = 5 + Math.random() * 5;
        array[i + 2] = -100 - Math.random() * 50;
      }
    }
    attribute.needsUpdate = true;
  }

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
      if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.InstancedMesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
    this.renderer.dispose();
    canvas.remove();
  }
}