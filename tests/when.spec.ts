import { readFileSync } from 'node:fs';
import { expect, look, open, test } from './page.ts';

test('picking a time makes a calendar file here, and sends nothing', async ({ page }) => {
	await open(page);
	await page.locator('form.wish button.pill:not(.white)').click();
	await page.waitForURL(/go=/);
	await look(page);
	const place = await page.locator('.step h2').innerText(), line = await page.locator('.card h1').innerText();
	await expect(page.getByRole('group', { name: 'When?' })).toHaveCount(0);
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await page.waitForURL(/card=1/);
	const when = page.getByRole('group', { name: 'When?' });
	await expect(when.getByRole('button', { name: 'Now' })).toHaveAttribute('aria-pressed', 'true');
	await when.getByRole('button', { name: 'Another day' }).click();
	const times = when.locator('.times button');
	expect(await times.count()).toBeGreaterThan(0);
	expect(await times.count()).toBeLessThanOrEqual(3);
	await page.waitForLoadState('networkidle');
	const sent: string[] = [];
	page.on('request', (r) => { if (!r.url().startsWith('blob:')) sent.push(r.url()); });
	const says = await times.first().innerText(), coming = page.waitForEvent('download');
	await times.first().click();
	const file = await coming, text = readFileSync((await file.path())!, 'utf8').replace(/\r\n /g, '');
	expect(file.suggestedFilename()).toBe('little-plan.ics');
	expect(text).toContain('DTSTART;TZID=America/New_York:');
	expect(text).toContain('TRIGGER:-PT30M');
	expect(text).toContain('Hours may change');
	expect(text).toContain(`SUMMARY:${place.replace(/[\\;,]/g, '\\$&')}`);
	expect(text).toContain(line.replace(/[\\;,]/g, '\\$&'));
	expect(text).toMatch(/URL:http.+[?&]go=/);
	await expect(when.getByRole('status')).toContainText(says);
	await page.waitForTimeout(500);
	expect(sent).toEqual([]);
	// It is still there after a reload, and Now takes it away.
	await page.reload();
	await expect(when.getByRole('status')).toContainText(`You picked ${says}.`);
	const again = page.waitForEvent('download');
	await when.getByRole('button', { name: 'Get the calendar file' }).click();
	expect((await again).suggestedFilename()).toBe('little-plan.ics');
	const card = page.url();
	await page.goto('/?view=saved');
	await expect(page.locator('.plans li')).toContainText(says);
	await page.goto(card);
	await when.getByRole('button', { name: 'Now' }).click();
	await expect(when.getByRole('status')).toBeEmpty();
	// Finishing says so where it can be seen, and then gets out of the way.
	await page.getByRole('button', { name: 'Finish with this plan' }).click();
	await expect(page.locator('main > .gone')).toBeInViewport();
	await expect(page.locator('main > .gone')).toHaveCount(0, { timeout: 7000 });
});
test('today shows the plan for today, with its time, and not an older one', async ({ page }) => {
	await open(page);
	await page.evaluate(() => { const at = Date.now(), one = (id: string, more: object) => ({ id, place: id.split('@')[1], text: `Line ${id}`, at: at - 9e7, ...more }); localStorage.setItem('third-plaza:plans', JSON.stringify([one('cafe-1@n4762031974', { on: at - 1_800_000 }), one('cafe-2@n4762031974', {})])); });
	await page.goto('/');
	await expect(page.locator('.going')).toContainText(/Line cafe-1@.+Today, /);
	await expect(page.locator('.ask')).toHaveCount(0);
});
