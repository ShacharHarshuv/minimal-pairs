import { expect, test, type Page } from '@playwright/test';

/** Half a second of silence, so the tests need neither Commons nor the CDN. */
function silence() {
	const samples = 4000;
	const wav = Buffer.alloc(44 + samples, 128);
	wav.write('RIFF', 0);
	wav.writeUInt32LE(36 + samples, 4);
	wav.write('WAVEfmt ', 8);
	wav.writeUInt32LE(16, 16);
	wav.writeUInt16LE(1, 20); // PCM
	wav.writeUInt16LE(1, 22); // mono
	wav.writeUInt32LE(8000, 24);
	wav.writeUInt32LE(8000, 28);
	wav.writeUInt16LE(1, 32);
	wav.writeUInt16LE(8, 34);
	wav.write('data', 36);
	wav.writeUInt32LE(samples, 40);
	return wav;
}

test.beforeEach(async ({ page }) => {
	await page.route(
		(url) => /\.(mp3|ogg|oga|wav)$/i.test(url.pathname),
		(route) => route.fulfill({ contentType: 'audio/wav', body: silence() })
	);
	// Every pair, also those read by two people.
	await page.addInitScript(() =>
		localStorage.setItem('mp-prefs', JSON.stringify({ level: 'all', where: 'any', voice: 'any' }))
	);
});

/** What a learner sees on the two cards: letters in the accent color are in brackets. */
const cards = (page: Page) =>
	page.locator('main button:has(span[lang])').evaluateAll((buttons) =>
		buttons.map((b) => {
			const accent = getComputedStyle(b.querySelector('em')!).color;
			const plain = getComputedStyle(b.querySelector('span[lang]')!).color;
			if (accent === plain) throw new Error('the highlight is not visible');
			const mark = (el: Element, tag: string) =>
				[...el.childNodes]
					.filter((n) => n.nodeType !== Node.COMMENT_NODE)
					.map((n) => (n.nodeName === tag ? `[${n.textContent}]` : n.textContent!.trim()))
					.join('')
					.replaceAll('][', '');
			const word = b.querySelector('span[lang]')!;
			return { word: mark(word, 'EM'), ipa: mark(word.nextElementSibling!, 'B') };
		})
	);

/** Plays rounds until the drill shows the pair, as a learner would. */
async function findPair(page: Page, drill: string, words: [string, string]) {
	await page.goto(`/?drill=${drill}`);
	const plain = (s: string) => s.replace(/[[\]]/g, '');
	const wanted = [...words].map(plain).sort().join();
	const seen: string[] = [];
	for (let round = 0; round < 150; round++) {
		await expect(page.getByText('Which word did you hear?')).toBeVisible();
		const shown = await cards(page);
		const now = shown.map((c) => plain(c.word)).sort().join();
		if (now === wanted) return shown;
		seen.push(now);
		await page.keyboard.press('1');
		await expect(page.getByText('Tap either word to compare them.')).toBeVisible();
		await page.keyboard.press('Enter');
	}
	throw new Error(`${wanted} never came up; saw ${seen.join(' | ')}`);
}

const CASES: [drill: string, words: [string, string], ipa: [string, string]][] = [
	['de-ich-sch', ['Kir[ch]e', 'Kir[sch]e'], ['/ˈkɪʁ[ç]ə/', '/ˈkɪr[ʃ]ə/']],
	['de-a-long-short', ['B[ah]n', 'B[a]nn'], ['/b[aː]n/', '/b[a]n/']],
	['de-i-long-short', ['M[ie]te', 'M[i]tte'], ['/ˈm[iː]tə/', '/ˈm[ɪ].tə/']],
	['en-i-ih', ['b[ea]t', 'b[i]t'], ['/b[i]t/', '/b[ɪ]t/']],
	['en-dh-d', ['[th]eir', '[d]are'], ['/[ð]ɛɹ/', '/[d]ɛɹ/']],
	['en-n-ng', ['to[n]', 'to[ngue]'], ['/tʌ[n]/', '/tʌ[ŋ]/']],
	['es-r-rr', ['ama[r]a', 'ama[rr]a'], ['[aˈma.[ɾ]a]', '[aˈma.[r]a]']]
];

for (const [drill, words, ipa] of CASES)
	test(`${drill}: ${words.join(' / ')}`, async ({ page }) => {
		const shown = await findPair(page, drill, words);
		expect(shown.map((c) => c.word).sort()).toEqual([...words].sort());
		expect(shown.map((c) => c.ipa).sort()).toEqual([...ipa].sort());
	});

test('ko-n-ng-coda: colors the one syllable that differs', async ({ page }) => {
	await page.goto('/?drill=n-ng-coda');
	await expect(page.getByText('Which word did you hear?')).toBeVisible();
	const [a, b] = (await cards(page)).map((c) => c.word);
	expect(a).toMatch(/\[[가-힣]\]/);
	expect(a).not.toBe(b);
	expect(a!.replace(/\[.\]/, '[]')).toBe(b!.replace(/\[.\]/, '[]'));
});
