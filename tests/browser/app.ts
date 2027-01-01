/** Opens the web app as an invented person. Every Supabase request is answered here. */

import type { Browser, Page, Route } from 'playwright-core';

export const BASE_URL = 'http://localhost:3100';
/** Nothing listens here, except the stand-in of phone-login.test.ts. */
export const SUPABASE_URL = 'http://localhost:54399';

export const PASSWORD = 'test-only-1';
export const USER_ID = '00000000-0000-4000-8000-000000000004';

export interface Person {
  /** A pet owner when left out. */
  roles?: Array<[role: string, status: 'verified' | 'pending' | 'rejected']>;
  /** The kinds of business they own. */
  businesses?: string[];
  /** Null for an account that has no mobile number yet. */
  phone?: string | null;
  /** How long their roles take to arrive, in milliseconds. */
  rolesDelay?: number;
}

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const expiresAt = Math.floor(Date.now() / 1000) + 7200;
const user = {
  id: USER_ID,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'person@example.test',
  email_confirmed_at: '2026-01-01T00:00:00Z',
  created_at: '2026-01-01T00:00:00Z',
  app_metadata: {},
  user_metadata: {},
};

export const session = {
  access_token: [
    part({ alg: 'HS256', typ: 'JWT' }),
    part({ sub: USER_ID, exp: expiresAt, role: 'authenticated' }),
    part({ not: 'signed' }),
  ].join('.'),
  token_type: 'bearer',
  expires_in: 7200,
  expires_at: expiresAt,
  refresh_token: 'not-real',
  user,
};

const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
  'content-range': '*/0',
};

function answerAs(person: Person) {
  return async (route: Route): Promise<void> => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const send = (json: unknown, status = 200) => route.fulfill({ status, headers, json });

    if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    if (pathname === '/auth/v1/token') {
      const { password } = request.postDataJSON() as { password?: string };
      if (password === PASSWORD) return send(session);
      return send({ code: 'invalid_credentials', message: 'Invalid login credentials' }, 400);
    }
    if (pathname === '/auth/v1/user') return send(user);

    if (pathname === '/rest/v1/user_roles' && person.rolesDelay) {
      await new Promise((resolve) => setTimeout(resolve, person.rolesDelay));
    }
    const tables: Record<string, object[]> = {
      '/rest/v1/user_roles': (person.roles ?? [['owner', 'verified'] as const]).map(([role, status]) => ({
        user_id: USER_ID,
        role,
        status,
      })),
      '/rest/v1/providers': (person.businesses ?? []).map((type, i) => ({
        id: `bbbbbbbb-0000-4000-8000-00000000000${i}`,
        owner_user_id: USER_ID,
        name_en: type,
        name_bn: type,
        type,
      })),
      '/rest/v1/profiles': [
        {
          id: USER_ID,
          full_name: 'Test Person',
          locale: 'en',
          phone: person.phone === undefined ? '+8801712345678' : person.phone,
        },
      ],
    };
    const rows = tables[pathname] ?? [];
    if (!(request.headers().accept ?? '').includes('vnd.pgrst.object')) return send(rows);
    if (rows[0]) return send(rows[0]);
    return send({ code: 'PGRST116', message: 'no rows' }, 406);
  };
}

/** A new visitor's page, with nothing saved from another test. */
export async function openPage(
  browser: Browser,
  address: string,
  person: Person = {},
  width = 390
): Promise<Page> {
  const context = await browser.newContext({
    baseURL: BASE_URL,
    serviceWorkers: 'block',
    viewport: { width, height: 900 },
  });
  // The last matching rule wins: nothing leaves this computer
  await context.route('**/*', (route) =>
    route.request().url().startsWith(`${BASE_URL}/`) ? route.continue() : route.abort()
  );
  await context.route(`${SUPABASE_URL}/**`, answerAs(person));
  // Every page asks for these. They are in the database, which the server would keep trying to reach.
  await context.route(/\/api\/(settings|payments\/session)$/, (route) => route.fulfill({ status: 503, json: {} }));
  // The server does not know the invented admins. Its 401 would sign them out halfway through a test.
  await context.route(/\/api\/(super)?admin\//, async (route) => {
    try {
      const response = await route.fetch();
      if (response.status() === 401) await route.fulfill({ status: 503, json: {} });
      else await route.fulfill({ response });
    } catch {
      // The page was closed or left before the answer came
      await route.abort().catch(() => {});
    }
  });
  // Every visitor has an address of their own, or the tests together use up the sign-ins of one minute
  const visitor = crypto.randomUUID();
  await context.route('**/api/auth/rate-limit', (route) =>
    route.continue({ headers: { ...route.request().headers(), 'x-real-ip': visitor } })
  );
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  await page.goto(address);
  return page;
}

/** Fills in the sign in form, once the page has started: what is typed before that would be lost. */
export async function fillLogin(page: Page, identifier: string, password = PASSWORD): Promise<void> {
  await page.locator('#login-identifier').waitFor();
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('#login-identifier') ?? {}).some((key) => key.startsWith('__reactProps'))
  );
  await page.locator('#login-identifier').fill(identifier);
  await page.locator('#login-password').fill(password);
}

/** Picks the account type at sign up. */
export async function chooseRole(page: Page, role: string): Promise<void> {
  await page.locator(`fieldset input[type=radio][value="${role}"]`).check();
}
