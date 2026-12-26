import { defineParams } from '@sveltejs/kit/params';
import { CITIES } from './lib/city.ts';

/** `/la` and its like. New York is at `/` alone, so no page has two addresses. */
export const params = defineParams({ city: (param) => (CITIES.slice(1).some((c) => c.slug === param) ? param : undefined) });
