// The records behind the current build, and one real example per dataset.
// The API reference and /openapi.json read the same loaders as the API.
import { GET as getMetadata } from '../pages/api/v1/metadata.json';
import {
  fetchAppropriationOrdinances, fetchBarangays, fetchBasicEducationSchools, fetchEmergencyFacilities,
  fetchHigherEducationInstitutions, fetchMinimumWageRates, fetchOrdinances, fetchRevenueOrdinances,
} from './civic-data';

const trim = (value: unknown): unknown => Array.isArray(value) ? value.slice(0, 1).map(trim)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, trim(item)]))
    : value;
const smallest = (records: object[]) => records.map(trim)
  .reduce((best, record) => JSON.stringify(record).length < JSON.stringify(best).length ? record : best);
const filled = (record: object, ...keys: string[]) => keys.every((key) => (record as Record<string, unknown[]>)[key]?.length);

export async function loadSnapshot() {
  const [regulatory, revenue, appropriation, barangays, facilities, wages, basic, higher, metadata] = await Promise.all([
    fetchOrdinances(), fetchRevenueOrdinances(), fetchAppropriationOrdinances(), fetchBarangays(), fetchEmergencyFacilities(),
    fetchMinimumWageRates(), fetchBasicEducationSchools(), fetchHigherEducationInstitutions(),
    (getMetadata({} as Parameters<typeof getMetadata>[0]) as Promise<Response>).then((response) => response.json()),
  ]);
  const list = <T>(records: object[], example: T) => ({ records, example });

  // Keyed by dataset id in api-contract.ts. Each example is a real record with arrays cut to one item.
  return {
    regulatory: list(regulatory.data, smallest(regulatory.data.filter((record) => filled(record, 'authors', 'articles_and_sections', 'fines')))),
    revenue: list(revenue.data, smallest(revenue.data.filter((record) => filled(record, 'authors', 'articles_and_sections', 'fines')))),
    appropriation: list(appropriation.data, smallest(appropriation.data.filter((record) => filled(record, 'authors', 'articles_and_sections')))),
    barangays: list(barangays.data, trim(barangays.data[0])),
    'emergency-facilities': list(facilities.data, trim(facilities.data[0])),
    'minimum-wage': list(wages.data, trim(wages.data[0])),
    'schools-basic-education': list(basic.data, trim(basic.data.find((school) => school.website && school.deped_school_id) ?? basic.data[0])),
    'schools-higher-education': list(higher.data, trim(higher.data[0])),
    // The full document: its schema requires all nine dataset entries.
    metadata: list([metadata], metadata),
  };
}
