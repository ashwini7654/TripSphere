import { test, expect } from '@playwright/test';

test('TripSphere public search, sign-in, and booking flow', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/TripSphere/);
  await expect(page.getByText('Featured Hotels & Resorts')).toBeVisible();

  // Filter by Kyoto
  await page.getByRole('button', { name: 'Kyoto' }).click();
  await expect(page.getByText('Sakura Grand Kyoto')).toBeVisible();

  // Sign in via standard email/password form
  await page.getByRole('button', { name: 'Sign In' }).first().click();
  await page.getByPlaceholder('Email address').fill('traveler@tripsphere.local');
  await page.getByPlaceholder('Password (min 8 characters)').fill('TripSphere!2026');
  await page.locator('form button[type="submit"]').click();

  // Select room & complete checkout
  await page.getByRole('button', { name: /Select & Book/i }).first().click();
  await expect(page.getByText(/15-Minute Inventory Hold Window/i)).toBeVisible();
  await page.getByRole('button', { name: /Confirm & Pay/i }).click();

  await expect(page.getByText(/Reservation CONFIRMED/i)).toBeVisible();
});
