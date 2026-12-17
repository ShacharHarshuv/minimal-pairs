import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'minimal-pairs/0.2 (educational language-learning prototype)';
const HANGUL_WORD = /^[가-힣]+$/;

type AudioRow = { word: string; speaker: string; file: string; url: string };

async function api(params: Record<string, string>) {
	const qs = new URLSearchParams({ ...params, format: 'json', formatversion: '2' });
	const url = `${API}?${qs}`;
	for (let attempt = 0; attempt < 5; attempt++) {
		try {
			const res = await fetch(url, { headers: { 'User-Agent': UA } });
			if (!res.ok) throw new Error(String(res.status));
			return (await res.json()) as {
				query: Record<string, { title: string }[]>;
				continue?: Record<string, string>;
			};
		} catch (e) {
			console.error('retry', attempt, e);
			await new Promise((r) => setTimeout(r, 2000 + attempt * 3000));
		}
	}
	throw new Error('API failed: ' + url);
}

async function* paged(params: Record<string, string>, key: string) {
	let cont: Record<string, string> = {};
	for (;;) {
		const data = await api({ ...params, ...cont });
		yield* data.query[key] ?? [];
		if (!data.continue) break;
		cont = data.continue;
	}
}

function fileUrl(title: string) {
	const name = title.replace(/^File:/, '').replace(/ /g, '_');
	return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name)}`;
}

async function main() {
	const out: AudioRow[] = [];
	const ll = /^File:LL-Q9176 \(kor\)-(.+)-([^-]+)\.(wav|ogg|mp3|flac)$/i;
	let n = 0;
	for await (const m of paged(
		{
			action: 'query',
			list: 'categorymembers',
			cmtitle: 'Category:Lingua Libre pronunciation-kor',
			cmtype: 'file',
			cmlimit: '500'
		},
		'categorymembers'
	)) {
		n++;
		const mt = ll.exec(m.title);
		if (!mt) continue;
		const [, speaker, word] = mt;
		if (HANGUL_WORD.test(word!)) {
			out.push({ word: word!, speaker: speaker!, file: m.title, url: fileUrl(m.title) });
		}
	}
	console.error('Lingua Libre files:', n, 'hangul words:', out.length);

	const ko = /^File:Ko-([가-힣]+)\.(ogg|wav|mp3|oga|flac)$/i;
	let k = 0;
	for await (const img of paged(
		{ action: 'query', list: 'allimages', aiprefix: 'Ko-', ailimit: '500' },
		'allimages'
	)) {
		const mt = ko.exec(img.title);
		if (mt) {
			k++;
			out.push({ word: mt[1]!, speaker: 'Ko-*', file: img.title, url: fileUrl(img.title) });
		}
	}
	console.error('Ko- files:', k);

	fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
	const dest = path.join(ROOT, 'data', 'raw_audio.json');
	fs.writeFileSync(dest, JSON.stringify(out, null, 1), 'utf-8');
	console.error('total entries:', out.length, 'unique words:', new Set(out.map((o) => o.word)).size);
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});