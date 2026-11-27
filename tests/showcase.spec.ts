import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { pickLoadoutAndStart } from './helpers.ts';
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
test('legacy Citadel URL opens armory then full daily play; default fire leaves a second decision', async ({ page }, info) => {
  const folder = `docs/evidence/r2-iteration/${stamp}-${info.project.name}`; mkdirSync(folder, { recursive: true });
  await page.goto('/?challenge=powderworks'); await expect(page.getByRole('dialog', { name: 'Weapon selection' })).toBeVisible(); await expect(page.getByText(/DAILY SIEGE #/)).toBeVisible();
  await page.getByRole('button', { name: /Scout castle/ }).click();
  await page.getByRole('button', { name: 'Inspect' }).click(); await page.screenshot({ path: `${folder}/daily-citadel-inspection.png` });
  await page.getByRole('button', { name: 'Full view' }).click();
  await page.getByRole('button', { name: /Back to weapon picker/ }).click();
  await pickLoadoutAndStart(page, ['fire', 'frost']);
  await page.getByRole('button', { name: /^Launch Fire pot/ }).click();
  await expect(page.getByText('TAP ANYWHERE TO IGNITE!', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Launch Frost bomb/ })).toBeEnabled({ timeout: 20000 });
  await expect(page.getByRole('region', { name: 'Siege result' })).toHaveCount(0);
  await page.screenshot({ path: `${folder}/second-shot-decision.png`, fullPage: true });
});
test('feed artwork uses the production component with correctly rotated vertical steel', async ({ page }, info) => {
  const folder = `docs/evidence/r2-iteration/${stamp}-${info.project.name}`; mkdirSync(folder, { recursive: true });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/tools/splash-preview.html'); await expect(page.getByRole('button', { name: 'Play today’s siege' })).toBeVisible();
  const vertical = page.locator('image[data-kind="steel"][data-vertical="true"]'); await expect(vertical).toHaveCount(2);
  for (const element of await vertical.all()) { const box = await element.boundingBox(); expect(box && box.height > box.width * 2).toBe(true); }
  await page.screenshot({ path: `${folder}/feed-card.png`, fullPage: true }); expect(errors).toEqual([]);
});
