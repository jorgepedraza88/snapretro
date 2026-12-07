import { expect, test, type Browser, type Page, type Route } from '@playwright/test';

const APP_URL = process.env.APP_URL ?? 'http://localhost:3000';

const WELL = 'What went well?';

// The Edge Function is on the Supabase origin, not the app's: answer as it does, with CORS.
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

/** An AI SDK UI message stream (what `toUIMessageStreamResponse` sends) with these text parts. */
function uiMessageStream(deltas: string[]) {
  const chunks = [
    { type: 'start' },
    { type: 'text-start', id: '0' },
    ...deltas.map((delta) => ({ type: 'text-delta', id: '0', delta })),
    { type: 'text-end', id: '0' },
    { type: 'finish' }
  ];

  return `${chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('')}data: [DONE]\n\n`;
}

/**
 * Stands in for the `summarize` Edge Function with `answer`. Records the requests it receives.
 */
async function mockSummarize(page: Page, answer: (route: Route) => Promise<void>) {
  const requests: { headers: Record<string, string>; body: unknown }[] = [];

  await page.route('**/functions/v1/summarize', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ headers: CORS_HEADERS });
      return;
    }

    requests.push({ headers: route.request().headers(), body: route.request().postDataJSON() });
    await answer(route);
  });

  return requests;
}

async function createRetro(page: Page) {
  await page.goto(APP_URL);
  await page.getByText('Start a new retrospective').click();
  await page.getByLabel('Retrospective Name').fill('Summary');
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
  const input = page.getByRole('textbox', { name: `New post in ${WELL}` });
  await input.fill(text);
  await input.press('Enter');
  await fetched;
  await expect(page.getByText(text)).toBeVisible();
}

async function joinAsGuest(browser: Browser, url: string) {
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(url);
  await guest.getByLabel('Your name').fill('Guest');
  await guest.getByRole('button', { name: 'Join retrospective' }).click();
  return guest;
}

async function endRetroWithAi(page: Page) {
  await page.getByRole('button', { name: 'End', exact: true }).click();
  await page.getByRole('switch', { name: 'Generate Summary with AI' }).click();
  await page.getByRole('button', { name: 'End Retro' }).click();
}

test('the host ends the retro with the AI summary, and everyone gets it', async ({
  page,
  browser
}) => {
  const requests = await mockSummarize(page, (route) =>
    route.fulfill({
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'text/event-stream',
        'x-vercel-ai-ui-message-stream': 'v1'
      },
      body: uiMessageStream(['## Went well\n\n', 'The team shipped ', 'on time.'])
    })
  );
  await createRetro(page);
  await addPost(page, 'Shipping on time');

  const guest = await joinAsGuest(browser, page.url());
  // The guest got the key, so the host's post is readable.
  await expect(guest.getByText('Shipping on time')).toBeVisible();

  await endRetroWithAi(page);

  for (const user of [page, guest]) {
    await expect(user.getByText('This Retrospective meeting is finished')).toBeVisible();
    await expect(user.getByRole('heading', { name: 'Went well' })).toBeVisible();
    await expect(user.getByText('The team shipped on time.')).toBeVisible();
  }

  // The posts are decrypted in the browser: the AI gets their text and vote count, never the key,
  // ids, authors or voters.
  expect(requests).toHaveLength(1);
  const [{ headers, body }] = requests;
  expect(headers).not.toHaveProperty('x-encrypted-key');
  expect(body).toEqual({
    prompt: 'generate',
    retro: {
      host: expect.any(String),
      date: expect.stringMatching(/^\d{2}\/\d{2}\/\d{4}$/),
      participants: expect.arrayContaining(['Host']),
      sections: [
        { title: WELL, posts: [{ text: 'Shipping on time', votes: 0 }] },
        { title: 'What could be improved?', posts: [] },
        { title: 'Action items', posts: [] }
      ]
    }
  });
});

test('when the AI summary fails, the retro ends for everyone with the summary without AI', async ({
  page,
  browser
}) => {
  await mockSummarize(page, (route) =>
    route.fulfill({
      status: 500,
      headers: CORS_HEADERS,
      json: { error: 'Unable to generate the AI summary. Please try again later.' }
    })
  );
  await createRetro(page);
  await addPost(page, 'Shipping on time');

  const guest = await joinAsGuest(browser, page.url());
  await expect(guest.getByText('Shipping on time')).toBeVisible();

  await endRetroWithAi(page);

  await expect(
    page.getByText('The AI summary failed. Showing the summary without AI.')
  ).toBeVisible();
  for (const user of [page, guest]) {
    await expect(user.getByText('This Retrospective meeting is finished')).toBeVisible();
    await expect(user.getByText('Shipping on time (0 votes)')).toBeVisible();
  }
});
