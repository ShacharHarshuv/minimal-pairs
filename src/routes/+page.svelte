<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { drillById, languageById, languages } from '../../languages/index.ts';
	import { exampleText } from '../../languages/ipa-drills.ts';
	import { audioUrls } from '#lib/audio.ts';
	import { flagUrl } from '#lib/flags.ts';
	import type { Pair, Prefs, Round, WordSide } from '#lib/pairs.ts';
	import { fitText } from '#lib/fit-text.ts';
	import {
		buildPool,
		chanceCorrected,
		makeSides,
		shuffle,
		speakersOf,
		syllableChars,
		withoutBelow
	} from '#lib/quiz.ts';
	import { readStored, writeStored } from '#lib/storage.ts';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import HeaderPicker from '#lib/HeaderPicker.svelte';
	import { belowBaseline } from '#lib/below-baseline.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const language = $derived(data.language);
	const drill = $derived(data.drill);
	const languageOptions = languages.map((l) => ({
		value: l.id,
		label: l.name,
		icon: flagUrl(l.id)
	}));
	const drillOptions = $derived(
		language.drills.map((d) => ({ value: d.id, label: d.heading, detail: d.example && exampleText(d.example) }))
	);
	const pairsData = $derived(data.data);
	const speakers = $derived(speakersOf(pairsData));
	const [contrastA, contrastB] = $derived(pairsData.contrast);

	let levelFilter = $state<'all' | 'easy'>('all');
	let whereFilter = $state<'any' | 'initial'>('any');
	let voiceFilter = $state<'same' | 'any'>('same');
	const prefs = $derived<Prefs>({ level: levelFilter, where: whereFilter, voice: voiceFilter });
	// Only offer the choice where this drill has pairs read by two different people.
	const hasMixedVoices = $derived(pairsData.pairs.some((p) => p.sameSpeaker === false));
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

	const pct = $derived(score.total ? Math.round((score.right / score.total) * 100) : null);
	const adj = $derived(chanceCorrected(score.right, score.total));
	const done = $derived(cur?.answer != null);
	// Group sides that share the same author and license so the credit is written once.
	const creditGroups = $derived.by(() => {
		const groups: { credit: NonNullable<Round['sides'][number]['credit']>; sides: any[] }[] = [];
		for (const side of cur?.sides ?? []) {
			if (!side.credit) continue;
			const g = groups.find(
				(x) => x.credit.author === side.credit!.author && x.credit.license === side.credit!.license
			);
			if (g) g.sides.push(side);
			else groups.push({ credit: side.credit, sides: [side] });
		}
		return groups;
	});
	const verdict = $derived(
		cur?.answer != null
			? cur.sides[cur.answer]!.key === cur.target
				? 'ok'
				: 'bad'
			: null
	);

	function readPrefs() {
		try {
			const p = JSON.parse(readStored('mp-prefs') ?? '{}') as Prefs;
			if (p.level) levelFilter = p.level;
			if (p.where) whereFilter = p.where;
			if (p.voice) voiceFilter = p.voice;
		} catch {
			/* ignore */
		}
		const params = page.url.searchParams;
		if (params.has('drill')) return;
		const lang = languageById(params.get('lang') ?? readStored('mp-lang')) ?? language;
		const saved = savedDrill(lang.id);
		if (saved !== drill.id) select(lang.id, saved, true);
	}

	/** Last drill used in a language, or its first one. */
	function savedDrill(langId: string) {
		const lang = languageById(langId)!;
		// Before there were languages, the (Korean) drill was stored as mp-drill.
		const id =
			readStored(`mp-drill:${langId}`) ?? (langId === 'ko' ? readStored('mp-drill') : null);
		return drillById(id, lang)?.drill.id ?? lang.drills[0]!.id;
	}

	function select(langId: string, drillId: string, replaceState = false) {
		goto(`?lang=${langId}&drill=${drillId}`, { replaceState, refreshAll: true });
	}

	function savePrefs() {
		writeStored('mp-prefs', JSON.stringify({ level: levelFilter, where: whereFilter, voice: voiceFilter }));
	}

	function rebuildPool() {
		pool = buildPool(pairsData, prefs, language.filters);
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

	let playId = 0;

	/** Resolves false only when no URL for the clip could be loaded. */
	async function play(src: string, cardIdx: number | null = null): Promise<boolean> {
		if (!audioEl) return true;
		const id = ++playId;
		audioEl.pause();
		for (const url of audioUrls(src, language)) {
			audioEl.src = url;
			playingCard = cardIdx;
			playPulsing = cardIdx === null;
			try {
				await audioEl.play();
				return true;
			} catch (e) {
				if (id !== playId) return true; // another clip took over
				stopped();
				// Autoplay is blocked until the first tap; another URL won't help.
				if (e instanceof DOMException && e.name === 'NotAllowedError') {
					hint = 'Tap the speaker to listen.';
					return true;
				}
			}
		}
		hint = 'This recording could not be loaded.';
		return false;
	}

	/** A pair whose recording won't load is taken out for this session and another is drawn. */
	function dropBroken(p: Pair) {
		pool = pool.filter((x) => x !== p);
		deck = deck.filter((x) => x !== p);
		newRound();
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
		const t = targetSide();
		if (t)
			play(t.src).then((ok) => {
				if (!ok && cur?.pair === p && cur.answer == null) dropBroken(p);
			});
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
		writeStored('mp-lang', language.id);
		writeStored(`mp-drill:${language.id}`, id);
		score = { right: 0, total: 0 };
		select(language.id, id);
	}

	function onLanguageChange(id: string) {
		writeStored('mp-lang', id);
		score = { right: 0, total: 0 };
		select(id, savedDrill(id));
	}

	/** Card for the 1/2 keys (top row or numpad), judged by physical key so any layout or IME works. */
	function digitCardIndex(e: KeyboardEvent): number | null {
		if (e.code === 'Digit1' || e.code === 'Numpad1' || e.key === '1') return 0;
		if (e.code === 'Digit2' || e.code === 'Numpad2' || e.key === '2') return 1;
		return null;
	}

	function keyChordBlocked(e: KeyboardEvent, target: EventTarget | null) {
		return (
			(target instanceof HTMLSelectElement) ||
			(target instanceof HTMLButtonElement &&
				target.closest('[role="listbox"]') != null) ||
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
		const ci = digitCardIndex(e);
		if (ci !== null) {
			if (!cur) return;
			e.preventDefault();
			if (!e.repeat) choose(ci);
			return;
		}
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
		voiceFilter;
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
		window.addEventListener('keydown', keydown, true);
		return () => window.removeEventListener('keydown', keydown, true);
	});
</script>

<svelte:head>
	<title>{drill.heading} {language.name} minimal pairs</title>
	<meta name="description" content={language.description} />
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
	<header
		class="bg-[var(--stage)] px-[max(5vw,16px)] pb-9 pt-[18px] text-[var(--stage-ink)] max-[520px]:pb-5 max-[520px]:pt-3.5"
	>
		<div class="mx-auto max-w-[860px]">
			<div class="flex flex-wrap items-baseline justify-between gap-2 gap-x-5">
				<div class="min-w-0 flex-1 basis-[280px]">
					<div class="flex items-center gap-1.5">
						<HeaderPicker
							variant="icon"
							label="Language"
							options={languageOptions}
							value={language.id}
							onchange={onLanguageChange}
						/>
						<HeaderPicker
							variant="title"
							label="Drill"
							options={drillOptions}
							value={drill.id}
							onchange={onDrillChange}
						/>
					</div>
					<p class="m-0 mt-1.5 text-base font-medium opacity-80">{drill.blurb}</p>
					<div class="m-0 mt-1 flex flex-wrap items-center gap-x-2 text-[14px] text-[var(--stage-ink)]">
						{#if language.filters.includes('level')}
							<HeaderPicker
								label="Word level"
								options={[
									{ value: 'all', label: 'All levels' },
									{ value: 'easy', label: 'Beginner & intermediate' }
								]}
								value={levelFilter}
								onchange={(v) => {
									levelFilter = v as typeof levelFilter;
									onPrefChange();
								}}
							/>
							<span class="opacity-75" aria-hidden="true">·</span>
						{/if}
						{#if language.filters.includes('position')}
							<HeaderPicker
								label="Contrast position"
								options={[
									{ value: 'any', label: 'Anywhere in word' },
									{ value: 'initial', label: 'Word-initial' }
								]}
								value={whereFilter}
								onchange={(v) => {
									whereFilter = v as typeof whereFilter;
									onPrefChange();
								}}
							/>
							<span class="opacity-75" aria-hidden="true">·</span>
						{/if}
						{#if language.filters.includes('voice') && hasMixedVoices}
							<HeaderPicker
								label="Voices"
								options={[
									{ value: 'same', label: 'Same voice in each pair' },
									{ value: 'any', label: 'Any voices' }
								]}
								value={voiceFilter}
								onchange={(v) => {
									voiceFilter = v as typeof voiceFilter;
									onPrefChange();
								}}
							/>
							<span class="opacity-75" aria-hidden="true">·</span>
						{/if}
						<span class="font-medium opacity-80">{pool.length} pairs</span>
					</div>
				</div>
				<div
					class="flex gap-[18px] text-[15px] opacity-95 max-[520px]:w-full max-[520px]:gap-3 max-[520px]:text-[13px] max-[520px]:opacity-80"
					aria-live="polite"
				>
					<div>
						<b class="block font-[family-name:var(--font-display)] text-[22px] leading-none font-extrabold max-[520px]:inline max-[520px]:text-[14px]"
							>{score.right}/{score.total}</b
						>
					</div>
					<div>
						<b class="block font-[family-name:var(--font-display)] text-[22px] leading-none font-extrabold max-[520px]:inline max-[520px]:text-[14px]"
							>{pct ?? '—'}</b
						>%
					</div>
					<div>
						<b class="block font-[family-name:var(--font-display)] text-[22px] leading-none font-extrabold max-[520px]:inline max-[520px]:text-[14px]"
							>{adj ?? '—'}</b
						> corrected
					</div>
				</div>
			</div>
			<div
					class="mt-[22px] flex flex-col items-center gap-2.5 max-[520px]:mt-3.5 max-[520px]:flex-row max-[520px]:gap-4"
				>
				<button
					type="button"
					class="grid aspect-square w-[clamp(110px,22vw,148px)] shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-[var(--accent)] text-white shadow-[0_10px_0_rgba(0,0,0,0.22)] transition-transform active:translate-y-1 active:shadow-[0_6px_0_rgba(0,0,0,0.22)] max-[520px]:w-[68px] max-[520px]:shadow-[0_5px_0_rgba(0,0,0,0.22)] max-[520px]:active:shadow-[0_2px_0_rgba(0,0,0,0.22)] {playPulsing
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
				<p
					class="m-0 text-center text-[15px] opacity-90 max-[520px]:text-left max-[520px]:text-[18px] max-[520px]:leading-snug max-[520px]:font-semibold"
				>
					{hint}
				</p>
			</div>
		</div>
	</header>

	<main class="flex-1 px-[max(5vw,16px)] py-7 pb-6">
		<div class="mx-auto max-w-[860px]">
			{#if cur}
				<div class="grid grid-cols-2 gap-[clamp(12px,3vw,24px)]">
					{#each cur.sides as side, i (side.key + side.word)}
						{@const chars = syllableChars(side.word, side.highlight ?? [cur.pair.position, cur.pair.position + 1])}
						{@const cls =
							!done ? '' : side.key === cur.target ? 'ok' : i === cur.answer ? 'bad' : ''}
						<button
							type="button"
							class="@container relative flex min-h-[170px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[18px] border-[3px] border-[var(--line)] bg-[var(--card)] px-3 pt-[22px] pb-[18px] text-center transition-[border-color,transform] hover:border-[var(--stage)] active:scale-[0.98] max-[520px]:min-h-[140px] {cls ===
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
								class="relative font-[family-name:var(--font-display)] leading-[1.1] font-extrabold tracking-wide whitespace-nowrap"
								style:font-size={fitText('clamp(40px, 9vw, 68px)', side.word)}
								lang={language.id}
								dir="auto"
							>
								{#each chars as { ch, color }, j (j)}
									{#if color === 'all' || color === 'above'}<em class="not-italic text-[var(--accent)]">{ch}</em>{:else}{ch}{/if}
								{/each}
								{#if chars.some((c) => c.color === 'below' || c.color === 'above')}
									<!-- The same word on top, clipped below the baseline: the points under a
									     highlighted vowel in the accent, those under a highlighted consonant in
									     the text color (browsers draw a point in its letter's color). -->
									<span aria-hidden="true" class="pointer-events-none absolute inset-0" use:belowBaseline>
										{#each chars as { ch, color }, j (j)}
											<span
												class={color === 'below'
													? 'text-[var(--accent)]'
													: color === 'above'
														? ''
														: 'text-transparent'}>{ch}</span
											>
										{/each}
									</span>
									{#if chars.some((c) => c.color === 'above')}
										<!-- …and the letter's own descender (ק, ן) back in the accent. -->
										<span aria-hidden="true" class="pointer-events-none absolute inset-0" use:belowBaseline>
											{#each chars as { ch, color }, j (j)}
												<span class={color === 'above' ? 'text-[var(--accent)]' : 'text-transparent'}
													>{color === 'above' ? withoutBelow(ch) : ch}</span
												>
											{/each}
										</span>
									{/if}
								{/if}
							</span>
							<span
								class="font-semibold tracking-wide text-[var(--mute)] leading-snug [&_b]:font-extrabold [&_b]:text-[var(--accent)]"
								style:font-size={fitText('clamp(22px, 5vw, 32px)', side.ipa ?? side.pron)}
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
				{#if done && cur.sides.some((s) => s.credit)}
					<p class="m-0 mt-2.5 text-center text-[13px] text-[var(--mute)]">
						Recordings:
						{#each creditGroups as group, g (g)}
							{g ? ' · ' : ''}{#each group.sides as side, i (side.key)}{i
									? ', '
									: ''}<a class="text-inherit" href={side.credit.href}>{side.word}</a
								>{/each}
							by {group.credit.author},
							{#if group.credit.licenseHref}<a class="text-inherit" href={group.credit.licenseHref}
									>{group.credit.license}</a
								>{:else}{group.credit.license}{/if}
						{/each}
					</p>
				{/if}
			{/if}

			<div
				class="mt-5 flex min-h-24 flex-nowrap items-center justify-between gap-3 rounded-[18px] p-4 px-5 max-[520px]:min-h-20 max-[520px]:px-4 {verdict
					? ''
					: 'border-[3px] border-dashed border-(--line)'} {verdict ===
				'ok'
					? 'animate-[pop_0.25s_ease-out] bg-[light-dark(#0f7a50,#178a5c)] text-white'
					: ''} {verdict === 'bad'
					? 'animate-[pop_0.25s_ease-out] bg-[light-dark(#c62e1f,#c43a2a)] text-white'
					: ''} {fbPop ? '' : ''}"
				style:animation={verdict && fbPop ? undefined : verdict ? 'none' : undefined}
			>
				<div class="min-w-0 flex-1" aria-live="polite">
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
					class="min-h-[52px] shrink-0 cursor-pointer whitespace-nowrap rounded-xl border-0 px-7 font-semibold max-[520px]:px-4 disabled:cursor-default disabled:opacity-35 {verdict
						? 'bg-white text-[#121624]'
						: 'bg-[var(--stage)] text-white'}"
					disabled={!done}
					onclick={newRound}
				>
					Next word
				</button>
			</div>

			<p class="mt-6 max-[520px]:hidden text-center text-[13px] text-[var(--mute)]">
				<kbd class="rounded-[5px] border border-[var(--line)] border-b-2 px-[5px] py-0.5 font-mono">1</kbd>
				<kbd class="rounded-[5px] border border-[var(--line)] border-b-2 px-[5px] py-0.5 font-mono">2</kbd>
				choose ·
				<kbd class="rounded-[5px] border border-[var(--line)] border-b-2 px-[5px] py-0.5 font-mono"
					>Space</kbd
				>
				replay ·
				<kbd class="rounded-[5px] border border-[var(--line)] border-b-2 px-[5px] py-0.5 font-mono"
					>Enter</kbd
				>
				replay / next
			</p>
		</div>
	</main>

	<footer class="px-[max(5vw,16px)] py-3.5 pb-5 text-[13px] text-[var(--mute)]">
		<div class="mx-auto max-w-[860px]">
			{#each language.attributions as a (a.what)}
				<p class="m-0">
					{a.what}: <a class="text-inherit" href={a.href}>{a.name}</a>, licensed
					<a class="text-inherit" href={a.licenseHref}>{a.license}</a>.
				</p>
			{/each}
			{#if speakers.length}
				<p class="m-0">
					Native-speaker recordings, converted to MP3, from Wikimedia Commons. Speakers:
					{#each speakers as name, i (name)}{i ? ', ' : ''}<a
							class="text-inherit"
							href="https://commons.wikimedia.org/wiki/User:{encodeURIComponent(name)}">{name}</a
						>{/each}. Each clip's license is shown after you answer.
				</p>
			{/if}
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