import type { experimental_AstroContainer } from 'astro/container';

type Page = Parameters<experimental_AstroContainer['renderToResponse']>[0];
const pages = import.meta.glob<{ default: Page }>('../pages/**/*.astro');

// Share discovery between the sitemap and previews. Dynamic records have their own loaders.
export const standalonePages = Object.entries(pages)
  .filter(([file]) => !file.includes('[') && !/\/(404|500|barangay-not-found)\.astro$/.test(file))
  .filter(([file]) => file !== '../pages/ordinances/index.astro') // Redirect
  .map(([file, load]) => ({
    path: file.replace('../pages', '').replace(/(?:\/index)?\.astro$/, '') || '/',
    load,
  }));
