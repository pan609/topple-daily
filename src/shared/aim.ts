import type { Point } from './types.ts';

export const DRAG_DEAD_ZONE = 6;
export const FULL_POWER_DRAG = 160;
export const MIN_POWER = 0;
export const MAX_POWER = 1;
export const MIN_LAUNCH_SPEED = 3.5;
export const MAX_LAUNCH_SPEED = 24;
export const DEFAULT_AIM = { angle: -28, power: 0.65 };
export type Aim = { angle: number; power: number };
export type DragGuide = { start: Point; end: Point };
export type DragMode = 'point' | 'pull';

export function launchSpeed(power: number): number {
  const clamped = Math.max(MIN_POWER, Math.min(MAX_POWER, power));
  return MIN_LAUNCH_SPEED + clamped * (MAX_LAUNCH_SPEED - MIN_LAUNCH_SPEED);
}
export function dragMode(start: Point, end: Point): DragMode {
  const dx = end.x - start.x, dy = end.y - start.y;
  return Math.abs(dx) > 2 ? dx < 0 ? 'pull' : 'point' : dy > 0 ? 'pull' : 'point';
}
export function dragRadius(startX: number, viewportWidth: number, mode: DragMode): number {
  const room = mode === 'pull' ? startX - 12 : viewportWidth - startX - 12;
  return Math.max(32, Math.min(FULL_POWER_DRAG, room));
}
/** Latch the gesture direction once; crossing an axis clamps instead of reflecting. */
export function aimFromDrag(start: Point, end: Point, mode = dragMode(start, end), radius = FULL_POWER_DRAG): Aim | null {
  const dx = end.x - start.x, dy = end.y - start.y;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  const distance = Math.hypot(dx, dy);
  if (distance < DRAG_DEAD_ZONE) return null;
  const sign = mode === 'pull' ? -1 : 1;
  const angle = Math.atan2(dy * sign, Math.max(0, dx * sign)) * 180 / Math.PI;
  const strength = Math.max(0, Math.min(1, (distance - DRAG_DEAD_ZONE) / (Math.max(DRAG_DEAD_ZONE + 1, radius) - DRAG_DEAD_ZONE)));
  return { angle: Math.round(Math.max(-80, Math.min(-8, angle)) * 10) / 10, power: Math.round(strength * 1000) / 1000 };
}
