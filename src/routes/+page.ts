import { resolveSelection } from '../../languages/index.ts';
import type { PairsData } from '#lib/pairs.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
	const { language, drill } = resolveSelection(
		url.searchParams.get('lang'),
		url.searchParams.get('drill')
	);
	const res = await fetch(`/data/${drill.dataFile}`);
	if (!res.ok) throw new Error(String(res.status));
	const data = (await res.json()) as PairsData;
	return { data, language, drill };
};
