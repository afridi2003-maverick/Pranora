# Checking pages in a browser

## Start the site without a real database

```bash
node .claude/skills/pranora-testing/scripts/stub-dev.mjs
```

It starts a stand-in for Supabase on port 54399 and `next dev` on port 3000. Every table is empty except roles. Values set here win over `.env.local`, so the real project is not contacted. Ctrl+C stops both.

## Demo account

Open `http://localhost:3000/en/login` and press one of the six demo buttons, or set it directly:

```js
sessionStorage.setItem('pranora-demo-session', 'vendor');
// consumer, doctor, vendor, rescuer, admin, superadmin
```

Then reload. Clear `sessionStorage` before changing to another one.

## Signed in with a role

The stand-in knows these users. Their ids end in the number:

| User | Role |
|---|---|
| 1 | vet |
| 2 | provider with a vet clinic |
| 3 | provider with a pet shop |
| 4 | rescuer |
| 5 | rescuer, pending |
| 6 | provider with a clinic and a groomer |
| 7 | rescuer, rejected |

Run this on any page, then reload:

```js
const n = 4;
const part = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '');
const id = '00000000-0000-4000-8000-00000000000' + n;
const exp = Math.floor(Date.now() / 1000) + 3600;
localStorage.setItem('sb-localhost-auth-token', JSON.stringify({
  access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: id, exp, role: 'authenticated' })}.x`,
  token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'x',
  user: { id, aud: 'authenticated', role: 'authenticated', email: 't@example.test' },
}));
```

The stand-in checks nothing, so this shows menus and empty states. It proves nothing about access rules.

## Playwright

For a check that should stay, add a test to `tests/browser/`; `openPage` in `app.ts` opens a page as an invented person. For a quick look, `playwright-core` is already installed and uses the Chrome on the computer. Run the script from the repository folder, but keep it outside the repository.

```js
const { chromium } = require(process.cwd() + '/node_modules/playwright-core');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
  await page.goto('http://localhost:3000/en/login');
  await page.getByRole('button', { name: 'Pet shop', exact: true }).click();
  await page.waitForURL('**/dashboard/vendor');
  console.log(await page.evaluate(() => ({
    h1: document.querySelectorAll('h1').length,
    main: document.querySelectorAll('main').length,
    sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  })));
  await browser.close();
})();
```

Dark and light: set `data-theme` on `<html>` to `dark` or `light`. Turn CSS transitions off before measuring contrast, or half-changed colours look like failures.
