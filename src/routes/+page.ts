import { error } from '@sveltejs/kit';
import { resolveSelection } from '../../languages/index.ts';
import type { PairsData } from '#lib/pairs.ts';
import type { PageLoad } from './$types';

/**
 * Data files as lazy chunks, not fetched over HTTP: on the server a fetch of /data/… goes out to
 * the deployment itself, and Vercel's preview protection answers it with a login redirect.
 */
const dataFiles = import.meta.glob<PairsData>('../../static/data/**/*.json', { import: 'default' });

export const load: PageLoad = async ({ url }) => {
	const { language, drill } = resolveSelection(
		url.searchParams.get('lang'),
		url.searchParams.get('drill')
	);
	const file = dataFiles[`../../static/data/${drill.dataFile}`];
	if (!file) error(404, `No data for ${drill.id}`);
	return { data: await file(), language, drill };
};
