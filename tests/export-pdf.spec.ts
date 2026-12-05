import { expect, test, type Page } from '@playwright/test';

const APP_URL = process.env.APP_URL ?? 'http://localhost:3000';

const EMPTY_SUMMARY = 'The summary is shown to the people who were here when the retro ended.';

/** Starts at the landing page or any page with a link to it, so the app is never reloaded. */
async function createRetro(page: Page, name: string) {
  await page.getByText('Start a new retrospective').click();
  await page.getByLabel('Retrospective Name').fill(name);
  await page.getByLabel('Your Name').fill('Host');
  await page.getByText("Let's begin").click();
  await page.waitForURL('**/retro/*');
}

async function addPost(page: Page, text: string) {
  // The summary is built from the fetched retrospective, so wait until the post is part of it.
  const fetched = page.waitForResponse(
    async (response) =>
      response.url().includes('/rpc/get_retrospective') &&
      response.ok() &&
      (await response.text()).includes('"user_id"')
  );
  const input = page.getByRole('textbox', { name: 'New post in What went well?' });
  await input.fill(text);
  await input.press('Enter');
  await fetched;
  await expect(page.getByText(text)).toBeVisible();
}

/** Ends the retrospective without the AI summary (the default). */
async function endRetro(page: Page) {
  await page.getByRole('button', { name: 'End', exact: true }).click();
  await page.getByRole('button', { name: 'End Retro' }).click();
  await expect(page.getByText('This Retrospective meeting is finished')).toBeVisible();
}

test.describe('in dark mode', () => {
  test.use({ colorScheme: 'dark' });

  test('the final summary is exported through the print dialog', async ({ page }) => {
    // The print dialog cannot be driven by a test: record the title it would be opened with.
    await page.addInitScript(() => {
      const printedTitles: string[] = [];
      Object.assign(window, { printedTitles });
      window.print = () => {
        printedTitles.push(document.title);
      };
    });

    await page.goto(APP_URL);
    await createRetro(page, 'Sprint 24');
    await addPost(page, 'Shipping on time');
    await endRetro(page);

    const exportButton = page.getByRole('button', { name: 'Export PDF' });
    await exportButton.click();
    expect(await page.evaluate('window.printedTitles')).toEqual([
      'Sprint 24 - Retrospective summary'
    ]);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(page).toHaveTitle('SnapRetro');

    // A toast, which must not end up on paper.
    await page.getByRole('button', { name: 'Copy' }).click();
    const toast = page.locator('[data-sonner-toast]');
    await expect(toast).toBeVisible();

    const body = page.locator('body');
    const printTitle = page.getByRole('heading', { level: 1, name: 'Sprint 24' });
    await expect(printTitle).toBeHidden();

    // Only the retro's name and the summary are printed, in the light theme on white paper.
    await page.emulateMedia({ media: 'print' });
    await expect(printTitle).toBeVisible();
    await expect(page.getByText('Shipping on time')).toBeVisible();
    await expect(page.getByRole('banner')).toBeHidden();
    await expect(page.getByText('Congratulations!')).toBeHidden();
    await expect(page.getByText('Summary', { exact: true })).toBeHidden();
    await expect(exportButton).toBeHidden();
    await expect(toast).toBeHidden();
    await expect(body).toHaveCSS('background-color', 'oklch(1 0 0)');
    await expect(body).toHaveCSS('color', 'oklch(0.21 0.014 286)');

    // The screen keeps the dark theme.
    await page.emulateMedia({ media: 'screen' });
    await expect(body).toHaveCSS('background-color', 'oklch(0.145 0.006 286)');
  });
});

test('a finished retro never shows the summary of another one', async ({ page }) => {
  await page.goto(APP_URL);
  await createRetro(page, 'First retro');
  await addPost(page, 'Post of the first retro');
  await endRetro(page);
  const firstRetroUrl = page.url();

  await page.getByRole('link', { name: 'SnapRetro', exact: true }).click();
  await createRetro(page, 'Second retro');
  await addPost(page, 'Post of the second retro');
  await endRetro(page);

  // Back to the first one within the same app session: /create-retro, /, the first retro.
  await page.goBack();
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(firstRetroUrl);

  await expect(page.getByText(EMPTY_SUMMARY)).toBeVisible();
  await expect(page.getByText('Post of the second retro')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Export PDF' })).toHaveCount(0);
});
