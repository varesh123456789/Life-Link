import fs from 'fs';
import path from 'path';
import { test, expect } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:4173';
const HAS_SYSTEM_CHROME = !process.env.CI && fs.existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe');
if (HAS_SYSTEM_CHROME) {
  test.use({ channel: 'chrome' });
}

function getSupabaseStorageKey() {
  try {
    const envText = fs.readFileSync(path.resolve(process.cwd(), '.env'), 'utf8');
    const line = envText.split(/\r?\n/).find((l) => l.startsWith('VITE_SUPABASE_URL='));
    if (line) {
      const url = line.split('=')[1].trim().replace(/^["']|["']$/g, '');
      const projectRef = new URL(url).hostname.split('.')[0];
      if (projectRef) return `sb-${projectRef}-auth-token`;
    }
  } catch {
    // fallback below
  }
  return 'sb-mnyogjtdcmjeslbnvbsg-auth-token';
}

const AUTH_STORAGE_KEY = getSupabaseStorageKey();

function buildMockSession(userId, email) {
  return {
    access_token: `mock-jwt-${userId}`,
    refresh_token: `mock-refresh-${userId}`,
    expires_at: 9999999999,
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: userId,
      aud: 'authenticated',
      role: 'authenticated',
      email,
      email_confirmed_at: '2026-01-01T00:00:00Z',
    },
  };
}

test.describe('Critical Auth & Request -> Match -> Accept Workflow', () => {
  test('LoginPage supports Forgot Password flow without leaking account existence', async ({ page }) => {
    await page.route('**/auth/v1/recover*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({}),
      });
    });

    await page.goto(`${BASE_URL}/login`);
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await page.getByLabel('Account email address').fill('donor@example.com');
    await page.getByRole('button', { name: 'Send password reset link' }).click();

    await expect(
      page.getByText('If an account exists for that email, a password reset link has been sent.')
    ).toBeVisible();
  });

  test('Requester broadcasts A+ PRBC request and compatible O- donor accepts match', async ({ page }) => {
    const requesterId = '11111111-1111-1111-1111-111111111111';
    const donorId = '22222222-2222-2222-2222-222222222222';
    const hospitalId = '33333333-3333-3333-3333-333333333333';
    const matchId = '44444444-4444-4444-4444-444444444444';

    const state = {
      requests: [],
      matches: [],
    };

    // Route all Supabase API calls cleanly in-memory to exercise true Request -> Match -> Accept flow
    await page.route('**/rest/v1/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const pathname = url.pathname;
      const authHeader = req.headers()['authorization'] || '';
      const isDonorSession = authHeader.includes(donorId);

      if (pathname.endsWith('/users')) {
        const profile = isDonorSession
          ? { id: donorId, name: 'Asha Deshmukh', email: 'asha@example.com', role: 'donor', city: 'Pune', phone: '9876543210' }
          : { id: requesterId, name: 'Dr. Mehta', email: 'mehta@hospital.org', role: 'requester', city: 'Pune', phone: '9820011223' };
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(profile),
        });
      }

      if (pathname.endsWith('/donor_profiles')) {
        const isSingle = (req.headers()['accept'] || '').includes('vnd.pgrst.object+json');
        const profile = {
          user_id: donorId,
          blood_group: 'O-',
          availability: true,
          reliability_score: 75,
          last_donation_date: null,
          date_of_birth: '1996-05-10',
        };
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(isSingle ? profile : [profile]),
        });
      }

      if (pathname.endsWith('/blood_banks')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            {
              id: hospitalId,
              name: 'Sahyadri Hospital Blood Bank',
              city: 'Pune',
              district: 'Pune',
              state: 'Maharashtra',
              phone: '020-67213000',
              address: 'Deccan Gymkhana, Pune',
              verified: true,
            },
          ]),
        });
      }

      if (pathname.endsWith('/stock_bank_mapping') || pathname.endsWith('/blood_stock_import_staging') || pathname.endsWith('/donations') || pathname.endsWith('/camp_registrations') || pathname.endsWith('/blood_camps')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([]),
        });
      }

      if (pathname.endsWith('/rpc/create_blood_request')) {
        const payload = JSON.parse(req.postData() || '{}');
        const newReq = {
          id: '55555555-5555-5555-5555-555555555555',
          requester_id: requesterId,
          hospital_id: payload.p_hospital_id,
          blood_group: payload.p_blood_group,
          component: payload.p_component || 'whole_blood',
          units_required: payload.p_units,
          urgency_level: payload.p_urgency,
          status: 'open',
          note: payload.p_note,
          created_at: new Date().toISOString(),
        };
        state.requests = [newReq];
        state.matches = [
          {
            id: matchId,
            request_id: newReq.id,
            donor_id: donorId,
            match_score: 88.5,
            response_status: 'pending',
            responded_at: null,
            requests: newReq,
            users: null, // Phone hidden prior to acceptance!
          },
        ];
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(newReq.id),
        });
      }

      if (pathname.endsWith('/rpc/respond_to_match')) {
        const payload = JSON.parse(req.postData() || '{}');
        if (payload.p_match_id === matchId && payload.p_response === 'accepted') {
          state.matches[0].response_status = 'accepted';
          state.matches[0].responded_at = new Date().toISOString();
          state.requests[0].status = 'matched';
          state.matches[0].users = { name: 'Asha Deshmukh', phone: '9876543210' };
        }
        return route.fulfill({ status: 204, body: '' });
      }

      if (pathname.endsWith('/requests')) {
        const rows = state.requests.map((r) => ({ ...r, matches: state.matches }));
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(rows),
        });
      }

      if (pathname.endsWith('/matches')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(state.matches),
        });
      }

      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });

    // Step 1: Requester creates A+ Packed Red Blood Cells request
    await page.addInitScript(
      ({ key, session }) => {
        localStorage.setItem(key, JSON.stringify(session));
      },
      { key: AUTH_STORAGE_KEY, session: buildMockSession(requesterId, 'mehta@hospital.org') }
    );

    await page.goto(`${BASE_URL}/dashboard/requester`);
    await expect(page.getByRole('heading', { name: 'Dr. Mehta' })).toBeVisible();

    await page.getByRole('button', { name: 'Create blood request' }).first().click();
    await page.locator('select').first().selectOption('A+');
    await page.getByRole('button', { name: 'Escalate to voluntary donors' }).click();

    await page.locator('select').nth(0).selectOption('A+');
    await page.locator('select').nth(1).selectOption('critical');
    await page.getByRole('button', { name: /Packed Red Blood Cells \(PRBC\)/i }).click();

    await page.getByPlaceholder('Type hospital or city name').click();
    await page.getByRole('button', { name: /Sahyadri Hospital Blood Bank/i }).click();
    await page.getByRole('button', { name: 'Broadcast requisition' }).click();

    await expect(page.getByText(/1 Unit \(Packed Red Blood Cells \(PRBC\)\)/)).toBeVisible();
    await expect(page.getByText('Hospital blood bank performs final ABO/Rh', { exact: false })).toBeVisible();

    // Verify phone is NOT exposed yet before donor accepts
    await expect(page.getByText('9876543210')).toHaveCount(0);

    // Step 2: Compatible O- donor sees match & accepts
    await page.addInitScript(
      ({ key, session }) => {
        localStorage.setItem(key, JSON.stringify(session));
      },
      { key: AUTH_STORAGE_KEY, session: buildMockSession(donorId, 'asha@example.com') }
    );

    await page.goto(`${BASE_URL}/dashboard/donor`);
    await expect(page.getByRole('heading', { name: 'Asha Deshmukh' })).toBeVisible();
    await expect(page.getByText('A+')).toBeVisible();
    await expect(page.getByText(/Packed Red Blood Cells \(PRBC\)/)).toBeVisible();

    await page.getByRole('button', { name: 'Accept match & help patient' }).click();
    await expect(page.getByText('Match Confirmed · Standby')).toBeVisible();

    // Step 3: Requester refreshes & now sees accepted donor name + phone
    await page.addInitScript(
      ({ key, session }) => {
        localStorage.setItem(key, JSON.stringify(session));
      },
      { key: AUTH_STORAGE_KEY, session: buildMockSession(requesterId, 'mehta@hospital.org') }
    );
    await page.goto(`${BASE_URL}/dashboard/requester`);
    await expect(page.getByText('Asha Deshmukh')).toBeVisible();
    await expect(page.getByRole('link', { name: '9876543210' })).toBeVisible();
  });
});
