/**
 * Pure hit testing against evaluated FrameState at the current time.
 * Solves v1 Bug #7: clicks always match what is visually on screen right now.
 * Zero React or DOM dependencies.
 */
import type { FrameState } from './types';

/**
 * Given a point in world coordinates (1920x1080 space), return the topmost
 * visible actor ID at that point, or null if none.
 */
export function hitTest(frameState: FrameState, worldX: number, worldY: number): string | null {
  // Iterate front-to-back (actors are sorted back-to-front by depth)
  for (let i = frameState.actors.length - 1; i >= 0; i--) {
    const a = frameState.actors[i];
    if (!a.visible) continue;
    const b = a.bounds;
    if (
      worldX >= b.x &&
      worldX <= b.x + b.width &&
      worldY >= b.y &&
      worldY <= b.y + b.height
    ) {
      return a.id;
    }
  }
  return null;
}

/**
 * Convert normalized canvas coordinates (0..1, 0..1) into world coordinates,
 * taking the active virtual camera crop (16:9, 9:16, 1:1) into account.
 */
export function canvasToWorld(
  frameState: FrameState,
  normX: number,
  normY: number
): { x: number; y: number } {
  return {
    x: frameState.camera.x + normX * frameState.camera.width,
    y: frameState.camera.y + normY * frameState.camera.height,
  };
}
