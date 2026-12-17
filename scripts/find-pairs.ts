import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { onsetSwaps } from './lib/hangul.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A = 'ㅂ';
const B = 'ㅍ';

async function main() {
	const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'raw_audio.json'), 'utf-8')) as {
		word: string;
		url: string;
		speaker: string;
		file: string;
	}[];
	const audio = new Map<string, { url: string; speaker: string; file: string }[]>();
	for (const r of raw) {
		const list = audio.get(r.word) ?? [];
		list.push({ url: r.url, speaker: r.speaker, file: r.file });
		audio.set(r.word, list);
	}

	const pairs: Record<string, unknown>[] = [];
	for (const w of [...audio.keys()].sort()) {
		for (const [i, other] of onsetSwaps(w, A, B)) {
			if (audio.has(other)) {
				pairs.push({
					position: i,
					[A]: w,
					[B]: other,
					audio: { [w]: audio.get(w), [other]: audio.get(other) }
				});
			}
		}
	}

	const lexPaths = process.argv.slice(2);
	if (lexPaths.length) {
		const lex = new Set<string>();
		for (const p of lexPaths) {
			for (const line of fs.readFileSync(p, 'utf-8').split(/\r?\n/)) {
				const t = line.trim();
				if (t) lex.add(t);
			}
		}
		const missing = new Set<string>();
		for (const w of audio.keys()) {
			for (const [_, o] of [...onsetSwaps(w, A, B), ...onsetSwaps(w, B, A)]) {
				if (lex.has(o) && !audio.has(o)) missing.add(`${w}/${o}`);
			}
		}
		console.error(`${missing.size} pairs where only one side has audio`);
	}

	const dest = path.join(ROOT, 'data', 'commons-pairs.json');
	fs.writeFileSync(dest, JSON.stringify({ contrast: [A, B], pairs }, null, 1), 'utf-8');
	console.error(
		`${pairs.length} pairs:`,
		pairs.map((p) => `${p[A]}/${p[B]}`).join(', ')
	);
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});