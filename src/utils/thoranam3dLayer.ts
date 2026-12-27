import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MapLibreMap,
} from 'maplibre-gl';

export const KALA_THORANAM_COORDS = {
  lng: 79.588655,
  lat: 17.997385,
  bearingDeg: 29.5,
  targetSpanMeters: 9.6,
} as const;

export const KMC_CAMPUS_OVERVIEW_BOUNDS: [[number, number], [number, number]] = [
  [79.5858, 17.9944],
  [79.5952, 18.0050],
];

interface ThoranamPalette {
  creviceStone: THREE.MeshStandardMaterial;
  monolithStone: THREE.MeshStandardMaterial;
  carvedTrim: THREE.MeshStandardMaterial;
  crownBevel: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial | null;
}

interface ProceduralStoneTextures {
  grainMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  aoShadowMap: THREE.CanvasTexture;
}

/** Dispose all Three.js geometries, materials, and procedural textures recursively. */
function disposeObject3D(root: THREE.Object3D): void {
  const disposedTextures = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const renderObj = obj as THREE.Mesh | THREE.LineSegments;
    if (renderObj.geometry) {
      renderObj.geometry.dispose();
    }
    const mat = renderObj.material;
    const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      for (const tex of [std.map, std.bumpMap, std.roughnessMap]) {
        if (tex && !disposedTextures.has(tex)) {
          disposedTextures.add(tex);
          tex.dispose();
        }
      }
      m.dispose();
    }
  });
}

/** Generate a soft crimson radial energy glow texture for the Main Gate median plinth. */
function createPlinthGlowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(235, 68, 54, 0.72)');
  grad.addColorStop(0.32, 'rgba(216, 58, 47, 0.42)');
  grad.addColorStop(0.68, 'rgba(155, 28, 22, 0.14)');
  grad.addColorStop(1.0, 'rgba(120, 18, 14, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generate seeded procedural stone speckle grain, micro-chisel bump height, and a soft
 * ground ambient-occlusion halo texture in-memory (no network assets, safe in Node/Vitest).
 */
function createProceduralStoneTextures(): ProceduralStoneTextures | null {
  if (typeof document === 'undefined') return null;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return null;
  const size = 256;
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = size;
  grainCanvas.height = size;
  const grainCtx = grainCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d');

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = 128;
  aoCanvas.height = 128;
  const aoCtx = aoCanvas.getContext('2d');

  if (!grainCtx || !bumpCtx || !aoCtx) return null;

  const grainImg = grainCtx.createImageData(size, size);
  const bumpImg = bumpCtx.createImageData(size, size);

  let seed = 0x51a9c3;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let y = 0; y < size; y++) {
    const stratum = Math.sin((y / size) * Math.PI * 12) * 6;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const chisel = Math.sin((x / size) * Math.PI * 24 + (y % 7) * 0.4) * 5;
      const mineral = (nextRand() - 0.5) * 26;
      const fleck = nextRand() > 0.96 ? -22 : nextRand() > 0.965 ? 18 : 0;

      // Subtle mineral grain centered around ~232 so dark & light base hues keep their value
      const gVal = Math.max(185, Math.min(255, Math.round(234 + stratum * 0.6 + mineral * 0.65 + fleck)));
      grainImg.data[idx] = gVal;
      grainImg.data[idx + 1] = Math.max(180, gVal - 2);
      grainImg.data[idx + 2] = Math.max(175, gVal - 6);
      grainImg.data[idx + 3] = 255;

      const bVal = Math.max(0, Math.min(255, Math.round(128 + stratum * 2.2 + chisel * 2.0 + mineral * 1.4)));
      bumpImg.data[idx] = bVal;
      bumpImg.data[idx + 1] = bVal;
      bumpImg.data[idx + 2] = bVal;
      bumpImg.data[idx + 3] = 255;
    }
  }
  grainCtx.putImageData(grainImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);

  // Soft elliptical contact AO gradient beneath the plinth
  const grad = aoCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(8, 10, 9, 0.72)');
  grad.addColorStop(0.45, 'rgba(8, 10, 9, 0.46)');
  grad.addColorStop(0.78, 'rgba(8, 10, 9, 0.14)');
  grad.addColorStop(1.0, 'rgba(8, 10, 9, 0.0)');
  aoCtx.fillStyle = grad;
  aoCtx.fillRect(0, 0, 128, 128);

  const grainMap = new THREE.CanvasTexture(grainCanvas);
  grainMap.wrapS = THREE.RepeatWrapping;
  grainMap.wrapT = THREE.RepeatWrapping;
  grainMap.repeat.set(2, 2);
  grainMap.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  const aoShadowMap = new THREE.CanvasTexture(aoCanvas);
  aoShadowMap.colorSpace = THREE.SRGBColorSpace;

  return { grainMap, bumpMap, aoShadowMap };
}

/**
 * Mirror a BufferGeometry cleanly across X = 0 while preserving outward CCW winding
 * (prevents FrontSide back-face culling artifacts caused by negative mesh scales).
 */
function createMirroredXGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = source.clone();
  const pos = geo.getAttribute('position');
  if (pos) {
    for (let i = 0; i < pos.count; i++) {
      pos.setX(i, -pos.getX(i));
    }
    pos.needsUpdate = true;
  }

  const index = geo.getIndex();
  if (index) {
    const arr = index.array as Uint16Array | Uint32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
  } else if (pos) {
    for (const attrName of Object.keys(geo.attributes)) {
      const attr = geo.getAttribute(attrName);
      if (!attr || attr.itemSize < 1) continue;
      const itemSize = attr.itemSize;
      const arr = attr.array as Float32Array;
      for (let i = 0; i + 2 < attr.count; i += 3) {
        const b = (i + 1) * itemSize;
        const c = (i + 2) * itemSize;
        for (let k = 0; k < itemSize; k++) {
          const tmp = arr[b + k];
          arr[b + k] = arr[c + k];
          arr[c + k] = tmp;
        }
      }
      attr.needsUpdate = true;
    }
  }

  geo.computeVertexNormals();
  return geo;
}

/** Build beveled horizontal rectangular block centered at origin. */
function createChamferedBlock(
  width: number,
  height: number,
  depth: number,
  bevel = 0.03
): THREE.ExtrudeGeometry {
  const hw = Math.max(0.02, width / 2 - bevel);
  const hh = Math.max(0.02, height / 2 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.03, depth - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/** Build a sculpted Kakatiya hanging lotus bud (LatheGeometry) cleanly faceted. */
function createLotusBudGeometry(): THREE.LatheGeometry {
  const pts: Array<[number, number]> = [
    [0.005, 0.0],
    [0.03, 0.07],
    [0.105, 0.17],
    [0.125, 0.25],
    [0.085, 0.31],
    [0.105, 0.36],
    [0.095, 0.41],
    [0.005, 0.42],
  ];
  return new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    8
  );
}

/** Build the angular downward-tapering Kakatiya outer bracket with pierced scroll eye. */
function createOuterBracketGeometry(depth = 0.54): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.0, 0.0);
  shape.lineTo(0.30, 0.0);
  shape.lineTo(0.48, 0.48);
  shape.lineTo(0.58, 0.90);
  shape.bezierCurveTo(0.74, 1.22, 0.90, 1.52, 1.00, 1.84);
  shape.lineTo(1.22, 2.04);
  shape.lineTo(1.26, 2.30);
  shape.lineTo(0.0, 2.30);
  shape.lineTo(0.0, 0.72);
  shape.quadraticCurveTo(0.18, 0.36, 0.0, 0.0);
  shape.closePath();

  const eyeHole = new THREE.Path();
  eyeHole.absarc(0.48, 1.46, 0.085, 0, Math.PI * 2, true);
  shape.holes.push(eyeHole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Build raised relief boss strip hugging the front/back curve of the outer Makara bracket. */
function createOuterBracketBossGeometry(depth = 0.68): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.04, 0.24);
  shape.lineTo(0.28, 0.24);
  shape.bezierCurveTo(0.54, 0.96, 0.74, 1.42, 0.94, 1.84);
  shape.lineTo(0.78, 1.94);
  shape.bezierCurveTo(0.56, 1.52, 0.36, 1.06, 0.04, 0.44);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Build perched corner Hamsa/Yali crest (multi-depth core + carved wing relief). */
function createPerchedHamsaGeometry(depth = 0.38): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.0, 0.0);
  shape.lineTo(0.56, 0.0);
  shape.quadraticCurveTo(0.62, 0.24, 0.46, 0.42);
  shape.quadraticCurveTo(0.60, 0.58, 0.70, 0.72);
  shape.quadraticCurveTo(0.76, 0.84, 0.56, 0.86);
  shape.quadraticCurveTo(0.40, 0.82, 0.38, 0.62);
  shape.bezierCurveTo(0.28, 0.52, 0.14, 0.62, 0.10, 0.86);
  shape.bezierCurveTo(0.02, 0.94, -0.14, 0.78, -0.06, 0.52);
  shape.quadraticCurveTo(-0.14, 0.24, 0.0, 0.0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Build thick sculptural U-arch shrine bay with outer hood molding for the top crown. */
function createPiercedCrownArchGeometry(
  outerW = 0.54,
  outerH = 0.96,
  depth = 0.58
): THREE.ExtrudeGeometry {
  const hw = outerW / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, outerH * 0.62);
  shape.quadraticCurveTo(hw * 0.90, outerH, 0, outerH);
  shape.quadraticCurveTo(-hw * 0.90, outerH, -hw, outerH * 0.62);
  shape.closePath();

  const innerHw = hw * 0.46;
  const innerTop = outerH * 0.70;
  const archVoid = new THREE.Path();
  archVoid.moveTo(-innerHw, 0.08);
  archVoid.lineTo(-innerHw, outerH * 0.46);
  archVoid.quadraticCurveTo(0, innerTop, innerHw, outerH * 0.46);
  archVoid.lineTo(innerHw, 0.08);
  archVoid.closePath();
  shape.holes.push(archVoid);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Add one refined cruciform-stepped Kakatiya pillar centered at `px` (y = 0.36..6.60m). */
function addSteppedKakatiyaPillar(
  group: THREE.Group,
  px: number,
  palette: ThoranamPalette,
  shared: {
    baseFootGeo: THREE.BufferGeometry;
    baseStepGeo: THREE.BufferGeometry;
    lowerShaftGeo: THREE.BufferGeometry;
    lowerSpineGeo: THREE.BufferGeometry;
    bandGrooveGeo: THREE.BufferGeometry;
    bandCollarGeo: THREE.BufferGeometry;
    upperShaftGeo: THREE.BufferGeometry;
    upperCornerGeo: THREE.BufferGeometry;
    nicheFrameGeo: THREE.BufferGeometry;
    capNeckGeo: THREE.BufferGeometry;
    capCorbelLowGeo: THREE.BufferGeometry;
    capCorbelTopGeo: THREE.BufferGeometry;
  }
): void {
  const foot = new THREE.Mesh(shared.baseFootGeo, palette.creviceStone);
  foot.position.set(px, 0.47, 0);
  const step = new THREE.Mesh(shared.baseStepGeo, palette.carvedTrim);
  step.position.set(px, 0.69, 0);
  const lower = new THREE.Mesh(shared.lowerShaftGeo, palette.monolithStone);
  lower.position.set(px, 1.84, 0);
  const lowerSpine = new THREE.Mesh(shared.lowerSpineGeo, palette.carvedTrim);
  lowerSpine.position.set(px, 1.84, 0);
  group.add(foot, step, lower, lowerSpine);

  // Clean sculpted horizontal collar moldings (no harsh sub-pixel zebra striping)
  for (let i = 0; i < 3; i++) {
    const by = 3.04 + i * 0.34;
    const groove = new THREE.Mesh(shared.bandGrooveGeo, palette.creviceStone);
    groove.position.set(px, by - 0.06, 0);
    const collar = new THREE.Mesh(shared.bandCollarGeo, palette.carvedTrim);
    collar.position.set(px, by + 0.06, 0);
    group.add(groove, collar);
  }

  // Cruciform upper carved monolith shaft + subtle stepped niche relief
  const upper = new THREE.Mesh(shared.upperShaftGeo, palette.monolithStone);
  upper.position.set(px, 4.94, 0);
  const corner = new THREE.Mesh(shared.upperCornerGeo, palette.carvedTrim);
  corner.position.set(px, 4.94, 0);
  const nicheFrame = new THREE.Mesh(shared.nicheFrameGeo, palette.crownBevel);
  nicheFrame.position.set(px, 4.94, 0);
  group.add(upper, corner, nicheFrame);

  // Three-step flared Potika capital bracket
  const neck = new THREE.Mesh(shared.capNeckGeo, palette.creviceStone);
  neck.position.set(px, 5.96, 0);
  const lowCap = new THREE.Mesh(shared.capCorbelLowGeo, palette.carvedTrim);
  lowCap.position.set(px, 6.20, 0);
  const topCap = new THREE.Mesh(shared.capCorbelTopGeo, palette.crownBevel);
  topCap.position.set(px, 6.46, 0);
  group.add(neck, lowCap, topCap);
}

/** Add the multi-tiered horizontal entablature, 4 spires, 7 lotus buds, and 5 pierced arches. */
function addEntablatureAndCrown(
  group: THREE.Group,
  pillarXs: readonly number[],
  palette: ThoranamPalette
): void {
  const lowerBeam = new THREE.Mesh(createChamferedBlock(7.90, 0.28, 1.00, 0.03), palette.monolithStone);
  lowerBeam.position.set(0, 6.72, 0);
  const friezeShadow = new THREE.Mesh(createChamferedBlock(9.10, 0.28, 0.96, 0.025), palette.creviceStone);
  friezeShadow.position.set(0, 7.02, 0);
  const eaveCornice = new THREE.Mesh(createChamferedBlock(9.58, 0.24, 1.18, 0.04), palette.carvedTrim);
  eaveCornice.position.set(0, 7.30, 0);
  const topCorniceLip = new THREE.Mesh(createChamferedBlock(9.28, 0.14, 1.08, 0.025), palette.crownBevel);
  topCorniceLip.position.set(0, 7.46, 0);
  group.add(lowerBeam, friezeShadow, eaveCornice, topCorniceLip);

  // Tucked carved pilaster relief panels inside cornice overhang (smooth silhouette from oblique 3/4 angles)
  const dentilGeo = createChamferedBlock(0.28, 0.22, 1.00, 0.025);
  for (let dx = -3.85; dx <= 3.86; dx += 0.55) {
    const dentil = new THREE.Mesh(dentilGeo, palette.monolithStone);
    dentil.position.set(dx, 7.02, 0);
    group.add(dentil);
  }

  // Seven sculpted hanging lotus-bud pendants exclusively beneath the central bay
  const budGeo = createLotusBudGeometry();
  for (let i = -3; i <= 3; i++) {
    const bud = new THREE.Mesh(budGeo, palette.crownBevel);
    bud.position.set(i * 0.42, 6.16, 0);
    group.add(bud);
  }

  // Four stepped vertical spire pilasters aligned above the pillar axes (y = 7.50 .. 8.64m)
  const spireTier1 = createChamferedBlock(0.78, 0.34, 0.88, 0.03);
  const spireTier2 = createChamferedBlock(0.58, 0.34, 0.72, 0.03);
  const spireTier3 = createChamferedBlock(0.38, 0.30, 0.56, 0.025);
  const spireTip = createChamferedBlock(0.20, 0.20, 0.40, 0.02);
  for (const px of pillarXs) {
    const s1 = new THREE.Mesh(spireTier1, palette.monolithStone);
    s1.position.set(px, 7.69, 0);
    const s2 = new THREE.Mesh(spireTier2, palette.carvedTrim);
    s2.position.set(px, 8.01, 0);
    const s3 = new THREE.Mesh(spireTier3, palette.crownBevel);
    s3.position.set(px, 8.31, 0);
    const s4 = new THREE.Mesh(spireTip, palette.crownBevel);
    s4.position.set(px, 8.54, 0);
    group.add(s1, s2, s3, s4);
  }

  // Outer wing parapet bridges between Pillar 1-2 and Pillar 3-4
  const sideWingCoreGeo = createChamferedBlock(0.72, 0.70, 0.68, 0.03);
  const sideWingCapGeo = createChamferedBlock(0.58, 0.22, 0.58, 0.025);
  for (const sx of [-2.445, 2.445]) {
    const core = new THREE.Mesh(sideWingCoreGeo, palette.monolithStone);
    core.position.set(sx, 7.88, 0);
    const crown = new THREE.Mesh(sideWingCapGeo, palette.carvedTrim);
    crown.position.set(sx, 8.31, 0);
    group.add(core, crown);
  }

  // Five thick pierced Kudu arches across the central parapet with recessed inner hood rims
  const piercedArchGeo = createPiercedCrownArchGeometry(0.52, 0.94, 0.56);
  const hoodRimGeo = createPiercedCrownArchGeometry(0.56, 0.98, 0.36);
  const dividerGeo = createChamferedBlock(0.18, 0.44, 0.42, 0.02);
  for (let i = -2; i <= 2; i++) {
    const ax = i * 0.56;
    const archBody = new THREE.Mesh(piercedArchGeo, palette.carvedTrim);
    archBody.position.set(ax, 7.53, 0);
    const hood = new THREE.Mesh(hoodRimGeo, palette.crownBevel);
    hood.position.set(ax, 7.53, 0);
    group.add(archBody, hood);
    if (i < 2) {
      const divider = new THREE.Mesh(dividerGeo, palette.monolithStone);
      divider.position.set(ax + 0.28, 7.76, 0);
      group.add(divider);
    }
  }
}

/**
 * Construct the polished Kakatiya Kala Thoranam monument matching Kakatiyathoranam.skp
 * proportions (~9.6m × ~8.6m), sculpted granite textures, zero negative-scale winding flips,
 * and soft ground contact AO anchored at KMC Main Gate.
 */
export function buildKakatiyaThoranamGroup(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'kakatiya-thoranam-sculpted';

  const textures = createProceduralStoneTextures();
  const makeStoneMat = (color: number, roughness: number, metalness = 0.05) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      ...(textures
        ? {
            map: textures.grainMap,
            bumpMap: textures.bumpMap,
            bumpScale: 0.038,
          }
        : {}),
    });

  const palette: ThoranamPalette = {
    creviceStone: makeStoneMat(0x3a3e45, 0.90, 0.05),
    monolithStone: makeStoneMat(0x52565e, 0.80, 0.06),
    carvedTrim: makeStoneMat(0x6d6e67, 0.72, 0.08),
    crownBevel: makeStoneMat(0x888376, 0.64, 0.10),
    contactShadow: textures
      ? new THREE.MeshBasicMaterial({
          map: textures.aoShadowMap,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      : null,
  };

  // 0. Radial ground contact shadow anchoring monument flush onto Main Gate median island
  if (palette.contactShadow) {
    const aoPlane = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 4.2), palette.contactShadow);
    aoPlane.name = 'thoranam-contact-ao';
    aoPlane.rotation.x = -Math.PI / 2;
    aoPlane.position.set(0, 0.02, 0);
    group.add(aoPlane);
  }

  // 1. Stepped stone median plinth tiers (y = 0.02 .. 0.38m)
  const plinthBase = new THREE.Mesh(createChamferedBlock(9.4, 0.20, 2.15, 0.035), palette.creviceStone);
  plinthBase.position.set(0, 0.11, 0);
  const plinthStep = new THREE.Mesh(createChamferedBlock(8.2, 0.16, 1.62, 0.03), palette.monolithStone);
  plinthStep.position.set(0, 0.29, 0);
  group.add(plinthBase, plinthStep);

  // 2. Four twin-paired stepped cruciform Kakatiya monolith pillars
  const pillarXs = [-3.10, -1.79, 1.79, 3.10] as const;
  const sharedPillarGeos = {
    baseFootGeo: createChamferedBlock(1.02, 0.22, 1.02, 0.03),
    baseStepGeo: createChamferedBlock(0.90, 0.22, 0.90, 0.03),
    lowerShaftGeo: createChamferedBlock(0.80, 2.12, 0.80, 0.025),
    lowerSpineGeo: createChamferedBlock(0.86, 2.02, 0.54, 0.02),
    bandGrooveGeo: createChamferedBlock(0.76, 0.12, 0.76, 0.015),
    bandCollarGeo: createChamferedBlock(0.92, 0.15, 0.92, 0.025),
    upperShaftGeo: createChamferedBlock(0.80, 1.82, 0.80, 0.025),
    upperCornerGeo: createChamferedBlock(0.88, 1.62, 0.58, 0.02),
    nicheFrameGeo: createChamferedBlock(0.46, 1.38, 0.86, 0.02),
    capNeckGeo: createChamferedBlock(0.74, 0.18, 0.74, 0.02),
    capCorbelLowGeo: createChamferedBlock(0.94, 0.28, 0.94, 0.03),
    capCorbelTopGeo: createChamferedBlock(1.10, 0.26, 1.08, 0.03),
  };
  for (const px of pillarXs) {
    addSteppedKakatiyaPillar(group, px, palette, sharedPillarGeos);
  }

  // 3. Outer Makara scroll brackets (proper outward normals on both left & right via geometry mirroring)
  const rightBracketGeo = createOuterBracketGeometry(0.54);
  const leftBracketGeo = createMirroredXGeometry(rightBracketGeo);
  const rightBossGeo = createOuterBracketBossGeometry(0.68);
  const leftBossGeo = createMirroredXGeometry(rightBossGeo);
  const bracketStepGeo = createChamferedBlock(1.16, 0.14, 0.64, 0.025);
  const bracketTopGeo = createChamferedBlock(1.26, 0.14, 0.72, 0.025);

  const rightHamsaGeo = createPerchedHamsaGeometry(0.38);
  const leftHamsaGeo = createMirroredXGeometry(rightHamsaGeo);
  const rightWingPlumeGeo = createChamferedBlock(0.34, 0.36, 0.48, 0.03);

  for (const dir of [-1, 1] as const) {
    const bracket = new THREE.Mesh(dir === 1 ? rightBracketGeo : leftBracketGeo, palette.monolithStone);
    bracket.position.set(dir * 3.50, 4.30, 0);
    const boss = new THREE.Mesh(dir === 1 ? rightBossGeo : leftBossGeo, palette.carvedTrim);
    boss.position.set(dir * 3.50, 4.30, 0);
    group.add(bracket, boss);

    const stepLow = new THREE.Mesh(bracketStepGeo, palette.carvedTrim);
    stepLow.position.set(dir * 4.08, 6.26, 0);
    const stepTop = new THREE.Mesh(bracketTopGeo, palette.crownBevel);
    stepTop.position.set(dir * 4.14, 6.50, 0);
    group.add(stepLow, stepTop);

    const hamsa = new THREE.Mesh(dir === 1 ? rightHamsaGeo : leftHamsaGeo, palette.crownBevel);
    hamsa.position.set(dir * 4.05, 7.52, 0);
    const hamsaBodyBoss = new THREE.Mesh(rightWingPlumeGeo, palette.carvedTrim);
    hamsaBodyBoss.position.set(dir * 4.24, 7.72, 0);
    group.add(hamsa, hamsaBodyBoss);
  }

  // 4. Stepped entablature, 7 sculpted lotus buds, 4 spires, and 5 pierced central crown arches
  addEntablatureAndCrown(group, pillarXs, palette);

  return group;
}

interface VeinBranchSpec {
  pts: Array<[number, number, number]>;
  radius: number;
  phase: number;
  speed: number;
  segments?: number;
}

export interface ThoranamVeinAuraHandle {
  group: THREE.Group;
  wireframeLines: THREE.LineSegments | null;
  update: (elapsedSec: number) => void;
}

const THORANAM_AURORA_CONTROLLERS = new WeakMap<MapLibreMap, (enabled: boolean) => void>();

/**
 * Enable or disable the animated "Old Stone / New Blood" veins, wireframe contour, and plinth
 * pulse for the given MapLibre instance (kept active only in 3D view).
 */
export function setThoranamAuraEnabled(map: MapLibreMap, enabled: boolean): void {
  const ctrl = THORANAM_AURORA_CONTROLLERS.get(map);
  if (ctrl) ctrl(enabled);
}

/**
 * Construct the translucent architectural wireframe contours, climbing 3D crimson arterial veins
 * with traveling white-hot energy pulses, and Main Gate plinth glow wrapped strictly around the
 * Kala Thoranam stone monument.
 */
export function buildThoranamVeinAuraGroup(stoneGroup?: THREE.Group): ThoranamVeinAuraHandle {
  const group = new THREE.Group();
  group.name = 'thoranam-aura-fx';

  // 1. Single-draw-call pale limestone architectural contour wireframe
  let wireframeLines: THREE.LineSegments | null = null;
  if (stoneGroup) {
    stoneGroup.updateMatrixWorld(true);
    const edgeGeos: THREE.BufferGeometry[] = [];
    stoneGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj.name === 'thoranam-contact-ao' || !obj.geometry) {
        return;
      }
      const edges = new THREE.EdgesGeometry(obj.geometry, 28);
      edges.applyMatrix4(obj.matrix);
      edgeGeos.push(edges);
    });
    if (edgeGeos.length > 0) {
      const mergedEdges = mergeGeometries(edgeGeos, false);
      for (const eg of edgeGeos) eg.dispose();
      if (mergedEdges) {
        const edgeMat = new THREE.LineBasicMaterial({
          color: 0xd8d1be,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        });
        wireframeLines = new THREE.LineSegments(mergedEdges, edgeMat);
        wireframeLines.name = 'thoranam-contour-wireframe';
        group.add(wireframeLines);
      }
    }
  }

  // 2. Branching 3D arterial crimson veins wrapped cleanly around front (+Z) & back (-Z) faces
  const veinSpecs: VeinBranchSpec[] = [];
  for (const zSign of [1, -1] as const) {
    const pz = zSign * 0.455;
    const bandZ = zSign * 0.505;
    const beamZ = zSign * 0.55;
    const phBias = zSign > 0 ? 0.0 : 0.37;

    // Left outer pillar (-3.10) creeping up into entablature
    veinSpecs.push({
      pts: [
        [-3.48, 0.36, pz * 0.95],
        [-3.22, 1.45, pz],
        [-2.86, 2.75, pz * 1.04],
        [-3.26, 4.10, pz],
        [-3.02, 5.45, pz * 1.04],
        [-3.18, 6.72, beamZ],
      ],
      radius: 0.044,
      phase: 0.08 + phBias,
      speed: 0.24,
      segments: 26,
    });

    // Left inner pillar (-1.79) splitting upward and inward along central arch corner
    veinSpecs.push({
      pts: [
        [-2.08, 0.36, pz * 0.98],
        [-1.64, 1.55, pz * 1.02],
        [-1.96, 2.95, bandZ],
        [-1.58, 4.45, pz],
        [-1.42, 5.75, pz * 0.98],
        [-0.78, 6.66, beamZ * 0.96],
      ],
      radius: 0.042,
      phase: 0.29 + phBias,
      speed: 0.27,
      segments: 26,
    });

    // Left collar cross-braid + outer Makara bracket vein
    veinSpecs.push({
      pts: [
        [-2.92, 2.45, pz],
        [-2.35, 3.35, bandZ],
        [-1.82, 4.15, pz],
      ],
      radius: 0.032,
      phase: 0.54 + phBias,
      speed: 0.30,
      segments: 14,
    });
    veinSpecs.push({
      pts: [
        [-3.26, 4.45, pz * 0.9],
        [-3.68, 5.20, pz * 0.86],
        [-4.06, 6.18, pz * 0.82],
      ],
      radius: 0.034,
      phase: 0.72 + phBias,
      speed: 0.26,
      segments: 14,
    });

    // Right inner pillar (+1.79) creeping up & curling inward under central arch
    veinSpecs.push({
      pts: [
        [2.05, 0.36, pz * 0.98],
        [1.60, 1.65, pz * 1.02],
        [1.94, 3.05, bandZ],
        [1.56, 4.55, pz],
        [1.36, 5.82, pz * 0.98],
        [0.72, 6.68, beamZ * 0.96],
      ],
      radius: 0.043,
      phase: 0.41 + phBias,
      speed: 0.25,
      segments: 26,
    });

    // Right outer pillar (+3.10) creeping up into right entablature
    veinSpecs.push({
      pts: [
        [3.42, 0.36, pz * 0.95],
        [2.94, 1.50, pz],
        [3.28, 2.85, bandZ],
        [2.90, 4.25, pz * 1.04],
        [3.22, 5.55, pz],
        [3.12, 6.74, beamZ],
      ],
      radius: 0.044,
      phase: 0.66 + phBias,
      speed: 0.23,
      segments: 26,
    });

    // Right collar cross-braid + outer Makara bracket vein
    veinSpecs.push({
      pts: [
        [1.82, 2.20, pz],
        [2.45, 3.18, bandZ],
        [3.04, 4.05, pz],
      ],
      radius: 0.032,
      phase: 0.85 + phBias,
      speed: 0.29,
      segments: 14,
    });
    veinSpecs.push({
      pts: [
        [3.24, 4.50, pz * 0.9],
        [3.70, 5.26, pz * 0.86],
        [4.08, 6.22, pz * 0.82],
      ],
      radius: 0.034,
      phase: 0.17 + phBias,
      speed: 0.28,
      segments: 14,
    });

    // Upper horizontal entablature bridge + central Kudu crown surge
    veinSpecs.push({
      pts: [
        [-3.22, 6.72, beamZ],
        [-1.85, 6.86, beamZ * 1.04],
        [0.0, 6.76, beamZ * 1.06],
        [1.85, 6.88, beamZ * 1.04],
        [3.18, 6.74, beamZ],
      ],
      radius: 0.042,
      phase: 0.12 + phBias,
      speed: 0.22,
      segments: 28,
    });
    veinSpecs.push({
      pts: [
        [-1.15, 7.12, beamZ * 0.92],
        [-0.56, 7.82, zSign * 0.34],
        [0.0, 8.28, zSign * 0.34],
        [0.58, 7.80, zSign * 0.34],
        [1.16, 7.12, beamZ * 0.92],
      ],
      radius: 0.032,
      phase: 0.48 + phBias,
      speed: 0.26,
      segments: 20,
    });
  }

  const veinGeos: THREE.BufferGeometry[] = [];
  for (const spec of veinSpecs) {
    const curve = new THREE.CatmullRomCurve3(
      spec.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))
    );
    const tube = new THREE.TubeGeometry(curve, spec.segments ?? 20, spec.radius, 6, false);
    const count = tube.attributes.position.count;
    const phaseArr = new Float32Array(count).fill(spec.phase);
    const speedArr = new Float32Array(count).fill(spec.speed);
    tube.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));
    tube.setAttribute('aSpeed', new THREE.BufferAttribute(speedArr, 1));
    veinGeos.push(tube);
  }

  const mergedVeins = mergeGeometries(veinGeos, false);
  for (const vg of veinGeos) vg.dispose();

  const veinShaderMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      attribute float aPhase;
      attribute float aSpeed;
      varying vec2 vUv;
      varying float vPhase;
      varying float vSpeed;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        vSpeed = aSpeed;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying float vPhase;
      varying float vSpeed;
      void main() {
        float wave = fract(vPhase + uTime * vSpeed - vUv.x);
        float tail = smoothstep(0.30, 0.0, wave);
        float headDist = min(wave, 1.0 - wave);
        float head = smoothstep(0.036, 0.005, headDist);
        float breath = 0.80 + 0.20 * sin(uTime * 2.2 + vPhase * 6.28318);
        float tipFade = smoothstep(0.0, 0.035, vUv.x) * smoothstep(1.0, 0.96, vUv.x);

        vec3 deepVein = vec3(0.68, 0.12, 0.09) * breath;
        vec3 crimsonTail = vec3(0.97, 0.28, 0.20);
        vec3 hotSpark = vec3(1.0, 0.95, 0.88);

        vec3 col = mix(deepVein, crimsonTail, tail * 0.90);
        col = mix(col, hotSpark, head);
        float alpha = clamp((0.72 * breath + tail * 0.22 + head * 0.28) * tipFade, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  if (mergedVeins) {
    const veinMesh = new THREE.Mesh(mergedVeins, veinShaderMat);
    veinMesh.name = 'thoranam-crimson-veins';
    group.add(veinMesh);
  }

  // 3. Soft pulsing crimson ground energy halo beneath Main Gate plinth
  const glowTex = createPlinthGlowTexture();
  let plinthMat: THREE.MeshBasicMaterial | null = null;
  if (glowTex) {
    plinthMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const plinthHalo = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 3.6), plinthMat);
    plinthHalo.name = 'thoranam-plinth-glow';
    plinthHalo.rotation.x = -Math.PI / 2;
    plinthHalo.position.set(0, 0.025, 0);
    group.add(plinthHalo);
  }

  return {
    group,
    wireframeLines,
    update(elapsedSec: number) {
      veinShaderMat.uniforms.uTime.value = elapsedSec;
      if (plinthMat) {
        plinthMat.opacity = 0.28 + 0.12 * Math.sin(elapsedSec * 2.2);
      }
    },
  };
}

export function buildThoranamMercatorMatrix(
  lng = KALA_THORANAM_COORDS.lng,
  lat = KALA_THORANAM_COORDS.lat,
  bearingDeg = KALA_THORANAM_COORDS.bearingDeg
): THREE.Matrix4 {
  const merc = MercatorCoordinate.fromLngLat([lng, lat], 0);
  const meterScale = merc.meterInMercatorCoordinateUnits();
  const bearingRad = (bearingDeg * Math.PI) / 180;
  // Negative Y scale restores right-handed winding in MapLibre Mercator (det(mFlip * model) > 0)
  return new THREE.Matrix4()
    .makeTranslation(merc.x, merc.y, merc.z)
    .scale(new THREE.Vector3(meterScale, -meterScale, meterScale))
    .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
    .multiply(new THREE.Matrix4().makeRotationY(Math.PI - bearingRad));
}

/**
 * Create a MapLibre GL CustomLayerInterface that renders the lit 3D Kakatiya Kala Thoranam
 * sculpture (or drop-in `.glb` model from `public/models/kakatiya-thoranam.glb`) natively
 * aligned inside MapLibre's WebGL scene, with "Old Stone / New Blood" animated veins shown
 * strictly in 3D view when the monument is visible in viewport.
 */
export function createKalaThoranamCustomLayer(
  baseUrl = import.meta.env.BASE_URL ?? '/',
  initialAuraEnabled = true
): CustomLayerInterface {
  let camera: THREE.Camera | null = null;
  let scene: THREE.Scene | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let rootAnchor: THREE.Group | null = null;
  let auraHandle: ThoranamVeinAuraHandle | null = null;
  let mapRef: MapLibreMap | null = null;
  let auraEnabled = initialAuraEnabled;
  let disposed = false;
  let rafId = 0;
  let startTimeMs = 0;

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const isMonumentInView = (map: MapLibreMap): boolean => {
    if (map.getZoom() < 14.5) return false;
    const bounds = map.getBounds();
    if (!bounds) return true;
    const pad = 0.0022;
    return (
      KALA_THORANAM_COORDS.lng >= bounds.getWest() - pad &&
      KALA_THORANAM_COORDS.lng <= bounds.getEast() + pad &&
      KALA_THORANAM_COORDS.lat >= bounds.getSouth() - pad &&
      KALA_THORANAM_COORDS.lat <= bounds.getNorth() + pad
    );
  };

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
      !auraEnabled ||
      !mapRef ||
      prefersReducedMotion() ||
      (typeof document !== 'undefined' && document.hidden) ||
      !isMonumentInView(mapRef)
    ) {
      return;
    }
    if (typeof requestAnimationFrame !== 'function') return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (!disposed && auraEnabled && mapRef) {
        mapRef.triggerRepaint();
      }
    });
  };

  const handleViewportOrVisibilityChange = () => {
    scheduleNextFrame();
  };

  const modelMatrix = buildThoranamMercatorMatrix();

  return {
    id: 'kakatiya-thoranam-3d',
    type: 'custom',
    renderingMode: '3d',

    onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
      disposed = false;
      mapRef = map;
      startTimeMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      camera = new THREE.Camera();
      scene = new THREE.Scene();

      // Natural twilight key light + cool sky fill + crimson stone bounce from Main Gate plaza
      const ambient = new THREE.AmbientLight(0xdce2ee, 0.55);
      const hemi = new THREE.HemisphereLight(0xeee8df, 0x3b1f1e, 1.15);
      const keyLight = new THREE.DirectionalLight(0xffe8cb, 2.55);
      keyLight.position.set(16, 26, 20);
      const skyRimLight = new THREE.DirectionalLight(0x9fb8db, 1.15);
      skyRimLight.position.set(-20, 18, -18);
      const crimsonBounce = new THREE.DirectionalLight(0xd84638, 0.45);
      crimsonBounce.position.set(0, -10, 14);
      scene.add(ambient, hemi, keyLight, skyRimLight, crimsonBounce);

      rootAnchor = new THREE.Group();
      const proceduralMesh = buildKakatiyaThoranamGroup();
      auraHandle = buildThoranamVeinAuraGroup(proceduralMesh);
      auraHandle.group.visible = auraEnabled;
      rootAnchor.add(proceduralMesh, auraHandle.group);
      scene.add(rootAnchor);

      THORANAM_AURORA_CONTROLLERS.set(map, (enabled: boolean) => {
        auraEnabled = enabled;
        if (auraHandle) {
          auraHandle.group.visible = enabled;
        }
        if (!enabled) {
          stopLoop();
        } else {
          scheduleNextFrame();
        }
        map.triggerRepaint();
      });

      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', handleViewportOrVisibilityChange);
      }
      map.on('moveend', handleViewportOrVisibilityChange);
      map.on('zoomend', handleViewportOrVisibilityChange);

      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      renderer.autoClear = false;

      // Optional drop-in high-poly .glb replacement if user supplies public/models/kakatiya-thoranam.glb
      const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
      const glbUrl = `${normalizedBase}models/kakatiya-thoranam.glb`;
      const loader = new GLTFLoader();
      loader.load(
        glbUrl,
        (gltf) => {
          if (disposed || !rootAnchor) return;
          const loaded = gltf.scene;
          const box = new THREE.Box3().setFromObject(loaded);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxHoriz = Math.max(size.x, size.z, 0.001);
          const scaleFactor = KALA_THORANAM_COORDS.targetSpanMeters / maxHoriz;
          loaded.scale.setScalar(scaleFactor);
          loaded.position.set(
            -center.x * scaleFactor,
            -box.min.y * scaleFactor + 0.15,
            -center.z * scaleFactor
          );
          if (size.z > size.x) {
            loaded.rotation.y = Math.PI / 2;
          }
          rootAnchor.remove(proceduralMesh);
          disposeObject3D(proceduralMesh);
          if (auraHandle?.wireframeLines && auraHandle.group) {
            auraHandle.group.remove(auraHandle.wireframeLines);
            disposeObject3D(auraHandle.wireframeLines);
            auraHandle.wireframeLines = null;
          }
          rootAnchor.add(loaded);
          map.triggerRepaint();
        },
        undefined,
        () => {
          // Expected when optional .glb file is absent: sculpted Three.js mesh stays active cleanly
        }
      );

      scheduleNextFrame();
    },

    render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
      if (!renderer || !scene || !camera) return;
      if (auraEnabled && auraHandle && !prefersReducedMotion()) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        auraHandle.update((now - startTimeMs) * 0.001);
      }
      const mat = args.defaultProjectionData?.mainMatrix ?? args.modelViewProjectionMatrix;
      const proj = new THREE.Matrix4().fromArray(mat as ArrayLike<number>);
      camera.projectionMatrix = proj.multiply(modelMatrix);
      renderer.resetState();
      renderer.render(scene, camera);

      if (auraEnabled) {
        scheduleNextFrame();
      }
    },

    onRemove() {
      disposed = true;
      stopLoop();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleViewportOrVisibilityChange);
      }
      if (mapRef) {
        mapRef.off('moveend', handleViewportOrVisibilityChange);
        mapRef.off('zoomend', handleViewportOrVisibilityChange);
        THORANAM_AURORA_CONTROLLERS.delete(mapRef);
        mapRef = null;
      }
      if (rootAnchor) {
        disposeObject3D(rootAnchor);
        rootAnchor = null;
      }
      auraHandle = null;
      scene = null;
      camera = null;
      renderer = null;
    },
  };
}
