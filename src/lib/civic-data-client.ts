import type { Ordinance } from '../types/ordinance';
import type { EmergencyFacility } from '../types/civic-data';
import type {
  BasicEducationSchool,
  CurricularClassification,
  HigherEducationInstitution,
  SchoolRosterStatus,
} from '../types/school';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function subjectLinks(value: unknown): boolean {
  return value === undefined || (Array.isArray(value) && value.every(link =>
    record(link) && (link.ordinance_categories == null ||
      (record(link.ordinance_categories) &&
        (link.ordinance_categories.name == null || typeof link.ordinance_categories.name === 'string')))
  ));
}

function ordinance(value: unknown): value is Ordinance {
  return record(value) && typeof value.ordinance_number === 'string' && typeof value.official_title === 'string' &&
    (typeof value.ordinance_year === 'number' || typeof value.ordinance_year === 'string') &&
    /^\d+$/.test(String(value.ordinance_year).trim()) &&
    Number.isSafeInteger(Number(value.ordinance_year)) && Number(value.ordinance_year) > 0 &&
    (value.active_status === undefined || typeof value.active_status === 'string') &&
    [value.date_enacted, value.date_approved].every(date => date == null || typeof date === 'string') &&
    (value.pdf_url == null || (typeof value.pdf_url === 'string' && value.pdf_url.startsWith('https://'))) &&
    typeof value.eli5_summary === 'string' && Array.isArray(value.authors) && value.authors.every(item => typeof item === 'string') &&
    Array.isArray(value.categories) && value.categories.every(item => typeof item === 'string') &&
    subjectLinks(value.ordinance_category_links) &&
    Array.isArray(value.articles_and_sections) && value.articles_and_sections.every(item => record(item) && typeof item.title === 'string' && typeof item.eli5_explanation === 'string') &&
    Array.isArray(value.fines) && value.fines.every(item => record(item) && typeof item.offense_level === 'string' && typeof item.penalty === 'string');
}

async function readJSON<T>(name: string, valid: (value: unknown) => value is T, signal?: AbortSignal): Promise<{ data: T[] }> {
  const response = await fetch(`${import.meta.env.BASE_URL}api/v1/${name}.json`, { signal });
  if (!response.ok) throw new Error('Repository data is unavailable.');
  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(valid)) throw new Error('Repository data is malformed.');
  signal?.throwIfAborted();
  return { data };
}

export function fetchOrdinances(signal?: AbortSignal) {
  return readJSON('ordinances/regulatory', ordinance, signal);
}

export function fetchRevenueOrdinances(signal?: AbortSignal) {
  return readJSON('ordinances/revenue', ordinance, signal);
}

export function fetchAppropriationOrdinances(signal?: AbortSignal) {
  return readJSON('ordinances/appropriation', ordinance, signal);
}

function facility(value: unknown): value is EmergencyFacility {
  return record(value) && typeof value.id === 'string' && typeof value.name === 'string' &&
    typeof value.category === 'string' && typeof value.catLabel === 'string' &&
    typeof value.lat === 'number' && Number.isFinite(value.lat) && typeof value.lng === 'number' && Number.isFinite(value.lng) &&
    typeof value.phone === 'string' && typeof value.address === 'string';
}

export function fetchEmergencyFacilities(signal?: AbortSignal) {
  return readJSON('emergency-facilities', facility, signal);
}

function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

const VALID_CLASSIFICATIONS: readonly CurricularClassification[] = [
  'Purely Kindergarten',
  'Purely ES',
  'ES and JHS',
  'JHS with SHS',
  'Purely JHS',
  'Purely SHS',
  'All Offering (K to 12)',
];

const VALID_ROSTER_STATUSES: readonly SchoolRosterStatus[] = [
  'retained_snapshot',
  'conflicting_closure_evidence',
  'renamed_institution',
  'source_omission_conflict',
];

function schoolSource(value: unknown): boolean {
  return record(value) && typeof value.dataset === 'string' && typeof value.publisher === 'string' &&
    typeof value.name === 'string' && typeof value.url === 'string' && typeof value.retrievedAt === 'string';
}

function additionalSources(value: unknown): boolean {
  return Array.isArray(value) && value.every(item =>
    record(item) && typeof item.field === 'string' && typeof item.name === 'string' &&
    typeof item.url === 'string' && typeof item.verifiedAt === 'string'
  );
}

function basicEducationSchool(value: unknown): value is BasicEducationSchool {
  if (!record(value)) return false;
  const offers = value.offers;
  return typeof value.id === 'string' && typeof value.name === 'string' &&
    (value.sector === 'Public' || value.sector === 'Private') &&
    nullableString(value.deped_school_id) && typeof value.levels_offered_raw === 'string' &&
    (value.curricular_classification === null ||
      VALID_CLASSIFICATIONS.includes(value.curricular_classification as CurricularClassification)) &&
    record(offers) && ['kindergarten', 'elementary', 'junior_high', 'senior_high'].every(key => typeof offers[key] === 'boolean') &&
    nullableString(value.address) && nullableString(value.barangay) && nullableString(value.district) &&
    nullableString(value.website) &&
    VALID_ROSTER_STATUSES.includes(value.roster_status as SchoolRosterStatus) &&
    nullableString(value.data_quality) && schoolSource(value.source) && additionalSources(value.additional_sources);
}

function higherEducationInstitution(value: unknown): value is HigherEducationInstitution {
  if (!record(value)) return false;
  return typeof value.id === 'string' && typeof value.name === 'string' &&
    ['SUC', 'LUC', 'OGS', 'Private'].includes(value.institution_type as string) &&
    typeof value.municipality === 'string' && nullableString(value.province_as_listed) &&
    nullableString(value.website) &&
    (value.contact_numbers === null || (Array.isArray(value.contact_numbers) && value.contact_numbers.every(item => typeof item === 'string'))) &&
    VALID_ROSTER_STATUSES.includes(value.roster_status as SchoolRosterStatus) &&
    nullableString(value.data_quality) && schoolSource(value.source) && additionalSources(value.additional_sources);
}

export function fetchBasicEducationSchools(signal?: AbortSignal) {
  return readJSON('schools/basic-education', basicEducationSchool, signal);
}

export function fetchHigherEducationInstitutions(signal?: AbortSignal) {
  return readJSON('schools/higher-education', higherEducationInstitution, signal);
}
