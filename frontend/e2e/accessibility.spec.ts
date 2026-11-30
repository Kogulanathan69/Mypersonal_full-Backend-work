import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const route of ['/', '/about', '/contact', '/auth/sign-in', '/auth/register']) {
  test(`has no automatically detectable WCAG A/AA violations: ${route}`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator('main')).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(result.violations).toEqual([]);
  });
}

/** The change-password page needs a session, so this signs in as the demo account with a temporary password. */
test('has no automatically detectable WCAG A/AA violations: /auth/change-password (mock build)', async ({
  page,
}) => {
  await page.goto('/auth/sign-in');
  test.skip(
    (await page.getByText('Demo data').count()) === 0,
    'Needs the mock build (demo accounts); the live build has no temporary-password account.',
  );
  await page.getByLabel('Email').fill('staff-temp@demo.test');
  await page.locator('bm-password-input input').fill('Temporary-Pass-12345');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/auth\/change-password$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Choose a new password');
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(result.violations).toEqual([]);
});
