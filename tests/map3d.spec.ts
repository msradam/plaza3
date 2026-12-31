import { expect, test } from './page.ts';

const INK = 'rgb(28, 20, 48)';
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
	await expect(deep).toHaveCSS('background-color', INK);
	// Turn does one thing each time, so it is never on or off, and keeps its edge after a press.
	await turn.click();
	await expect(turn).not.toHaveAttribute('aria-pressed');
	await expect(turn).toHaveCSS('border-top-color', INK);
	await deep.click();
	await expect(deep).toHaveAttribute('aria-pressed', 'false');
	await expect(turn).toBeHidden();
});
