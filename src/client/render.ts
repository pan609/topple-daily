import { AMMO, GROUND, HEIGHT, LAUNCH, WIDTH } from '../shared/types.ts';
import type { AmmoId, Point } from '../shared/types.ts';
import { isGuard, Siege } from '../shared/engine.ts';
import { launchSpeed } from '../shared/aim.ts';
import type { DragGuide } from '../shared/aim.ts';
export type Art = Record<string, HTMLImageElement>;
const sprites = ['catapult-base', 'catapult-arm', 'ammo-iron', 'ammo-splitter', 'ammo-frost', 'ammo-fire', 'ammo-vortex', 'ammo-remote', 'guard-smug', 'guard-panic', 'guard-armored', 'guard-sapper', 'beam-wood', 'beam-wood-damaged', 'block-stone', 'block-frozen', 'block-glass', 'beam-steel', 'barrel-tnt', 'barrel-oil'];
export async function loadArt(): Promise<Art> {
  return Object.fromEntries(await Promise.all([...sprites.map(name => [name, `/assets/${name}.png`]), ...['golden-sunset', 'sunny-valley'].map(name => [`bg-${name}`, `/assets/bg-${name}.webp`])].map(async ([name, path]) => {
    if (!name || !path) throw new Error('Missing artwork.');
    const image = new Image(); image.src = path; await image.decode(); return [name, image];
  })));
}
export function scenePoint(clientX: number, clientY: number, rect: DOMRect, inspect: boolean, tall = false): Point {
  const scale = inspect ? tall ? 1.3 : 1.5 : 1;
  return { x: (clientX - rect.left) / rect.width * WIDTH / scale + (inspect ? tall ? 240 : 355 : 0), y: (clientY - rect.top) / rect.height * HEIGHT / scale + (inspect ? tall ? 55 : 95 : 0) };
}
export function paint(ctx: CanvasRenderingContext2D, art: Art, siege: Siege, options: { angle: number; power: number; ammo: AmmoId; inspect: boolean; aiming: boolean; editor: boolean; time: number; reduced: boolean; guide: DragGuide | null }) {
  const { angle, power, ammo, inspect, aiming, editor, time, reduced, guide } = options;
  ctx.clearRect(0, 0, WIDTH, HEIGHT); ctx.save();
  const background = art[`bg-${siege.castle.background}`]; if (background) ctx.drawImage(background, 0, 0, WIDTH, HEIGHT);
  if (inspect) { const tall = !!siege.castle.districts?.length; ctx.scale(tall ? 1.3 : 1.5, tall ? 1.3 : 1.5); ctx.translate(tall ? -240 : -355, tall ? -55 : -95); }
  const image = (name: string, x: number, y: number, w: number, h: number, rotation = 0) => { const bitmap = art[name]; if (!bitmap) return; ctx.save(); ctx.translate(x, y); ctx.rotate(rotation); ctx.drawImage(bitmap, -w / 2, -h / 2, w, h); ctx.restore(); };
  // One physical ground line; the artwork below it remains decorative.
  ctx.fillStyle = '#587831'; ctx.fillRect(0, GROUND, WIDTH, 9);
  ctx.fillStyle = '#554835'; ctx.fillRect(0, GROUND + 9, WIDTH, HEIGHT - GROUND);
  const ground = ctx.createLinearGradient(0, GROUND + 9, 0, HEIGHT); ground.addColorStop(0, '#786044'); ground.addColorStop(1, '#40372c'); ctx.fillStyle = ground; ctx.fillRect(0, GROUND + 10, WIDTH, HEIGHT - GROUND);
  ctx.strokeStyle = '#a0b455'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, GROUND + 1); ctx.lineTo(WIDTH, GROUND + 1); ctx.stroke();
  for (let x = 0; x < WIDTH; x += 34) { ctx.fillStyle = x % 68 ? '#6d573e' : '#987548'; ctx.beginPath(); ctx.ellipse(x + 12, GROUND + 30 + (x % 77), 4, 2, 0, 0, Math.PI * 2); ctx.fill(); }
  if (siege.castle.districts?.length) {
    ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'center';
    for (const [index, district] of (siege.castle.districts ?? []).entries()) {
      const x = district.x - 74, y = GROUND + 34, w = 148, h = 28;
      // Timber signpost stakes & plank
      ctx.fillStyle = '#332215'; ctx.fillRect(district.x - 44, GROUND + 18, 6, 18); ctx.fillRect(district.x + 38, GROUND + 18, 6, 18);
      ctx.fillStyle = '#3b2819ee'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 4); ctx.fill();
      ctx.strokeStyle = '#9e7644'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#d3a867';
      ctx.beginPath(); ctx.arc(x + 8, y + h / 2, 2, 0, Math.PI * 2); ctx.arc(x + w - 8, y + h / 2, 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f6e3ba'; ctx.fillText(`${index + 1}. ${district.title}`, district.x, y + 18);
    }
    ctx.textAlign = 'start';
  }
  if (editor) {
    ctx.strokeStyle = '#fff6d44a'; ctx.lineWidth = 1;
    for (let x = 480; x <= 1020; x += 20) { ctx.beginPath(); ctx.moveTo(x, 100); ctx.lineTo(x, GROUND); ctx.stroke(); }
    for (let y = 100; y <= GROUND; y += 20) { ctx.beginPath(); ctx.moveTo(480, y); ctx.lineTo(1020, y); ctx.stroke(); }
  }
  image('catapult-base', 235, 474, 147, 103);
  image('catapult-arm', 191, 433, 105, 44, siege.phase === 'flight' && siege.shotFrame < 35 && !reduced ? -Math.sin(siege.shotFrame / 35 * Math.PI) * 0.8 : 0);
  for (const entity of siege.entities) {
    if (entity.dead) continue;
    const { x, y } = entity.body.position;
    let sprite: string = entity.kind;
    if (entity.kind === 'projectile') sprite = `ammo-${entity.ammo}`;
    else if (entity.kind === 'wood') sprite = entity.hp < entity.maxHp * 0.6 ? 'beam-wood-damaged' : 'beam-wood';
    else if (entity.kind === 'stone') sprite = 'block-stone';
    else if (entity.kind === 'glass') sprite = 'block-glass';
    else if (entity.kind === 'steel') sprite = 'beam-steel';
    else if (entity.kind === 'ice') sprite = 'block-frozen';
    else if (entity.kind === 'tnt' || entity.kind === 'oil') sprite = `barrel-${entity.kind}`;
    else if (entity.kind === 'armored') sprite = 'guard-armored';
    else if (entity.kind === 'sapper') sprite = 'guard-sapper';
    else if (entity.kind === 'guard') sprite = siege.phase === 'flight' && (entity.body.speed > 0.3 || entity.hp < entity.maxHp) ? 'guard-panic' : 'guard-smug';
    let w = entity.w + 4, h = entity.h + 4, rotation = entity.body.angle;
    if (entity.kind === 'wood' || entity.kind === 'steel') { if (h > w) { [w, h] = [h, w]; rotation += Math.PI / 2; } }
    if (isGuard(entity.kind)) { ctx.fillStyle = '#222a1820'; ctx.beginPath(); ctx.ellipse(x, Math.min(GROUND, y + entity.h / 2), 18, 4, 0, 0, Math.PI * 2); ctx.fill(); }
    image(sprite, x, y, w, h, rotation);
    if (entity.frozen > siege.frame && entity.kind !== 'ice') { ctx.fillStyle = '#a7ecff66'; ctx.save(); ctx.translate(x, y); ctx.rotate(entity.body.angle); ctx.fillRect(-entity.w / 2, -entity.h / 2, entity.w, entity.h); ctx.restore(); }
    if (entity.burning > siege.frame) { image('ammo-fire', x + Math.sin(time / 95 + x) * 5, y - entity.h / 2, 24, 32); }
    if (entity.oiled && entity.kind !== 'projectile') { ctx.fillStyle = '#241b38bb'; ctx.beginPath(); ctx.ellipse(x, y + entity.h / 2 - 2, entity.w / 2, 5, 0, 0, Math.PI); ctx.fill(); }
  }
  if (aiming) {
    if (guide) {
      ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff7d8aa'; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(guide.start.x, guide.start.y); ctx.lineTo(guide.end.x, guide.start.y); ctx.lineTo(guide.end.x, guide.end.y); ctx.stroke();
      ctx.setLineDash([]); ctx.strokeStyle = '#fff1a6'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(guide.start.x, guide.start.y); ctx.lineTo(guide.end.x, guide.end.y); ctx.stroke();
      ctx.fillStyle = '#fff1a6'; ctx.beginPath(); ctx.arc(guide.end.x, guide.end.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    image(`ammo-${ammo}`, LAUNCH.x, LAUNCH.y - 1, 32, 32);
    const speed = launchSpeed(power) * 60, radians = angle * Math.PI / 180;
    for (let i = 1; i <= 22; i++) {
      const t = i * 0.035, x = LAUNCH.x + Math.cos(radians) * speed * t, y = LAUNCH.y + Math.sin(radians) * speed * t + 0.5 * 1000 * siege.castle.gravity * t * t;
      if (y > GROUND) break;
      const radius = 4.3 - i * 0.08; ctx.globalAlpha = 1 - i / 30;
      ctx.fillStyle = '#263a25'; ctx.beginPath(); ctx.arc(x, y, radius + 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff8d5'; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (!reduced) { ctx.strokeStyle = '#fff3bfaa'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(LAUNCH.x, LAUNCH.y, 32 + Math.sin(time / 360) * 3, 0, Math.PI * 2); ctx.stroke(); }
  }
  for (const effect of siege.effects) {
    const age = siege.frame - effect.frame, life = effect.kind === 'vortex' ? 240 : effect.kind === 'fire' ? 65 : 90;
    if (age < 0 || age > life) continue;
    const t = age / life; ctx.save(); ctx.globalAlpha = (1 - t) * (reduced ? 0.25 : 0.75);
    if (effect.kind === 'vortex') image('ammo-vortex', effect.x, effect.y, 150 + Math.sin(age / 10) * 18, 150, age / 12);
    else { ctx.strokeStyle = effect.color; ctx.lineWidth = 5 * (1 - t); ctx.beginPath(); ctx.arc(effect.x, effect.y, effect.radius * Math.min(1, t * 2), 0, Math.PI * 2); ctx.stroke();
      if (!reduced) for (let i = 0; i < 12; i++) { const a = i * 2.4 + effect.frame; const distance = effect.radius * t * (0.5 + i / 22); ctx.fillStyle = effect.color; ctx.save(); ctx.translate(effect.x + Math.cos(a) * distance, effect.y + Math.sin(a) * distance + t * t * 55); ctx.rotate(a + t * 4); ctx.fillRect(-3, -3, 6 * (1 - t), 6 * (1 - t)); ctx.restore(); }
    } ctx.restore();
  }
  if (siege.wonFrame !== null) { ctx.fillStyle = '#fff3a51a'; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
  ctx.restore();
  // Keep the painted sky clean during battle; show a compact badge only in workshop or flight.
  if (editor) {
    ctx.fillStyle = '#2e2116dd'; ctx.beginPath(); ctx.roundRect(16, 14, 290, 48, 6); ctx.fill();
    ctx.strokeStyle = '#9e7644'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.font = 'bold 14px Georgia, serif'; ctx.fillStyle = '#f6e3ba'; ctx.fillText('ARCHITECT’S WORKBENCH', 28, 34);
    ctx.font = '12px system-ui'; ctx.fillStyle = '#d8c5a1'; ctx.fillText('Click the grid to place or erase pieces', 28, 52);
  }
  if (siege.phase === 'flight') {
    ctx.fillStyle = '#2e2116e6'; ctx.beginPath(); ctx.roundRect(22, HEIGHT - 54, 290, 34, 6); ctx.fill();
    ctx.strokeStyle = '#a47d48'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.font = '600 13px system-ui'; ctx.fillStyle = siege.canActivate ? '#ffe49e' : '#e6d5b2';
    ctx.fillText(siege.canActivate ? `Tap anywhere to ${AMMO[ammo].action.toLowerCase()}` : 'Watch the collapse…', 36, HEIGHT - 32);
  }
}
