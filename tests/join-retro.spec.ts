import { expect, test, type Browser, type Page } from '@playwright/test';

const APP_URL = process.env.APP_URL ?? 'http://localhost:3000';

const WELL = 'What went well?';

async function createRetro(page: Page, name: string, secretWord?: string) {
  await page.goto(APP_URL);
  await page.getByText('Start a new retrospective').click();
  await page.getByLabel('Retrospective Name').fill(name);
  await page.getByLabel('Your Name').fill('Ana');
  if (secretWord) {
    await page.getByLabel('Protect with a secret word').click();
    await page.getByLabel('Choose your secret word').fill(secretWord);
  }
  await page.getByText("Let's begin").click();
  await page.waitForURL('**/retro/*');
  await expect(page.getByRole('textbox', { name: `New post in ${WELL}` })).toBeVisible();
}

async function addPost(page: Page, column: string, text: string) {
  const saved = page.waitForResponse(
    (response) => response.url().includes('/rpc/create_post') && response.ok()
  );
  const input = page.getByRole('textbox', { name: `New post in ${column}` });
  await input.fill(text);
  await input.press('Enter');
  await saved;
}

async function openLink(browser: Browser, url: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto(url);
  return page;
}

async function join(page: Page, name: string) {
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Join retrospective' }).click();
}

/** The "who is inside" panel of the join page. */
function whoIsInside(page: Page) {
  return page.getByRole('status').filter({ hasText: /in yet|already in|waiting for you/ });
}

test('a guest sees the retro, its host and who is in before joining', async ({ page, browser }) => {
  await createRetro(page, 'Sprint 24 Retro');
  await addPost(page, WELL, 'Deploys are much faster');

  const guest = await openLink(browser, page.url());
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText('Sprint 24 Retro');
  await expect(whoIsInside(guest)).toContainText('Hosted by Ana');
  // The visitor is not counted: they only watch until they join.
  await expect(whoIsInside(guest)).toContainText('Ana is waiting for you');
  await expect(guest.getByText('1 card so far')).toBeVisible();

  // The count follows people coming in, live.
  const luis = await openLink(browser, page.url());
  await join(luis, 'Luis');
  await expect(whoIsInside(guest)).toContainText('2 people are already in');

  // The name is validated, then the guest is in and can read the cards (they got the key).
  await guest.getByLabel('Your name').fill('Ma');
  await guest.getByRole('button', { name: 'Join retrospective' }).click();
  await expect(guest.getByRole('alert')).toHaveText('Your name must be at least 3 characters');
  await join(guest, 'Marta');
  await expect(guest.getByText('Deploys are much faster')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Marta', exact: true })).toBeVisible();
});

test('a guest needs the secret word of a protected retro', async ({ page, browser }) => {
  await createRetro(page, 'Protected retro', 'pancakes');

  const guest = await openLink(browser, page.url());
  await guest.getByLabel('Your name').fill('Marta');
  await guest.getByLabel('Secret word').fill('waffles');
  await guest.getByRole('button', { name: 'Join retrospective' }).click();
  await expect(guest.getByRole('alert')).toHaveText('The secret word is incorrect');

  await guest.getByLabel('Secret word').fill('pancakes');
  await guest.getByRole('button', { name: 'Join retrospective' }).click();
  await expect(guest.getByRole('textbox', { name: `New post in ${WELL}` })).toBeVisible();
});

test('the join page says when nobody is in', async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  await createRetro(host, 'Empty retro');
  const url = host.url();
  await host.context().close();

  const guest = await openLink(browser, url);
  await expect(whoIsInside(guest)).toContainText("Nobody's in yet");
});
