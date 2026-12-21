/**
 * Svelte action: clips an element to what lies below its text baseline. The page draws a second,
 * transparent copy of a Hebrew word on top of it with only the highlighted letters colored, and
 * this keeps just their vowel points (which sit under the letter) from that copy.
 */
export function belowBaseline(node: HTMLElement) {
	const probe = document.createElement('span');
	probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
	node.prepend(probe);
	const update = () => {
		const baseline = probe.getBoundingClientRect().bottom - node.getBoundingClientRect().top;
		// A little below the baseline, so the bottom edge of the letters does not show.
		const gap = parseFloat(getComputedStyle(node).fontSize) * 0.03;
		node.style.clipPath = `inset(${baseline + gap}px 0 0 0)`;
	};
	update();
	const observer = new ResizeObserver(update);
	observer.observe(node);
	document.fonts?.ready.then(update);
	return { destroy: () => observer.disconnect() };
}
