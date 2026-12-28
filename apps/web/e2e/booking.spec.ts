import { test, expect } from '@playwright/test';

test('TripSphere public search, role sign-in, and booking flow', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/TripSphere/);
  await expect(page.getByText('Featured Hotels & Resorts')).toBeVisible();

  // Filter by Kyoto
  await page.getByRole('button', { name: 'Kyoto' }).click();
  await expect(page.getByText('Sakura Grand Kyoto')).toBeVisible();

  // Open Sign In modal and use Traveler quick login
  await page.getByRole('button', { name: 'Sign In' }).first().click();
  await page.getByRole('button', { name: 'Traveler' }).click();

  // Select room & complete sandbox checkout
  await page.getByRole('button', { name: /Select & Book/i }).first().click();
  await expect(page.getByText(/15-Minute Inventory Hold Window/i)).toBeVisible();
  await page.getByRole('button', { name: /Confirm & Pay in Sandbox/i }).click();

  await expect(page.getByText(/Reservation CONFIRMED/i)).toBeVisible();
});
