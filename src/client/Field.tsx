import { useEffect, useRef, useState } from 'react';
import { HEIGHT, LAUNCH, WIDTH } from '../shared/types.ts';
import type { AmmoId, Point } from '../shared/types.ts';
import type { Siege } from '../shared/engine.ts';
import { DT } from '../shared/engine.ts';
import { loadArt, paint, scenePoint } from './render.ts';
import type { Art } from './render.ts';
import { sound } from './audio.ts';
import { aimFromDrag, dragMode, dragRadius } from '../shared/aim.ts';
import type { DragGuide, DragMode } from '../shared/aim.ts';

export type Status = { phase: Siege['phase']; remaining: number; shotFrame: number; ability: boolean; shots: number; combos: string[] };
export function Field({ siege, angle, power, ammo, canAim, inspect, editor = false, paused = false, speed = 1, onAim, onFire, onStatus, onComplete, onPlace, replay }: {
  siege: Siege; angle: number; power: number; ammo: AmmoId; canAim: boolean; inspect: boolean; editor?: boolean; paused?: boolean; speed?: number;
  onAim?: (angle: number, power: number) => void; onFire?: (angle: number, power: number) => void; onStatus?: (status: Status) => void; onComplete?: (siege: Siege) => void; onPlace?: (point: Point) => void; replay?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [art, setArt] = useState<Art | null>(null), [error, setError] = useState(false);
  const [dragging, setDragging] = useState(false);
  const callbacks = useRef({ onStatus, onComplete });
  const options = useRef({ angle, power, ammo, canAim, inspect, editor, paused, speed, replay });
  const drag = useRef<{ pointerId: number; client: Point; down: Point; scene: Point; mode: DragMode | null; moved: boolean } | null>(null);
  const guide = useRef<DragGuide | null>(null);
  useEffect(() => { options.current = { angle, power, ammo, canAim, inspect, editor, paused, speed, replay }; callbacks.current = { onStatus, onComplete }; }, [angle, power, ammo, canAim, inspect, editor, paused, speed, replay, onStatus, onComplete]);
  useEffect(() => { let mounted = true; void loadArt().then(images => { if (mounted) setArt(images); }).catch(() => { if (mounted) setError(true); }); return () => { mounted = false; }; }, []);
  useEffect(() => {
    const node = canvas.current; if (!node || !art) return;
    const ctx = node.getContext('2d'); if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2); node.width = WIDTH * dpr; node.height = HEIGHT * dpr;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0, last = 0, accumulator = 0, previousPhase = siege.phase, completed = false, effectCount = 0, lastStatusFrame = -1;
    const render = (time: number) => {
      const opt = options.current;
      const elapsed = !last || document.hidden || opt.paused ? 0 : Math.min(100, time - last); last = time;
      accumulator += elapsed * opt.speed * (siege.wonFrame !== null && siege.frame - siege.wonFrame < 42 && !reduced ? 0.3 : 1);
      while (accumulator >= DT && siege.phase === 'flight') { siege.step(); accumulator -= DT; }
      if (siege.phase !== 'flight') accumulator = 0;
      if (siege.effects.length > effectCount && !opt.replay) {
        const fresh = siege.effects.slice(effectCount);
        if (fresh.some(e => e.kind === 'shatter')) sound.playGlassBreak();
        if (fresh.some(e => e.kind === 'blast')) sound.playElement('blast');
        else if (fresh.some(e => e.kind === 'frost')) sound.playElement('frost');
        else if (fresh.some(e => e.kind === 'fire')) sound.playElement('fire');
        else if (fresh.some(e => e.kind === 'vortex')) sound.playPortal();
        else if (fresh.some(e => e.kind === 'fall')) sound.playOrbCollect(2);
        else if (fresh.length) sound.playWallBounce(1);
        effectCount = siege.effects.length;
      }
      if (siege.phase !== previousPhase || (siege.frame !== lastStatusFrame && siege.frame % 12 === 0)) { lastStatusFrame = siege.frame; callbacks.current.onStatus?.({ phase: siege.phase, remaining: siege.remaining, shotFrame: siege.shotFrame, ability: siege.canActivate, shots: siege.shots.length, combos: [...siege.combos] }); }
      previousPhase = siege.phase;
      if (siege.phase === 'complete' && !completed) { completed = true; callbacks.current.onComplete?.(siege); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); paint(ctx, art, siege, { angle: opt.angle, power: opt.power, ammo: opt.ammo, inspect: opt.inspect, aiming: opt.canAim, editor: opt.editor, time, reduced, guide: guide.current });
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render); return () => cancelAnimationFrame(frame);
  }, [art, siege]);
  return <div className="field-shell" aria-busy={!art}>
    {!art && <div className="field-loading" role="status">{error ? 'Artwork could not load. Reload to retry.' : 'Raising the castle…'}</div>}
    <canvas ref={canvas} width={WIDTH} height={HEIGHT} data-dragging={dragging || undefined} aria-label={editor ? 'Castle building grid. Click to place the selected piece.' : 'Siege battlefield. Use the angle, power and launch controls below, or drag the sling.'}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0 || drag.current) return;
        const rect = event.currentTarget.getBoundingClientRect(), tall = !!siege.castle.districts?.length, point = scenePoint(event.clientX, event.clientY, rect, inspect, tall);
        if (editor) { onPlace?.(point); return; }
        if (siege.phase === 'flight') { if (!replay) siege.activate(); return; }
        if (!canAim) return;
        const scale = inspect ? (tall ? 1.3 : 1.5) : 1, ox = inspect ? (tall ? 240 : 355) : 0, oy = inspect ? (tall ? 55 : 95) : 0;
        const ballClient = { x: rect.left + ((LAUNCH.x - ox) * scale / WIDTH) * rect.width, y: rect.top + ((LAUNCH.y - oy) * scale / HEIGHT) * rect.height };
        sound.playWallBounce(0); event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { pointerId: event.pointerId, client: ballClient, down: { x: event.clientX, y: event.clientY }, scene: LAUNCH, mode: null, moved: false };
        const end = { x: event.clientX, y: event.clientY };
        const previewMode = dragMode(ballClient, end);
        const previewAim = aimFromDrag(ballClient, end, previewMode, dragRadius(ballClient.x, window.innerWidth, previewMode));
        guide.current = previewAim ? { start: LAUNCH, end: point } : null;
        if (previewAim) onAim?.(previewAim.angle, previewAim.power);
        setDragging(true);
      }}
      onPointerMove={event => {
        const start = drag.current; if (!start || event.pointerId !== start.pointerId || !canAim) return;
        const end = { x: event.clientX, y: event.clientY };
        if (!start.moved && Math.hypot(end.x - start.down.x, end.y - start.down.y) >= 6) start.moved = true;
        if (!start.mode && start.moved && Math.hypot(end.x - start.client.x, end.y - start.client.y) >= 6) start.mode = dragMode(start.client, end);
        const mode = start.mode ?? dragMode(start.client, end);
        const aim = aimFromDrag(start.client, end, mode, dragRadius(start.client.x, window.innerWidth, mode));
        guide.current = aim ? { start: start.scene, end: scenePoint(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect(), inspect, !!siege.castle.districts?.length) } : null;
        if (aim) onAim?.(aim.angle, aim.power);
      }}
      onPointerUp={event => {
        const start = drag.current; if (!start || event.pointerId !== start.pointerId) return;
        const end = { x: event.clientX, y: event.clientY };
        if (!start.moved && Math.hypot(end.x - start.down.x, end.y - start.down.y) >= 6) start.moved = true;
        if (!start.mode && start.moved && Math.hypot(end.x - start.client.x, end.y - start.client.y) >= 6) start.mode = dragMode(start.client, end);
        const mode = start.mode ?? dragMode(start.client, end);
        const aim = aimFromDrag(start.client, end, mode, dragRadius(start.client.x, window.innerWidth, mode));
        drag.current = null; guide.current = null; setDragging(false);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        if (start.moved && aim && canAim && siege.phase === 'aim') { onAim?.(aim.angle, aim.power); onFire?.(aim.angle, aim.power); }
      }} onPointerCancel={event => { if (drag.current?.pointerId === event.pointerId) { drag.current = null; guide.current = null; setDragging(false); } }}
      onLostPointerCapture={event => { if (drag.current?.pointerId === event.pointerId) { drag.current = null; guide.current = null; setDragging(false); } }} />
  </div>;
}
