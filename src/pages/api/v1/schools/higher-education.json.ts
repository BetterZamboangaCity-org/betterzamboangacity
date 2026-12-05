import type { APIRoute } from 'astro';
import { fetchHigherEducationInstitutions } from '../../../../lib/civic-data';
import { civicJsonResponse } from '../../../../lib/civic-api';

export const prerender = true;
export const GET: APIRoute = async () => civicJsonResponse((await fetchHigherEducationInstitutions()).data);
