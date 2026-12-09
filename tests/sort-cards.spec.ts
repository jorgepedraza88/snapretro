import { expect, test, type Page } from '@playwright/test';

const APP_URL = process.env.APP_URL ?? 'http://localhost:3000';

const WELL = 'What went well?';
const IMPROVED = 'What could be improved?';

// Oldest first, as the column sends them to the AI.
const WELL_POSTS = [
  'Great teamwork this sprint',
  'Deploys are much faster',
  'The team worked really well together',
  'CI is quicker now'
];

// The Edge Function is on the Supabase origin, not the app's: answer as it does, with CORS.
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

/**
 * Stands in for the `categorize` Edge Function: it groups "What went well?" by card position and
 * stacks the two teamwork cards. Records the requests it receives.
 */
async function mockAi(page: Page) {
  const requests: unknown[] = [];

  await page.route('**/functions/v1/categorize', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ headers: CORS_HEADERS });
      return;
    }

    const body = route.request().postDataJSON();
    requests.push(body);

    await route.fulfill({
      headers: CORS_HEADERS,
      json: {
        columns: body.columns.map((column: { title: string }) =>
          column.title === WELL
            ? {
                duplicates: [[0, 2]],
                categories: [
                  { name: 'Delivery', cards: [1, 3] },
                  { name: 'Teamwork', cards: [0, 2] }
                ]
              }
            : { duplicates: [], categories: [] }
        )
      }
    });
  });

  return requests;
}

async function createRetro(page: Page) {
  await page.goto(APP_URL);
  await page.getByText('Start a new retrospective').click();
  await page.getByLabel('Retrospective Name').fill('Sort cards');
  await page.getByLabel('Your Name').fill('Host');
  await page.getByText("Let's begin").click();
  await page.waitForURL('**/retro/*');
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

async function sortCards(page: Page, buttonName: string | RegExp = 'Sort cards') {
  const saved = page.waitForResponse(
    (response) => response.url().includes('/rpc/save_post_categories') && response.ok()
  );
  await page.getByRole('button', { name: 'Sort', exact: true }).click();
  await page.getByRole('button', { name: buttonName }).click();
  await saved;
}

/** The column (the card around a column's post input) with the given title. */
function column(page: Page, title: string) {
  return page.locator('section').filter({
    has: page.getByRole('textbox', { name: `New post in ${title}` })
  });
}

/** Category titles of a column, in screen order. */
function categoryTitles(page: Page, title: string) {
  return column(page, title)
    .getByRole('group')
    .evaluateAll((groups) =>
      groups.map(
        (group) => document.getElementById(group.getAttribute('aria-labelledby')!)!.textContent
      )
    );
}

test('the host sorts the cards: categories inside each column, duplicates stacked', async ({
  page
}) => {
  const aiRequests = await mockAi(page);
  await createRetro(page);

  for (const text of WELL_POSTS) {
    await addPost(page, WELL, text);
  }
  await addPost(page, IMPROVED, 'Too many meetings');
  await expect(column(page, WELL).getByRole('listitem')).toHaveCount(4);

  // No categories until the host sorts.
  await expect(page.getByRole('group')).toHaveCount(0);

  await sortCards(page);

  // The AI only gets the text of the cards, column by column: no ids, authors, votes or key.
  expect(aiRequests).toEqual([
    {
      columns: [
        { title: WELL, cards: WELL_POSTS },
        { title: IMPROVED, cards: ['Too many meetings'] },
        { title: 'Action items', cards: [] }
      ]
    }
  ]);

  // Same size, so in the AI's order; the repeated teamwork card is stacked under the first one.
  await expect.poll(() => categoryTitles(page, WELL)).toEqual(['Delivery', 'Teamwork']);
  const teamwork = column(page, WELL).getByRole('group', { name: 'Teamwork' });
  const delivery = column(page, WELL).getByRole('group', { name: 'Delivery' });
  await expect(delivery.getByText('Deploys are much faster')).toBeVisible();
  await expect(delivery.getByText('CI is quicker now')).toBeVisible();
  await expect(teamwork.getByText('Great teamwork this sprint')).toBeVisible();

  const duplicate = teamwork.getByText('The team worked really well together');
  await expect(duplicate).toBeHidden();
  await teamwork.getByRole('button', { name: '1 similar' }).click();
  await expect(duplicate).toBeVisible();

  // The AI left "Too many meetings" out: it goes to "Other", in its own column.
  await expect.poll(() => categoryTitles(page, IMPROVED)).toEqual(['Other']);
  await expect(column(page, IMPROVED).getByText('Too many meetings')).toBeVisible();
  await expect(column(page, 'Action items').getByRole('group')).toHaveCount(0);

  // Posts added later wait apart until the next sort.
  await addPost(page, WELL, 'Pairing helped a lot');
  await expect
    .poll(() => categoryTitles(page, WELL))
    .toEqual(['Added after sorting', 'Delivery', 'Teamwork']);

  // Ungroup brings the plain columns back, with every post.
  const ungrouped = page.waitForResponse(
    (response) => response.url().includes('/rpc/save_post_categories') && response.ok()
  );
  await page.getByRole('button', { name: 'Sort', exact: true }).click();
  await page.getByRole('button', { name: 'Ungroup' }).click();
  await ungrouped;
  await expect(page.getByRole('group')).toHaveCount(0);
  await expect(column(page, WELL).getByRole('listitem')).toHaveCount(5);
});

test('participants see the sorted columns, also when the host sorts again', async ({
  page,
  browser
}) => {
  await mockAi(page);
  await createRetro(page);
  for (const text of WELL_POSTS) {
    await addPost(page, WELL, text);
  }
  await sortCards(page);

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(page.url());
  await guest.getByLabel('Your name').fill('Guest');
  await guest.getByRole('button', { name: 'Join retrospective' }).click();

  // The sort was saved, and the category names (encrypted) are readable with the shared key.
  await expect.poll(() => categoryTitles(guest, WELL)).toEqual(['Delivery', 'Teamwork']);
  await expect(guest.getByRole('button', { name: 'Sort', exact: true })).toHaveCount(0);

  await addPost(guest, WELL, 'Pairing helped a lot');
  await expect.poll(() => categoryTitles(page, WELL)).toContain('Added after sorting');

  await sortCards(page, 'Sort again');
  await expect.poll(() => categoryTitles(guest, WELL)).toEqual(['Delivery', 'Teamwork', 'Other']);
});
