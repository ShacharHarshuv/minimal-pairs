import { drillById, drills, defaultDrillId } from '../../drills.config.ts';
import type { PairsData } from '#lib/pairs.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
	const param = url.searchParams.get('drill');
	const drill = drillById(param ?? '') ?? drillById(defaultDrillId)!;
	const res = await fetch(`/data/${drill.dataFile}`);
	if (!res.ok) throw new Error(String(res.status));
	const data = (await res.json()) as PairsData;
	return { data, drill, drills };
};