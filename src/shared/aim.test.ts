import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimFromDrag, dragMode, dragRadius, FULL_POWER_DRAG, launchSpeed } from './aim.ts';
test('diagonal pointing updates angle and power together; pull-back uses its opposite vector', () => {
  const start = { x: 200, y: 400 };
  const samples = [{ x: 230, y: 385 }, { x: 250, y: 365 }, { x: 270, y: 330 }].map(end => aimFromDrag(start, end, 'point')!);
  assert.ok(samples[0]!.angle > samples[1]!.angle && samples[1]!.angle > samples[2]!.angle);
  assert.ok(samples[0]!.power < samples[1]!.power && samples[1]!.power < samples[2]!.power);
  assert.deepEqual(aimFromDrag(start, { x: 130, y: 470 }, 'pull'), samples[2]);
});
test('crossing either axis clamps instead of mirroring into another shot direction', () => {
  const start = { x: 0, y: 0 };
  assert.equal(aimFromDrag(start, { x: -80, y: -30 }, 'pull')!.angle, -8);
  assert.equal(aimFromDrag(start, { x: 80, y: 30 }, 'point')!.angle, -8);
  assert.equal(aimFromDrag(start, { x: -80, y: -30 }, 'point')!.angle, -80);
  assert.equal(dragMode(start, { x: -10, y: 10 }), 'pull'); assert.equal(dragMode(start, { x: 10, y: -10 }), 'point');
});
test('same radius changes angle; same ray changes power; narrow left pulls can reach full power', () => {
  const start = { x: 66.4, y: 400 }, radius = dragRadius(start.x, 390, 'pull');
  assert.ok(radius <= 54.4001); assert.equal(aimFromDrag(start, { x: 13, y: 415 }, 'pull', radius)!.power, 1);
  assert.equal(dragRadius(start.x, 390, 'point'), FULL_POWER_DRAG);
  const a = aimFromDrag({ x: 0, y: 0 }, { x: 60, y: -80 })!, b = aimFromDrag({ x: 0, y: 0 }, { x: 80, y: -60 })!, c = aimFromDrag({ x: 0, y: 0 }, { x: 30, y: -40 })!;
  assert.equal(a.power, b.power); assert.notEqual(a.angle, b.angle); assert.equal(a.angle, c.angle); assert.ok(c.power < a.power);
});
test('dead zone, invalid input and launch limits remain explicit', () => {
  assert.equal(aimFromDrag({ x: 0, y: 0 }, { x: 2, y: -3 }), null); assert.equal(aimFromDrag({ x: 0, y: 0 }, { x: NaN, y: -20 }), null);
  assert.equal(aimFromDrag({ x: 0, y: 0 }, { x: 160, y: 0 })!.power, 1); assert.equal(aimFromDrag({ x: 0, y: 0 }, { x: 0, y: -100 })!.angle, -80);
  const soft = aimFromDrag({ x: 0, y: 0 }, { x: 7, y: -1 })!;
  assert.ok(soft.power < 0.05);
  assert.ok(launchSpeed(0) <= 4 && launchSpeed(1) >= 23 && launchSpeed(1) / launchSpeed(0) >= 6);
});
