/**
 * Easing curves and deterministic keyframe evaluator.
 */

export const EASINGS = {
  linear: (t) => t,
  easeIn: (t) => t * t * t,
  easeOut: (t) => 1 - Math.pow(1 - t, 3),
  easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
  easeInOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  easeOutExpo: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  easeOutBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  step: (t) => (t >= 1 ? 1 : 0),
};

export function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function applyEasing(name, t) {
  const fn = EASINGS[name] || EASINGS.linear;
  return fn(clamp(t, 0, 1));
}

/**
 * Resolves animated layer properties at timeline `time` (seconds) from `keyframes`.
 * Keyframe format: { prop: [{ t: 0, value: 0, ease: 'easeOut' }, ...] }
 */
export function resolveKeyframes(layer, time) {
  if (!layer.keyframes || typeof layer.keyframes !== 'object') {
    return layer;
  }
  const out = { ...layer };
  for (const [prop, track] of Object.entries(layer.keyframes)) {
    if (!Array.isArray(track) || track.length === 0) continue;
    const sorted = [...track].sort((a, b) => a.t - b.t);
    if (time <= sorted[0].t) {
      out[prop] = sorted[0].value;
      continue;
    }
    const last = sorted[sorted.length - 1];
    if (time >= last.t) {
      out[prop] = last.value;
      continue;
    }
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (time >= a.t && time <= b.t) {
        const span = b.t - a.t || 1;
        const p = applyEasing(b.ease || a.ease || 'easeInOut', (time - a.t) / span);
        if (typeof a.value === 'number' && typeof b.value === 'number') {
          out[prop] = lerp(a.value, b.value, p);
        } else {
          out[prop] = p < 1 ? a.value : b.value;
        }
        break;
      }
    }
  }
  return out;
}
