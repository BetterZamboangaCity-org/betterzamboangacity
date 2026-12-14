import type { APIRoute } from 'astro';
import { fetchBarangays } from '../lib/civic-data';
import { services } from '../lib/services';
import { standalonePages } from '../lib/standalone-pages';

export const GET: APIRoute = async ({ site }) => {
  const staticPaths = standalonePages.map(page => page.path);
  const { data: barangays } = await fetchBarangays();
  const barangayPaths = barangays.map(({ slug }) => `/government/barangays/${slug}`);
  const servicePaths = services.map((service) => `/services/${service.id}`);
  const urls = [...staticPaths, ...servicePaths, ...barangayPaths].sort()
    .map((pathname) => `<url><loc>${new URL(pathname, site).href}</loc></url>`)
    .join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
