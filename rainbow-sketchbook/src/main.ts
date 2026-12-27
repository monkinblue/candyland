import { GameLoop } from './engine/GameLoop';

/**
 * Entry point for Emma's Rainbow Sketchbook.
 * Boots the full GameLoop (engine, Wigglebean, worlds, audio, storybook UI).
 */
function boot(): void {
  const canvas = document.getElementById('game-canvas');
  const uiRoot = document.getElementById('ui-root');
  if (!(canvas instanceof HTMLCanvasElement) || !(uiRoot instanceof HTMLElement)) {
    throw new Error("Emma's Rainbow Sketchbook: missing #game-canvas or #ui-root in index.html");
  }

  const game = new GameLoop(canvas, uiRoot);
  game.start();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
