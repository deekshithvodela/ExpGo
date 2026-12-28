import * as THREE from 'three';
import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MapLibreMap,
} from 'maplibre-gl';

export type DelegateAvatarVariant = 'male' | 'female';
export type AvatarLocomotionMode = 'idle' | 'walk' | 'jog' | 'hoverboard';

export const DEFAULT_AVATAR_SCALE = 2.05;
export const HOVERBOARD_ENTER_SPEED_MPS = 5.2; // ~18.7 km/h (vehicle / cycling pace)
export const HOVERBOARD_EXIT_SPEED_MPS = 4.4; // Hysteresis band prevents GPS jitter flicker

export interface DelegateAvatarState {
  lat: number;
  lng: number;
  headingDeg: number | null;
  speedMps?: number | null;
  altitudeM?: number;
  indoors?: boolean;
  variant: DelegateAvatarVariant;
  isLive: boolean;
  visible: boolean;
}

export interface DelegateAvatarRig {
  root: THREE.Group;
  tiltPivot: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  coatTailPivot: THREE.Group;
  headGroup: THREE.Group;
  leftUpperArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightUpperArmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  rightHandGrip: THREE.Object3D;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  hairBackPivot: THREE.Group | null;
  veinGroup: THREE.Group;
  veinShaderMat: THREE.ShaderMaterial;
  veinAuraMat: THREE.ShaderMaterial;
  hoverboardGroup: THREE.Group;
  hoverboardRailMat: THREE.ShaderMaterial;
  hoverboardGlowPool: THREE.Mesh;
  thrusterLeftCone: THREE.Mesh;
  thrusterRightCone: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  gpsRing: THREE.Mesh;
  gpsPulseRing: THREE.Mesh;
  xrayHaloRing: THREE.Mesh;
  setLiveColor: (isLive: boolean) => void;
  setHoverboardBlend: (blend: number, elapsedSec: number) => void;
}

function disposeObject3D(root: THREE.Object3D): void {
  const seenTex = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      for (const tex of [std.map, std.bumpMap, std.roughnessMap]) {
        if (tex && !seenTex.has(tex)) {
          seenTex.add(tex);
          tex.dispose();
        }
      }
      m.dispose();
    }
  });
}

function shortestAngleDiffRad(fromRad: number, toRad: number): number {
  let diff = ((toRad - fromRad + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const mLat = 111320;
  const mLng = Math.max(1000, 111320 * Math.cos((((a.lat + b.lat) * 0.5) * Math.PI) / 180));
  return Math.hypot((b.lng - a.lng) * mLng, (b.lat - a.lat) * mLat);
}

function bearingRadBetween(from: { lat: number; lng: number }, to: { lat: number; lng: number }): number {
  const mLat = 111320;
  const mLng = Math.max(1000, 111320 * Math.cos((from.lat * Math.PI) / 180));
  const dxEast = (to.lng - from.lng) * mLng;
  const dyNorth = (to.lat - from.lat) * mLat;
  return Math.atan2(dxEast, dyNorth);
}

/**
 * Right-handed MapLibre Mercator transform for the avatar rig (`det(mFlip * M) > 0`).
 * Negative Y scale fixes the Mercator Y-down handedness flip so FrontSide faces stay solid.
 */
export function buildAvatarMercatorMatrix(
  lng: number,
  lat: number,
  altitudeM = 0
): THREE.Matrix4 {
  const merc = MercatorCoordinate.fromLngLat([lng, lat], altitudeM);
  const meterScale = merc.meterInMercatorCoordinateUnits();
  return new THREE.Matrix4()
    .makeTranslation(merc.x, merc.y, merc.z)
    .scale(new THREE.Vector3(meterScale, -meterScale, meterScale))
    .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
}

/**
 * Convert clockwise-from-North heading degrees into local Three.js Y rotation under
 * `buildAvatarMercatorMatrix` (`local +Z` forward -> North at `0°`, East at `90°`,
 * `local -X` right hand -> East/screen-right when viewed from behind!).
 */
export function headingDegToLocalYawRad(headingDeg: number): number {
  return Math.PI - (headingDeg * Math.PI) / 180;
}

/** Deterministic speed-state machine with hysteresis so GPS jitter never flickers hoverboard mode. */
export function resolveLocomotionMode(
  prevMode: AvatarLocomotionMode,
  speedMps: number,
  walkHoldActive = false,
  distRemaining = 0
): AvatarLocomotionMode {
  if (prevMode === 'hoverboard') {
    if (speedMps >= HOVERBOARD_EXIT_SPEED_MPS) return 'hoverboard';
    return speedMps >= 2.85 ? 'jog' : speedMps >= 0.3 ? 'walk' : 'idle';
  }
  if (speedMps >= HOVERBOARD_ENTER_SPEED_MPS) return 'hoverboard';
  if (speedMps >= 2.95) return 'jog';
  if (speedMps >= 0.32 || walkHoldActive || distRemaining >= 0.45) return 'walk';
  if (speedMps < 0.22) return 'idle';
  return prevMode;
}

/** Create subtle procedural cotton lab-coat weave bump texture (no network assets, safe in Node/jsdom). */
function createFabricBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const weave = ((x + y) % 2 === 0 ? 10 : -8) + Math.sin(x * 0.45) * 4 + Math.cos(y * 0.45) * 4;
      const v = Math.max(96, Math.min(180, Math.round(132 + weave)));
      img.data[idx] = v;
      img.data[idx + 1] = v;
      img.data[idx + 2] = v;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

/** Soft radial additive crimson light pool texture for ground hover reflection. */
function createGlowPoolTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(240, 68, 52, 0.85)');
  grad.addColorStop(0.38, 'rgba(216, 58, 47, 0.42)');
  grad.addColorStop(0.75, 'rgba(130, 22, 18, 0.14)');
  grad.addColorStop(1.0, 'rgba(90, 12, 10, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Sculpt a rounded crimson sneaker pointing forward along `+Z` with cream sole & heel tab. */
function buildRoundedSneaker(
  crimsonMat: THREE.Material,
  soleMat: THREE.Material
): THREE.Group {
  const shoe = new THREE.Group();
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.042, 0.25), soleMat);
  sole.position.set(0, -0.025, 0.04);

  const upperShape = new THREE.Shape();
  upperShape.moveTo(-0.064, -0.085);
  upperShape.lineTo(0.064, -0.085);
  upperShape.lineTo(0.064, 0.085);
  upperShape.quadraticCurveTo(0.064, 0.16, 0, 0.168);
  upperShape.quadraticCurveTo(-0.064, 0.16, -0.064, 0.085);
  upperShape.closePath();

  const upperGeo = new THREE.ExtrudeGeometry(upperShape, {
    depth: 0.072,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  upperGeo.rotateX(Math.PI / 2);
  upperGeo.translate(0, 0.062, 0);
  const upper = new THREE.Mesh(upperGeo, crimsonMat);

  const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), soleMat);
  toeCap.scale.set(1.05, 0.65, 1.0);
  toeCap.position.set(0, -0.005, 0.138);

  const ankleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.06, 10), crimsonMat);
  ankleCollar.position.set(0, 0.062, -0.02);

  shoe.add(sole, upper, toeCap, ankleCollar);
  return shoe;
}

/** Shared "Old Stone / New Blood" pulsing crimson shader matching `thoranam3dLayer.ts`. */
function createCrimsonVeinShaderMaterial(gripUv: number, auraOnly: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: auraOnly ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 0.25 },
      uGripUv: { value: gripUv },
      uOpacity: { value: auraOnly ? 0.34 : 0.98 },
      uSpeedFactor: { value: 1.0 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uMotion;
      uniform float uGripUv;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        // Pin vein firmly at exact hand grip UV so it never detaches from the character's hand
        float dGrip = abs(uv.x - uGripUv);
        float loose = smoothstep(0.02, 0.32, dGrip);
        float trailBias = smoothstep(uGripUv, 1.0, uv.x);
        vec3 p = position;
        float waveA = sin(uTime * (2.8 + uMotion * 4.5) - uv.x * 11.0);
        float waveB = cos(uTime * (2.1 + uMotion * 3.8) - uv.x * 8.5);
        p.x += waveA * 0.035 * loose * (0.45 + uMotion);
        p.y += waveB * 0.026 * loose * (0.4 + uMotion * 0.7);
        // High-speed aerodynamic whip trails backward (-Z) smoothly during jog / hoverboard
        p.z -= trailBias * (0.04 + uMotion * 0.26);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uSpeedFactor;
      varying vec2 vUv;
      void main() {
        float wave = fract(uTime * (0.34 * uSpeedFactor) - vUv.x * 1.45);
        float tail = smoothstep(0.32, 0.0, wave);
        float headDist = min(wave, 1.0 - wave);
        float head = smoothstep(0.042, 0.006, headDist);
        float breath = 0.84 + 0.16 * sin(uTime * 2.4 + vUv.x * 4.0);
        float endFade = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.90, vUv.x);

        vec3 baseCrimson = vec3(0.76, 0.12, 0.10) * breath;
        vec3 scarletTail = vec3(0.99, 0.30, 0.20);
        vec3 hotSpark = vec3(1.0, 0.95, 0.88);
        vec3 col = mix(baseCrimson, scarletTail, tail * 0.88);
        col = mix(col, hotSpark, head * ${auraOnly ? '0.45' : '0.92'});
        float alpha = clamp((${auraOnly ? '0.46' : '0.94'} + tail * 0.18 + head * 0.25) * endFade * uOpacity, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Build the Subway Surfers–style "Old Stone / New Blood" hoverboard (obsidian stone slab,
 * Kakatiya limestone trim, crimson arterial rails, twin rear thruster cones & underglow pool).
 */
function buildThemedHoverboard(
  glowTex: THREE.CanvasTexture | null
): {
  group: THREE.Group;
  railMat: THREE.ShaderMaterial;
  glowPool: THREE.Mesh;
  thrusterLeftCone: THREE.Mesh;
  thrusterRightCone: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = 'avatar-hoverboard-group';

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x242222,
    roughness: 0.42,
    metalness: 0.28,
  });
  const bevelStoneMat = new THREE.MeshStandardMaterial({
    color: 0x45413e,
    roughness: 0.62,
    metalness: 0.12,
  });
  const limestoneTrimMat = new THREE.MeshStandardMaterial({
    color: 0xc9bfa8,
    roughness: 0.56,
    metalness: 0.08,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0xd83a2f,
    emissive: 0x70140e,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    metalness: 0.2,
  });

  // Tapered beveled carved-stone hoverboard deck oriented nose `+Z`, tail `-Z`
  const deckShape = new THREE.Shape();
  deckShape.moveTo(-0.18, -0.78);
  deckShape.lineTo(0.18, -0.78);
  deckShape.quadraticCurveTo(0.24, -0.58, 0.23, -0.18);
  deckShape.lineTo(0.23, 0.42);
  deckShape.quadraticCurveTo(0.22, 0.72, 0, 0.86);
  deckShape.quadraticCurveTo(-0.22, 0.72, -0.23, 0.42);
  deckShape.lineTo(-0.23, -0.18);
  deckShape.quadraticCurveTo(-0.24, -0.58, -0.18, -0.78);
  deckShape.closePath();

  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2,
  });
  deckGeo.rotateX(-Math.PI / 2);
  deckGeo.translate(0, -0.02, 0);
  const deckMesh = new THREE.Mesh(deckGeo, obsidianMat);
  deckMesh.name = 'avatar-hoverboard-deck';
  group.add(deckMesh);

  // Kakatiya stepped upper stone center spine + antique limestone edge rails + crimson diamond sigil
  const spineDeck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 1.18), bevelStoneMat);
  spineDeck.position.set(0, 0.068, -0.02);
  const spineStrip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.026, 1.04), limestoneTrimMat);
  spineStrip.position.set(0, 0.072, 0.02);
  const centerDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), crimsonMat);
  centerDiamond.scale.set(1.0, 0.24, 1.45);
  centerDiamond.position.set(0, 0.088, 0.08);
  group.add(spineDeck, spineStrip, centerDiamond);

  const noseTip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.14), limestoneTrimMat);
  noseTip.position.set(0, 0.045, 0.72);
  noseTip.rotation.x = -0.18;
  group.add(noseTip);

  // Glowing arterial crimson side rails running nose-to-tail along both edges
  const railMat = createCrimsonVeinShaderMaterial(-1.0, false);
  railMat.uniforms.uMotion.value = 0;
  railMat.uniforms.uSpeedFactor.value = 2.4;
  for (const xSign of [-1, 1] as const) {
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xSign * 0.19, 0.032, -0.74),
      new THREE.Vector3(xSign * 0.248, 0.034, -0.22),
      new THREE.Vector3(xSign * 0.248, 0.034, 0.42),
      new THREE.Vector3(xSign * 0.07, 0.042, 0.80),
    ]);
    const railTube = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 22, 0.017, 6, false), railMat);
    group.add(railTube);
  }

  // Underside repulsion vent rings
  for (const rz of [-0.34, 0.34]) {
    const padOuter = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 16), limestoneTrimMat);
    padOuter.rotation.x = Math.PI / 2;
    padOuter.position.set(0, -0.045, rz);
    const padCore = new THREE.Mesh(new THREE.CircleGeometry(0.095, 14), crimsonMat);
    padCore.rotation.x = Math.PI / 2;
    padCore.position.set(0, -0.046, rz);
    group.add(padOuter, padCore);
  }

  // Twin rear stone thruster pods + additive ember slipstream cones
  const thrustersGroup = new THREE.Group();
  thrustersGroup.name = 'avatar-hoverboard-thrusters';
  const makeThruster = (xOff: number) => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.18, 12), bevelStoneMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(xOff, 0.025, -0.82);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 14), limestoneTrimMat);
    rim.position.set(xOff, 0.025, -0.91);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xff4a36,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.56, 10, 1, true), coneMat);
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(xOff, 0.025, -1.19);
    thrustersGroup.add(pod, rim, cone);
    return cone;
  };
  const thrusterLeftCone = makeThruster(0.115);
  const thrusterRightCone = makeThruster(-0.115);
  group.add(thrustersGroup);

  // Soft crimson repulsion pool glow projected directly beneath board
  const poolMat = new THREE.MeshBasicMaterial({
    ...(glowTex ? { map: glowTex } : { color: 0xd83a2f }),
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glowPool = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.35), poolMat);
  glowPool.name = 'avatar-hoverboard-glow';
  glowPool.rotation.x = -Math.PI / 2;
  glowPool.position.set(0, 0.045, 0);

  group.visible = false;
  group.scale.setScalar(0.001);
  glowPool.visible = false;

  return { group, railMat, glowPool, thrusterLeftCone, thrusterRightCone };
}

/**
 * Construct an articulated, watertight, card-faithful 3D faceless Male or Female KRITI collector
 * (`+Z` forward, `+Y` up, `-X` right hand holding the living crimson vein tether matching
 * `hero-male.webp` and `hero-female.webp`), plus the themed Subway Surfers–style hoverboard.
 */
export function buildDelegateAvatarGroup(variant: DelegateAvatarVariant): DelegateAvatarRig {
  const root = new THREE.Group();
  root.name = `delegate-avatar-${variant}`;

  const tiltPivot = new THREE.Group();
  tiltPivot.name = 'avatar-tilt-pivot';
  root.add(tiltPivot);

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'avatar-body-pivot';
  bodyPivot.scale.setScalar(DEFAULT_AVATAR_SCALE);
  tiltPivot.add(bodyPivot);

  const fabricBump = createFabricBumpTexture();
  const glowTex = createGlowPoolTexture();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd29a76,
    roughness: 0.68,
    metalness: 0.02,
  });
  const coatMat = new THREE.MeshStandardMaterial({
    color: 0xf1ebdd,
    roughness: 0.72,
    metalness: 0.02,
    ...(fabricBump ? { bumpMap: fabricBump, bumpScale: 0.012 } : {}),
  });
  const coatTrimMat = new THREE.MeshStandardMaterial({
    color: 0xddd4c0,
    roughness: 0.78,
    metalness: 0.02,
  });
  const innerShirtMat = new THREE.MeshStandardMaterial({
    color: 0x222225,
    roughness: 0.85,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0xd83a2f,
    roughness: 0.44,
    metalness: 0.06,
  });
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x871616,
    roughness: 0.62,
    metalness: 0.05,
  });
  const skirtTrimMat = new THREE.MeshStandardMaterial({
    color: 0x5c0e0e,
    roughness: 0.72,
    metalness: 0.04,
  });
  const trouserMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f24,
    roughness: 0.82,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: variant === 'female' ? 0x1e1412 : 0x1a1412,
    roughness: variant === 'female' ? 0.44 : 0.65,
    metalness: variant === 'female' ? 0.12 : 0.06,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: 0xe6e0d2,
    roughness: 0.82,
  });
  const bellMat = new THREE.MeshStandardMaterial({
    color: 0xd8d5cc,
    roughness: 0.28,
    metalness: 0.78,
  });

  // Ground contact shadow + tight Pokemon GO radar pulse ring + crisp forward chevron
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 24),
    new THREE.MeshBasicMaterial({
      color: 0x050606,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  shadowDisc.name = 'avatar-ground-shadow';
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, 0.028, 0);
  root.add(shadowDisc);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xd83a2f,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const gpsRing = new THREE.Mesh(new THREE.RingGeometry(1.18, 1.38, 36), ringMat);
  gpsRing.name = 'avatar-gps-ring';
  gpsRing.rotation.x = -Math.PI / 2;
  gpsRing.position.set(0, 0.036, 0);
  root.add(gpsRing);

  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xd83a2f,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const gpsPulseRing = new THREE.Mesh(new THREE.RingGeometry(1.42, 1.62, 36), pulseMat);
  gpsPulseRing.name = 'avatar-gps-pulse';
  gpsPulseRing.rotation.x = -Math.PI / 2;
  gpsPulseRing.position.set(0, 0.038, 0);
  root.add(gpsPulseRing);

  // Subtle always-on-top indicator shown only while standing inside buildings so walls never hide the delegate
  const xrayMat = new THREE.MeshBasicMaterial({
    color: 0xe84c3d,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  const xrayHaloRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.32, 36), xrayMat);
  xrayHaloRing.name = 'avatar-indoor-xray-halo';
  xrayHaloRing.rotation.x = -Math.PI / 2;
  xrayHaloRing.position.set(0, 0.08, 0);
  xrayHaloRing.renderOrder = 20;
  xrayHaloRing.visible = false;
  root.add(xrayHaloRing);

  const dirChevron = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.38, 3), ringMat);
  dirChevron.name = 'avatar-direction-chevron';
  dirChevron.rotation.set(Math.PI / 2, 0, 0);
  dirChevron.scale.set(1, 1, 0.14);
  dirChevron.position.set(0, 0.044, 0.84);
  bodyPivot.add(dirChevron);

  // Hoverboard mounted in tiltPivot (scaled cleanly with DEFAULT_AVATAR_SCALE)
  const hoverAssets = buildThemedHoverboard(glowTex);
  hoverAssets.group.scale.setScalar(0.001);
  hoverAssets.group.position.set(0, 0.08 * DEFAULT_AVATAR_SCALE, 0);
  tiltPivot.add(hoverAssets.group);
  hoverAssets.glowPool.scale.setScalar(DEFAULT_AVATAR_SCALE);
  root.add(hoverAssets.glowPool);

  // Articulated legs (`left` = +X, `right` = -X under local +Z forward!)
  const makeLeg = (xOffset: number, legName: string) => {
    const legPivot = new THREE.Group();
    legPivot.name = legName;
    legPivot.position.set(xOffset, 0.78, 0);

    if (variant === 'male') {
      const upperLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.64, 12), trouserMat);
      upperLeg.position.set(0, -0.32, 0);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.06, 12), trouserMat);
      cuff.position.set(0, -0.62, 0);
      legPivot.add(upperLeg, cuff);
    } else {
      const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.056, 0.56, 12), skinMat);
      legMesh.position.set(0, -0.28, 0);
      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.15, 12), sockMat);
      sock.position.set(0, -0.59, 0);
      legPivot.add(legMesh, sock);
    }

    const sneaker = buildRoundedSneaker(crimsonMat, sockMat);
    sneaker.position.set(0, -0.71, 0);
    legPivot.add(sneaker);

    return legPivot;
  };

  const leftLegPivot = makeLeg(0.105, 'avatar-leg-left');
  const rightLegPivot = makeLeg(-0.105, 'avatar-leg-right');
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Female rich crimson 12-pleat A-line skirt with dark hem trim peeking cleanly below coat tail
  if (variant === 'female') {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.312, 0.44, 24), skirtMat);
    skirt.name = 'avatar-female-skirt';
    skirt.position.set(0, 0.61, 0);
    bodyPivot.add(skirt);

    const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.304, 0.014, 8, 28), skirtTrimMat);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.position.set(0, 0.398, 0);
    bodyPivot.add(hemTrim);

    // 12 crisp alternating vertical pleats echoing card artwork
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 0.41, 0.026),
        i % 2 === 0 ? skirtTrimMat : skirtMat
      );
      rib.position.set(Math.sin(ang) * 0.256, 0.60, Math.cos(ang) * 0.256);
      rib.rotation.y = ang;
      rib.rotation.x = -0.26;
      bodyPivot.add(rib);
    }
  }

  // Watertight tailored torso & medical lab coat
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'avatar-torso';
  torsoGroup.position.set(0, 0.78, 0);
  bodyPivot.add(torsoGroup);

  const torsoLathePts =
    variant === 'female'
      ? [
          new THREE.Vector2(0.005, 0.0),
          new THREE.Vector2(0.195, 0.0),
          new THREE.Vector2(0.168, 0.14), // tailored slim waist
          new THREE.Vector2(0.205, 0.36),
          new THREE.Vector2(0.218, 0.50),
          new THREE.Vector2(0.158, 0.58),
          new THREE.Vector2(0.005, 0.58),
        ]
      : [
          new THREE.Vector2(0.005, 0.0),
          new THREE.Vector2(0.20, 0.0),
          new THREE.Vector2(0.195, 0.14),
          new THREE.Vector2(0.215, 0.36),
          new THREE.Vector2(0.228, 0.50),
          new THREE.Vector2(0.165, 0.58),
          new THREE.Vector2(0.005, 0.58),
        ];
  const coatBodyGeo = new THREE.LatheGeometry(torsoLathePts, 18);
  coatBodyGeo.scale(1.06, 1.0, 0.78);
  const coatBody = new THREE.Mesh(coatBodyGeo, coatMat);
  coatBody.name = 'avatar-coat-torso';
  torsoGroup.add(coatBody);

  // Dark inner shirt front strip (+Z) + collar neck rim
  const innerFront = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.48, 0.06), innerShirtMat);
  innerFront.position.set(0, 0.30, 0.165);
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.026, 8, 18), coatTrimMat);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(0, 0.565, 0);
  torsoGroup.add(innerFront, collarRing);

  // Tailored front lapels (+Z) framing dark shirt
  for (const xSign of [-1, 1] as const) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.34, 0.045), coatTrimMat);
    lapel.position.set(xSign * 0.095, 0.37, 0.172);
    lapel.rotation.z = xSign * 0.14;
    lapel.rotation.y = xSign * -0.18;
    torsoGroup.add(lapel);
  }

  // Signature card BACK details (-Z): waist belt tab + tailored center rear seam
  const waistBelt = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.048, 0.036), coatTrimMat);
  waistBelt.name = 'avatar-coat-belt';
  waistBelt.position.set(0, 0.14, -0.162);
  const backSeam = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.48, 0.022), coatTrimMat);
  backSeam.position.set(0, 0.31, -0.166);
  const shoulderYoke = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.105, 0.25), coatMat);
  shoulderYoke.position.set(0, 0.525, 0);
  torsoGroup.add(waistBelt, backSeam, shoulderYoke);

  // Flared knee-length coat skirt (`coatTailPivot`) swaying smoothly while walking/hovering
  const coatTailPivot = new THREE.Group();
  coatTailPivot.name = 'avatar-coat-tail';
  coatTailPivot.position.set(0, 0.12, 0);
  const tailLathePts = [
    new THREE.Vector2(0.195, 0.0),
    new THREE.Vector2(0.245, -0.18),
    new THREE.Vector2(0.285, -0.40),
    new THREE.Vector2(0.265, -0.40),
    new THREE.Vector2(0.220, -0.18),
    new THREE.Vector2(0.165, 0.0),
  ];
  const tailGeo = new THREE.LatheGeometry(tailLathePts, 18);
  tailGeo.scale(1.06, 1.0, 0.84);
  const coatTailMesh = new THREE.Mesh(tailGeo, coatMat);
  const tailBackSeam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.38, 0.028), coatTrimMat);
  tailBackSeam.position.set(0, -0.19, -0.20);
  coatTailPivot.add(coatTailMesh, tailBackSeam);
  torsoGroup.add(coatTailPivot);

  // Crimson stethoscope wrapping neck collar (visible from behind & full front!)
  const stethCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.088, 0.22, 0.198),
    new THREE.Vector3(0.095, 0.45, 0.18),
    new THREE.Vector3(0.125, 0.58, 0.03),
    new THREE.Vector3(0.0, 0.59, -0.122),
    new THREE.Vector3(-0.125, 0.58, 0.03),
    new THREE.Vector3(-0.095, 0.45, 0.18),
    new THREE.Vector3(-0.082, 0.20, 0.202),
  ]);
  const stethTube = new THREE.Mesh(new THREE.TubeGeometry(stethCurve, 26, 0.017, 7, false), crimsonMat);
  stethTube.name = 'avatar-stethoscope';
  const stethBell = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.028, 12), bellMat);
  stethBell.rotation.x = Math.PI / 2;
  stethBell.position.set(-0.082, 0.185, 0.212);
  torsoGroup.add(stethTube, stethBell);

  // Articulated 2-joint arms (`+X` left relaxed; `-X` right raised holding crimson vein!)
  const makeArm = (xSign: 1 | -1, side: 'left' | 'right') => {
    const upperPivot = new THREE.Group();
    upperPivot.name = `avatar-arm-${side}-upper`;
    upperPivot.position.set(xSign * 0.245, 0.515, 0);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), coatMat);
    const upperSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.24, 10), coatMat);
    upperSleeve.position.set(0, -0.12, 0);
    upperPivot.add(shoulderCap, upperSleeve);

    const forearmPivot = new THREE.Group();
    forearmPivot.name = `avatar-arm-${side}-forearm`;
    forearmPivot.position.set(0, -0.24, 0);
    const lowerSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.050, 0.23, 10), coatMat);
    lowerSleeve.position.set(0, -0.115, 0);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), skinMat);
    hand.position.set(0, -0.255, 0.006);
    forearmPivot.add(lowerSleeve, hand);

    if (side === 'right') {
      const cuffBand = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.044, 10), crimsonMat);
      cuffBand.position.set(0, -0.21, 0);
      forearmPivot.add(cuffBand);
    }

    const handGrip = new THREE.Object3D();
    handGrip.name = side === 'right' ? 'rightHandGrip' : 'leftHandGrip';
    handGrip.position.set(0, -0.26, 0.006);
    forearmPivot.add(handGrip);

    upperPivot.add(forearmPivot);
    return { upperPivot, forearmPivot, handGrip };
  };

  const leftArm = makeArm(1, 'left');
  const rightArm = makeArm(-1, 'right');
  // Hero card default pose: right arm raised out (-X) and upward gripping the crimson vein!
  rightArm.upperPivot.rotation.set(0.08, 0.0, -0.68);
  rightArm.forearmPivot.rotation.set(-0.35, 0.0, -0.92);
  torsoGroup.add(leftArm.upperPivot, rightArm.upperPivot);

  // Faceless Warm Skin-Tone Doll Head + Ear Nubs (no eyes/nose/mouth)
  const headGroup = new THREE.Group();
  headGroup.name = 'avatar-faceless-head';
  headGroup.position.set(0, 0.74, 0);
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.084, 0.14, 12), skinMat);
  neck.position.set(0, -0.11, 0);
  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.205, 22, 18), skinMat);
  headSphere.name = 'faceless-doll-head-sphere';
  headSphere.scale.set(0.95, 1.07, 0.96);
  const earLeft = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), skinMat);
  earLeft.scale.set(0.55, 0.95, 0.72);
  earLeft.position.set(0.188, -0.01, -0.01);
  const earRight = earLeft.clone();
  earRight.position.x = -0.188;
  headGroup.add(neck, headSphere, earLeft, earRight);

  let hairBackPivot: THREE.Group | null = null;
  if (variant === 'male') {
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.214, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hairCrown.position.set(0, 0.025, -0.02);
    const napeCap = new THREE.Mesh(new THREE.SphereGeometry(0.195, 16, 12), hairMat);
    napeCap.scale.set(1.0, 0.85, 0.82);
    napeCap.position.set(0, -0.03, -0.075);
    headGroup.add(hairCrown, napeCap);

    // Bold sculpted 5-spike crown silhouette matching `hero-male.webp`
    const spikeCoords: Array<[number, number, number, number, number, number]> = [
      [0.115, 0.205, -0.02, -0.22, -0.44, 0.16],
      [0.0, 0.26, -0.015, -0.16, 0.0, 0.19],
      [-0.115, 0.205, -0.02, -0.22, 0.44, 0.16],
      [0.165, 0.115, -0.09, -0.48, -0.68, 0.13],
      [-0.165, 0.115, -0.09, -0.48, 0.68, 0.13],
    ];
    for (const [sx, sy, sz, rx, rz, h] of spikeCoords) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.074, h, 8), hairMat);
      cone.position.set(sx, sy, sz);
      cone.rotation.set(rx, 0, rz);
      headGroup.add(cone);
    }
  } else {
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.224, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.60),
      hairMat
    );
    hairCrown.position.set(0, 0.025, -0.025);
    const partHighlightMat = new THREE.MeshStandardMaterial({
      color: 0x3b2622,
      roughness: 0.42,
      metalness: 0.14,
    });
    const hairPart = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.026, 0.22), partHighlightMat);
    hairPart.position.set(0, 0.236, -0.06);
    headGroup.add(hairCrown, hairPart);

    // Sculpted layered flowing hair cascade with tapered glossy tips echoing `hero-female.webp`
    hairBackPivot = new THREE.Group();
    hairBackPivot.name = 'avatar-female-long-hair';
    hairBackPivot.position.set(0, 0.04, -0.10);

    const makeTaperedLock = (
      xTop: number,
      xMid: number,
      xTip: number,
      len: number,
      zOut: number,
      radiusTop: number,
      radiusTip: number
    ) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xTop, 0.05, zOut * 0.35),
        new THREE.Vector3(xMid, -len * 0.38, zOut * 1.05),
        new THREE.Vector3(xTip, -len * 0.78, zOut * 1.18),
        new THREE.Vector3(xTip * 0.96, -len, zOut * 0.72),
      ]);
      const geo = new THREE.TubeGeometry(curve, 18, radiusTop, 10, false);
      const pos = geo.getAttribute('position');
      const uv = geo.getAttribute('uv');
      const center = new THREE.Vector3();
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i);
        // Taper gracefully below shoulders with gentle wave fullness at mid-back
        const scale =
          u < 0.25
            ? 1.0 + u * 0.22
            : Math.max(radiusTip / radiusTop, 1.06 - (u - 0.25) * 0.92);
        curve.getPointAt(Math.min(1, Math.max(0, u)), center);
        v.fromBufferAttribute(pos, i).sub(center).multiplyScalar(scale).add(center);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      return new THREE.Mesh(geo, hairMat);
    };

    const locks: Array<[number, number, number, number, number, number, number]> = [
      // Back center layered fullness fanning out cleanly past shoulders
      [0.0, 0.0, 0.0, 0.62, -0.10, 0.072, 0.022],
      [0.068, 0.088, 0.115, 0.60, -0.095, 0.068, 0.020],
      [-0.068, -0.088, -0.115, 0.60, -0.095, 0.068, 0.020],
      [0.132, 0.165, 0.205, 0.54, -0.065, 0.058, 0.018],
      [-0.132, -0.165, -0.205, 0.54, -0.065, 0.058, 0.018],
      // Subtle sculpted outer shoulder curls & face-framing front side locks
      [0.165, 0.205, 0.235, 0.45, -0.01, 0.044, 0.014],
      [-0.165, -0.205, -0.235, 0.45, -0.01, 0.044, 0.014],
      [0.165, 0.185, 0.162, 0.36, 0.07, 0.036, 0.012],
      [-0.165, -0.185, -0.162, 0.36, 0.07, 0.036, 0.012],
    ];
    for (const [xt, xm, xtip, len, zo, rt, rtip] of locks) {
      hairBackPivot.add(makeTaperedLock(xt, xm, xtip, len, zo, rt, rtip));
    }

    // Soft glossy hair sheen band echoing anime/card highlight curve across back
    const sheenCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, -0.14, -0.145),
      new THREE.Vector3(-0.06, -0.13, -0.168),
      new THREE.Vector3(0.06, -0.13, -0.168),
      new THREE.Vector3(0.14, -0.14, -0.145),
    ]);
    const sheenBand = new THREE.Mesh(
      new THREE.TubeGeometry(sheenCurve, 16, 0.014, 6, false),
      partHighlightMat
    );
    hairBackPivot.add(sheenBand);
    headGroup.add(hairBackPivot);
  }

  // Signature Living Held Crimson Vein Tether (anchored directly through raised right hand `-X`!)
  bodyPivot.updateMatrixWorld(true);
  const handPosInBody = new THREE.Vector3();
  rightArm.handGrip.getWorldPosition(handPosInBody);
  bodyPivot.worldToLocal(handPosInBody);

  const veinGroup = new THREE.Group();
  veinGroup.name = 'avatar-held-vein';
  const veinPts = [
    new THREE.Vector3(0.46, 0.08, -0.14),
    new THREE.Vector3(0.18, 0.06, -0.24),
    new THREE.Vector3(-0.18, 0.14, -0.19),
    new THREE.Vector3(-0.42, 0.56, -0.15),
    new THREE.Vector3(-0.46, 1.02, -0.06),
    handPosInBody.clone(),
    new THREE.Vector3(handPosInBody.x - 0.18, handPosInBody.y + 0.16, handPosInBody.z - 0.04),
    new THREE.Vector3(handPosInBody.x - 0.44, handPosInBody.y + 0.08, handPosInBody.z - 0.14),
    new THREE.Vector3(handPosInBody.x - 0.56, handPosInBody.y - 0.12, handPosInBody.z - 0.22),
    new THREE.Vector3(handPosInBody.x - 0.36, handPosInBody.y - 0.22, handPosInBody.z - 0.18),
    new THREE.Vector3(handPosInBody.x - 0.30, handPosInBody.y - 0.02, handPosInBody.z - 0.08),
    new THREE.Vector3(handPosInBody.x - 0.62, handPosInBody.y - 0.08, handPosInBody.z - 0.34),
    new THREE.Vector3(handPosInBody.x - 0.90, handPosInBody.y - 0.28, handPosInBody.z - 0.56),
  ];
  const gripUv = 5 / (veinPts.length - 1);
  const veinCurve = new THREE.CatmullRomCurve3(veinPts);
  const veinCoreGeo = new THREE.TubeGeometry(veinCurve, 72, 0.022, 8, false);
  const veinAuraGeo = new THREE.TubeGeometry(veinCurve, 64, 0.042, 8, false);

  const veinShaderMat = createCrimsonVeinShaderMaterial(gripUv, false);
  const veinAuraMat = createCrimsonVeinShaderMaterial(gripUv, true);
  const veinCoreMesh = new THREE.Mesh(veinCoreGeo, veinShaderMat);
  veinCoreMesh.name = 'avatar-held-vein-core';
  const veinAuraMesh = new THREE.Mesh(veinAuraGeo, veinAuraMat);
  veinAuraMesh.name = 'avatar-held-vein-aura';
  veinGroup.add(veinCoreMesh, veinAuraMesh);
  bodyPivot.add(veinGroup);

  return {
    root,
    tiltPivot,
    bodyPivot,
    torsoGroup,
    coatTailPivot,
    headGroup,
    leftUpperArmPivot: leftArm.upperPivot,
    leftForearmPivot: leftArm.forearmPivot,
    rightUpperArmPivot: rightArm.upperPivot,
    rightForearmPivot: rightArm.forearmPivot,
    rightHandGrip: rightArm.handGrip,
    leftLegPivot,
    rightLegPivot,
    hairBackPivot,
    veinGroup,
    veinShaderMat,
    veinAuraMat,
    hoverboardGroup: hoverAssets.group,
    hoverboardRailMat: hoverAssets.railMat,
    hoverboardGlowPool: hoverAssets.glowPool,
    thrusterLeftCone: hoverAssets.thrusterLeftCone,
    thrusterRightCone: hoverAssets.thrusterRightCone,
    shadowDisc,
    gpsRing,
    gpsPulseRing,
    xrayHaloRing,
    setLiveColor(isLive: boolean) {
      const hex = isLive ? 0xd83a2f : 0xc78b32;
      ringMat.color.setHex(hex);
      pulseMat.color.setHex(hex);
      xrayMat.color.setHex(hex);
    },
    setHoverboardBlend(blend: number, elapsedSec: number) {
      const b = Math.max(0, Math.min(1, blend));
      const active = b > 0.02;
      hoverAssets.group.visible = active;
      hoverAssets.glowPool.visible = active;
      const hoverScale = DEFAULT_AVATAR_SCALE * (0.25 + 0.75 * b);
      hoverAssets.group.scale.setScalar(hoverScale);
      const bob = Math.sin(elapsedSec * 5.2) * 0.036 * b;
      hoverAssets.group.position.y = (0.14 + bob) * DEFAULT_AVATAR_SCALE;
      hoverAssets.railMat.uniforms.uTime.value = elapsedSec;
      const thrusterPulse = 0.85 + 0.25 * Math.sin(elapsedSec * 22.0);
      hoverAssets.thrusterLeftCone.scale.set(1, thrusterPulse * b, 1);
      hoverAssets.thrusterRightCone.scale.set(1, thrusterPulse * b, 1);
      (hoverAssets.glowPool.material as THREE.MeshBasicMaterial).opacity = 0.52 * b;
      shadowDisc.scale.setScalar(1 + 0.42 * b);
      (shadowDisc.material as THREE.MeshBasicMaterial).opacity = 0.52 - 0.14 * b;
    },
  };
}

const AVATAR_CONTROLLERS = new WeakMap<MapLibreMap, (state: DelegateAvatarState) => void>();

/** Push live coordinate, facing heading, GPS speed, Male/Female style & visibility to 3D doll layer. */
export function setDelegateAvatarState(map: MapLibreMap, state: DelegateAvatarState): void {
  const ctrl = AVATAR_CONTROLLERS.get(map);
  if (ctrl) ctrl(state);
}

/**
 * Create a MapLibre CustomLayerInterface rendering the watertight card-faithful 3D collector doll,
 * living held crimson vein tether, smooth Pokémon GO locomotion, and automatic Subway Surfers–style
 * themed hoverboard at vehicle speeds (`>= 5.2 m/s`).
 */
export function createDelegateAvatarCustomLayer(
  initialState: DelegateAvatarState
): CustomLayerInterface {
  let state: DelegateAvatarState = { ...initialState };
  let currentLat = initialState.lat;
  let currentLng = initialState.lng;
  let currentAltitudeM = initialState.altitudeM ?? 0;
  let currentScale = initialState.indoors ? 0.72 : 1.0;
  let currentHeadingDeg = initialState.headingDeg ?? 0;
  let targetHeadingDeg = currentHeadingDeg;
  let stridePhase = 0;
  let smoothedSpeedMps = Math.max(0, initialState.speedMps ?? 0);
  let walkHoldTimerSec = 0;
  let hoverBlend = smoothedSpeedMps >= HOVERBOARD_ENTER_SPEED_MPS ? 1 : 0;
  let locomotionMode: AvatarLocomotionMode = resolveLocomotionMode('idle', smoothedSpeedMps);

  let camera: THREE.Camera | null = null;
  let scene: THREE.Scene | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let keyLight: THREE.DirectionalLight | null = null;
  let rimLight: THREE.DirectionalLight | null = null;
  let rig: DelegateAvatarRig | null = null;
  let activeVariant: DelegateAvatarVariant = initialState.variant;
  let mapRef: MapLibreMap | null = null;
  let disposed = false;
  let rafId = 0;
  let lastFrameMs = 0;

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const stopLoop = () => {
    if (rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = 0;
  };

  const scheduleNextFrame = () => {
    if (
      disposed ||
      rafId ||
      !state.visible ||
      !mapRef ||
      prefersReducedMotion() ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return;
    }
    if (typeof requestAnimationFrame !== 'function') return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (!disposed && state.visible && mapRef) {
        mapRef.triggerRepaint();
      }
    });
  };

  const handleVisibility = () => scheduleNextFrame();

  return {
    id: 'delegate-avatar-3d',
    type: 'custom',
    renderingMode: '3d',

    onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
      disposed = false;
      mapRef = map;
      lastFrameMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      camera = new THREE.Camera();
      scene = new THREE.Scene();

      // Twilight warm-key + crisp cool rim light framing white lab coat & dark hair silhouette
      const ambient = new THREE.AmbientLight(0xdce2ee, 0.62);
      const hemi = new THREE.HemisphereLight(0xf6eee2, 0x3b1e1d, 1.15);
      keyLight = new THREE.DirectionalLight(0xffebd1, 2.35);
      keyLight.position.set(16, 26, -18);
      rimLight = new THREE.DirectionalLight(0x9fb8de, 1.25);
      rimLight.position.set(-18, 16, 16);
      const crimsonBounce = new THREE.DirectionalLight(0xd84638, 0.45);
      crimsonBounce.position.set(0, -10, -14);
      scene.add(ambient, hemi, keyLight, rimLight, crimsonBounce);

      rig = buildDelegateAvatarGroup(activeVariant);
      rig.setLiveColor(state.isLive);
      rig.root.visible = state.visible;
      scene.add(rig.root);

      AVATAR_CONTROLLERS.set(map, (nextState: DelegateAvatarState) => {
        const prevTarget = { lat: state.lat, lng: state.lng };
        const stepDist = metersBetween(prevTarget, nextState);
        if (stepDist > 85) {
          currentLat = nextState.lat;
          currentLng = nextState.lng;
        } else if (stepDist >= 0.4) {
          walkHoldTimerSec = Math.max(walkHoldTimerSec, 0.6);
          targetHeadingDeg = (bearingRadBetween({ lat: currentLat, lng: currentLng }, nextState) * 180) / Math.PI;
        }

        if (typeof nextState.speedMps === 'number' && Number.isFinite(nextState.speedMps) && nextState.speedMps >= 0) {
          smoothedSpeedMps = smoothedSpeedMps * 0.45 + nextState.speedMps * 0.55;
        }

        if (nextState.variant !== activeVariant && scene) {
          activeVariant = nextState.variant;
          if (rig) {
            scene.remove(rig.root);
            disposeObject3D(rig.root);
          }
          rig = buildDelegateAvatarGroup(activeVariant);
          scene.add(rig.root);
        }

        state = { ...nextState };
        if (rig) {
          rig.setLiveColor(state.isLive);
          rig.root.visible = state.visible;
        }
        if (state.visible) {
          scheduleNextFrame();
        } else {
          stopLoop();
        }
        map.triggerRepaint();
      });

      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', handleVisibility);
      }

      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      renderer.autoClear = false;
      scheduleNextFrame();
    },

    render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
      if (!renderer || !scene || !camera || !rig || !state.visible) return;

      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const dt = Math.min(0.08, Math.max(0.004, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      // 1. Smooth position gliding + travel bearing update
      const prevPos = { lat: currentLat, lng: currentLng };
      const targetPos = { lat: state.lat, lng: state.lng };
      const distRemaining = metersBetween(prevPos, targetPos);

      if (distRemaining > 0.04) {
        const glideAlpha = 1 - Math.exp(-7.5 * dt);
        currentLat += (targetPos.lat - currentLat) * glideAlpha;
        currentLng += (targetPos.lng - currentLng) * glideAlpha;
      } else {
        currentLat = targetPos.lat;
        currentLng = targetPos.lng;
      }

      const movedDist = metersBetween(prevPos, { lat: currentLat, lng: currentLng });
      const instSpeed = movedDist / dt;
      if (typeof state.speedMps === 'number' && Number.isFinite(state.speedMps) && state.speedMps >= 0) {
        smoothedSpeedMps = smoothedSpeedMps * 0.8 + Math.max(state.speedMps, instSpeed * 0.85) * 0.2;
      } else {
        smoothedSpeedMps = smoothedSpeedMps * 0.82 + instSpeed * 0.18;
      }
      walkHoldTimerSec = Math.max(0, walkHoldTimerSec - dt);

      if (distRemaining >= 0.45) {
        targetHeadingDeg = (bearingRadBetween(prevPos, targetPos) * 180) / Math.PI;
      } else if (walkHoldTimerSec <= 0 && typeof state.headingDeg === 'number' && Number.isFinite(state.headingDeg)) {
        targetHeadingDeg = state.headingDeg;
      }

      const prevYawRad = headingDegToLocalYawRad(currentHeadingDeg);
      const targetYawRad = headingDegToLocalYawRad(targetHeadingDeg);
      const yawDiff = shortestAngleDiffRad(prevYawRad, targetYawRad);
      const nextYawRad = prevYawRad + yawDiff * (1 - Math.exp(-10.5 * dt));
      currentHeadingDeg = ((Math.PI - nextYawRad) * 180) / Math.PI;
      const turnRate = Math.max(-1, Math.min(1, yawDiff * 1.4));

      // Keep world lighting anchored relative to sky instead of spinning with the character
      if (keyLight && rimLight) {
        const lAngle = 0.65 - nextYawRad;
        keyLight.position.set(Math.sin(lAngle) * 24, 26, Math.cos(lAngle) * 24);
        rimLight.position.set(-Math.sin(lAngle) * 22, 16, -Math.cos(lAngle) * 22);
      }

      // 2. Locomotion mode (Idle / Walk / Jog / Vehicle Hoverboard) with smooth blend
      locomotionMode = resolveLocomotionMode(locomotionMode, smoothedSpeedMps, walkHoldTimerSec > 0, distRemaining);
      const targetHover = locomotionMode === 'hoverboard' ? 1 : 0;
      hoverBlend += (targetHover - hoverBlend) * (1 - Math.exp(-7.0 * dt));

      const t = nowMs * 0.001;
      const motionMag =
        locomotionMode === 'hoverboard' ? 1.0 : locomotionMode === 'jog' ? 0.72 : locomotionMode === 'walk' ? 0.42 : 0.14;

      rig.veinShaderMat.uniforms.uTime.value = t;
      rig.veinAuraMat.uniforms.uTime.value = t;
      rig.veinShaderMat.uniforms.uMotion.value = motionMag;
      rig.veinAuraMat.uniforms.uMotion.value = motionMag;
      rig.veinShaderMat.uniforms.uSpeedFactor.value = 0.9 + motionMag * 1.8;
      rig.veinAuraMat.uniforms.uSpeedFactor.value = 0.9 + motionMag * 1.8;
      rig.setHoverboardBlend(hoverBlend, t);

      // 3. Drive skeletal limbs (matching card pose when idle/walking, Subway Surfers carving on hoverboard!)
      if (prefersReducedMotion()) {
        rig.leftLegPivot.rotation.set(0, 0, 0);
        rig.rightLegPivot.rotation.set(0, 0, 0);
        rig.coatTailPivot.rotation.set(0, 0, 0);
        rig.tiltPivot.rotation.set(0, 0, 0);
        rig.torsoGroup.rotation.set(0, hoverBlend * 0.62, 0);
        rig.bodyPivot.position.y = hoverBlend * 0.24 * DEFAULT_AVATAR_SCALE;
      } else if (locomotionMode === 'hoverboard' || hoverBlend > 0.35) {
        const b = hoverBlend;
        // Subway Surfers side-stance carving pose hovering cleanly above road
        rig.bodyPivot.position.y = (0.24 + Math.sin(t * 5.2) * 0.036) * DEFAULT_AVATAR_SCALE * b;
        rig.tiltPivot.rotation.z = -turnRate * 0.22 * b;
        rig.torsoGroup.rotation.set(0.16 * b, 0.62 * b, -turnRate * 0.08 * b);
        rig.headGroup.rotation.set(-0.08 * b, -0.58 * b, 0);
        rig.leftLegPivot.rotation.set(-0.28 * b, 0.35 * b, 0.08 * b);
        rig.rightLegPivot.rotation.set(0.28 * b, -0.35 * b, -0.08 * b);
        rig.leftUpperArmPivot.rotation.set(0.22 * b, 0, 0.65 * b);
        rig.leftForearmPivot.rotation.set(-0.35 * b, 0, 0.25 * b);
        rig.rightUpperArmPivot.rotation.set(0.10, 0, -0.78);
        rig.rightForearmPivot.rotation.set(-0.30, 0, -0.82);
        rig.coatTailPivot.rotation.x = 0.28 + Math.sin(t * 14.0) * 0.04;
        if (rig.hairBackPivot) rig.hairBackPivot.rotation.x = -0.38 - Math.sin(t * 13.0) * 0.06;
      } else if (locomotionMode === 'idle') {
        const breathe = Math.sin(t * 2.1);
        rig.tiltPivot.rotation.z *= 0.85;
        rig.headGroup.rotation.set(0, 0, 0);
        rig.leftLegPivot.rotation.set(rig.leftLegPivot.rotation.x * 0.82, 0, 0);
        rig.rightLegPivot.rotation.set(rig.rightLegPivot.rotation.x * 0.82, 0, 0);
        rig.leftUpperArmPivot.rotation.set(breathe * 0.035, 0, 0.09);
        rig.leftForearmPivot.rotation.set(-0.14, 0, 0);
        // Preserve heroic collector-card raised vein grip stance even while idling!
        rig.rightUpperArmPivot.rotation.set(0.08 + breathe * 0.025, 0, -0.68);
        rig.rightForearmPivot.rotation.set(-0.35, 0, -0.92 + breathe * 0.03);
        rig.torsoGroup.rotation.set(rig.torsoGroup.rotation.x * 0.85, rig.torsoGroup.rotation.y * 0.85, 0);
        rig.coatTailPivot.rotation.x = 0.04 + breathe * 0.025;
        rig.bodyPivot.position.y = breathe * 0.015;
        if (rig.hairBackPivot) rig.hairBackPivot.rotation.x = -0.04 + breathe * 0.025;
      } else {
        const cadence = locomotionMode === 'jog' ? 12.2 : 7.8;
        const swingAmp = locomotionMode === 'jog' ? 0.66 : 0.44;
        stridePhase += dt * cadence;
        const s = Math.sin(stridePhase);
        rig.tiltPivot.rotation.z = -turnRate * 0.08;
        rig.headGroup.rotation.set(0, 0, 0);
        rig.leftLegPivot.rotation.set(s * swingAmp, 0, 0);
        rig.rightLegPivot.rotation.set(-s * swingAmp, 0, 0);
        rig.leftUpperArmPivot.rotation.set(-s * swingAmp * 0.85, 0, 0.12);
        rig.leftForearmPivot.rotation.set(-0.22 - Math.max(0, s) * 0.18, 0, 0);
        // Keep right arm heroically lifted gripping the crimson vein while gently bobbing with stride
        rig.rightUpperArmPivot.rotation.set(0.08 + s * 0.12, 0, -0.68 + Math.abs(s) * 0.06);
        rig.rightForearmPivot.rotation.set(-0.34, 0, -0.90 + s * 0.08);
        rig.torsoGroup.rotation.set(locomotionMode === 'jog' ? 0.14 : 0.06, s * 0.08, 0);
        rig.coatTailPivot.rotation.x = (locomotionMode === 'jog' ? 0.22 : 0.12) + Math.abs(s) * 0.08;
        rig.bodyPivot.position.y = Math.abs(Math.cos(stridePhase)) * (locomotionMode === 'jog' ? 0.10 : 0.055);
        if (rig.hairBackPivot) {
          rig.hairBackPivot.rotation.x = -0.14 - Math.abs(s) * 0.11;
        }
      }

      if (!prefersReducedMotion()) {
        const pulseProg = (t * 0.58) % 1;
        const pulseScale = 1 + pulseProg * 0.78;
        rig.gpsPulseRing.scale.set(pulseScale, pulseScale, 1);
        (rig.gpsPulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - pulseProg) * 0.42;
      }

      // Smooth indoor scale (0.72x in narrow halls), elevation slab sync, and X-ray halo
      const targetScale = state.indoors ? 0.72 : 1.0;
      currentScale += (targetScale - currentScale) * (1 - Math.exp(-8.5 * dt));
      rig.root.scale.setScalar(currentScale);
      rig.xrayHaloRing.visible = Boolean(state.indoors);

      const targetAlt = state.altitudeM ?? 0;
      currentAltitudeM += (targetAlt - currentAltitudeM) * (1 - Math.exp(-8.5 * dt));

      rig.root.rotation.y = nextYawRad;

      // 4. Right-handed projection onto MapLibre Mercator coordinates (`det > 0`)
      const avatarMatrix = buildAvatarMercatorMatrix(currentLng, currentLat, currentAltitudeM);
      const mat = args.defaultProjectionData?.mainMatrix ?? args.modelViewProjectionMatrix;
      const proj = new THREE.Matrix4().fromArray(mat as ArrayLike<number>);
      camera.projectionMatrix = proj.multiply(avatarMatrix);
      renderer.resetState();
      renderer.render(scene, camera);

      scheduleNextFrame();
    },

    onRemove() {
      disposed = true;
      stopLoop();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
      if (mapRef) {
        AVATAR_CONTROLLERS.delete(mapRef);
        mapRef = null;
      }
      if (rig) {
        disposeObject3D(rig.root);
        rig = null;
      }
      keyLight = null;
      rimLight = null;
      scene = null;
      camera = null;
      renderer = null;
    },
  };
}
