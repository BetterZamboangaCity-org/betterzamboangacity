import type { GetStaticPaths } from 'astro';
import { experimental_AstroContainer } from 'astro/container';
import { standalonePages } from '../../lib/standalone-pages';
import { fetchBarangays } from '../../lib/civic-data';
import { services } from '../../lib/services';
import { barangayCard, directoryCards, serviceCard, type SocialCard } from '../../lib/social-cards';
import { renderCard } from '../../lib/render-card';

export const getStaticPaths = (async () => {
  const { data: barangays } = await fetchBarangays();
  const page = (path: string, card: SocialCard) => ({ params: { page: path }, props: card });
  const site = import.meta.env.SITE;
  const container = await experimental_AstroContainer.create({ astroConfig: { site } });
  const directories = [];
  for (const { path, load } of standalonePages) {
    let card = directoryCards[path];
    if (!card) {
      let captured = false;
      await container.renderToString((await load()).default, {
        request: new Request(new URL(path, site)),
        locals: {
          captureSocialCard(value) {
            captured = true;
            card = value;
          },
          // The container has no Worker request context.
        } as App.Locals,
      });
      if (!captured) throw new Error('Expected shared layout metadata for ' + path);
    }
    if (card) directories.push(page(path.slice(1) || 'home', card));
  }
  return [
    ...directories,
    ...services.map(service => page('services/' + service.id, serviceCard(service))),
    ...barangays.map(place => page('government/barangays/' + place.slug, barangayCard(place))),
  ];
}) satisfies GetStaticPaths;

export async function GET({ props }: { props: SocialCard }) {
  return new Response(new Uint8Array(await renderCard(props)), { headers: { 'Content-Type': 'image/png' } });
}
