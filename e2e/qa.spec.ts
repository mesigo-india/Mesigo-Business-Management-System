import { expect, test } from '@playwright/test';

const admin = { email: 'admin@mesigo.test', password: 'Mesigo-Dev-Admin-1' };
const trade = { email: 'trade@mesigo.test', password: 'Mesigo-Dev-Trade-1' };

async function signIn(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('ઇમેઇલ').fill(email);
  await page.getByLabel('ગુપ્ત શબ્દ').fill(password);
  await page.getByRole('button', { name: 'પ્રવેશ' }).click();
  await expect(page.getByRole('button', { name: /બહાર|Sign out/ })).toBeVisible();
}

test('language, theme, and module pages render', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page, admin.email, admin.password);
  await page.getByRole('banner').getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('link', { name: 'Parties' })).toBeVisible();
  const theme = await page.locator('html').getAttribute('data-theme');
  if (theme !== 'dark') await page.getByRole('button', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const darkPaper = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--paper').trim());
  expect(darkPaper).toBe('#141816');
  await page.getByRole('button', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  const lightPaper = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--paper').trim());
  expect(lightPaper).toBe('#f7f6f3');
  const sidebar = page.getByRole('complementary');
  const wide = await sidebar.evaluate((node) => node.getBoundingClientRect().width);
  expect(wide).toBeGreaterThan(200);
  await page.getByRole('button', { name: 'Narrow' }).click();
  await expect.poll(async () => sidebar.evaluate((node) => node.getBoundingClientRect().width)).toBeLessThan(80);
  const paths = ['/parties', '/products', '/inquiries', '/orders', '/purchase', '/stock', '/inspections', '/shipments', '/documents', '/logistics', '/journals', '/ledger', '/policies', '/posting', '/reports'];
  for (const path of paths) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBeLessThan(400);
    await expect(page.getByRole('heading').first()).toBeVisible();
  }
  await page.getByRole('button', { name: 'Wide' }).click();
  await page.getByRole('button', { name: 'ગુજરાતી' }).click();
  await expect(page.getByRole('link', { name: 'પક્ષ' })).toBeVisible();
});

test('mobile menu opens and trade cannot open the ledger', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, trade.email, trade.password);
  await page.getByRole('banner').getByRole('button', { name: 'ગુજરાતી' }).click();
  await page.getByRole('banner').getByRole('button', { name: 'યાદી' }).click();
  await expect(page.getByRole('link', { name: 'પક્ષ' })).toBeVisible();
  await page.goto('/ledger');
  await expect(page.getByText('આ કામની પરવાનગી નથી.')).toBeVisible();
});
