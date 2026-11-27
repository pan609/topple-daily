import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { aimFromDrag, dragRadius } from '../src/shared/aim.ts';
import { VERSION } from '../src/shared/types.ts';
import { pickLoadoutAndStart } from './helpers.ts';
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
async function controls(page: Page) { return { angle: -Number(await page.getByRole('slider', { name: 'Launch angle' }).inputValue()), power: Number(await page.getByRole('slider', { name: 'Launch power' }).inputValue()) / 100 }; }
test('native two-dimensional gestures, 0-100% power range, axis clamping and live ability prompts', async ({ page, context }, info) => {
  const folder = `docs/evidence/r2-iteration/${stamp}-${info.project.name}`; mkdirSync(folder, { recursive: true });
  await page.addInitScript(() => {
    const frequencies: number[] = []; Object.defineProperty(window, '__soundFrequencies', { value: frequencies });
    const original = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const oscillator = Reflect.apply(original, this, []), set = oscillator.frequency.setValueAtTime.bind(oscillator.frequency);
      oscillator.frequency.setValueAtTime = (value, at) => { frequencies.push(value); return set(value, at); }; return oscillator;
    };
  });
  await page.goto('/'); await expect(page.locator('.field-shell')).toHaveAttribute('aria-busy', 'false');
  await pickLoadoutAndStart(page, ['iron', 'frost', 'remote']);
  const canvas = page.locator('canvas'); await canvas.scrollIntoViewIfNeeded(); const box = await canvas.boundingBox(); if (!box) throw new Error('No canvas');
  const start = { x: box.x + box.width * 155 / 1100, y: box.y + box.height * 428 / 620 };
  const width = await page.evaluate(() => innerWidth), touch = info.project.name === 'mobile', session = await context.newCDPSession(page);
  async function down() { if (touch) await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...start, id: 1 }] }); else { await page.mouse.move(start.x, start.y); await page.mouse.down(); } }
  async function move(dx: number, dy: number) { const end = { x: start.x + dx, y: start.y + dy }; if (touch) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...end, id: 1 }] }); else await page.mouse.move(end.x, end.y); }
  async function release() { if (touch) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up(); }
  async function cancel() { if (touch) await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); else { await canvas.dispatchEvent('pointercancel', { pointerId: 1, isPrimary: true }); await page.mouse.up(); } }
  const samples = []; await down();
  for (const [dx, dy] of [[12, -6], [50, -35], [70, -70]]) {
    await move(dx!, dy!); const expected = aimFromDrag(start, { x: start.x + dx!, y: start.y + dy! }, 'point', dragRadius(start.x, width, 'point'))!;
    await expect.poll(async () => (await controls(page)).angle).toBe(expected.angle); await expect.poll(async () => Math.abs((await controls(page)).power - expected.power)).toBeLessThanOrEqual(0.01); samples.push({ dx, dy, ...await controls(page) });
  }
  expect(samples[0]!.power).toBeLessThan(0.15);
  await expect(page.locator('.aim-note')).toBeHidden(); await page.screenshot({ path: `${folder}/high-contrast-diagonal.png`, fullPage: true });
  await move(70, 20); await expect.poll(async () => (await controls(page)).angle).toBe(-8); await cancel(); await expect(page.locator('.aim-note')).toBeVisible();
  await down(); await move(-20, 10); await move(-30, -15); await expect.poll(async () => (await controls(page)).angle).toBe(-8);
  const radius = dragRadius(start.x, width, 'pull'); await move(-radius, radius * 0.25); await expect.poll(async () => (await controls(page)).power).toBe(1);
  await page.screenshot({ path: `${folder}/full-power-left-pull.png`, fullPage: true }); await cancel();
  // A tap cannot accidentally launch a shot.
  await down(); await release(); await expect(page.getByRole('button', { name: /^Launch Iron shot/ })).toBeEnabled();
  const request = page.waitForRequest(req => req.url().endsWith('/api/run') && req.method() === 'POST');
  await down(); await move(1, -7); await release(); await expect(page.getByRole('button', { name: /^Launch Frost bomb/ })).toBeEnabled({ timeout: 15000 });
  await page.getByRole('button', { name: /^Launch Frost bomb/ }).click();
  await expect(page.getByText('TAP ANYWHERE TO FREEZE!', { exact: true })).toBeVisible(); await page.screenshot({ path: `${folder}/freeze-prompt.png`, fullPage: true });
  await page.getByRole('button', { name: /^Tap to freeze/ }).click(); await expect(page.getByRole('button', { name: /^Launch Remote bomb/ })).toBeEnabled({ timeout: 15000 });
  await page.getByRole('button', { name: /^Launch Remote bomb/ }).click(); await expect(page.getByText('TAP ANYWHERE TO BLAST!', { exact: true })).toBeVisible();
  await canvas.scrollIntoViewIfNeeded(); const latest = await canvas.boundingBox(); if (!latest) throw new Error('No battlefield');
  const target = { x: latest.x + latest.width * 0.5, y: latest.y + latest.height * 0.6 }; if (touch) await page.touchscreen.tap(target.x, target.y); else await page.mouse.click(target.x, target.y);
  const body = (await request).postDataJSON(); await expect(page.getByText('Practice score checked · saved for this local session')).toBeVisible();
  expect(body.run.version).toBe(VERSION); expect(body.run.shots.map((s: { ammo: string }) => s.ammo)).toEqual(['iron', 'frost', 'remote']);
  expect(body.run.shots[0]).toMatchObject(aimFromDrag(start, { x: start.x + 1, y: start.y - 7 }, 'point', dragRadius(start.x, width, 'point'))!);
  expect(body.run.shots[1].triggerFrame).toBeGreaterThan(0); expect(body.run.shots[2].triggerFrame).toBeGreaterThan(0);
  const frequencies = await page.evaluate(() => Object.getOwnPropertyDescriptor(window, '__soundFrequencies')?.value); expect(frequencies).toContain(1450); expect(frequencies).toContain(95);
  writeFileSync(`${folder}/native-input.json`, JSON.stringify({ kind: touch ? 'native touch' : 'native mouse', samples, pullRadius: radius, finalRun: body.run, frequencies }, null, 2)); await session.detach();
});
