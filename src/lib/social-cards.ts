import type { Barangay } from '../types/civic-data';
import type { ServiceRecord } from '../types/service';

export type SocialCard = {
  title: string;
  detail: string;
};

export const directoryCards: Partial<Record<string, SocialCard>> = {
  '/': { title: 'City services and public records', detail: 'An independent guide for Zamboanga City residents, maintained by volunteers' },
  '/about': { title: 'About the portal', detail: 'The volunteers behind Better Zamboanga City' },
  '/branding': { title: 'Brand guidelines', detail: 'Logo, colors and typography' },
  '/contact/disaster': { title: 'Emergency contacts', detail: 'Hotlines, police stations, fire stations and hospitals' },
  '/government/barangays': { title: 'Barangay directory', detail: 'Find your barangay by name or district' },
  '/open-data': { title: 'Open data', detail: 'Civic datasets and their sources' },
  '/open-data/api': { title: 'Civic Data API', detail: 'Developer reference and interactive API explorer' },
  '/ordinances/appropriation-ordinances': { title: 'Appropriation ordinances', detail: 'City budgets and spending authorizations' },
  '/ordinances/regulatory-ordinances': { title: 'Regulatory ordinances', detail: 'Local rules and regulations' },
  '/ordinances/revenue-ordinances': { title: 'Revenue ordinances', detail: 'Local taxes, fees and charges' },
  '/services': { title: 'City services', detail: 'Find requirements, fees and application steps' },
  '/zamboanga-city/flood-control': { title: 'Flood control projects', detail: 'Project locations and public spending' },
  '/zamboanga-city/history': { title: 'History of Zamboanga City', detail: 'Explore the city’s past' },
  '/zamboanga-city/house-of-representatives': { title: 'House of Representatives', detail: 'Zamboanga City districts and legislative records' },
  '/zamboanga-city/minimum-wage': { title: 'Minimum wage', detail: 'Regional wage rates and wage orders' },
  '/zamboanga-city/officials': { title: 'City officials', detail: 'Election records for mayors, vice mayors and councilors' },
  '/zamboanga-city/schools': { title: 'School directory', detail: 'Basic and higher education in Zamboanga City' },
};

export function serviceCard(service: ServiceRecord): SocialCard {
  return { title: service.title, detail: service.office };
}

export function barangayCard(place: Barangay): SocialCard {
  const population = place.population && place.populationYear
    ? ` · ${place.populationYear} population: ${place.population}` : '';
  return { title: `Barangay ${place.name}`, detail: `District ${place.district}${population}` };
}

export function defaultCard(title: string, description: string): SocialCard {
  // Keep the full metadata on the page. Shorten only the generated preview copy.
  function excerpt(text: string, limit: number) {
    const words = text.trim().split(/\s+/);
    const result = [];
    let length = 0;
    for (const word of words) {
      if (length + word.length > limit || word.length > 28) {
        return (result.join(' ') || Array.from(word).slice(0, 24).join('')) + '…';
      }
      result.push(word);
      length += word.length + 1;
    }
    return result.join(' ');
  }
  return {
    title: excerpt(title.replace(/\s*\| Better Zamboanga City$/, ''), 64),
    detail: excerpt(description, 100),
  };
}
