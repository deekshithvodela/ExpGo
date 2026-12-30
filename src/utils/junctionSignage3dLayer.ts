import * as THREE from 'three';
import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MapLibreMap,
} from 'maplibre-gl';
import {
  acquireSharedWebGLRenderer,
  releaseSharedWebGLRenderer,
} from './sharedThreeRenderer';

export interface JunctionSignLine {
  arrow: '←' | '↑' | '↖' | '↗' | '→' | '↱';
  text: string;
}

export interface JunctionSignboardSpec {
  id: string;
  junctionNodeId: string;
  lng: number;
  lat: number;
  /** Clockwise-from-North direction the front face points (directly toward oncoming walkers). */
  facingDeg: number;
  lines: readonly JunctionSignLine[];
}

function offsetLatLng(
  lat: number,
  lng: number,
  bearingDeg: number,
  distMeters: number
): { lat: number; lng: number } {
  const rad = (bearingDeg * Math.PI) / 180;
  const dLat = (distMeters * Math.cos(rad)) / 111320;
  const dLng = (distMeters * Math.sin(rad)) / (111320 * Math.cos((lat * Math.PI) / 180));
  return { lat: lat + dLat, lng: lng + dLng };
}

function placeOnVerge(
  nodeLat: number,
  nodeLng: number,
  approachBearingDeg: number,
  backMeters: number,
  sideDeg: number,
  sideMeters: number
): { lat: number; lng: number } {
  const backPt = offsetLatLng(nodeLat, nodeLng, approachBearingDeg, backMeters);
  return offsetLatLng(backPt.lat, backPt.lng, sideDeg, sideMeters);
}

/**
 * Six curated physical goalpost direction boards at major KMC road junctions.
 * Strictly major buildings only (no indoor rooms, minor kiosks, or non-navigable MGMSS).
 */
export const KMC_JUNCTION_SIGNBOARDS: readonly JunctionSignboardSpec[] = [
  {
    id: 'sign-west-ave-junction',
    junctionNodeId: 'n2076427244',
    ...placeOnVerge(17.9987595, 79.5895507, 211, 13, 121, 5.2),
    facingDeg: 211,
    lines: [
      { arrow: '↱', text: 'NRI Alumni Aud.' },
      { arrow: '↑', text: 'Main Bldg · Skill Ctr' },
      { arrow: '←', text: 'PMSSY Hospital' },
    ],
  },
  {
    id: 'sign-alumni-junction',
    junctionNodeId: 'n8186027384',
    ...placeOnVerge(17.9997834, 79.5901883, 211, 10, 121, 5.0),
    facingDeg: 211,
    lines: [
      { arrow: '→', text: 'NRI Alumni Aud.' },
      { arrow: '↑', text: 'Main Bldg' },
    ],
  },
  {
    id: 'sign-roundabout-nw-exit',
    junctionNodeId: 'n2076427337',
    ...placeOnVerge(18.0008262, 79.5902356, 201, 5, 291, 4.8),
    facingDeg: 201,
    lines: [
      { arrow: '←', text: 'Library · Ladies Hostel' },
      { arrow: '←', text: 'Skill Center' },
      { arrow: '→', text: 'Main Bldg' },
    ],
  },
  {
    id: 'sign-roundabout-east-exit',
    junctionNodeId: 'n2076427292',
    ...placeOnVerge(18.0002867, 79.5911912, 224, 5, 134, 5.0),
    facingDeg: 224,
    lines: [
      { arrow: '→', text: 'Gymkhana · Boys Hostel' },
      { arrow: '→', text: 'Skill Center · Sports Aud.' },
      { arrow: '→', text: 'Nursing College' },
    ],
  },
  {
    id: 'sign-east-roundabout',
    junctionNodeId: 'n2076427350',
    ...placeOnVerge(18.0009559, 79.5927651, 235, 10, 145, 5.0),
    facingDeg: 235,
    lines: [
      { arrow: '↖', text: 'Boys Hostel · Sports Aud.' },
      { arrow: '↖', text: 'Skill Center' },
      { arrow: '→', text: 'Nursing College' },
    ],
  },
  {
    id: 'sign-ladies-hostel-junction',
    junctionNodeId: 'n8157999448',
    ...placeOnVerge(18.0021634, 79.5895928, 180, 9, 90, 5.0),
    facingDeg: 180,
    lines: [
      { arrow: '←', text: 'Ladies Hostel' },
      { arrow: '→', text: 'Cricket Grnd · Skill Ctr' },
    ],
  },
];

export const JUNCTION_SIGNAGE_LAYER_ID = 'junction-signage-3d';

const SIGNAGE_VISIBILITY_SETTERS = new WeakMap<MapLibreMap, (visible: boolean) => void>();

export function setJunctionSignageVisible(map: MapLibreMap, visible: boolean): void {
  SIGNAGE_VISIBILITY_SETTERS.get(map)?.(visible);
}

/** Right-handed Mercator transform (`det > 0`) matching `delegateAvatar3dLayer`. */
function buildSignMercatorMatrix(lng: number, lat: number, altitudeM = 0): THREE.Matrix4 {
  const merc = MercatorCoordinate.fromLngLat([lng, lat], altitudeM);
  const meterScale = merc.meterInMercatorCoordinateUnits();
  return new THREE.Matrix4()
    .makeTranslation(merc.x, merc.y, merc.z)
    .scale(new THREE.Vector3(meterScale, -meterScale, meterScale))
    .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
}

function facingDegToYawRad(facingDeg: number): number {
  return Math.PI - (facingDeg * Math.PI) / 180;
}

function drawBoldSignArrow(
  ctx: CanvasRenderingContext2D,
  arrow: JunctionSignLine['arrow'],
  cx: number,
  cy: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 17;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;

  if (arrow === '↱') {
    // Bold highway straight-then-right arrow
    ctx.beginPath();
    ctx.moveTo(-14, 30);
    ctx.lineTo(-14, -10);
    ctx.arcTo(-14, -18, 4, -18, 16);
    ctx.lineTo(14, -18);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(40, -18);
    ctx.lineTo(8, -41);
    ctx.lineTo(8, 5);
    ctx.closePath();
    ctx.fill();
  } else {
    const angleMap: Record<Exclude<JunctionSignLine['arrow'], '↱'>, number> = {
      '→': 0,
      '↗': -Math.PI / 4,
      '↑': -Math.PI / 2,
      '↖': (-3 * Math.PI) / 4,
      '←': Math.PI,
    };
    ctx.rotate(angleMap[arrow]);
    ctx.beginPath();
    ctx.moveTo(-34, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(38, 0);
    ctx.lineTo(2, -26);
    ctx.lineTo(2, 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function createSignCanvasTexture(lines: readonly JunctionSignLine[]): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return null;

  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Dark heritage charcoal panel
  ctx.fillStyle = '#171614';
  ctx.fillRect(0, 0, w, h);

  // Subtle top-to-bottom vignette
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255, 244, 224, 0.05)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Crisp KRITI crimson top trim
  ctx.fillStyle = '#d83a2f';
  ctx.fillRect(0, 0, w, 32);

  // Subtle inner bronze border
  ctx.strokeStyle = 'rgba(211, 200, 174, 0.5)';
  ctx.lineWidth = 8;
  ctx.strokeRect(16, 42, w - 32, h - 58);

  const count = lines.length;
  const topY = 62;
  const usableH = h - topY - 28;
  const rowH = usableH / count;
  const fontSize = count >= 3 ? 64 : 74;

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  lines.forEach((line, idx) => {
    const cy = topY + rowH * (idx + 0.5);
    if (idx > 0) {
      ctx.strokeStyle = 'rgba(211, 200, 174, 0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(46, topY + rowH * idx);
      ctx.lineTo(w - 46, topY + rowH * idx);
      ctx.stroke();
    }

    const arrowColor = line.arrow === '↑' ? '#f2cf88' : '#f25a4c';
    drawBoldSignArrow(ctx, line.arrow, 96, cy, arrowColor);

    // Building label
    ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = '#f6f0e2';
    ctx.fillText(line.text, 166, cy + 2, w - 208);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBackPanelTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return null;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1b1a17';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#d83a2f';
  ctx.fillRect(0, 0, 256, 10);
  ctx.strokeStyle = 'rgba(211, 200, 174, 0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 16, 240, 104);
  ctx.fillStyle = 'rgba(211, 200, 174, 0.42)';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('KMC', 128, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildJunctionSignboardMesh(
  spec: JunctionSignboardSpec,
  backTexture: THREE.CanvasTexture | null = null
): THREE.Group {
  const root = new THREE.Group();
  root.name = spec.id;

  const boardW = 5.5;
  const boardH = spec.lines.length >= 3 ? 2.75 : 2.2;
  const boardBottomY = 2.05;
  const boardCenterY = boardBottomY + boardH / 2;
  const postX = boardW * 0.37;
  const postH = boardBottomY + boardH * 0.45;

  const postMat = new THREE.MeshStandardMaterial({
    color: 0x3b3831,
    roughness: 0.58,
    metalness: 0.48,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x8d8370,
    roughness: 0.85,
    metalness: 0.08,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x6c6556,
    roughness: 0.55,
    metalness: 0.38,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd83a2f,
    roughness: 0.45,
    metalness: 0.15,
  });

  // Two grounded goalpost legs + stone footing collars + soft shadow discs
  const postGeo = new THREE.CylinderGeometry(0.14, 0.16, postH, 10);
  const collarGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.28, 10);
  const shadowGeo = new THREE.CircleGeometry(0.55, 14);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x050504,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });

  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(side * postX, postH / 2, 0);
    post.name = `${spec.id}-post-${side < 0 ? 'l' : 'r'}`;

    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.set(side * postX, 0.14, 0);

    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(side * postX, 0.03, 0);

    root.add(post, collar, shadow);
  }

  // Horizontal mounting frame box (bronze/stone bezel)
  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(boardW + 0.18, boardH + 0.18, 0.22),
    frameMat
  );
  bezel.position.set(0, boardCenterY, 0);
  bezel.name = `${spec.id}-frame`;
  root.add(bezel);

  // Subtle crimson cap strip along the top edge
  const topCap = new THREE.Mesh(
    new THREE.BoxGeometry(boardW + 0.22, 0.12, 0.28),
    trimMat
  );
  topCap.position.set(0, boardCenterY + boardH / 2 + 0.11, 0);
  root.add(topCap);

  // Crisp front face (+Z points directly at oncoming walkers)
  const frontTex = createSignCanvasTexture(spec.lines);
  const frontMat = frontTex
    ? new THREE.MeshBasicMaterial({ map: frontTex })
    : new THREE.MeshBasicMaterial({ color: 0x171614 });
  const frontPlane = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), frontMat);
  frontPlane.position.set(0, boardCenterY, 0.12);
  frontPlane.name = `${spec.id}-front`;
  root.add(frontPlane);

  // Clean non-mirrored back face
  const backMat = backTexture
    ? new THREE.MeshBasicMaterial({ map: backTexture })
    : new THREE.MeshBasicMaterial({ color: 0x1b1a17 });
  const backPlane = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), backMat);
  backPlane.position.set(0, boardCenterY, -0.12);
  backPlane.rotation.y = Math.PI;
  backPlane.name = `${spec.id}-back`;
  root.add(backPlane);

  root.rotation.y = facingDegToYawRad(spec.facingDeg);
  return root;
}

function disposeSceneResources(root: THREE.Object3D): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  const seenTexs = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
      seenGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      if (!seenMats.has(m)) {
        seenMats.add(m);
        const map = (m as THREE.MeshBasicMaterial).map;
        if (map && !seenTexs.has(map)) {
          seenTexs.add(map);
          map.dispose();
        }
        m.dispose();
      }
    }
  });
}

/**
 * Zero-idle-cost Three.js custom layer rendering all 6 directional signboards in a single merged
 * scene via the shared WebGLRenderer. Hidden automatically in 2D Overview / Picker modes.
 */
export function createJunctionSignageCustomLayer(initialVisible = true): CustomLayerInterface {
  const ORIGIN_LNG = 79.59085;
  const ORIGIN_LAT = 17.99944;
  const M_PER_DEG_LAT = 110680;
  const M_PER_DEG_LNG = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);
  const originMatrix = buildSignMercatorMatrix(ORIGIN_LNG, ORIGIN_LAT, 0);

  let visible = initialVisible;
  let renderer: THREE.WebGLRenderer | null = null;
  let camera: THREE.Camera | null = null;
  let scene: THREE.Scene | null = null;

  return {
    id: JUNCTION_SIGNAGE_LAYER_ID,
    type: 'custom',
    renderingMode: '3d',

    onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
      camera = new THREE.Camera();
      scene = new THREE.Scene();
      const hemi = new THREE.HemisphereLight(0xf6eee2, 0x2c2420, 1.35);
      const dir = new THREE.DirectionalLight(0xffebd1, 1.55);
      dir.position.set(18, 32, 22);
      scene.add(hemi, dir);

      const backTex = createBackPanelTexture();
      for (const spec of KMC_JUNCTION_SIGNBOARDS) {
        const board = buildJunctionSignboardMesh(spec, backTex);
        board.position.set(
          (spec.lng - ORIGIN_LNG) * M_PER_DEG_LNG,
          0,
          -(spec.lat - ORIGIN_LAT) * M_PER_DEG_LAT
        );
        scene.add(board);
      }

      SIGNAGE_VISIBILITY_SETTERS.set(map, (nextVisible: boolean) => {
        visible = nextVisible;
        map.triggerRepaint();
      });

      renderer = acquireSharedWebGLRenderer(map, gl);
    },

    render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
      if (!visible || !renderer || !camera || !scene) return;

      const mat = args.defaultProjectionData?.mainMatrix ?? args.modelViewProjectionMatrix;
      const baseProj = new THREE.Matrix4().fromArray(mat as ArrayLike<number>);

      renderer.resetState();
      camera.projectionMatrix.copy(baseProj).multiply(originMatrix);
      renderer.render(scene, camera);
    },

    onRemove(map: MapLibreMap) {
      SIGNAGE_VISIBILITY_SETTERS.delete(map);
      if (scene) {
        disposeSceneResources(scene);
        scene = null;
      }
      releaseSharedWebGLRenderer(map);
      renderer = null;
      camera = null;
    },
  };
}
