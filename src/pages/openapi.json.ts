import type { APIRoute } from 'astro';
import { datasets, schemas, type Dataset } from '../lib/api-contract';
import { loadSnapshot } from '../lib/api-snapshot';

export const prerender = true;

export const GET: APIRoute = async () => {
  const snapshot = await loadSnapshot();
  const operations = datasets.flatMap((dataset: Dataset) => dataset.routes.map(({ path, operationId, description }) => {
    const array = dataset.schema !== 'Metadata';
    const item = { $ref: `#/components/schemas/${dataset.schema}` };
    const { example } = snapshot[dataset.id as keyof typeof snapshot];
    return [path, {
      get: {
        operationId,
        tags: [dataset.title],
        summary: description,
        description: [
          dataset.note,
          `**Verification:** ${dataset.verification}`,
          `**Reuse:** ${dataset.reuse}`,
          `**Sources:** ${dataset.sources.map(([label, href]) => `[${label}](${href})`).join(', ')}`,
        ].filter(Boolean).join('\n\n'),
        responses: {
          200: {
            description: array ? 'The complete dataset. There is no filtering or pagination.' : 'One metadata document.',
            content: {
              'application/json': {
                schema: array ? { type: 'array', items: item } : item,
                example: array ? [example] : example,
              },
            },
          },
        },
      },
    }] as const;
  }));

  return Response.json({
    openapi: '3.1.0',
    info: {
      title: 'Better Zamboanga City Civic Data API',
      version: 'v1',
      description: 'Public, read-only JSON snapshots made when the site is built. No key or account is needed. '
        + 'This is not an official government API. Public access is not a licence: read the reuse note of each route.',
    },
    externalDocs: { description: 'API reference with sources and reuse limits', url: '/open-data/api' },
    servers: [{ url: '/', description: 'The site that serves this document' }],
    security: [],
    tags: datasets.map(({ title }) => ({ name: title })),
    paths: Object.fromEntries(operations),
    components: { schemas },
  });
};
