<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { Pair, Prefs, Round, WordSide } from '#lib/pairs.ts';
	import {
		buildPool,
		chanceCorrected,
		makeSides,
		shuffle,
		syllableChars
	} from '#lib/quiz.ts';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const drill = $derived(data.drill);
	const pairsData = $derived(data.data);
	const [contrastA, contrastB] = $derived(pairsData.contrast);

	let levelFilter = $state<'all' | 'easy'>('all');
	let whereFilter = $state<'any' | 'initial'>('any');
	const prefs = $derived<Prefs>({ level: levelFilter, where: whereFilter });
	let pool = $state<Pair[]>([]);
	let deck = $state<Pair[]>([]);
	let cur = $state<Round | null>(null);
	let score = $state({ right: 0, total: 0 });
	let hint = $state('Loading words…');
	let loadError = $state<string | null>(null);
	let fbPop = $state(false);

	let audioEl = $state<HTMLAudioElement | null>(null);
	let playingCard = $state<number | null>(null);
	let playPulsing = $state(false);
	let lastDigitPick = 0;

	const pct = $derived(score.total ? Math.round((score.right / score.total) * 100) : null);
	const adj = $derived(chanceCorrected(score.right, score.total));
	const done = $derived(cur?.answer != null);
	const verdict = $derived(
		cur?.answer != null
			? cur.sides[cur.answer]!.key === cur.target
				? 'ok'
				: 'bad'
			: null
	);

	function readPrefs() {
		try {
			const raw = localStorage.getItem('mp-prefs');
			if (!raw) return;
			const p = JSON.parse(raw) as Prefs;
			if (p.level) levelFilter = p.level;
			if (p.where) whereFilter = p.where;
		} catch {
			/* ignore */
		}
		if (!page.url.searchParams.get('drill')) {
			try {
				const saved = localStorage.getItem('mp-drill');
				if (saved && saved !== drill.id) {
					goto(`?drill=${saved}`, { replaceState: true, refreshAll: true });
				}
			} catch {
				/* ignore */
			}
		}
	}

	function savePrefs() {
		try {
			localStorage.setItem('mp-prefs', JSON.stringify({ level: levelFilter, where: whereFilter }));
		} catch {
			/* ignore */
		}
	}

	function rebuildPool() {
		pool = buildPool(pairsData, prefs);
		deck = [];
		cur = null;
	}

	function pairKey(p: Pair, contrast: [string, string] = pairsData.contrast) {
		const [a, b] = contrast;
		const wa = (p[a] as WordSide | undefined)?.word;
		const wb = (p[b] as WordSide | undefined)?.word;
		if (!wa || !wb) return '';
		return `${wa}\0${wb}`;
	}

	function drawPair(): Pair | undefined {
		if (!deck.length) deck = shuffle(pool.slice());
		let p = deck.pop()!;
		const prev = untrack(() => cur?.pair);
		const prevKey = prev ? pairKey(prev) : '';
		if (prevKey && pairKey(p) === prevKey && pool.length > 1) {
			deck.unshift(p);
			p = deck.pop()!;
		}
		return p;
	}

	function stopped() {
		playPulsing = false;
		playingCard = null;
	}

	function play(src: string, cardIdx: number | null = null) {
		if (!audioEl) return;
		audioEl.pause();
		audioEl.src = src;
		playingCard = cardIdx;
		playPulsing = cardIdx === null;
		audioEl.play().catch(() => {
			hint = 'Tap the speaker to listen.';
			stopped();
		});
	}

	function targetSide() {
		const r = cur;
		return r?.sides.find((s) => s.key === r.target);
	}

	function playTarget() {
		const t = targetSide();
		if (t) play(t.src);
	}

	function setBanner(ok: boolean | null) {
		if (ok === null) return;
		fbPop = false;
		queueMicrotask(() => {
			fbPop = true;
		});
	}

	function newRound() {
		const p = drawPair();
		if (!p) {
			hint = 'No pairs match these settings.';
			cur = null;
			return;
		}
		cur = {
			pair: p,
			target: Math.random() < 0.5 ? contrastA : contrastB,
			sides: makeSides(p, pairsData.contrast),
			answer: null
		};
		setBanner(null);
		hint = 'Which word did you hear?';
		playTarget();
	}

	function choose(i: number) {
		if (!cur) return;
		if (cur.answer != null) {
			play(cur.sides[i]!.src, i);
			return;
		}
		cur = { ...cur, answer: i };
		const chosen = cur.sides[i]!;
		const ok = chosen.key === cur.target;
		score = { right: score.right + (ok ? 1 : 0), total: score.total + 1 };
		if (!ok) deck.splice(Math.max(0, deck.length - 4), 0, cur.pair);
		setBanner(ok);
		play(chosen.src, i);
		hint = 'Tap either word to compare them.';
	}

	function onPrefChange() {
		savePrefs();
	}

	function onDrillChange(id: string) {
		try {
			localStorage.setItem('mp-drill', id);
		} catch {
			/* ignore */
		}
		score = { right: 0, total: 0 };
		goto(`?drill=${id}`, { refreshAll: true });
	}

	function digitCardIndex(e: KeyboardEvent): number | null {
		if (/^(?:Digit|Numpad)[12]$/.test(e.code)) return e.code.endsWith('1') ? 0 : 1;
		if (e.keyCode === 49 || e.keyCode === 97) return 0;
		if (e.keyCode === 50 || e.keyCode === 98) return 1;
		if (e.key === '1' || e.key === '2') return (e.key === '1' ? 0 : 1);
		return null;
	}

	function tryDigitPick(e: KeyboardEvent) {
		const ci = digitCardIndex(e);
		if (ci === null || !cur) return;
		const now = performance.now();
		if (now - lastDigitPick < 80) return;
		lastDigitPick = now;
		e.preventDefault();
		e.stopImmediatePropagation();
		choose(ci);
	}

	function keyChordBlocked(e: KeyboardEvent, target: EventTarget | null) {
		return (
			(target instanceof HTMLSelectElement) ||
			e.metaKey ||
			e.ctrlKey ||
			e.altKey
		);
	}

	function onKeydown(e: KeyboardEvent) {
		if (keyChordBlocked(e, e.target)) return;
		if (e.key === 'ArrowLeft') {
			if (!cur) return;
			e.preventDefault();
			choose(0);
			return;
		}
		if (e.key === 'ArrowRight') {
			if (!cur) return;
			e.preventDefault();
			choose(1);
			return;
		}
		tryDigitPick(e);
		if (e.key === ' ' || e.key === 'r') {
			e.preventDefault();
			cur ? playTarget() : newRound();
		} else if (e.key === 'Enter' || e.key === 'n') {
			if (!cur) return;
			e.preventDefault();
			if (cur.answer != null) newRound();
			else playTarget();
		}
	}

	$effect(() => {
		if (typeof window === 'undefined') return;
		drill.id;
		pairsData;
		levelFilter;
		whereFilter;
		untrack(() => {
			try {
				loadError = null;
				rebuildPool();
				newRound();
			} catch (e) {
				loadError = e instanceof Error ? e.message : 'unknown error';
				hint = `Could not load the word list (${loadError}).`;
				cur = null;
			}
		});
	});

	onMount(() => {
		readPrefs();

		const keydown = (e: KeyboardEvent) => onKeydown(e);
		const keyup = (e: KeyboardEvent) => {
			if (keyChordBlocked(e, e.target)) return;
			tryDigitPick(e);
		};
		window.addEventListener('keydown', keydown, true);
		window.addEventListener('keyup', keyup, true);
		return () => {
			window.removeEventListener('keydown', keydown, true);
			window.removeEventListener('keyup', keyup, true);
		};
	});
</script>

<svelte:head>
	<title>{drill.heading} minimal pairs</title>
	<meta
		name="description"
		content="Korean minimal-pair listening drill with native-speaker audio from the Basic Korean Dictionary."
	/>
</svelte:head>

<!-- svelte-ignore a11y_media_has_caption -->
<audio
	bind:this={audioEl}
	preload="auto"
	class="sr-only"
	onended={stopped}
	onerror={stopped}
></audio>

<div class="flex min-h-full flex-col">
	<header class="bg-[var(--stage)] px-[max(5vw,16px)] pb-9 pt-[18px] text-[var(--stage-ink)]">
		<div class="mx-auto max-w-[860px]">
			<div class="flex flex-wrap items-baseline justify-between gap-2 gap-x-5">
				<h1 class="m-0 font-[family-name:var(--font-display)] text-[clamp(32px,6vw,48px)] leading-[1.05] font-extrabold">
					{drill.heading}
					<small class="mt-1.5 block text-base font-medium opacity-80">{drill.blurb}</small>
				</h1>
				<div class="flex gap-[18px] text-[15px] opacity-95" aria-live="polite">
					<div>
						<b class="block font-[family-name:var(--font-display)] text-[22px] leading-none font-extrabold"
							>{score.right}/{score.total}</b
						>
					</div>
					<div>
						<b class="block font-[family-name:var(--font-display)] text-[22px] leading-none font-extrabold"
							>{pct ?? '—'}</b
						>%
					</div>
					<div>
						<b class="block font-[family-name:var(--font-display)] text-[22px] leading-none font-extrabold"
							>{adj ?? '—'}</b
						>corrected
					</div>
				</div>
			</div>
			<div class="mt-[22px] flex flex-col items-center gap-2.5">
				<button
					type="button"
					class="grid aspect-square w-[clamp(110px,22vw,148px)] cursor-pointer place-items-center rounded-full border-0 bg-[var(--accent)] text-white shadow-[0_10px_0_rgba(0,0,0,0.22)] transition-transform active:translate-y-1 active:shadow-[0_6px_0_rgba(0,0,0,0.22)] {playPulsing
						? 'animate-pulse'
						: ''}"
					aria-label="Play the word again"
					onclick={() => (cur ? playTarget() : newRound())}
				>
					<svg viewBox="0 0 24 24" fill="currentColor" class="h-[46%] w-[46%]" aria-hidden="true">
						<path d="M4 9v6h4l5 4.5V4.5L8 9H4z" />
						<path
							d="M16 8.5a5 5 0 0 1 0 7"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
						/>
						<path
							d="M18.5 6a8.5 8.5 0 0 1 0 12"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
						/>
					</svg>
				</button>
				<p class="m-0 text-center text-[15px] opacity-90">{hint}</p>
			</div>
		</div>
	</header>

	<main class="flex-1 px-[max(5vw,16px)] py-7 pb-6">
		<div class="mx-auto max-w-[860px]">
			{#if cur}
				<div class="grid grid-cols-2 gap-[clamp(12px,3vw,24px)]">
					{#each cur.sides as side, i (side.key + side.word)}
						{@const cls =
							!done ? '' : side.key === cur.target ? 'ok' : i === cur.answer ? 'bad' : ''}
						<button
							type="button"
							class="relative flex min-h-[170px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[18px] border-[3px] border-[var(--line)] bg-[var(--card)] px-3 pt-[22px] pb-[18px] text-center transition-[border-color,transform] hover:border-[var(--stage)] active:scale-[0.98] max-[520px]:min-h-[140px] {cls ===
							'ok'
								? 'border-[var(--ok)] bg-[var(--ok-bg)]'
								: ''} {cls === 'bad' ? 'border-[var(--bad)] bg-[var(--bad-bg)]' : ''} {playingCard ===
							i
								? 'shadow-[0_0_0_4px_var(--accent)]'
								: ''}"
							aria-label={side.word}
							onclick={() => choose(i)}
						>
							<span class="absolute top-2.5 left-3.5 text-[13px] text-[var(--mute)]">{i + 1}</span>
							<span
								class="font-[family-name:var(--font-display)] text-[clamp(40px,9vw,68px)] leading-[1.1] font-extrabold tracking-wide"
								lang="ko"
							>
								{#each syllableChars(side.word, cur.pair.position) as { ch, highlight }, j (j)}
									{#if highlight}<em class="not-italic text-[var(--accent)]">{ch}</em>{:else}{ch}{/if}
								{/each}
							</span>
							<span
								class="font-semibold tracking-wide text-[var(--mute)] text-[clamp(22px,5vw,32px)] leading-snug [&_b]:font-extrabold [&_b]:text-[var(--accent)]"
							>
								{@html side.ipa ?? `[${side.pron}]`}
							</span>
							<span class="min-h-[1.5em] text-[17px] text-[var(--mute)]">
								{side.glosses[0] ?? ''}
							</span>
							{#if done}
								<span class="flex items-center gap-1.5 text-[13px] text-[var(--mute)]">
									<svg viewBox="0 0 24 24" fill="currentColor" class="h-4 w-4" aria-hidden="true">
										<path d="M4 9v6h4l5 4.5V4.5L8 9H4z" />
										<path
											d="M16 8.5a5 5 0 0 1 0 7"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
										/>
									</svg>
									tap to hear
								</span>
							{/if}
						</button>
					{/each}
				</div>
			{/if}

			<div
				class="mt-5 flex min-h-24 flex-wrap items-center justify-between gap-3 gap-x-5 rounded-[18px] border-[3px] border-dashed border-[var(--line)] p-4 px-5 {verdict ===
				'ok'
					? 'animate-[pop_0.25s_ease-out] border-0 bg-[light-dark(#0f7a50,#178a5c)] text-white'
					: ''} {verdict === 'bad'
					? 'animate-[pop_0.25s_ease-out] border-0 bg-[light-dark(#c62e1f,#c43a2a)] text-white'
					: ''} {fbPop ? '' : ''}"
				style:animation={verdict && fbPop ? undefined : verdict ? 'none' : undefined}
			>
				<div class="min-w-[280px] flex-1" aria-live="polite">
					{#if verdict === 'ok'}
						<div
							class="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-[clamp(28px,5vw,38px)] leading-tight font-extrabold"
						>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" class="size-[1em] shrink-0" aria-hidden="true"
								><path d="M4 12.5l5 5L20 6.5" stroke-linecap="round" stroke-linejoin="round" /></svg
							>
							Correct!
						</div>
					{:else if verdict === 'bad'}
						<div
							class="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-[clamp(28px,5vw,38px)] leading-tight font-extrabold"
						>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" class="size-[1em] shrink-0" aria-hidden="true"
								><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" /></svg
							>
							Wrong
						</div>
					{/if}
					<p class="m-0 mt-1 text-[17px] {verdict ? '' : 'text-[var(--mute)]'}">
						{verdict ? '' : 'Pick the word you heard.'}
					</p>
				</div>
				<button
					type="button"
					class="min-h-[52px] cursor-pointer rounded-xl border-0 px-7 font-semibold disabled:cursor-default disabled:opacity-35 {verdict
						? 'bg-white text-[#121624]'
						: 'bg-[var(--stage)] text-white'}"
					disabled={!done}
					onclick={newRound}
				>
					Next word
				</button>
			</div>

			<div
				class="mt-7 flex flex-wrap items-center gap-2.5 gap-x-6 border-t border-[var(--line)] pt-[18px] text-[15px] text-[var(--mute)]"
			>
				<label class="flex items-center gap-2">
					Drill
					<select
						class="min-h-11 rounded-[10px] border border-[var(--line)] bg-[var(--card)] px-2.5 text-base"
						value={drill.id}
						onchange={(e) => onDrillChange(e.currentTarget.value)}
					>
						{#each data.drills as d (d.id)}
							<option value={d.id}>{d.heading}</option>
						{/each}
					</select>
				</label>
				<label class="flex items-center gap-2">
					Words
					<select
						class="min-h-11 rounded-[10px] border border-[var(--line)] bg-[var(--card)] px-2.5 text-base"
						bind:value={levelFilter}
						onchange={onPrefChange}
					>
						<option value="all">All levels</option>
						<option value="easy">Beginner and intermediate</option>
					</select>
				</label>
				<label class="flex items-center gap-2">
					Contrast
					<select
						class="min-h-11 rounded-[10px] border border-[var(--line)] bg-[var(--card)] px-2.5 text-base"
						bind:value={whereFilter}
						onchange={onPrefChange}
					>
						<option value="any">Anywhere in the word</option>
						<option value="initial">At the start of the word</option>
					</select>
				</label>
				<span>{pool.length} pairs</span>
				<span class="ml-auto max-[520px]:hidden">
					<kbd
						class="rounded-[5px] border border-[var(--line)] border-b-2 px-[5px] py-0.5 font-mono text-[13px]"
						>1</kbd
					>
					<kbd
						class="rounded-[5px] border border-[var(--line)] border-b-2 px-[5px] py-0.5 font-mono text-[13px]"
						>2</kbd
					>
					choose ·
					<kbd
						class="rounded-[5px] border border-[var(--line)] border-b-2 px-[5px] py-0.5 font-mono text-[13px]"
						>Space</kbd
					>
					replay ·
					<kbd
						class="rounded-[5px] border border-[var(--line)] border-b-2 px-[5px] py-0.5 font-mono text-[13px]"
						>Enter</kbd
					>
					replay / next
				</span>
			</div>
		</div>
	</main>

	<footer class="px-[max(5vw,16px)] py-3.5 pb-5 text-[13px] text-[var(--mute)]">
		<div class="mx-auto max-w-[860px]">
			Words, pronunciations and native-speaker recordings:
			<a class="text-inherit" href="https://krdict.korean.go.kr/">한국어기초사전 (Basic Korean Dictionary)</a
			>, National Institute of Korean Language, licensed
			<a class="text-inherit" href="https://creativecommons.org/licenses/by-sa/2.0/kr/">CC BY-SA 2.0 KR</a
			>.
		</div>
	</footer>
</div>

<style>
	@keyframes pop {
		from {
			transform: scale(0.96);
			opacity: 0.4;
		}
	}
</style>