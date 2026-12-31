import { expect, test } from './page.ts';

const INK = 'rgb(28, 20, 48)';
/** A place page with its small map in sight, which is when the map loads. */
async function small(page: import('@playwright/test').Page) {
	await page.goto('/?place=n3233791134');
	await page.locator('article div.map').scrollIntoViewIfNeeded();
	return { see: page.getByRole('button', { name: 'See it in 3D' }), map: page.locator('section.map') };
}

test('the 3D map button says when it is on, and can be told from the map', async ({ page, browserName }) => {
	test.skip(browserName === 'firefox', 'no WebGL there');
	await page.goto('/?view=map');
	const deep = page.getByRole('button', { name: '3D map', exact: true }), turn = page.getByRole('button', { name: 'Turn' });
	await expect(deep).toHaveAttribute('aria-pressed', 'false');
	await expect(deep).toHaveCSS('border-top-color', INK);
	await deep.click();
	await expect(deep).toHaveAttribute('aria-pressed', 'true');
	// The mouse is still on it, and pointing at a pill changes its colour.
	await page.mouse.move(0, 0);
	// What is on has a deeper fill inside its ink edge. Solid ink is for the main button.
	await expect(deep).toHaveCSS('background-color', 'rgb(226, 218, 238)');
	// Turn does one thing each time, so it is never on or off, and keeps its edge after a press.
	await turn.click();
	await expect(turn).not.toHaveAttribute('aria-pressed');
	await expect(turn).toHaveCSS('border-top-color', INK);
	await deep.click();
	await expect(deep).toHaveAttribute('aria-pressed', 'false');
	await expect(turn).toBeHidden();
});

test('a place page flies down to its place and turns until a key is pressed', async ({ page, browserName }) => {
	test.skip(browserName === 'firefox', 'no WebGL there');
	const { see, map } = await small(page);
	await see.click();
	await expect(see).toHaveAttribute('aria-pressed', 'true');
	await expect(map).toHaveAttribute('data-turning', 'true');
	// Its cup stays in the middle.
	const box = (await map.boundingBox())!, cup = (await page.locator('.cup').boundingBox())!;
	expect(Math.abs(cup.x + cup.width / 2 - (box.x + box.width / 2))).toBeLessThan(3);
	expect(Math.abs(cup.y + cup.height / 2 - (box.y + box.height / 2))).toBeLessThan(3);
	await page.keyboard.press('Shift');
	await expect(map).not.toHaveAttribute('data-turning');
	await see.click();
	await expect(see).toHaveAttribute('aria-pressed', 'false');
});

test('left alone it goes round once and rests', async ({ page, browserName }) => {
	test.skip(browserName === 'firefox', 'no WebGL there');
	const { see, map } = await small(page);
	await see.click();
	await expect(map).toHaveAttribute('data-turning', 'true');
	// The flight, then the turn.
	await page.clock.fastForward(5000);
	await expect(map).toHaveAttribute('data-turning', 'true');
	await page.clock.fastForward(40_000);
	await expect(map).not.toHaveAttribute('data-turning');
	await expect(see).toHaveAttribute('aria-pressed', 'true');
});

test('somebody who asked for less motion gets the tilted view with no flight and no turn', async ({ page, browserName }) => {
	test.skip(browserName === 'firefox', 'no WebGL there');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const { see, map } = await small(page);
	await see.click();
	await expect(see).toHaveAttribute('aria-pressed', 'true');
	await expect(map).not.toHaveAttribute('data-turning');
});

test('one place brought into view on the big map can be flown to', async ({ page, browserName }) => {
	test.skip(browserName === 'firefox', 'no WebGL there');
	await page.goto('/?view=map');
	await expect(page.getByRole('button', { name: '3D map', exact: true })).toBeVisible();
	// A neighborhood with a single place in it.
	await page.getByLabel('Find a place or neighborhood').fill('Port Morris');
	await page.getByRole('option').first().click();
	const see = page.getByRole('button', { name: 'See it in 3D' });
	await expect(see).toBeVisible();
	await expect(page.getByRole('button', { name: '3D map', exact: true })).toBeHidden();
	await see.click();
	await expect(page.locator('section.map')).toHaveAttribute('data-turning', 'true');
	await page.mouse.wheel(0, -100);
	await expect(page.locator('section.map')).not.toHaveAttribute('data-turning');
	await expect(page.getByRole('button', { name: 'Turn' })).toBeVisible();
});
