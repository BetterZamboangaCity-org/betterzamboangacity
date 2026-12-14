import { readFile } from 'node:fs/promises';
import type { APIRoute } from 'astro';

export const prerender = true;

export const GET: APIRoute = async () => {
  const read = (file: string) => readFile(`node_modules/swagger-ui-dist/${file}`, 'utf8');
  const css = await read('swagger-ui.css');
  const text = [
    'Swagger UI software notices',
    await read('NOTICE'),
    await read('LICENSE'),
    'swagger-ui-es-bundle.js',
    await read('swagger-ui-es-bundle.js.LICENSE.txt'),
    'swagger-ui.css',
    ...(css.match(/\/\*![\s\S]*?\*\//g) ?? []),
  ].join('\n\n');
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
