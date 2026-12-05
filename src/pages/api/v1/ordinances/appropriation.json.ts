import type { APIRoute } from 'astro';
import { fetchAppropriationOrdinances } from '../../../../lib/civic-data';
import { civicJsonResponse } from '../../../../lib/civic-api';

export const prerender = true;
export const GET: APIRoute = async () => civicJsonResponse((await fetchAppropriationOrdinances()).data);
