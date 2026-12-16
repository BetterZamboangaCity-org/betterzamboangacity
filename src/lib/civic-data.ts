import ordinanceSnapshot from '../data/ordinances.json';
import revenueOrdinanceSnapshot from '../data/revenue-ordinances.json';
import appropriationOrdinanceSnapshot from '../data/appropriation-ordinances.json';
import barangaySnapshot from '../data/barangays.json';
import barangayReconciliation from '../data/barangay-reconciliation.json';
import portraits from '../content/city-officials/portraits.json';
import cityOfficials from '../content/city-officials/zamboanga_city_officials.json';
import emergencySnapshot from '../data/emergency-facilities.json';
import minimumWageSnapshot from '../data/minimum-wage.json';
import basicEducationSnapshot from '../data/schools-basic-education.json';
import higherEducationSnapshot from '../data/schools-higher-education.json';
import type { Ordinance } from '../types/ordinance';
import type { Barangay, CityOfficial, EmergencyFacility, MinimumWageRate } from '../types/civic-data';
import type { BasicEducationSchool, HigherEducationInstitution } from '../types/school';

export async function fetchEmergencyFacilities(): Promise<{ data: EmergencyFacility[] }> {
  // These hospital contacts also appear under fire substations. Preserve the capture
  // and v1 string type until the hospitals confirm their own lines (issue #72).
  const data = emergencySnapshot.map(row =>
    row.id === 'h7' || row.id === 'h11' ? { ...row, phone: '' } : row);
  return { data };
}

export async function fetchMinimumWageRates(): Promise<{ data: MinimumWageRate[] }> {
  return { data: minimumWageSnapshot as MinimumWageRate[] };
}

export async function fetchBasicEducationSchools(): Promise<{ data: BasicEducationSchool[] }> {
  return { data: basicEducationSnapshot as BasicEducationSchool[] };
}

export async function fetchHigherEducationInstitutions(): Promise<{ data: HigherEducationInstitution[] }> {
  return { data: higherEducationSnapshot as HigherEducationInstitution[] };
}

export async function fetchBarangays(): Promise<{ data: Barangay[] }> {
  const corrections = new Map(barangayReconciliation.records.map(record => [record.id, record]));
  return { data: barangaySnapshot.map(record => {
    const correction = corrections.get(record.id);
    if (!correction) throw new Error(`Barangay source identity is missing: ${record.id}`);
    return { ...record, ...correction, populationYear: barangayReconciliation.populationYear };
  }) };
}

export async function fetchCityOfficials(filters?: { year?: number; position?: string }): Promise<{ data: CityOfficial[] }> {
  let data = cityOfficials;
  if (filters?.year) data = data.filter(official => Number(official.year) === Number(filters.year));
  if (filters?.position) {
    const position = filters.position.toUpperCase();
    data = data.filter(official => official.position.toUpperCase().includes(position));
  }
  return { data };
}

// Keep portrait credits separate from the retained election snapshot.
export async function fetchOfficialsWithPortraits() {
  const { data } = await fetchCityOfficials();
  return data.map(record => {
    const portrait = portraits.find(photo =>
      photo.year === record.year && photo.position === record.position && photo.fullName === record.fullName
    );
    return portrait ? { ...record, photoUrl: portrait.photoUrl } : record;
  });
}

export async function fetchPublicOfficials() {
  const records = await fetchOfficialsWithPortraits();
  return records.map(record => ({
    ...record,
    photoUrl: record.photoUrl ? new URL(record.photoUrl, import.meta.env.SITE).href : null,
  }));
}

// Build and server readers use repository data without an HTTP request.
export async function fetchOrdinances(): Promise<{ data: Ordinance[] }> {
  const data = ordinanceSnapshot.map(record => {
    let categories = record.ordinance_category_links
      .map(link => link.ordinance_categories?.name)
      .filter(Boolean);
    if (!categories.length) {
      const title = record.official_title.toLowerCase();
      categories = title.includes('appropriat') || title.includes('budget') || title.includes('fund')
        ? ['Appropriation']
        : title.includes('tax') || title.includes('revenue') || title.includes('fee')
          ? ['Revenue'] : ['Regulatory'];
    }
    return {
      ...record,
      categories,
      authors: Array.isArray(record.authors) ? record.authors : [],
      co_authors: Array.isArray(record.co_authors) ? record.co_authors : [],
      articles_and_sections: record.articles_and_sections || [],
      fines: record.fines || [],
    };
  });
  data.sort((a, b) => b.ordinance_year - a.ordinance_year || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { data };
}

export async function fetchRevenueOrdinances(): Promise<{ data: Ordinance[] }> {
  const data = (revenueOrdinanceSnapshot as Ordinance[]).map(record => ({
    ...record,
    categories: Array.isArray(record.categories) && record.categories.length ? record.categories : ['Taxation & Revenue'],
    authors: Array.isArray(record.authors) ? record.authors : [],
    co_authors: Array.isArray(record.co_authors) ? record.co_authors : [],
    articles_and_sections: record.articles_and_sections || [],
    fines: record.fines || [],
  }));
  data.sort((a, b) => Number(b.ordinance_year) - Number(a.ordinance_year) || (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0));
  return { data };
}

export async function fetchAppropriationOrdinances(): Promise<{ data: Ordinance[] }> {
  const data = (appropriationOrdinanceSnapshot as Ordinance[]).map(record => ({
    ...record,
    categories: Array.isArray(record.categories) && record.categories.length ? record.categories : ['Budget & Appropriations'],
    authors: Array.isArray(record.authors) ? record.authors : [],
    co_authors: Array.isArray(record.co_authors) ? record.co_authors : [],
    articles_and_sections: record.articles_and_sections || [],
    fines: record.fines || [],
  }));
  data.sort((a, b) => Number(b.ordinance_year) - Number(a.ordinance_year) || (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0));
  return { data };
}
