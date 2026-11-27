import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { AMMO, AMMO_IDS, VERSION } from '../src/shared/types.ts';
import { pickLoadoutAndStart, shoot, solution, solutions } from './helpers.ts';
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
test('PvZ armory selection, full-width battlefield, verified daily clear, sharing, board and replay', async ({ page }, info) => {
  const folder = `docs/evidence/r2-iteration/${stamp}-${info.project.name}`; mkdirSync(folder, { recursive: true });
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('dialog', { name: 'Weapon selection' })).toBeVisible();
  await expect(page.locator('.field-shell')).toHaveAttribute('aria-busy', 'false');
  for (const id of AMMO_IDS) {
    await expect(page.getByRole('button', { name: new RegExp('^' + AMMO[id].name + ',') })).toBeEnabled();
    await expect(page.getByText(AMMO[id].short, { exact: true })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: /Pick 1–3 weapons/ })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `${folder}/armory-overlay.png` });
  await pickLoadoutAndStart(page, solution.run.shots.map(s => s.ammo));
  await expect(page.getByRole('dialog', { name: 'Weapon selection' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `${folder}/battle-fullscreen.png` });
  const request = page.waitForRequest(req => req.url().endsWith('/api/run') && req.method() === 'POST');
  for (const [i, shot] of solution.run.shots.entries()) {
    await shoot(page, shot);
    if (i < solution.run.shots.length - 1) await expect(page.getByRole('button', { name: /^Launch / })).toBeEnabled({ timeout: 20000 });
  }
  await expect(page.getByText('Practice score checked · saved for this local session')).toBeVisible({ timeout: 20000 });
  const body = (await request).postDataJSON(); expect(body.run.version).toBe(VERSION); expect(body.run.loadout).toBeUndefined(); expect(body.run.shots).toEqual(solution.run.shots);
  await page.screenshot({ path: `${folder}/verified-daily-clear.png`, fullPage: true });
  await page.getByRole('button', { name: 'Copy score card' }).click(); await expect(page.getByRole('textbox', { name: 'Spoiler-free score card' })).toContainText('Topple Daily');
  await page.getByRole('button', { name: 'Hall of fame', exact: true }).last().click(); await page.getByRole('button', { name: "Watch You's replay" }).first().click();
  await page.getByRole('button', { name: '2× speed' }).click();
  await expect(page.getByRole('button', { name: 'Watch again' })).toBeVisible({ timeout: 25000 });
  expect(errors).toEqual([]); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  writeFileSync(`${folder}/direct-play.json`, JSON.stringify({ run: body.run, result: solution.result, errors }, null, 2));
});
test('archive, workshop proof, local publishing, voting and keyboard escape', async ({ page }, info) => {
  const folder = `docs/evidence/r2-iteration/${stamp}-${info.project.name}`; mkdirSync(folder, { recursive: true });
  await page.goto('/'); await expect(page.getByRole('dialog', { name: 'Weapon selection' })).toBeVisible();
  await page.getByRole('button', { name: /Scout castle/ }).click();
  await page.getByRole('button', { name: /Archive/ }).click(); const archive = page.getByRole('dialog', { name: 'Seven days of good trouble' }); await expect(archive.getByText(/of 7 castles toppled/)).toBeVisible(); await expect(archive.getByRole('button', { name: /Play|Playing/ })).toHaveCount(7); await page.screenshot({ path: `${folder}/campaign-map.png` });
  await page.keyboard.press('Escape'); await expect(archive).not.toBeVisible();
  await page.getByRole('button', { name: /Workshop/ }).click(); await page.getByRole('button', { name: 'Build a castle', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Castle name' })).toHaveValue('My mischievous keep'); await page.getByRole('button', { name: 'Test your castle' }).click();
  const dialog = page.getByRole('dialog', { name: 'The architect’s workshop' });
  const blueprintSolution = solutions[0]!;
  await pickLoadoutAndStart(dialog, blueprintSolution.run.shots.map(s => s.ammo));
  for (const [i, shot] of blueprintSolution.run.shots.entries()) {
    await shoot(dialog, shot);
    if (i < blueprintSolution.run.shots.length - 1) await expect(dialog.getByRole('button', { name: /^Launch / })).toBeEnabled({ timeout: 20000 });
  }
  await expect(page.getByRole('button', { name: 'Use verified blueprint' })).toBeVisible({ timeout: 20000 }); await page.getByRole('button', { name: 'Use verified blueprint' }).click(); await page.getByRole('button', { name: 'Save practice castle' }).click();
  const castle = page.locator('.community-card').filter({ hasText: 'My mischievous keep' }).first(); await expect(castle).toBeVisible();
  const vote = castle.getByRole('button', { name: 'Upvote My mischievous keep' }); await vote.click(); await expect(vote).toBeDisabled(); await expect(vote).toHaveText('↑ 1');
  await page.screenshot({ path: `${folder}/community-proof.png`, fullPage: true });
});
