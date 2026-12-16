// One real example per dataset.
// /openapi.json reads the same loaders as the API.
import { GET as getMetadata } from '../pages/api/v1/metadata.json';
import {
  fetchAppropriationOrdinances, fetchBarangays, fetchBasicEducationSchools, fetchEmergencyFacilities,
  fetchHigherEducationInstitutions, fetchMinimumWageRates, fetchOrdinances, fetchPublicOfficials, fetchRevenueOrdinances,
} from './civic-data';

const trim = (value: unknown): unknown => Array.isArray(value) ? value.slice(0, 1).map(trim)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, trim(item)]))
    : value;
const smallest = (records: object[]) => records.map(trim)
  .reduce((best, record) => JSON.stringify(record).length < JSON.stringify(best).length ? record : best);
const filled = (record: object, ...keys: string[]) => keys.every((key) => (record as Record<string, unknown[]>)[key]?.length);

export async function loadSnapshot() {
  const [regulatory, revenue, appropriation, barangays, facilities, wages, basic, higher, officials, metadata] = await Promise.all([
    fetchOrdinances(), fetchRevenueOrdinances(), fetchAppropriationOrdinances(), fetchBarangays(), fetchEmergencyFacilities(),
    fetchMinimumWageRates(), fetchBasicEducationSchools(), fetchHigherEducationInstitutions(), fetchPublicOfficials(),
    (getMetadata({} as Parameters<typeof getMetadata>[0]) as Promise<Response>).then((response) => response.json()),
  ]);
  // Keyed by dataset id in api-contract.ts. Each example is a real record with arrays cut to one item.
  return {
    regulatory: smallest(regulatory.data.filter((record) => filled(record, 'authors', 'articles_and_sections', 'fines'))),
    revenue: smallest(revenue.data.filter((record) => filled(record, 'authors', 'articles_and_sections', 'fines'))),
    appropriation: smallest(appropriation.data.filter((record) => filled(record, 'authors', 'articles_and_sections'))),
    officials: trim(officials.find(record => record.photoUrl) ?? officials[0]),
    barangays: trim(barangays.data[0]),
    'emergency-facilities': trim(facilities.data.find(record => !record.phone) ?? facilities.data[0]),
    'minimum-wage': trim(wages.data[0]),
    'schools-basic-education': trim(basic.data.find((school) => school.website && school.deped_school_id) ?? basic.data[0]),
    'schools-higher-education': trim(higher.data[0]),
    // The full document: its schema requires all dataset entries.
    metadata,
  };
}
