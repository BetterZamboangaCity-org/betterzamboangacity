import type { GetStaticPaths } from 'astro';
import { fetchBarangays } from '../../lib/civic-data';
import { services } from '../../lib/services';
import { barangayCard, directoryCards, serviceCard, type SocialCard } from '../../lib/social-cards';
import { renderCard } from '../../lib/render-card';

export const getStaticPaths = (async () => {
  const { data: barangays } = await fetchBarangays();
  const page = (path: string, card: SocialCard) => ({ params: { page: path }, props: card });
  return [
    ...Object.entries(directoryCards).map(([path, card]) => page(path.slice(1) || 'home', card)),
    ...services.map(service => page('services/' + service.id, serviceCard(service))),
    ...barangays.map(place => page('government/barangays/' + place.slug, barangayCard(place))),
  ];
}) satisfies GetStaticPaths;

export async function GET({ props }: { props: SocialCard }) {
  return new Response(new Uint8Array(await renderCard(props)), { headers: { 'Content-Type': 'image/png' } });
}
