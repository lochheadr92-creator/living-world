// Which picture to draw with: the 3D table where the device can draw it, the flat isometric picture otherwise.
// `?flat=1` in the address asks for the flat picture (for comparison, and for browser checks that read its pixels).
import type { Game } from '../app/game';
import { Renderer } from '../render/renderer';
import { TableRenderer } from './table_renderer';

export function createRenderer(canvas: HTMLCanvasElement, game: Game): Renderer {
  if (new URLSearchParams(location.search).get('flat') !== '1' && canDraw3d()) {
    try {
      return new TableRenderer(canvas, game);
    } catch (err) {
      console.warn('The 3D view could not start; using the flat picture.', err);
    }
  }
  return new Renderer(canvas, game);
}

function canDraw3d(): boolean {
  const probe = document.createElement('canvas').getContext('webgl2');
  probe?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!probe;
}
