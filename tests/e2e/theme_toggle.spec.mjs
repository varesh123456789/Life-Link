import { test, expect } from '@playwright/test';

test.describe('LifeLink Animated Theme Toggler End-to-End', () => {
  test('homepage toggle (logged out): transitions between themes and persists across reload', async ({ page }) => {
    await page.goto('http://localhost:5173/');

    const html = page.locator('html');
    const initialTheme = await html.getAttribute('data-theme');
    const targetTheme = initialTheme === 'dark' ? 'light' : 'dark';

    if (initialTheme === 'dark') {
      await expect(html).toHaveClass(/dark/);
    } else {
      await expect(html).not.toHaveClass(/dark/);
    }

    const toggleButton = page.getByTestId('theme-toggle').first();
    await expect(toggleButton).toBeVisible();
    await expect(toggleButton).toHaveAttribute('aria-label', `Switch to ${targetTheme} mode`);

    // Click toggle -> transition to targetTheme
    await toggleButton.click();
    await expect(html).toHaveAttribute('data-theme', targetTheme);

    // Verify localStorage persistence
    const savedTheme = await page.evaluate(() => localStorage.getItem('lifelink-theme'));
    expect(savedTheme).toBe(targetTheme);

    // Reload page to verify persistence
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', targetTheme);

    // Click again to return to initialTheme
    const returnToggle = page.getByTestId('theme-toggle').first();
    await returnToggle.click();
    await expect(html).toHaveAttribute('data-theme', initialTheme);
  });

  test('homepage toggle (logged in): ThemeToggle is immediately beside Dashboard button before Logout', async ({ page }) => {
    // Intercept Supabase profile query
    await page.route('**/rest/v1/users*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: '11111111-1111-1111-1111-111111111111',
          name: 'Poonam',
          email: 'poonam@example.com',
          role: 'donor',
        }),
      });
    });

    // Seed mock auth session into localStorage
    await page.addInitScript(() => {
      const mockSession = {
        access_token: 'mock-access-token',
        refresh_token: 'mock-refresh-token',
        expires_at: 9999999999,
        expires_in: 3600,
        token_type: 'bearer',
        user: {
          id: '11111111-1111-1111-1111-111111111111',
          aud: 'authenticated',
          role: 'authenticated',
          email: 'poonam@example.com',
        },
      };
      localStorage.setItem('sb-mnyogjtdcmjeslbnvbsg-auth-token', JSON.stringify(mockSession));
    });

    await page.goto('http://localhost:5173/');

    // Verify user profile name is displayed
    const userGreeting = page.locator('header').getByText('Hi, Poonam');
    await expect(userGreeting).toBeVisible();

    const dashboardBtn = page.locator('header').getByRole('button', { name: 'Dashboard' });
    await expect(dashboardBtn).toBeVisible();

    const logoutBtn = page.locator('header').getByRole('button', { name: 'Logout' });
    await expect(logoutBtn).toBeVisible();

    // Verify ThemeToggle is present and positioned between Dashboard and Logout
    const toggleButton = page.locator('header').getByTestId('theme-toggle').first();
    await expect(toggleButton).toBeVisible();

    // Verify exact DOM order: Dashboard -> ThemeToggle -> Logout
    const orderEvaluation = await page.evaluate(() => {
      const header = document.querySelector('header');
      const dashboard = Array.from(header.querySelectorAll('button')).find(b => b.textContent.trim() === 'Dashboard');
      const logout = Array.from(header.querySelectorAll('button')).find(b => b.textContent.trim() === 'Logout');
      const toggle = header.querySelector('[data-testid="theme-toggle"]');

      if (!dashboard || !logout || !toggle) return false;

      // Check whether toggle is after dashboard and before logout
      const isAfterDashboard = (dashboard.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
      const isBeforeLogout = (toggle.compareDocumentPosition(logout) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

      return isAfterDashboard && isBeforeLogout;
    });

    expect(orderEvaluation).toBe(true);

    // Verify clicking toggle switches themes with ripple and persists
    const html = page.locator('html');
    const initialTheme = await html.getAttribute('data-theme');
    const targetTheme = initialTheme === 'dark' ? 'light' : 'dark';

    await toggleButton.click();
    await expect(html).toHaveAttribute('data-theme', targetTheme);

    const saved = await page.evaluate(() => localStorage.getItem('lifelink-theme'));
    expect(saved).toBe(targetTheme);

    // Reload and verify persistence
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', targetTheme);
  });

  test('fallback verification when startViewTransition is undefined', async ({ page }) => {
    await page.addInitScript(() => {
      delete window.document.startViewTransition;
    });

    await page.goto('http://localhost:5173/');
    const html = page.locator('html');
    const initialTheme = await html.getAttribute('data-theme');
    const targetTheme = initialTheme === 'dark' ? 'light' : 'dark';

    const toggleButton = page.getByTestId('theme-toggle').first();
    await toggleButton.click();

    await expect(html).toHaveAttribute('data-theme', targetTheme);
    const saved = await page.evaluate(() => localStorage.getItem('lifelink-theme'));
    expect(saved).toBe(targetTheme);
  });

  test('login and register page headers have animated theme toggle and sync properly', async ({ page }) => {
    await page.goto('http://localhost:5173/login');
    let html = page.locator('html');
    let toggleButton = page.getByTestId('theme-toggle').first();
    await expect(toggleButton).toBeVisible();

    await toggleButton.click();
    let currentTheme = await html.getAttribute('data-theme');
    let saved = await page.evaluate(() => localStorage.getItem('lifelink-theme'));
    expect(saved).toBe(currentTheme);

    await page.goto('http://localhost:5173/register');
    html = page.locator('html');
    toggleButton = page.getByTestId('theme-toggle').first();
    await expect(toggleButton).toBeVisible();

    await toggleButton.click();
    currentTheme = await html.getAttribute('data-theme');
    saved = await page.evaluate(() => localStorage.getItem('lifelink-theme'));
    expect(saved).toBe(currentTheme);
  });

  test('respects prefers-reduced-motion media query', async ({ browser }) => {
    const context = await browser.newContext({
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.goto('http://localhost:5173/');

    let transitionCalled = false;
    await page.exposeFunction('onTransitionCalled', () => {
      transitionCalled = true;
    });

    await page.evaluate(() => {
      const orig = document.startViewTransition;
      if (orig) {
        document.startViewTransition = function (...args) {
          window.onTransitionCalled();
          return orig.apply(this, args);
        };
      }
    });

    const toggleButton = page.getByTestId('theme-toggle').first();
    await toggleButton.click();

    expect(transitionCalled).toBe(false);
    await context.close();
  });
});
