<script lang="ts">
	import { tick } from 'svelte';

	export type PickerOption = { value: string; label: string; icon?: string; detail?: string };

	let {
		options,
		value,
		label,
		variant = 'meta',
		onchange
	}: {
		options: PickerOption[];
		value: string;
		label: string;
		/** 'icon' shows only the option's icon in the header; the menu has icon and label. */
		variant?: 'title' | 'meta' | 'icon';
		onchange?: (value: string) => void;
	} = $props();

	let open = $state(false);
	let root = $state<HTMLDivElement | null>(null);
	let trigger = $state<HTMLButtonElement | null>(null);
	let menuMinWidth = $state(0);
	let menuMaxWidth = $state<number | undefined>(undefined);
	let menuTop = $state(0);

	const current = $derived(options.find((o) => o.value === value));

	const triggerClass = $derived(
		variant === 'title'
			? 'header-ghost header-ghost--title m-0 flex w-fit max-w-full items-center gap-2 py-0.5 pr-1 pl-0 text-left font-[family-name:var(--font-display)] text-[clamp(32px,6vw,48px)] leading-[1.05] font-extrabold text-[var(--stage-ink)]'
			: variant === 'icon'
				? 'header-ghost header-ghost--meta inline-flex items-center gap-1.5 px-1.5 py-2 text-[var(--stage-ink)]'
				: 'header-ghost header-ghost--meta inline-flex items-center gap-1 px-1.5 py-1 text-[14px] font-semibold leading-none text-[var(--stage-ink)]'
	);

	async function openMenu() {
		if (trigger) {
			menuMinWidth = trigger.offsetWidth;
			// Keep the menu inside the viewport; long labels wrap instead of overflowing.
			const { left, bottom } = trigger.getBoundingClientRect();
			menuMaxWidth = Math.max(menuMinWidth, document.documentElement.clientWidth - left - 12);
			menuTop = bottom + 6;
		}
		open = true;
		await tick();
		const selected = root?.querySelector<HTMLElement>('[data-picker-option][aria-selected="true"]');
		(selected ?? root?.querySelector<HTMLElement>('[data-picker-option]'))?.focus();
	}

	function close() {
		open = false;
	}

	async function toggle() {
		if (open) close();
		else await openMenu();
	}

	function pick(v: string) {
		if (v !== value) onchange?.(v);
		close();
		trigger?.focus();
	}

	function onTriggerKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			if (!open) openMenu();
		}
	}

	function onMenuKey(e: KeyboardEvent) {
		const items = [...(root?.querySelectorAll<HTMLButtonElement>('[data-picker-option]') ?? [])];
		const i = items.indexOf(document.activeElement as HTMLButtonElement);
		if (e.key === 'Escape') {
			e.preventDefault();
			close();
			trigger?.focus();
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			items[Math.min(i + 1, items.length - 1)]?.focus();
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			items[Math.max(i - 1, 0)]?.focus();
		} else if (e.key === 'Home') {
			e.preventDefault();
			items[0]?.focus();
		} else if (e.key === 'End') {
			e.preventDefault();
			items.at(-1)?.focus();
		}
	}

	$effect(() => {
		if (!open) return;
		const onDoc = (e: MouseEvent) => {
			if (root && !root.contains(e.target as Node)) close();
		};
		document.addEventListener('pointerdown', onDoc, true);
		return () => document.removeEventListener('pointerdown', onDoc, true);
	});
</script>

<div class="relative inline-flex max-w-full items-center align-middle" bind:this={root}>
	<button
		type="button"
		bind:this={trigger}
		class="{triggerClass} cursor-pointer rounded-lg border border-transparent bg-transparent"
		aria-haspopup="listbox"
		aria-expanded={open}
		aria-label={variant === 'icon' ? `${label}: ${current?.label ?? value}` : label}
		onclick={toggle}
		onkeydown={onTriggerKey}
	>
		{#if variant === 'icon' && current?.icon}
			<img src={current.icon} alt="" class="flag h-[clamp(22px,4vw,30px)] w-auto max-w-none" />
		{:else}
			<span class="min-w-0 truncate">{current?.label ?? value}</span>
		{/if}
		<svg
			class="header-chevron shrink-0 transition-opacity duration-150 {variant === 'title'
				? 'size-[0.45em] min-w-3 opacity-60'
				: 'size-3.5 opacity-50'}"
			viewBox="0 0 24 24"
			fill="none"
			aria-hidden="true"
		>
			<path
				d="m6 9 6 6 6-6"
				stroke="currentColor"
				stroke-width="2.5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
	</button>
	{#if open}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<ul
			role="listbox"
			aria-label={label}
			class="picker-menu absolute w-max top-[calc(100%+6px)] left-0 z-50 m-0 list-none overflow-x-hidden overflow-y-auto overscroll-contain rounded-xl border border-[color-mix(in_srgb,var(--stage-ink)_22%,transparent)] bg-[var(--picker-surface)] p-1 shadow-[0_14px_40px_rgba(0,0,0,0.35)]"
			style:min-width="{menuMinWidth}px"
			style:max-width={menuMaxWidth ? `${menuMaxWidth}px` : undefined}
			style:max-height="max(160px, calc(100dvh - {menuTop + 12}px))"
			onkeydown={onMenuKey}
		>
			{#each options as o (o.value)}
				<li role="presentation">
					<button
						type="button"
						role="option"
						data-picker-option
						aria-selected={o.value === value}
						class="picker-option flex w-full items-center gap-2.5 cursor-pointer rounded-lg border-0 px-3 py-2 text-left transition-colors {variant ===
						'title'
							? 'font-[family-name:var(--font-display)] text-lg font-extrabold'
							: variant === 'icon'
								? 'text-base font-medium'
								: 'text-[14px] font-medium'} {o.value === value
							? 'bg-[color-mix(in_srgb,var(--stage)_14%,var(--picker-surface))] font-extrabold'
							: 'bg-transparent font-medium hover:bg-[color-mix(in_srgb,var(--stage)_10%,var(--picker-surface))]'}"
						onclick={() => pick(o.value)}
					>
						{#if o.icon}<img src={o.icon} alt="" class="flag h-[18px] w-auto max-w-none shrink-0" />{/if}
						<span class="min-w-0">
							{o.label}
							{#if o.detail}<span class="font-sans text-[14px] font-medium opacity-70">{o.detail}</span>{/if}
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	:global(:root) {
		--picker-surface: light-dark(#ffffff, #141f3d);
	}

	.header-ghost {
		transition:
			border-color 0.15s ease,
			background-color 0.15s ease;
	}

	.header-ghost:hover,
	.header-ghost:focus-visible {
		border-color: color-mix(in srgb, var(--stage-ink) 28%, transparent);
		background-color: color-mix(in srgb, var(--stage-ink) 8%, transparent);
	}

	.header-ghost--title:hover .header-chevron,
	.header-ghost--title:focus-visible .header-chevron,
	.header-ghost--title[aria-expanded='true'] .header-chevron {
		opacity: 1;
	}

	.header-ghost--meta:hover .header-chevron,
	.header-ghost--meta:focus-visible .header-chevron,
	.header-ghost--meta[aria-expanded='true'] .header-chevron {
		opacity: 1;
	}

	/* White flag areas would melt into the menu without an edge. */
	.flag {
		aspect-ratio: 4 / 3;
		border-radius: 3px;
		box-shadow: 0 0 0 1px rgb(0 0 0 / 0.18);
	}

	.picker-menu {
		color: var(--ink);
		scrollbar-width: thin;
		scrollbar-color: color-mix(in srgb, var(--ink) 35%, transparent) transparent;
	}

	.picker-option {
		color: var(--ink);
	}
</style>