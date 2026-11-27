import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { AMMO } from '../src/shared/types.ts';
import type { AmmoId, Run, Result, Shot } from '../src/shared/types.ts';
import { dayKey } from '../src/shared/levels.ts';
export const solutions: { day: string; run: Run; result: Result }[] = JSON.parse(readFileSync(new URL('./fixtures/solutions.json', import.meta.url), 'utf8'));
export const solution = solutions.find(s => s.day === dayKey()) ?? solutions[0]!;
export async function range(scope: Page | Locator, label: string, value: number) {
  await scope.getByRole('slider', { name: label }).evaluate((element, number) => {
    if (!(element instanceof HTMLInputElement)) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(element, String(number)); element.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}
export async function pickLoadoutAndStart(scope: Page | Locator, loadout: AmmoId[]) {
  for (const ammo of loadout) {
    await scope.getByRole('button', { name: new RegExp('^' + AMMO[ammo].name + ',') }).click();
  }
  await scope.getByRole('button', { name: /^Start siege/ }).click();
  await expect(scope.getByRole('button', { name: /^Launch / })).toBeEnabled();
}
export async function shoot(scope: Page | Locator, shot: Shot) {
  await range(scope, 'Launch angle', -shot.angle);
  await range(scope, 'Launch power', Math.round(shot.power * 100));
  await scope.getByRole('button', { name: new RegExp('^Launch ' + AMMO[shot.ammo].name) }).click();
}
