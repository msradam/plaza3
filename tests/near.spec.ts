import { expect, look, open, test } from './page.ts';

const HERE = { latitude: 40.72917, longitude: -73.98713 };

test('a neighborhood to start from is dealt from and remembered, and neither it nor a location leaves the browser', async ({ page, context }) => {
	const sent: string[] = [];
	page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`));
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation(HERE);
	await open(page);
	const from = page.getByLabel('Start from');
	await expect(from).toHaveValue('');
	await from.selectOption('NoHo');
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await expect(page.locator('.plan')).toHaveText(/ in NoHo\.$/);
	await expect(page.locator('.step')).toContainText(/(\d\.\d miles from|Right in) the middle of NoHo/);
	await look(page);
	const was = page.url();
	await page.getByRole('button', { name: 'Try another place' }).click();
	await expect(page).not.toHaveURL(was);
	await expect(page.locator('.plan')).toHaveText(/ (in|near) NoHo\.$/);
	await look(page);
	await page.getByRole('button', { name: 'Anywhere in New York' }).click();
	await expect(page.getByRole('button', { name: 'Somewhere near NoHo' })).toBeVisible();
	await expect(page.locator('.plan')).not.toHaveText(/NoHo/);
	await open(page);
	await expect(from).toHaveValue('NoHo');
	await from.selectOption('me');
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await expect(page.locator('.plan')).toHaveText(/ (right by you|from you)\./);
	expect(await page.evaluate(() => localStorage.getItem('third-plaza:from'))).toBe('["me","nyc"]');
	expect(sent.length).toBeGreaterThan(5);
	expect(sent.filter((s) => /noho|40\.72|73\.98/i.test(s))).toEqual([]);
});
test('the device is asked where it is when they deal, never when the page opens, and a typed place comes first', async ({ page, context }) => {
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation(HERE);
	await page.addInitScript(() => {
		localStorage.setItem('third-plaza:from', '["me","nyc"]');
		const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
		navigator.geolocation.getCurrentPosition = (...a) => { document.documentElement.dataset.asked = '1'; real(...a); };
	});
	await open(page);
	await expect(page.getByLabel('Start from')).toHaveValue('me');
	await look(page);
	expect(await page.evaluate(() => document.documentElement.dataset.asked)).toBeUndefined();
	await page.getByLabel('What are you in the mood for?').fill('coffee in Harlem');
	await page.locator('form.wish button.pill:not(.white)').click();
	await expect(page.locator('.plan')).toHaveText(/^A cafe (in|near) Harlem\.$/);
	await open(page);
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await expect(page.locator('.plan')).toHaveText(/ (right by you|from you)\./);
	expect(await page.evaluate(() => document.documentElement.dataset.asked)).toBe('1');
});
test('a card names the street, with scripts or without', async ({ page }) => {
	await page.goto('/?go=n3785231766&try=bar-9');
	await expect(page.locator('.step')).toContainText('738 10th Avenue');
});
test('a later visit does not start with the places of the last one', async ({ page }) => {
	const three = async () => {
		await open(page);
		await page.getByLabel('Start from').selectOption('NoHo');
		await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
		const names: string[] = [];
		for (let i = 0; i < 3; i++) {
			await expect(page.locator('.step h2')).not.toHaveText(names.at(-1) ?? '');
			names.push(await page.locator('.step h2').innerText());
			await look(page);
			if (i < 2) await page.getByRole('button', { name: 'Try another place' }).click();
		}
		return names;
	};
	const first = await three(), second = await three();
	expect(second.filter((name) => first.includes(name))).toEqual([]);
	expect(await page.evaluate(() => JSON.parse(localStorage.getItem('third-plaza:dealt')!).length)).toBe(6);
});
test('"How this was picked" keeps its words from the moment the card is seen', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	const line = page.locator('.step summary');
	await line.scrollIntoViewIfNeeded();
	// It used to count down through the deal in the place of its words, and looked broken when caught half way. Nothing runs in it now.
	await expect(line).toHaveText('How this was picked');
	expect(await line.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
	await expect(line).toHaveAccessibleName('How this was picked');
});
