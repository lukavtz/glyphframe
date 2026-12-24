/**
 * Layer registry and dispatcher.
 */

import { renderShader } from './shader.js';
import { renderMonster3D } from './monster3d.js';
import { renderText } from './text.js';
import { renderBox } from './box.js';
import { renderParticles } from './particles.js';
import { renderPost } from './post.js';
import { renderTransition } from './transition.js';
import { renderImage } from './image.js';

export const LAYER_RENDERERS = {
  shader: renderShader,
  monster3d: renderMonster3D,
  text: renderText,
  box: renderBox,
  particles: renderParticles,
  post: renderPost,
  transition: renderTransition,
  image: renderImage,
};

export function renderLayer(buf, layer, ctx) {
  const fn = LAYER_RENDERERS[layer.type];
  if (!fn) {
    throw new Error(`Unknown layer type: ${layer.type}`);
  }
  fn(buf, layer, ctx);
}
