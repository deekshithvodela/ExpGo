import * as THREE from 'three';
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
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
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
    creviceStone: makeStoneMat(0x4a4e54, 0.90, 0.04),
    monolithStone: makeStoneMat(0x5e6268, 0.84, 0.05),
    carvedTrim: makeStoneMat(0x747670, 0.78, 0.07),
    crownBevel: makeStoneMat(0x8e8b7e, 0.72, 0.08),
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

/**
 * Create a MapLibre GL CustomLayerInterface that renders the lit 3D Kakatiya Kala Thoranam
 * sculpture (or drop-in `.glb` model from `public/models/kakatiya-thoranam.glb`) natively
 * aligned inside MapLibre's WebGL scene.
 */
export function createKalaThoranamCustomLayer(
  baseUrl = import.meta.env.BASE_URL ?? '/'
): CustomLayerInterface {
  const merc = MercatorCoordinate.fromLngLat(
    [KALA_THORANAM_COORDS.lng, KALA_THORANAM_COORDS.lat],
    0
  );
  const meterScale = merc.meterInMercatorCoordinateUnits();
  const bearingRad = (KALA_THORANAM_COORDS.bearingDeg * Math.PI) / 180;

  let camera: THREE.Camera | null = null;
  let scene: THREE.Scene | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let rootAnchor: THREE.Group | null = null;
  let disposed = false;

  const modelMatrix = new THREE.Matrix4()
    .makeTranslation(merc.x, merc.y, merc.z)
    .scale(new THREE.Vector3(meterScale, meterScale, meterScale))
    .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
    .multiply(new THREE.Matrix4().makeRotationY(bearingRad));

  return {
    id: 'kakatiya-thoranam-3d',
    type: 'custom',
    renderingMode: '3d',

    onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
      disposed = false;
      camera = new THREE.Camera();
      scene = new THREE.Scene();

      // Natural golden-hour directional sunlight + cool sky bounce preserving crisp stone contrast
      const ambient = new THREE.AmbientLight(0xeef2f6, 0.55);
      const hemi = new THREE.HemisphereLight(0xf6f8fc, 0x26292e, 1.05);
      const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.35);
      keyLight.position.set(18, 28, -22);
      const skyRimLight = new THREE.DirectionalLight(0xbcd0ea, 0.95);
      skyRimLight.position.set(-20, 18, 18);
      scene.add(ambient, hemi, keyLight, skyRimLight);

      rootAnchor = new THREE.Group();
      const proceduralMesh = buildKakatiyaThoranamGroup();
      rootAnchor.add(proceduralMesh);
      scene.add(rootAnchor);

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
          rootAnchor.add(loaded);
          map.triggerRepaint();
        },
        undefined,
        () => {
          // Expected when optional .glb file is absent: sculpted Three.js mesh stays active cleanly
        }
      );
    },

    render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
      if (!renderer || !scene || !camera) return;
      const mat = args.defaultProjectionData?.mainMatrix ?? args.modelViewProjectionMatrix;
      const proj = new THREE.Matrix4().fromArray(mat as ArrayLike<number>);
      camera.projectionMatrix = proj.multiply(modelMatrix);
      renderer.resetState();
      renderer.render(scene, camera);
    },

    onRemove() {
      disposed = true;
      if (rootAnchor) {
        disposeObject3D(rootAnchor);
        rootAnchor = null;
      }
      scene = null;
      camera = null;
      renderer = null;
    },
  };
}
