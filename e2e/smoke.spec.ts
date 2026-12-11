import { expect, test } from '@playwright/test';

test('login smoke uses the system browser', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('ઇમેઇલ').fill('admin@mesigo.test');
  await page.getByLabel('ગુપ્ત શબ્દ').fill('Mesigo-Dev-Admin-1');
  await page.getByRole('button', { name: 'પ્રવેશ' }).click();
  await expect(page.getByText('MESIGO')).toBeVisible();
});
