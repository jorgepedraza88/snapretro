import { expect, test, type Page } from '@playwright/test';

const APP_URL = process.env.APP_URL ?? 'http://localhost:3000';

const WELL = 'What went well?';
const IMPROVED = 'What could be improved?';
const ACTIONS = 'Action items';

/** Column titles in screen order, read from each column's post input (hosts and participants). */
function columnOrder(page: Page) {
  return page
    .getByRole('textbox', { name: /^New post in / })
    .evaluateAll((inputs) =>
      inputs.map((input) => input.getAttribute('aria-label')!.replace('New post in ', ''))
    );
}

function waitForReorderSaved(page: Page) {
  return page.waitForResponse(
    (response) => response.url().includes('/rpc/reorder_sections') && response.ok()
  );
}

/** A new drag cannot start until the drop animation of the previous one has finished. */
async function waitForDropEnd(page: Page) {
  await expect(page.locator('[data-dnd-dragging], [data-dnd-placeholder]')).toHaveCount(0);
}

async function createRetro(page: Page) {
  await page.goto(APP_URL);
  await page.getByText('Start a new retrospective').click();
  await page.getByLabel('Retrospective Name').fill('Reorder columns');
  await page.getByLabel('Your Name').fill('Host');
  await page.getByText("Let's begin").click();
  await page.waitForURL('**/retro/*');
  await expect.poll(() => columnOrder(page)).toEqual([WELL, IMPROVED, ACTIONS]);
}

test('the host reorders the columns with the keyboard and the mouse', async ({ page, browser }) => {
  await createRetro(page);

  // Keyboard: pick up the first column, move it one place to the right, drop it.
  const saved = waitForReorderSaved(page);
  await page.getByRole('button', { name: `Reorder column ${WELL}` }).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await saved;
  await expect.poll(() => columnOrder(page)).toEqual([IMPROVED, WELL, ACTIONS]);
  await waitForDropEnd(page);

  // Mouse: drag the last column by its grip onto the first one.
  const handle = page.getByRole('button', { name: `Reorder column ${ACTIONS}` });
  const firstColumn = page.getByRole('textbox', { name: `New post in ${IMPROVED}` });
  await handle.hover();
  const from = (await handle.boundingBox())!;
  const to = (await firstColumn.boundingBox())!;
  const savedAgain = waitForReorderSaved(page);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 20 });
  await page.mouse.up();
  await savedAgain;
  await expect.poll(() => columnOrder(page)).toEqual([ACTIONS, IMPROVED, WELL]);
  await waitForDropEnd(page);

  // The order is saved.
  await page.reload();
  await expect.poll(() => columnOrder(page)).toEqual([ACTIONS, IMPROVED, WELL]);

  // A participant sees it too, and cannot drag anything.
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(page.url());
  await guest.getByLabel('Name', { exact: true }).fill('Guest');
  await guest.getByRole('button', { name: 'Join session' }).click();
  await expect.poll(() => columnOrder(guest)).toEqual([ACTIONS, IMPROVED, WELL]);
  await expect(guest.getByRole('button', { name: /^Reorder column / })).toHaveCount(0);
  await expect(guest.locator('[aria-roledescription], main section [role="button"]')).toHaveCount(
    0
  );

  // A new order reaches the participant without reloading, and what they are typing in a column
  // that moves keeps the focus and the text.
  const draft = guest.getByRole('textbox', { name: `New post in ${ACTIONS}` });
  await draft.fill('Half-written post');
  await expect(draft).toBeFocused();

  const savedThird = waitForReorderSaved(page);
  await page.getByRole('button', { name: `Reorder column ${WELL}` }).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  await savedThird;
  await expect.poll(() => columnOrder(page)).toEqual([WELL, ACTIONS, IMPROVED]);
  await expect.poll(() => columnOrder(guest)).toEqual([WELL, ACTIONS, IMPROVED]);
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue('Half-written post');
});
