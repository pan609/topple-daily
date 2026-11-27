import Matter from 'matter-js';
import { AMMO, GROUND, LAUNCH, VERSION, TRIGGER_FRAME_LIMIT, parseRun } from './types.ts';
import type { AmmoId, Castle, Kind, Point, Result, Run, Shot } from './types.ts';
import { launchSpeed } from './aim.ts';
const { Engine, Bodies, Body, Composite, Events, Sleeping } = Matter;
export const DT = 1000 / 120;
export const SHOT_LIMIT = 1440;
const SETTLED_FRAMES = 60;
export type Entity = { id: string; kind: Kind | 'projectile'; ammo: AmmoId | null; body: Matter.Body; w: number; h: number; hp: number; maxHp: number; dead: boolean; frozen: number; burning: number; oiled: boolean; originalY: number; activated: boolean };
export type Effect = { frame: number; x: number; y: number; radius: number; kind: 'hit' | 'blast' | 'fire' | 'frost' | 'vortex' | 'fall' | 'shatter'; color: string };
const hpFor = (kind: Kind) => ({ wood: 32, stone: 95, steel: 180, glass: 12, ice: 36, tnt: 18, oil: 18, guard: 32, armored: 95, sapper: 25 })[kind];
const densityFor = (kind: Kind) => ({ wood: 0.002, stone: 0.006, steel: 0.01, glass: 0.0018, ice: 0.004, tnt: 0.002, oil: 0.002, guard: 0.003, armored: 0.005, sapper: 0.003 })[kind];
export const isGuard = (kind: string) => ['guard', 'armored', 'sapper'].includes(kind);
export class Siege {
  readonly castle: Castle;
  readonly engine: Matter.Engine;
  readonly entities: Entity[] = [];
  readonly effects: Effect[] = [];
  readonly combos = new Set<string>();
  readonly shots: Shot[] = [];
  phase: 'aim' | 'flight' | 'complete' = 'aim';
  frame = 0;
  shotFrame = 0;
  wonFrame: number | null = null;
  unstable = false;
  active: Entity | null = null;
  private nextId = 0;
  private settledFrames = 0;
  private vortex: { x: number; y: number; until: number } | null = null;
  constructor(castle: Castle, settle = true) {
    this.castle = castle;
    this.engine = Engine.create({ enableSleeping: true, positionIterations: 8, velocityIterations: 8 });
    this.engine.gravity.y = castle.gravity;
    Composite.add(this.engine.world, Bodies.rectangle(550, GROUND + 35, 2500, 70, { isStatic: true, friction: 0.75, label: 'ground' }));
    for (const p of castle.pieces) {
      const body = Bodies.rectangle(p.x, p.y, p.w, p.h, { angle: p.angle * Math.PI / 180, density: densityFor(p.kind), friction: 0.62, frictionStatic: 0.95, restitution: 0.06, sleepThreshold: 70, label: p.id });
      this.entities.push({ id: p.id, kind: p.kind, ammo: null, body, w: p.w, h: p.h, hp: hpFor(p.kind), maxHp: hpFor(p.kind), dead: false, frozen: p.kind === 'ice' ? 100000 : 0, burning: 0, oiled: false, originalY: p.y, activated: false });
      Composite.add(this.engine.world, body);
    }
    if (settle) for (let i = 0; i < 180; i++) Engine.update(this.engine, DT);
    this.unstable = this.entities.some(e => isGuard(e.kind) && Math.abs(e.body.position.y - e.originalY) > 22);
    Events.on(this.engine, 'collisionStart', event => {
      for (const pair of event.pairs) {
        const a = this.entities.find(e => e.body === pair.bodyA);
        const b = this.entities.find(e => e.body === pair.bodyB);
        const speed = Math.hypot(pair.bodyA.velocity.x - pair.bodyB.velocity.x, pair.bodyA.velocity.y - pair.bodyB.velocity.y);
        const mass = Math.min(pair.bodyA.mass, pair.bodyB.mass);
        for (const [target, other] of [[a, b], [b, a]]) {
          if (!target || target.dead) continue;
          if (target.kind === 'projectile' && target.ammo && target.ammo !== 'iron' && target.ammo !== 'remote' && !target.activated) this.ability(target);
          if (target.kind !== 'projectile' && speed > 1.25) {
            const damage = speed * Math.min(mass, 18) * (isGuard(target.kind) ? 2.1 : 1.6);
            this.damage(target, damage, other?.kind === 'projectile' ? 'shot' : 'collision');
          }
        }
        if (speed > 2.5 && this.frame % 3 === 0) this.effect('hit', pair.bodyA.position, Math.min(28, speed * 2), '#eac49a');
      }
    });
  }
  fire(input: Shot): void {
    if (this.phase !== 'aim' || this.shots.length >= 3) throw new Error('Wait for the next shot.');
    const run = parseRun({ version: VERSION, shots: [...this.shots, input] }, this.castle.budget);
    const shot = run.shots.at(-1)!;
    this.shots.push({ ...shot });
    const angle = shot.angle * Math.PI / 180, speed = launchSpeed(shot.power);
    this.active = this.projectile(shot.ammo, LAUNCH.x, LAUNCH.y, Math.cos(angle) * speed, Math.sin(angle) * speed, 17);
    this.shotFrame = 0;
    this.settledFrames = 0;
    this.phase = 'flight';
  }
  activate(): boolean {
    if (!this.canActivate) return false;
    this.shots.at(-1)!.triggerFrame = this.shotFrame + 1;
    return true;
  }
  private projectile(ammo: AmmoId, x: number, y: number, vx: number, vy: number, radius: number): Entity {
    const body = Bodies.circle(x, y, radius, { density: ammo === 'iron' ? 0.014 : 0.009, friction: 0.5, frictionAir: 0.0008, restitution: 0.18, label: 'projectile' });
    Body.setVelocity(body, { x: vx, y: vy });
    const entity: Entity = { id: `shot-${this.nextId++}`, kind: 'projectile', ammo, body, w: radius * 2, h: radius * 2, hp: 999, maxHp: 999, dead: false, frozen: 0, burning: 0, oiled: false, originalY: y, activated: false };
    this.entities.push(entity); Composite.add(this.engine.world, body); return entity;
  }
  step(): void {
    if (this.phase !== 'flight') return;
    this.frame++; this.shotFrame++;
    const shot = this.shots.at(-1)!;
    if (this.active && !this.active.activated && (shot.triggerFrame === this.shotFrame || (shot.ammo === 'remote' && this.shotFrame === 600))) this.ability(this.active);
    for (const e of this.entities) {
      if (e.dead) continue;
      if (e.kind === 'projectile' && this.castle.wind) Body.applyForce(e.body, e.body.position, { x: this.castle.wind * e.body.mass, y: 0 });
      if (e.burning > this.frame) {
        this.damage(e, e.oiled ? 0.8 : 0.24, 'fire');
        if (this.frame % 30 === 0) this.ignite(e.body.position, 58);
      }
      if (e.body.position.y > 650 || e.body.position.x < -120 || e.body.position.x > 1350) this.destroy(e, 'fall');
      if (this.vortex && this.vortex.until > this.frame) {
        const dx = this.vortex.x - e.body.position.x, dy = this.vortex.y - e.body.position.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 15 && dist < 250) { Sleeping.set(e.body, false); Body.applyForce(e.body, e.body.position, { x: dx / dist * 0.0018 * e.body.mass, y: dy / dist * 0.0018 * e.body.mass - e.body.mass * 0.0007 }); }
      }
    }
    Engine.update(this.engine, DT);
    const moving = !!this.vortex && this.vortex.until > this.frame || this.entities.some(e => !e.dead && (e.burning > this.frame || !e.body.isSleeping && (e.body.speed > 0.15 || Math.abs(e.body.angularVelocity) > 0.015)));
    this.settledFrames = moving ? 0 : this.settledFrames + 1;
    if (this.remaining === 0 && this.wonFrame === null) this.wonFrame = this.frame;
    const settled = this.settledFrames >= SETTLED_FRAMES;
    if ((settled && !this.canActivate) || this.shotFrame >= SHOT_LIMIT) this.phase = this.remaining === 0 || this.shots.length >= 3 || this.result.spent + AMMO.iron.cost > this.castle.budget ? 'complete' : 'aim';
  }
  get remaining() { return this.entities.filter(e => isGuard(e.kind) && !e.dead).length; }
  get flying() { return this.phase === 'flight'; }
  get canActivate() { return this.phase === 'flight' && this.shotFrame < TRIGGER_FRAME_LIMIT && !!this.active && !this.active.dead && !this.active.activated && this.active.ammo !== 'iron'; }
  get totalGuards() { return this.castle.pieces.filter(e => isGuard(e.kind)).length; }
  get run(): Run { return { version: VERSION, shots: this.shots.map(s => ({ ...s })) }; }
  get result(): Result {
    const total = this.entities.filter(e => !isGuard(e.kind) && e.kind !== 'projectile');
    const destruction = total.length ? Math.round(total.filter(e => e.dead).length / total.length * 100) : 0;
    const spent = this.shots.reduce((sum, shot) => sum + AMMO[shot.ammo].cost, 0);
    const cleared = this.remaining === 0;
    const stars = !cleared ? 0 : this.shots.length === 1 || spent <= this.castle.budget * 0.45 || (this.shots.length === 2 && destruction >= 85) ? 3 : this.shots.length === 2 || spent <= this.castle.budget * 0.75 ? 2 : 1;
    return { cleared, stars, score: cleared ? 1000 + (this.castle.budget - spent) * 30 + destruction * 10 + this.combos.size * 250 + (destruction >= 90 ? 400 : 0) : this.totalGuards - this.remaining, spent, shots: this.shots.length, guards: this.totalGuards - this.remaining, totalGuards: this.totalGuards, destruction, combos: [...this.combos] };
  }
  private effect(kind: Effect['kind'], point: Point, radius: number, color: string) { this.effects.push({ kind, x: point.x, y: point.y, radius, color, frame: this.frame }); }
  private damage(e: Entity, amount: number, source: string) {
    if (e.dead || e.kind === 'projectile') return;
    if (e.frozen > this.frame) { amount *= 3; if (amount > 15) this.combos.add('SHATTER'); }
    e.hp -= amount;
    if (e.hp <= 0) this.destroy(e, source);
  }
  private destroy(e: Entity, source: string) {
    if (e.dead) return;
    e.dead = true; Composite.remove(this.engine.world, e.body);
    this.settledFrames = 0;
    // Removing a support does not create a collision that wakes Matter's sleepers.
    // This small world has at most 40 authored pieces; wake the full dynamic stack.
    for (const body of Composite.allBodies(this.engine.world)) if (!body.isStatic) Sleeping.set(body, false);
    this.effect(isGuard(e.kind) ? 'fall' : e.frozen > this.frame || e.kind === 'glass' ? 'shatter' : 'hit', e.body.position, isGuard(e.kind) ? 45 : 25, e.frozen > this.frame ? '#b5f0ff' : '#dfac65');
    if (e.kind === 'tnt' || e.kind === 'sapper') { if (source === 'blast' || source === 'fire') this.combos.add('CHAIN BLAST'); this.explode(e.body.position, this.castle.mutator === 'Volatile powder' ? 205 : 155); }
    if (e.kind === 'oil') {
      for (const other of this.entities) if (!other.dead && Math.hypot(other.body.position.x - e.body.position.x, other.body.position.y - e.body.position.y) < 190) other.oiled = true;
      if (source === 'fire' || source === 'blast') { this.combos.add('INFERNO'); this.ignite(e.body.position, 190); }
    }
  }
  private explode(point: Point, radius: number) {
    this.effect('blast', point, radius, '#ffbd52');
    for (const e of [...this.entities]) {
      if (e.dead || e.kind === 'projectile') continue;
      const dx = e.body.position.x - point.x, dy = e.body.position.y - point.y;
      const distance = Math.hypot(dx, dy);
      if (distance > radius) continue;
      const strength = Math.max(0, 1 - distance / radius);
      Sleeping.set(e.body, false);
      Body.setVelocity(e.body, { x: e.body.velocity.x + dx / Math.max(10, distance) * 18 * strength, y: e.body.velocity.y + dy / Math.max(10, distance) * 14 * strength - 5 * strength });
      this.damage(e, 170 * strength + 15, 'blast');
    }
  }
  private ignite(point: Point, radius: number) {
    this.effect('fire', point, radius, '#ff963b');
    for (const e of [...this.entities]) {
      if (e.dead || Math.hypot(e.body.position.x - point.x, e.body.position.y - point.y) > radius) continue;
      if (e.kind === 'tnt' || e.kind === 'oil') this.destroy(e, 'fire');
      else if (e.kind === 'wood' || e.oiled || isGuard(e.kind)) e.burning = this.frame + (e.oiled ? 600 : 360);
    }
  }
  private ability(projectile: Entity) {
    if (projectile.dead || projectile.activated) return;
    projectile.activated = true;
    const point = { ...projectile.body.position }, velocity = { ...projectile.body.velocity };
    if (projectile.ammo === 'splitter') {
      this.destroy(projectile, 'split');
      for (const delta of [-0.3, 0, 0.3]) { const a = Math.atan2(velocity.y, velocity.x) + delta; const speed = Math.hypot(velocity.x, velocity.y) + 2; const fragment = this.projectile('iron', point.x + Math.cos(a) * 22, point.y + Math.sin(a) * 22 + delta * 65, Math.cos(a) * speed, Math.sin(a) * speed, 10); fragment.activated = true; }
    } else if (projectile.ammo === 'remote') { this.destroy(projectile, 'blast'); this.explode(point, 190); }
    else if (projectile.ammo === 'fire') { this.destroy(projectile, 'fire'); this.ignite(point, 175); }
    else if (projectile.ammo === 'frost') {
      this.destroy(projectile, 'frost'); const radius = this.castle.mutator === 'Frostbite air' ? 220 : 165;
      this.effect('frost', point, radius, '#91e9ff');
      for (const e of this.entities) if (!e.dead && Math.hypot(e.body.position.x - point.x, e.body.position.y - point.y) < radius) { e.frozen = this.frame + 1800; e.body.friction = 0.06; }
    } else if (projectile.ammo === 'vortex') { this.destroy(projectile, 'vortex'); this.vortex = { ...point, until: this.frame + 240 }; this.effect('vortex', point, 240, '#b28aff'); this.combos.add('VORTEX'); }
  }
  dispose() { Events.off(this.engine, 'collisionStart'); Composite.clear(this.engine.world, false); Engine.clear(this.engine); }
}
export function evaluate(castle: Castle, input: unknown): { result: Result; run: Run } {
  const run = parseRun(input, castle.budget);
  const siege = new Siege(castle);
  try {
    if (siege.unstable) throw new Error('Castle falls before the first shot.');
    for (const shot of run.shots) {
      if (siege.phase !== 'aim') throw new Error('The run contains shots after the clear.');
      siege.fire(shot);
      for (let frame = 0; frame <= SHOT_LIMIT && siege.flying; frame++) siege.step();
    }
    if (siege.phase === 'aim') throw new Error('Run is incomplete. Fire the remaining shots.');
    return { result: siege.result, run: siege.run };
  } finally { siege.dispose(); }
}
