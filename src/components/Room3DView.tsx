import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { FurnitureCategory, PlacedFurniture, RoomPlan } from "@/types/room";
import { floorTexture, wallTexture } from "@/engine/designTextures";
import { interiorNormal, roomCentroid, roomPolygon, wallSpan } from "@/engine/geometry";
import { overlappingLabels } from "@/engine/collisionFeedback";
import { floorDropMm, slopeRad } from "@/engine/slope";
import { normalizeDeg } from "@/engine/elementEdit";
import { buildFurnitureModel } from "@/engine/furnitureModels3d";
import { DEFAULT_SKIRTING_MM } from "@/engine/placement";
import { snapMm } from "@/engine/snap";
import { formatDimension } from "@/engine/units";

const DEFAULT_HEIGHT_MM: Record<FurnitureCategory, number> = {
  bed: 550,
  wardrobe: 2010,
  desk: 750,
  sofa: 850,
  table: 750,
  chair: 820,
  mirror: 1700,
  storage: 1350,
  nightstand: 550,
  rug: 15,
  other: 800,
};

const CAT_HEX: Record<FurnitureCategory, number> = {
  bed: 0xc8dbe8,
  wardrobe: 0xdccfb9,
  desk: 0xd8c6b0,
  sofa: 0xc5d6c5,
  table: 0xdecbb2,
  chair: 0xdfd3c2,
  mirror: 0xc5dde8,
  storage: 0xd9cebc,
  nightstand: 0xddd0bf,
  rug: 0xe3ddd0,
  other: 0xd6d6d6,
};

const M = 1000; // 1000 mm = 1 Three.js unit (meter)

const ROTATE_DEG_PER_PX = 0.4; // drag sensitivity for selected-furniture rotation (tunable knob)

// Selection and collision tints share the emissive mechanism. The collision
// red matches the hint chip background so tint and text read as one signal.
const SELECT_EMISSIVE = 0x0f6b5c;
const SELECT_EMISSIVE_INTENSITY = 0.22;
const COLLISION_EMISSIVE = 0xb3261e;
const COLLISION_EMISSIVE_INTENSITY = 0.55;

const EYE_HEIGHT_M = 1.6; // first-person camera height while walking
const WALK_SPEED_MPS = 2.2; // walk speed (tunable knob)
const LOOK_RAD_PER_PX = 0.005; // drag-to-look sensitivity (tunable knob)
const MOVE_KEYS = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"]);

const GLASS_STYLE: Record<"clear" | "tinted" | "frosted", { color: number; opacity: number; roughness: number }> = {
  clear: { color: 0xdfe9f0, opacity: 0.15, roughness: 0.05 },
  // Dark grey-green, near-opaque: reads as darkened colored glass, not pale haze.
  tinted: { color: 0x2f5245, opacity: 0.88, roughness: 0.12 },
  // Pale, near-solid: opaque blurred translucency, light against the tint.
  frosted: { color: 0xeef2f2, opacity: 0.95, roughness: 1 },
};

export interface Room3DViewProps {
  plan: RoomPlan;
  selectedId: string | null;
  snapEnabled: boolean;
  dark: boolean;
  onSelect: (id: string | null) => void;
  onMoveCommit: (id: string, xMm: number, yMm: number) => void;
  onRotateCommit: (id: string, rotationDeg: number) => void;
}

function Room3DView({ plan, selectedId, snapEnabled, dark, onSelect, onMoveCommit, onRotateCommit }: Room3DViewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ceilingMm, setCeilingMm] = useState(2400);
  const [resetTick, setResetTick] = useState(0);
  const [webglError, setWebglError] = useState<string | null>(null);
  // Drag-time overlap hint ("Overlaps <label>"), null when nothing overlaps.
  const [collisionHint, setCollisionHint] = useState<string | null>(null);
  // Keep the camera where the user left it across scene rebuilds (selecting an
  // item, editing the plan, toggling theme); only the Reset camera button re-frames.
  const camRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const lastResetRef = useRef(0);
  const [walk, setWalk] = useState(false);
  const walkRef = useRef(false);
  // Orbit camera saved when Walk turns on; restored exactly when Walk turns off.
  const orbitCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  // Imperative walk toggle registered by the scene effect, so Walk never rebuilds the scene.
  const walkApiRef = useRef<((on: boolean) => void) | null>(null);

  // Keep latest callbacks in refs so the Three.js scene doesn't tear down on prop changes
  const cbRef = useRef({ onSelect, onMoveCommit, onRotateCommit, snapEnabled });
  useEffect(() => {
    cbRef.current = { onSelect, onMoveCommit, onRotateCommit, snapEnabled };
  }, [onSelect, onMoveCommit, onRotateCommit, snapEnabled]);

  // Design textures: one CanvasTexture per (pattern+color), cached across scene
  // rebuilds; disposed on unmount, and stale entries evicted when design changes.
  const texCache = useRef(new Map<string, THREE.CanvasTexture>());
  useEffect(() => {
    const cache = texCache.current;
    return () => {
      for (const t of cache.values()) t.dispose();
      cache.clear();
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(dark ? 0x1c1b18 : 0xf4f2ee);

    // No design key → theme palette (mirror RoomCanvas); user colors win when present.
    const design = plan.design;
    const pal = dark
      ? { floor: "#2a2823", wall: "#c9c4b8", window: "#7fb2d9" }
      : { floor: "#ffffff", wall: "#3d3a33", window: "#5b8db8" };
    const floorColor = design?.floorColor ?? pal.floor;
    const wallColor = design?.wallColor ?? pal.wall;
    const windowFrameColor = design?.windowFrame ?? pal.window;
    const doorColor = design?.doorColor ?? pal.wall;
    const accentColor = design?.accentColor ?? wallColor;
    const wallPattern = design?.wallPattern ?? "plain";
    const floorPattern = design?.floorPattern ?? "plain";
    const windowGlass = design?.windowGlass ?? "clear";
    const usedTexKeys = new Set<string>();
    const getDesignTex = (key: string, make: () => THREE.CanvasTexture) => {
      usedTexKeys.add(key);
      let t = texCache.current.get(key);
      if (!t) {
        t = make();
        texCache.current.set(key, t);
      }
      return t;
    };

    const w = host.clientWidth || 800;
    const h = host.clientHeight || 600;
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch (err) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWebglError(err instanceof Error ? err.message : String(err));
      return;
    }
    setWebglError(null);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.innerHTML = "";
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 1.2;
    controls.maxDistance = 30;

    // Room bounds & center
    const pts = plan.walls.flatMap((wl) => [wl.startMm, wl.endMm]);
    const minX = Math.min(...pts.map((p) => p.x)) / M;
    const maxX = Math.max(...pts.map((p) => p.x)) / M;
    const minZ = Math.min(...pts.map((p) => p.y)) / M;
    const maxZ = Math.max(...pts.map((p) => p.y)) / M;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const span = Math.max(maxX - minX, maxZ - minZ, 3);

    // Floor slope: plan x/y map to world x/z; floor drops toward the larger
    // coordinate along the descent axis.
    const slopeDesign = { floorSlopeDeg: design?.floorSlopeDeg ?? 0, floorSlopeAxis: design?.floorSlopeAxis ?? "x" };
    const slopeRadVal = slopeRad(slopeDesign);
    const slopeAxis = design?.floorSlopeAxis ?? "x";
    // World axis perpendicular to descent: descent +x tilts about world Z, descent +z about world X.
    const slopePerp = slopeAxis === "x" ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    // Negative angle about Z drops the +x side; positive angle about X drops the +z side.
    const slopeTilt = slopeAxis === "x" ? -slopeRadVal : slopeRadVal;
    // Pivot alignment: the tilt pivots on geometry.roomCentroid (mean of wall
    // starts), the same pivot slope.floorDropMm uses, so 3D furniture heights
    // agree with the 2D placement clamp. The old bbox center (cx, cz) differs
    // on non-rectangular rooms.
    const pivot = roomCentroid(plan);
    // Signed drop: points beyond the pivot along the descent axis sit lower (negative y).
    const dropAt = (xMm: number, yMm: number) => floorDropMm(slopeDesign, plan, { x: xMm, y: yMm }) / M;

    const resetRequested = resetTick !== lastResetRef.current;
    lastResetRef.current = resetTick;
    if (!resetRequested && camRef.current) {
      camera.position.copy(camRef.current.pos);
      controls.target.copy(camRef.current.target);
    } else {
      camera.position.set(cx + span * 1.15, span * 0.95, cz + span * 1.15);
      controls.target.set(cx, 0.7, cz);
    }
    // A scene rebuild mid-walk must keep orbit disabled and the walk camera;
    // update() would clamp the walk camera (1m look target < minDistance), so
    // walk frames drive orientation with lookAt instead (see animate).
    controls.enabled = !walkRef.current;
    if (!walkRef.current) controls.update();

    // Walk-mode camera switch, called imperatively from the Walk button.
    walkApiRef.current = (on: boolean) => {
      walkRef.current = on;
      if (on) {
        orbitCamRef.current = { pos: camera.position.clone(), target: controls.target.clone() };
        camera.position.set(cx, EYE_HEIGHT_M, cz);
        controls.target.set(cx, EYE_HEIGHT_M, cz - 1);
        controls.enabled = false;
      } else if (orbitCamRef.current) {
        camera.position.copy(orbitCamRef.current.pos);
        controls.target.copy(orbitCamRef.current.target);
        controls.enabled = true;
        controls.update();
      }
    };

    // Lighting: bright enough that pale furniture hexes read clearly through
    // the translucent walls at the default camera, in both themes.
    scene.add(new THREE.AmbientLight(0xffffff, dark ? 0.95 : 1.0));
    const dir = new THREE.DirectionalLight(0xffffff, dark ? 0.85 : 0.9);
    dir.position.set(cx + span, span * 1.6, cz + span * 0.8);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    scene.add(dir);

    // Floor polygon (Shape in XY, rotated -90 deg around X -> XZ plane)
    if (plan.walls.length >= 3) {
      const shape = new THREE.Shape();
      plan.walls.forEach((wl, idx) => {
        const x = wl.startMm.x / M;
        const y = -wl.startMm.y / M;
        if (idx === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });
      shape.closePath();
      const floorGeo = new THREE.ShapeGeometry(shape);
      const floorTex =
        floorPattern === "plain"
          ? null
          : getDesignTex(`floor:${floorPattern}:${floorColor}`, () => floorTexture(floorPattern, floorColor));
      const floorMat = new THREE.MeshStandardMaterial({
        // pattern textures bake in floorColor; plain floor tints via material color
        color: floorTex ? 0xffffff : floorColor,
        map: floorTex,
        roughness: 0.9,
        side: THREE.DoubleSide,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      if (slopeRadVal > 0) {
        // Tilt the group, not the mesh, about the room centroid so the floor
        // pivot matches dropAt exactly.
        const g = new THREE.Group();
        g.position.set(pivot.x / M, 0, pivot.y / M);
        floor.position.set(-pivot.x / M, 0, -pivot.y / M);
        g.add(floor);
        g.rotateOnWorldAxis(slopePerp, slopeTilt);
        scene.add(g);
      } else {
        scene.add(floor);
      }
    }

    // Walls (translucent so you can orbit around and still see inside)
    const wallH = ceilingMm / M;
    const wallThick = 0.09;
    const wallTex =
      wallPattern === "plain"
        ? null
        : getDesignTex(`wall:${wallPattern}:${wallColor}`, () => wallTexture(wallPattern, wallColor));
    const accentTex =
      design?.accentWallId && wallTex
        ? getDesignTex(`wall:${wallPattern}:${accentColor}`, () => wallTexture(wallPattern, accentColor))
        : null;
    const wallEdgeMat = new THREE.LineBasicMaterial({ color: dark ? 0x8c867a : 0x6d675c });

    // Skirting strip width follows the design setting; design may be absent.
    const skirtingM = (design?.skirtingMm ?? DEFAULT_SKIRTING_MM) / M;
    // ponytail: skirting base does not follow the sloped floor; out of scope
    const skirtingPoly = skirtingM >= 0.001 && slopeRadVal === 0 ? roomPolygon(plan) : null;

    for (const wl of plan.walls) {
      const dx = (wl.endMm.x - wl.startMm.x) / M;
      const dz = (wl.endMm.y - wl.startMm.y) / M;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const isAccent = design?.accentWallId === wl.wallId;
      const tex = isAccent && accentTex ? accentTex : wallTex;
      const geo = new THREE.BoxGeometry(len, wallH, wallThick);
      if (tex) {
        // scale UVs so the pattern tiles ~1m per repeat regardless of wall size
        const uv = geo.attributes.uv as THREE.BufferAttribute;
        const ru = Math.max(1, Math.round(len));
        const rv = Math.max(1, Math.round(wallH));
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
        uv.needsUpdate = true;
      }
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          color: tex ? 0xffffff : isAccent ? accentColor : wallColor,
          map: tex,
          roughness: 0.85,
          transparent: true,
          // Low opacity: the wall tints everything behind it, and at 0.55 the
          // dark light-mode wall turned pale furniture grey. Edge lines keep
          // the room readable even when the wall is nearly ghosted out.
          opacity: 0.3,
        }),
      );
      mesh.position.set((wl.startMm.x + wl.endMm.x) / (2 * M), wallH / 2, (wl.startMm.y + wl.endMm.y) / (2 * M));
      mesh.rotation.y = -Math.atan2(dz, dx);
      mesh.receiveShadow = true;
      scene.add(mesh);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), wallEdgeMat);
      mesh.add(edges);
      if (skirtingPoly) {
        // Skirting reads as trim, so reuse the door color, opaque against translucent walls.
        const n = interiorNormal(plan, wl);
        const off = wallThick / 2 + skirtingM / 2;
        const skirt = new THREE.Mesh(
          new THREE.BoxGeometry(len, 0.1, skirtingM),
          new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.6 }),
        );
        skirt.position.set(
          (wl.startMm.x + wl.endMm.x) / (2 * M) + n.x * off,
          0.05,
          (wl.startMm.y + wl.endMm.y) / (2 * M) + n.y * off,
        );
        skirt.rotation.y = -Math.atan2(dz, dx);
        scene.add(skirt);
      }
    }

    // Architectural elements (doors, windows, radiators, pillars)
    for (const el of plan.architecturalElements) {
      if (el.type === "pillar" && el.xMm !== undefined && el.yMm !== undefined) {
        const pw = el.widthMm / M;
        const pd = (el.depthMm ?? el.widthMm) / M;
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(pw, wallH, pd),
          new THREE.MeshStandardMaterial({ color: 0x8a857a, roughness: 0.8 }),
        );
        mesh.position.set(el.xMm / M, wallH / 2, el.yMm / M);
        mesh.castShadow = true;
        scene.add(mesh);
        continue;
      }
      const spanInfo = wallSpan(plan, el);
      if (!spanInfo) continue;
      const dx = (spanInfo.end.x - spanInfo.start.x) / M;
      const dz = (spanInfo.end.y - spanInfo.start.y) / M;
      const len = Math.hypot(dx, dz);
      const z0 = el.type === "window" ? 0.9 : el.type === "radiator" ? 0.12 : 0;
      const z1 =
        el.type === "window"
          ? Math.min(wallH - 0.15, 2.1)
          : el.type === "radiator"
            ? 0.72
            : Math.min(wallH - 0.1, 2.1);
      const hEl = Math.max(0.1, z1 - z0);
      const midX = (spanInfo.start.x + spanInfo.end.x) / (2 * M);
      const midZ = (spanInfo.start.y + spanInfo.end.y) / (2 * M);

      if (el.type === "window") {
        // Frame (rails + stiles), glass pane, and mullion bars in a wall-local group
        const frameMat = new THREE.MeshStandardMaterial({ color: windowFrameColor, roughness: 0.6 });
        const glass = GLASS_STYLE[windowGlass];
        const innerL = Math.max(0.02, len - 0.14);
        const innerH = Math.max(0.02, hEl - 0.14);
        const g = new THREE.Group();
        g.position.set(midX, z0 + hEl / 2, midZ);
        g.rotation.y = -Math.atan2(dz, dx);
        const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
          m.position.set(x, y, z);
          g.add(m);
        };
        addBox(len, 0.07, 0.1, 0, hEl / 2 - 0.035, 0, frameMat);
        addBox(len, 0.07, 0.1, 0, -(hEl / 2 - 0.035), 0, frameMat);
        addBox(0.07, innerH, 0.1, -(len / 2 - 0.035), 0, 0, frameMat);
        addBox(0.07, innerH, 0.1, len / 2 - 0.035, 0, 0, frameMat);
        // Glass/mullions sit just proud of the wall box front face (0.045),
        // else the wall's depth-write hides the pane entirely.
        addBox(
          innerL,
          innerH,
          0.02,
          0,
          0,
          0.05,
          new THREE.MeshStandardMaterial({
            color: glass.color,
            transparent: true,
            opacity: glass.opacity,
            roughness: glass.roughness,
          }),
        );
        if ((design?.windowMullions ?? 1) >= 1) {
          addBox(innerL, 0.03, 0.04, 0, 0, 0.05, frameMat);
          addBox(0.03, innerH, 0.04, 0, 0, 0.05, frameMat);
        }
        if (design?.windowMullions === 2) {
          addBox(0.03, innerH, 0.04, -innerL / 4, 0, 0.05, frameMat);
          addBox(0.03, innerH, 0.04, innerL / 4, 0, 0.05, frameMat);
        }
        scene.add(g);
        continue;
      }

      const color = el.type === "radiator" ? 0xc98a7d : doorColor;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(len, hEl, el.type === "radiator" ? 0.14 : 0.12),
        new THREE.MeshStandardMaterial({ color, roughness: 0.5 }),
      );
      mesh.position.set(midX, z0 + hEl / 2, midZ);
      mesh.rotation.y = -Math.atan2(dz, dx);
      scene.add(mesh);
    }

    // Evict cached textures no longer used by the current design (design changed)
    for (const [k, t] of texCache.current) {
      if (!usedTexKeys.has(k)) {
        t.dispose();
        texCache.current.delete(k);
      }
    }

    // Furniture models (interactive: click to select, drag to move on floor)
    const setEmissive = (group: THREE.Object3D, hex: number, intensity: number) => {
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const m = mesh.material as THREE.MeshStandardMaterial;
        m.emissive.setHex(hex);
        m.emissiveIntensity = intensity;
      });
    };
    // Restore whatever the selection state asks for (used to unwind a tint).
    const tintSelected = (group: THREE.Object3D) => {
      const selected = group.userData.instanceId === selectedId;
      setEmissive(group, selected ? SELECT_EMISSIVE : 0x000000, selected ? SELECT_EMISSIVE_INTENSITY : 0);
    };
    const furnitureGroups: THREE.Object3D[] = [];
    for (const item of plan.furniture) {
      const hMm = item.heightMm ?? DEFAULT_HEIGHT_MM[item.category] ?? 800;
      const group = buildFurnitureModel(
        item.category,
        item.widthMm / M,
        hMm / M,
        item.depthMm / M,
        CAT_HEX[item.category] ?? CAT_HEX.other,
        item.instanceId,
      );
      // Models have their base at y=0, so no half-height offset like the old box.
      // On a sloped floor furniture sits on the tilted plane; rugs and mirrors
      // stay flat with a tiny epsilon so they read as floor coverings.
      const flatOnFloor = slopeRadVal > 0 && (item.category === "rug" || item.category === "mirror");
      const baseY = slopeRadVal > 0
        ? -dropAt(item.xMm, item.yMm) + (flatOnFloor ? 0.002 : 0)
        : 0;
      group.position.set(item.xMm / M, baseY, item.yMm / M);
      group.rotation.y = -(item.rotationDeg * Math.PI) / 180;
      if (slopeRadVal > 0 && !flatOnFloor) {
        // Same tilt sign as the floor group so the base sits flush on the plane.
        group.rotateOnWorldAxis(slopePerp, slopeTilt);
      }
      group.userData = { instanceId: item.instanceId, item };
      tintSelected(group);
      scene.add(group);
      furnitureGroups.push(group);
    }

    // Walk mode: drag-to-look (no pointer-lock API, headless-e2e safe) + WASD/arrows.
    let look: { yaw: number; pitch: number; lastX: number; lastY: number } | null = null;
    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (!walkRef.current) return;
      const k = e.key.toLowerCase();
      if (!MOVE_KEYS.has(k)) return;
      // Capture phase: swallow movement keys so the App arrow-nudge cannot fire while walking.
      e.preventDefault();
      e.stopPropagation();
      keys.add(k);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
    };
    const onBlur = () => keys.clear();
    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    const fwd = new THREE.Vector3();
    const rightV = new THREE.Vector3();
    const moveV = new THREE.Vector3();
    const lookDir = new THREE.Vector3();
    const UP = new THREE.Vector3(0, 1, 0);
    const clock = new THREE.Clock();

    // Raycaster for clicking & dragging furniture on the y=0 floor plane
    const raycaster = new THREE.Raycaster();
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pointer = new THREE.Vector2();
    const hitPoint = new THREE.Vector3();
    // With `rot` = game-style yaw rotation of the selected item; without = floor-drag move.
    let dragging:
      | { mesh: THREE.Object3D; offsetX: number; offsetZ: number; moved: boolean }
      | { mesh: THREE.Object3D; moved: boolean; rot: { startDeg: number; startClientX: number; deg: number } }
      | null = null;

    // Live collision feedback while dragging (orbit mode): red tint + hint.
    // Recomputed only when the rounded position/rotation changes, not per
    // pointermove event.
    let feedbackKey: string | null = null;
    let feedbackGroup: THREE.Object3D | null = null;

    const clearCollisionFeedback = () => {
      feedbackKey = null;
      if (feedbackGroup) {
        tintSelected(feedbackGroup);
        feedbackGroup = null;
      }
      setCollisionHint(null);
    };

    const updateCollisionFeedback = (group: THREE.Object3D, liveRotDeg: number) => {
      // ponytail: 10 mm rounding keeps the overlap query off the raw pointermove
      // path; the drop commit snaps to the grid anyway, so sub-10mm jitter adds
      // no information. Finer grain only if feedback flickers in use.
      const xMm = Math.round((group.position.x * M) / 10) * 10;
      const yMm = Math.round((group.position.z * M) / 10) * 10;
      const rot = Math.round(liveRotDeg);
      const key = `${group.userData.instanceId}:${xMm}:${yMm}:${rot}`;
      if (key === feedbackKey) return;
      feedbackKey = key;
      const item = group.userData.item as PlacedFurniture;
      const labels = overlappingLabels(plan, item, xMm, yMm, rot);
      if (labels.length > 0) {
        feedbackGroup = group;
        setEmissive(group, COLLISION_EMISSIVE, COLLISION_EMISSIVE_INTENSITY);
        setCollisionHint(labels.join(", "));
      } else {
        clearCollisionFeedback();
      }
    };

    const setPointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (walkRef.current) {
        // Drag-to-look: seed yaw/pitch from the current view direction.
        camera.getWorldDirection(lookDir);
        look = {
          yaw: Math.atan2(-lookDir.x, -lookDir.z),
          pitch: Math.asin(THREE.MathUtils.clamp(lookDir.y, -1, 1)),
          lastX: e.clientX,
          lastY: e.clientY,
        };
        return;
      }
      setPointer(e);
      const hits = raycaster.intersectObjects(furnitureGroups, true);
      if (hits.length > 0) {
        // Hit lands on a child mesh; walk up to the furniture group that carries the id.
        let mesh: THREE.Object3D | null = hits[0]!.object;
        while (mesh && mesh.userData.instanceId === undefined) mesh = mesh.parent;
        if (!mesh) return;
        // ponytail: select deferred to pointerup — selecting here changed
        // selectedId, which rebuilt the scene mid-drag and dropped `dragging`.
        if (e.shiftKey || e.altKey) {
          // Modifier held: horizontal drag yaws the item instead of moving it.
          const startDeg = (mesh.userData.item as { rotationDeg: number }).rotationDeg;
          dragging = { mesh, moved: false, rot: { startDeg, startClientX: e.clientX, deg: startDeg } };
        } else if (raycaster.ray.intersectPlane(floorPlane, hitPoint)) {
          dragging = {
            mesh,
            offsetX: mesh.position.x - hitPoint.x,
            offsetZ: mesh.position.z - hitPoint.z,
            moved: false,
          };
        }
        if (dragging) {
          // Capture-phase on host fires before OrbitControls' bubble-phase
          // listener on the canvas, so orbit never starts on a furniture grab.
          controls.enabled = false;
          renderer.domElement.style.cursor = "grabbing";
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (look) {
        look.yaw -= (e.clientX - look.lastX) * LOOK_RAD_PER_PX;
        look.pitch = THREE.MathUtils.clamp(look.pitch + (e.clientY - look.lastY) * LOOK_RAD_PER_PX, -1.45, 1.45);
        look.lastX = e.clientX;
        look.lastY = e.clientY;
        const cp = Math.cos(look.pitch);
        lookDir.set(-Math.sin(look.yaw) * cp, Math.sin(look.pitch), -Math.cos(look.yaw) * cp);
        // Steer via the orbit target 1m ahead: walk frames do camera.lookAt
        // (never controls.update()), so damping never fights the look direction.
        controls.target.copy(camera.position).addScaledVector(lookDir, 1);
        return;
      }
      if (!dragging) return;
      if ("rot" in dragging) {
        dragging.moved = true;
        dragging.rot.deg = normalizeDeg(dragging.rot.startDeg + (e.clientX - dragging.rot.startClientX) * ROTATE_DEG_PER_PX);
        dragging.mesh.rotation.y = -(dragging.rot.deg * Math.PI) / 180;
        updateCollisionFeedback(dragging.mesh, dragging.rot.deg);
        return;
      }
      setPointer(e);
      if (raycaster.ray.intersectPlane(floorPlane, hitPoint)) {
        dragging.moved = true;
        dragging.mesh.position.x = hitPoint.x + dragging.offsetX;
        dragging.mesh.position.z = hitPoint.z + dragging.offsetZ;
        const item = dragging.mesh.userData.item as PlacedFurniture;
        updateCollisionFeedback(dragging.mesh, item.rotationDeg);
      }
    };

    const onPointerUp = () => {
      if (look) {
        look = null;
        return;
      }
      if (!dragging) return;
      const d = dragging;
      dragging = null;
      controls.enabled = true;
      renderer.domElement.style.cursor = "";
      clearCollisionFeedback();
      const id = d.mesh.userData.instanceId as string;
      cbRef.current.onSelect(id);
      if ("rot" in d) {
        // Commit only when the rounded angle actually differs: a 1px jiggle
        // (0.4 deg) must not push a no-op undo entry.
        const deg = Math.round(d.rot.deg);
        if (deg !== d.rot.startDeg) cbRef.current.onRotateCommit(id, deg);
      } else if (d.moved) {
        const snap = (v: number) => (cbRef.current.snapEnabled ? snapMm(v) : Math.round(v));
        cbRef.current.onMoveCommit(id, snap(d.mesh.position.x * M), snap(d.mesh.position.z * M));
      }
    };

    host.addEventListener("pointerdown", onPointerDown, { capture: true });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    const ro = new ResizeObserver(() => {
      const nw = host.clientWidth || 800;
      const nh = host.clientHeight || 600;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(host);

    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.1);
      if (walkRef.current) {
        // Walk frames never call controls.update(): its radius/polar clamps
        // would fight the 1m look target. Orientation is lookAt-driven.
        if (keys.size > 0) {
          // WASD/arrows move on the floor plane; camera and target translate
          // together so movement is a pure translation.
          camera.getWorldDirection(fwd);
          fwd.y = 0;
          if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
          fwd.normalize();
          rightV.crossVectors(fwd, UP);
          moveV.set(0, 0, 0);
          if (keys.has("w") || keys.has("arrowup")) moveV.add(fwd);
          if (keys.has("s") || keys.has("arrowdown")) moveV.sub(fwd);
          if (keys.has("d") || keys.has("arrowright")) moveV.add(rightV);
          if (keys.has("a") || keys.has("arrowleft")) moveV.sub(rightV);
          if (moveV.lengthSq() > 0) {
            moveV.normalize().multiplyScalar(WALK_SPEED_MPS * dt);
            camera.position.add(moveV);
            // ponytail: flat eye height, no sloped-floor follow or wall collision
            camera.position.y = EYE_HEIGHT_M;
            controls.target.add(moveV);
          }
        }
        camera.lookAt(controls.target);
      } else {
        controls.update();
      }
      // e2e hook: camera position must survive selection / plan edits.
      (window as unknown as { __rpCam3d?: number[] }).__rpCam3d = camera.position.toArray();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      camRef.current = { pos: camera.position.clone(), target: controls.target.clone() };
      walkApiRef.current = null;
      // The DOM chip outlives the scene: a mid-drag plan change (Escape, undo,
      // nudge) rebuilds this effect, so clear the hint here or it sticks.
      setCollisionHint(null);
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      host.removeEventListener("pointerdown", onPointerDown, { capture: true });
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      controls.dispose();
      renderer.dispose();
    };
  }, [plan, selectedId, dark, ceilingMm, resetTick]);

  if (webglError)
    return (
      <div style={{ display: "grid", placeItems: "center", width: "100%", height: "100%", textAlign: "center", padding: 24, fontFamily: "system-ui, sans-serif" }}>
        <p>3D view needs WebGL, which isn&apos;t available here: {webglError}</p>
        <p>Enable hardware acceleration or try a different browser to see the 3D view — the 2D planner keeps working.</p>
      </div>
    );

  return (
    <div style={{ width: "100%", height: "100%", position: "relative" }}>
      <div ref={hostRef} style={{ width: "100%", height: "100%" }} aria-label="3D Three.js room view" />
      {collisionHint && (
        <div
          role="status"
          style={{
            position: "absolute",
            // Bottom-centre: the selection bar owns the top band and the FAB
            // plus iso-controls own the bottom, so this is the clear strip.
            bottom: 80,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 20,
            background: "#b3261e",
            color: "#ffffff",
            fontSize: 13,
            fontWeight: 600,
            padding: "6px 12px",
            borderRadius: 8,
            pointerEvents: "none",
          }}
        >
          Overlaps {collisionHint}
        </div>
      )}
      <div className="iso-controls" aria-label="3D view controls">
        <button
          aria-label="Walk mode"
          aria-pressed={walk}
          onClick={() => {
            const next = !walk;
            setWalk(next);
            walkApiRef.current?.(next);
          }}
        >
          Walk
        </button>
        <button
          onClick={() => {
            // Reset re-frames to the orbit default and always leaves walk mode.
            walkRef.current = false;
            setWalk(false);
            setResetTick((t) => t + 1);
          }}
        >
          Reset camera
        </button>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
          Ceiling: {formatDimension(ceilingMm, plan.unitsDisplay)}
          <input
            type="range"
            min={2000}
            max={3600}
            step={100}
            value={ceilingMm}
            onChange={(e) => setCeilingMm(Number(e.target.value))}
            aria-label="Ceiling height"
          />
        </label>
        <span className="small">
          {walk
            ? "WASD or arrow keys to move · Drag to look around"
            : "Drag empty space to orbit · Scroll to zoom · Drag furniture to move · Shift-drag furniture to rotate"}
        </span>
      </div>
    </div>
  );
}

export default Room3DView;
