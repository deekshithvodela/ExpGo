import * as THREE from 'three';
import type { Map as MapLibreMap } from 'maplibre-gl';

interface SharedRendererEntry {
  renderer: THREE.WebGLRenderer;
  refCount: number;
}

interface SharedRepaintEntry {
  rafId: number;
  timerId: number;
  lastRepaintMs: number;
  pendingMinIntervalMs: number;
}

const RENDERER_ENTRIES = new WeakMap<MapLibreMap, SharedRendererEntry>();
const REPAINT_ENTRIES = new WeakMap<MapLibreMap, SharedRepaintEntry>();

/**
 * Acquire a single shared THREE.WebGLRenderer bound to MapLibre's WebGL context.
 * Eliminates duplicate WebGL state caches across concurrent 3D custom layers.
 */
export function acquireSharedWebGLRenderer(
  map: MapLibreMap,
  gl: WebGLRenderingContext | WebGL2RenderingContext
): THREE.WebGLRenderer {
  const existing = RENDERER_ENTRIES.get(map);
  if (existing) {
    existing.refCount += 1;
    return existing.renderer;
  }
  const renderer = new THREE.WebGLRenderer({
    canvas: map.getCanvas(),
    context: gl,
    antialias: true,
  });
  renderer.autoClear = false;
  RENDERER_ENTRIES.set(map, { renderer, refCount: 1 });
  return renderer;
}

/** Release a layer's reference to the shared renderer, disposing only when the last layer unmounts. */
export function releaseSharedWebGLRenderer(map: MapLibreMap): void {
  const existing = RENDERER_ENTRIES.get(map);
  if (!existing) return;
  existing.refCount -= 1;
  if (existing.refCount <= 0) {
    cancelSharedMapRepaint(map);
    existing.renderer.dispose();
    RENDERER_ENTRIES.delete(map);
  }
}

/**
 * Coalesce animation repaint requests from all 3D layers into at most one triggerRepaint()
 * per animation frame. Passing `minIntervalMs > 0` lets idle loops breathe smoothly at ~30 FPS
 * while moving/walking/hoverboard layers request `0` for full 60 FPS pacing.
 */
export function requestSharedMapRepaint(map: MapLibreMap, minIntervalMs = 0): void {
  if (typeof requestAnimationFrame !== 'function') return;
  if (typeof document !== 'undefined' && document.hidden) return;

  let entry = REPAINT_ENTRIES.get(map);
  if (!entry) {
    entry = { rafId: 0, timerId: 0, lastRepaintMs: 0, pendingMinIntervalMs: minIntervalMs };
    REPAINT_ENTRIES.set(map, entry);
  } else if (minIntervalMs < entry.pendingMinIntervalMs) {
    entry.pendingMinIntervalMs = minIntervalMs;
    // Upgrade a throttled idle timer to immediate rAF when locomotion starts
    if (entry.timerId && minIntervalMs <= 0) {
      window.clearTimeout(entry.timerId);
      entry.timerId = 0;
    }
  }

  if (entry.rafId || entry.timerId) return;

  const fire = () => {
    const cur = REPAINT_ENTRIES.get(map);
    if (!cur) return;
    cur.rafId = 0;
    cur.timerId = 0;
    cur.lastRepaintMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    cur.pendingMinIntervalMs = Number.POSITIVE_INFINITY;
    map.triggerRepaint();
  };

  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const elapsed = now - entry.lastRepaintMs;
  if (entry.pendingMinIntervalMs > 0 && elapsed < entry.pendingMinIntervalMs) {
    const waitMs = Math.max(4, Math.ceil(entry.pendingMinIntervalMs - elapsed));
    entry.timerId = window.setTimeout(() => {
      const cur = REPAINT_ENTRIES.get(map);
      if (!cur) return;
      cur.timerId = 0;
      cur.rafId = requestAnimationFrame(fire);
    }, waitMs);
    return;
  }

  entry.rafId = requestAnimationFrame(fire);
}

/** Cancel any queued repaint timers/rAF callbacks when a layer unmounts. */
export function cancelSharedMapRepaint(map: MapLibreMap): void {
  const entry = REPAINT_ENTRIES.get(map);
  if (!entry) return;
  if (entry.timerId) window.clearTimeout(entry.timerId);
  if (entry.rafId && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(entry.rafId);
  }
  REPAINT_ENTRIES.delete(map);
}
