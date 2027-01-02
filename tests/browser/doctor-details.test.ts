/** Doctors have no clinic dashboard: the clinic's details are beside their own. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, openPage } from './app.ts';

describe('Doctor and clinic details', { concurrency: 2 }, () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  async function openAsDoctor(path: string, width = 1280): Promise<Page> {
    const page = await openPage(browser, '/en/login', {}, width);
    await page.evaluate(() => sessionStorage.setItem('pranora-demo-session', 'doctor'));
    await page.goto(`/en/${path}`);
    return page;
  }

  test('one page holds the doctor and the clinic', async () => {
    const page = await openAsDoctor('dashboard/doctor');
    const menu = page.locator('nav:has(a[href="/en/dashboard/doctor"])');
    await menu.getByRole('link', { name: 'Doctor and clinic details' }).click();
    await page.getByLabel('Degrees').waitFor();
    for (const path of [
      'provider/dashboard',
      'provider/clinic',
      'provider/doctors',
      'notifications',
      'account',
    ]) {
      assert.equal(await menu.locator(`a[href="/en/${path}"]`).count(), 0, path);
    }
    await page.getByRole('button', { name: 'Clinic', exact: true }).click();
    await page.getByRole('heading', { name: 'Opening hours' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Doctors at the clinic' }).count(), 0);
    assert.equal(await page.locator('h1').count(), 1);
  });

  test('the menu has the patient history, with the prescriptions of online visits', async () => {
    const page = await openAsDoctor('dashboard/doctor');
    const menu = page.locator('nav:has(a[href="/en/dashboard/doctor"])');
    assert.equal(await menu.locator('a[href="/en/provider/prescription"]').count(), 0);
    await menu.getByRole('link', { name: 'Patient history' }).click();
    await page.waitForURL(`${BASE_URL}/en/dashboard/doctor/patients`);
    await page.getByRole('heading', { name: 'Prescription', exact: true }).first().waitFor();
    assert.equal(await page.locator('h1').count(), 1);

    await page.getByRole('button', { name: 'Offline', exact: true }).click();
    await page.getByText('Clinic: Demo Pet Clinic').first().waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Prescription', exact: true }).count(), 0);
  });

  test('the old clinic pages lead there', async () => {
    for (const [from, to] of [
      ['provider/dashboard', 'dashboard/doctor'],
      ['provider/clinic', 'dashboard/doctor/profile?section=clinic'],
      ['provider/doctors', 'dashboard/doctor/profile?section=clinic'],
    ] as const) {
      const page = await openAsDoctor(from);
      await page.waitForURL(`${BASE_URL}/en/${to}`);
      if (to.includes('section')) await page.locator('button[aria-pressed=true]').waitFor();
    }
  });

  test('it fits a small phone', async () => {
    const page = await openAsDoctor('dashboard/doctor/profile?section=clinic', 360);
    await page.getByRole('heading', { name: 'Opening hours' }).waitFor();
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    assert.equal(sideways, false);
  });
});
