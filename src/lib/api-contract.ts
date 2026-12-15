// The v1 contract of the public API: field types and meanings, sources and reuse limits.
// /openapi.json and /open-data/api both read it. It is written from the types in src/types and the
// loaders in civic-data.ts, never derived from the records, so tests/api-reference.mjs can check the
// built JSON against it. A snapshot can use less than the contract allows.
import type { ArticleSection, FinePenalty, Ordinance } from '../types/ordinance';
import type { Barangay, CityOfficial, EmergencyFacility, MinimumWageRate, PreviousWageOrder, WageTranche } from '../types/civic-data';
import {
  CURRICULAR_CLASSIFICATIONS, type BasicEducationSchool, type HigherEducationInstitution, type HigherEducationType,
  type SchoolAdditionalSource, type SchoolOffers, type SchoolRosterStatus, type SchoolSource,
} from '../types/school';

export type Schema = {
  type?: string | string[];
  description?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  enum?: unknown[];
  format?: string;
  pattern?: string;
  anyOf?: Schema[];
};

type Extra = Omit<Schema, 'type' | 'description'>;
// Every key of T needs a schema, and no other key is accepted. `npm run check` enforces both.
type Properties<T> = { [K in keyof T]-?: Schema };

const string = (description: string, extra: Extra = {}): Schema => ({ type: 'string', description, ...extra });
const number = (description: string): Schema => ({ type: 'number', description });
const integer = (description: string, extra: Extra = {}): Schema => ({ type: 'integer', description, ...extra });
const boolean = (description: string): Schema => ({ type: 'boolean', description });
const array = (description: string, items: Schema): Schema => ({ type: 'array', description, items });
const strings = (description: string) => array(description, { type: 'string' });
const nullable = (schema: Schema): Schema => ({
  ...schema,
  type: [schema.type as string, 'null'],
  ...(schema.enum && { enum: [...schema.enum, null] }),
});
// All properties are required unless listed as optional.
const object = <T>(description: string, properties: Properties<T>, optional: (keyof T & string)[] = []): Schema => ({
  type: 'object',
  description,
  properties,
  required: Object.keys(properties).filter((key) => !(optional as string[]).includes(key)),
});
// The compiler rejects a list that misses a member of the union.
const oneOf = <T extends string>(members: Record<T, true>) => Object.keys(members);

const date = { format: 'date' };
const uri = { format: 'uri' };

// Ordinances

type AmendmentChange = { action: string; changes: string };

const section = object<ArticleSection>('One article or section.', {
  title: string('Article or section heading.'),
  eli5_explanation: string('Plain-language explanation of that section.'),
});
const fine = object<FinePenalty>('One listed penalty.', {
  offense_level: string('Offence or offence level, as text.'),
  penalty: string('Penalty as text. It can hold money, percentages, or other sanctions.'),
});
const subjectLink: Schema = {
  type: 'object',
  properties: {
    ordinance_categories: nullable({
      type: 'object',
      description: 'Linked subject.',
      properties: { name: nullable(string('Subject name.')) },
    }),
  },
};

type CityOnlyOmitted = 'date_attested' | 'attested_by' | 'confidence_score' | 'created_at' | 'updated_at'
  | 'amendment_details' | 'amended_by_details';
// "co-authors" is a legacy type key that no response carries.
type CityOrdinance = Omit<Ordinance, 'co-authors' | CityOnlyOmitted>;

const cityOrdinanceProperties: Properties<CityOrdinance> = {
  id: string('Stable record identifier. Treat it as an opaque string.'),
  ordinance_number: string('Ordinance number as text. Do not parse it as a number.'),
  ordinance_year: { type: ['integer', 'string'], description: 'Series year (a calendar year).' },
  official_title: string('Official title as captured.'),
  authors: strings('Author names as captured. Spelling and capitals vary. An empty array means none was captured.'),
  co_authors: strings('Co-author names as captured. An empty array means none was captured.'),
  presiding_officer: nullable(string('Presiding officer as captured. null means not captured.')),
  mayor: nullable(string('Mayor named in the captured record. null means not captured.')),
  date_enacted: nullable(string('Enactment date as free text. Formats are mixed. null means not captured.')),
  date_approved: nullable(string('Approval text from the inventory. Formats are mixed, and some values say the measure lapsed into effect instead of giving a date. null means not captured.')),
  eli5_summary: string('AI-generated plain-language summary. It has not had line-by-line legal review.'),
  articles_and_sections: array('Section summaries. An empty array means none were captured.', section),
  fines: array('Listed penalties. An empty array does not prove that the measure has no penalty.', fine),
  active_status: string('"Amended" or "Repealed", present only where another measure in the city inventory expressly says so. A missing field means the status is unverified, not active.', { enum: ['Amended', 'Repealed'] }),
  target_audience: strings('Descriptive tags for who the measure affects.'),
  search_keywords: strings('Descriptive search terms.'),
  categories: strings('Subject labels assigned to this collection.'),
  ordinance_category_links: array('Subject relationships. An empty array means no subject was linked.', subjectLink),
  governing_agency: nullable(string('Agency associated with the measure. null means not captured.')),
  pdf_url: nullable(string('Link to the PDF. null means no PDF is recorded.', { pattern: '^https://' })),
};

const ordinanceRequired = ['id', 'ordinance_number', 'ordinance_year', 'official_title', 'authors', 'co_authors',
  'eli5_summary', 'articles_and_sections', 'fines', 'categories'] as const;
const ordinanceSchema = <T>(description: string, properties: Properties<T>): Schema =>
  ({ type: 'object', description, properties, required: [...ordinanceRequired] });

const amendments = (description: string, other: Record<string, Schema>) => nullable(array(description, {
  type: 'object',
  properties: {
    action: string('"Amended" or "Repealed".'),
    changes: string('Plain-language description of the change.'),
    ...other,
  } satisfies Properties<AmendmentChange>,
  required: ['action', 'changes', ...Object.keys(other)],
}));

const regulatoryProperties: Properties<Omit<Ordinance, 'co-authors'>> = {
  ...cityOrdinanceProperties,
  date_enacted: nullable(string('Enactment date (YYYY-MM-DD). null means not captured.', date)),
  date_approved: nullable(string('Approval date (YYYY-MM-DD). null means not captured.', date)),
  date_attested: nullable(string('Attestation date (YYYY-MM-DD). null means not captured.', date)),
  attested_by: nullable(string('Attesting officer as captured. null means not captured.')),
  eli5_summary: string('Plain-language summary. It is not the legal text.'),
  active_status: string('"Active", "Amended", "Repealed" or "Reenacted", as captured from the source. It is not a legal certification.'),
  categories: strings('Legacy-compatible subject labels. A few untagged records carry a label inferred from the title. Use ordinance_category_links for source subjects.'),
  confidence_score: number('Score carried from the upstream capture. Its method and scale are not documented here. Do not treat it as verification.'),
  created_at: string('Database row timestamp from the upstream capture (ISO 8601). It is not an enactment date.', { format: 'date-time' }),
  updated_at: string('Database row update timestamp from the upstream capture (ISO 8601). It is not an amendment date.', { format: 'date-time' }),
  amendment_details: amendments('Changes this ordinance makes to other ordinances. null or an empty array means none were recorded.', {
    target_ordinance: string('Ordinance that was changed.'),
  }),
  amended_by_details: amendments('Changes other ordinances make to this one. null or an empty array means none were recorded.', {
    amended_by: string('Ordinance that made the change.'),
  }),
};

// Places and wages

const barangay = object<Barangay>('One barangay.', {
  id: string('Stable identifier. Its prefix does not always match the reconciled district.'),
  slug: string('URL name. The profile is at /government/barangays/{slug}.'),
  name: string('Barangay name.'),
  district: integer('City district, 1 or 2.', { enum: [1, 2] }),
  coast: string('"East Coast" or "West Coast", from the retained capture.'),
  category: string('"Urban" or "Rural", from the PSA 2024 record.'),
  zipCode: string('Postal code, as text.'),
  population: string('People counted in the 2024 census, as text with thousands separators. Remove the commas before you calculate.'),
  barangayCaptain: string('Barangay captain named in a retained record.'),
  hallAddress: string('Barangay hall address from the retained capture. Not re-verified.'),
  phone: string('Barangay phone number as display text.'),
  psgcUrl: string('PSA geographic code page.', uri),
  sourceName: string('Name used to join the retained roster.'),
  populationYear: integer('Census year of the population figure.'),
}, ['zipCode', 'population', 'barangayCaptain', 'hallAddress', 'phone', 'psgcUrl', 'sourceName']);

export const facilityVerification = 'The Labuan and Quiniput hospital phone numbers are withheld because they match fire substation contacts. Remaining numbers and coordinates have not been independently verified.';

const facility = object<EmergencyFacility>('One emergency facility.', {
  id: string('Identifier in this dataset.'),
  name: string('Facility name.'),
  category: string('Machine-readable facility type, such as "hospital" or "police".'),
  catLabel: string('Facility type label for display.'),
  lat: number('Latitude in decimal degrees. Not re-verified.'),
  lng: number('Longitude in decimal degrees. Not re-verified.'),
  phone: string('Phone number as display text. An empty string means unavailable. Do not create call or copy actions for an empty value.'),
  address: string('Short address as captured. Not re-verified.'),
});

const tranche = object<WageTranche>('One stage of an increase.', {
  tranche: integer('Tranche number.'),
  effectiveDate: string('Date this tranche starts (YYYY-MM-DD).', date),
  increaseAmount: number('Increase in this tranche, in pesos per wage period.'),
  wageAmount: number('Wage after this tranche, in pesos per wage period.'),
});
const previousOrder = object<PreviousWageOrder>('One replaced order.', {
  orderNumber: string('Replaced wage order.'),
  territory: string('Area that the replaced order covered.'),
  previousAmount: number('Rate under that order, in pesos per wage period.'),
  effectiveDate: string('Date that order took effect (YYYY-MM-DD).', date),
  officialOrderUrl: string('Official PDF of the replaced order.', uri),
});
const wage = object<MinimumWageRate>('One minimum wage rate.', {
  id: string('Stable record identifier.'),
  psgcCode: string('10-digit PSA geographic code for Region IX.'),
  psgcCorrespondenceCode: string('Older 9-digit geographic code.'),
  region: string('Region name.'),
  category: string('"private-sector" or "domestic-workers".', {
    enum: oneOf<MinimumWageRate['category']>({ 'private-sector': true, 'domestic-workers': true }),
  }),
  sector: string('Worker sector.'),
  scopeNote: string('Who the rate covers.'),
  areaClassification: string('Area that the rate covers.'),
  appliesToZamboangaCity: boolean('true when the rate applies in Zamboanga City. Filter on this before you show a rate.'),
  wagePeriod: string('Unit of every amount in the record: "Daily" or "Monthly".', {
    enum: oneOf<MinimumWageRate['wagePeriod']>({ Daily: true, Monthly: true }),
  }),
  currency: string('ISO 4217 currency code.'),
  currentAmount: number('Minimum wage in pesos per wage period.'),
  previousAmount: number('Minimum wage before this order, in pesos per wage period.'),
  increaseAmount: number('Total increase in pesos per wage period.'),
  tranches: array('Staged increases under the order.', tranche),
  orderNumber: string('Wage order.'),
  status: string('Status of the order when it was retrieved.'),
  issuingBoard: string('Board that issued the order.'),
  publisher: string('Source publisher.'),
  issuedDate: string('Date the order was issued (YYYY-MM-DD).', date),
  publishedDate: string('Date the order was published (YYYY-MM-DD).', date),
  effectiveDate: string('Date the current amount takes effect (YYYY-MM-DD).', date),
  firstTrancheEffectiveDate: nullable(string('Start of the first of several tranches. null means the order has a single tranche.', date)),
  officialOrderUrl: string('Official wage order PDF.', uri),
  previousOrders: array('Orders that this record replaces.', previousOrder),
  regionalSummaryUrl: string('Publisher page for the region.', uri),
  retrievedDate: string('Date the record was retrieved (YYYY-MM-DD).', date),
});

// Schools

const schoolSource = object<SchoolSource>('Primary source for this row.', {
  dataset: string('Source dataset name.'),
  publisher: string('Agency that published the source.'),
  name: string('Source title.'),
  url: string('Source address.', uri),
  retrievedAt: string('Date the source was retrieved (YYYY-MM-DD).', date),
});
const additionalSources = array('Citations for backfilled or reconciled fields. An empty array means none were added.',
  object<SchoolAdditionalSource>('One citation.', {
    field: string('Field that the citation supports.'),
    name: string('Citation title.'),
    url: string('Citation address.', uri),
    verifiedAt: string('Date that citation was checked (YYYY-MM-DD).', date),
  }));
const rosterStatus = string('"retained_snapshot" (kept from the source; current operation is not certified), "conflicting_closure_evidence", "renamed_institution", or "source_omission_conflict".', {
  enum: oneOf<SchoolRosterStatus>({
    retained_snapshot: true, conflicting_closure_evidence: true, renamed_institution: true, source_omission_conflict: true,
  }),
});
const dataQuality = nullable(string('Note on a conflict or correction. null means no note, not that the row is verified.'));
const website = nullable(string('Verified official website. null means none was verified, not that none exists.', uri));

const offers = object<SchoolOffers>('Levels that the school offers.', {
  kindergarten: boolean('Offers Kindergarten.'),
  elementary: boolean('Offers elementary grades.'),
  junior_high: boolean('Offers junior high school.'),
  senior_high: boolean('Offers senior high school.'),
});
const basicSchool = object<BasicEducationSchool>('One basic education school.', {
  id: string('Stable record identifier.'),
  name: string('School name.'),
  sector: string('"Public" or "Private".', { enum: oneOf<BasicEducationSchool['sector']>({ Public: true, Private: true }) }),
  deped_school_id: nullable(string('DepEd School ID as text. null means no verified ID.')),
  levels_offered_raw: string('Grade levels as the source wrote them.'),
  curricular_classification: nullable(string('DepEd curricular offering class. "Purely Kindergarten" is a project extension.', {
    enum: [...CURRICULAR_CLASSIFICATIONS],
  })),
  offers,
  address: nullable(string('Address as listed. null means the source gave none.')),
  barangay: nullable(string('Barangay, set only when the address names exactly one. null means not determined.')),
  district: nullable(string('City district as text ("District 1" or "District 2"). null means not determined.')),
  website,
  roster_status: rosterStatus,
  data_quality: dataQuality,
  source: schoolSource,
  additional_sources: additionalSources,
});
const higherSchool = object<HigherEducationInstitution>('One higher education institution.', {
  id: string('Stable record identifier.'),
  name: string('Institution name.'),
  institution_type: string('"SUC" (state university or college), "LUC" (local), "OGS" (other government school) or "Private".', {
    enum: oneOf<HigherEducationType>({ SUC: true, LUC: true, OGS: true, Private: true }),
  }),
  municipality: string('City as listed by the source.'),
  province_as_listed: nullable(string('Province exactly as the source lists it. Zamboanga City is administratively independent of that province.')),
  website,
  contact_numbers: nullable(strings('Phone numbers as display text in mixed formats. null means the source listed none.')),
  roster_status: rosterStatus,
  data_quality: dataQuality,
  source: schoolSource,
  additional_sources: additionalSources,
});

// The election file has no directory ID or district. The API always includes photoUrl.
type ElectionRecord = Omit<CityOfficial, 'id' | 'district' | 'photoUrl'> & { photoUrl: string | null };
const official = object<ElectionRecord>('One city election result.', {
  lastName: string('Recorded family name.'),
  firstName: string('Recorded given name or ballot alias.'),
  middleName: string('Recorded middle name or initial. An empty string means unavailable.'),
  middleNameSource: string('Source code for the middle name, if recorded.'),
  title: string('Recorded title, if any.'),
  fullName: string('Full name as listed in the election snapshot.'),
  position: string('Elected office.', { enum: ['MAYOR', 'VICE MAYOR', 'COUNCILOR'] }),
  party: string('Recorded party or affiliation.'),
  year: integer('Election year.'),
  province: string('Province label in the snapshot.'),
  city: string('City label in the snapshot.'),
  region: string('Region label in the snapshot.'),
  sex: string('Source value, which may be inferred or empty.'),
  sexSource: string('Source or inference code for sex, if recorded.'),
  photoUrl: nullable(string('Absolute HTTPS portrait URL. null means this portal provides no portrait for this election record.',
    { ...uri, pattern: '^https://[A-Za-z0-9.-]+/' })),
});

// Metadata. Each dataset entry has its own keys, set in src/pages/api/v1/metadata.json.ts.

const closed = (description: string, properties: Record<string, Schema>): Schema =>
  ({ type: 'object', description, properties, required: Object.keys(properties) });
const revision = (description: string) => string(description, { pattern: '^sha256:[0-9a-f]{64}$' });
const sourceUrl = string('Source address.', uri);
const sourcePublisher = string('Source publisher.');
const verification = string('Plain-language limit on what was verified.');

const entry = (source: Record<string, Schema>, extra: Record<string, Schema> = {}) => closed('One dataset.', {
  url: string('Dataset path from the site root. Add the origin before you request it.', { pattern: '^/api/v1/.+\\.json$' }),
  recordCount: integer('Number of records in the response.'),
  capturedAt: string('When the source was captured: a date (YYYY-MM-DD) or an ISO 8601 time. It is not a verification date.', {
    anyOf: [date, { format: 'date-time' }],
  }),
  revision: revision('"sha256:" plus the digest of the exact response body.'),
  sourceRevision: revision('"sha256:" plus the digest of the raw source file in the repository.'),
  source: closed('Where the data came from. Its keys differ by dataset.', source),
  ...extra,
});

const namedSource = { name: string('Source title.'), url: sourceUrl };
const citySource = { publisher: sourcePublisher, url: sourceUrl };
const repositorySource = {
  kind: string('"repository" for values kept from an earlier version of this repository.'),
  baseCommit: string('Git commit that held those values.'),
};
const reconciliation = (properties: Record<string, Schema>) =>
  closed('Later corrections or checks. Its keys differ by dataset.', properties);
const schoolEntry = (source: Record<string, Schema>, counts: Record<string, Schema>) => entry(
  { publisher: sourcePublisher, ...source, url: sourceUrl },
  {
    sourcePeriod: nullable(string('Period that the source covers, as text. null means not stated.')),
    verification,
    reconciliation: reconciliation({
      reconciledAt: string('Date the school lists were reconciled.', date),
      coverageStatus: string('Coverage and currency state of the school list.'),
      ...counts,
    }),
    redistribution: string('Recorded redistribution status for the cleaned school lists. Read the dataset section for its scope.'),
  },
);

const metadata = closed('Dataset metadata.', {
  apiVersion: string('Response structure version.', { enum: ['v1'] }),
  datasets: closed('One entry per dataset, keyed by dataset name. Below, * stands for that name.', {
    ordinances: entry(namedSource),
    'regulatory-ordinances': entry(namedSource),
    'revenue-ordinances': entry(citySource),
    'appropriation-ordinances': entry(citySource),
    officials: entry({ ...repositorySource, ...citySource }, {
      sourcePeriod: string('Elections represented in the repository snapshot.'),
      verification,
      portraits: closed('Portrait matches for the election records.', {
        mayorVerifiedAt: string('Date the mayor portrait match was checked.', date),
        councilVerifiedAt: string('Date the vice mayor and councilor portrait matches were checked.', date),
        matchedCount: integer('Number of records with a verified portrait.'),
        revision: revision('SHA-256 digest of the raw portrait map.'),
        mayorSource: string('City page identifying the mayor.', uri),
        councilSource: string('City Council gallery for the vice mayor and councilors.', uri),
      }),
      redistribution: string('Reuse limits for the election data and portraits.'),
    }),
    barangays: entry(repositorySource, {
      reconciliation: reconciliation({
        verifiedAt: string('Date the barangay corrections were checked.', date),
        populationYear: integer('Census year.'),
        populationSource: string('Population source address.', uri),
        districtSource: string('District source address.', uri),
        revision: revision('"sha256:" digest of the barangay correction file.'),
      }),
    }),
    'emergency-facilities': entry(repositorySource, { verification }),
    'minimum-wage': entry({ ...citySource, wageOrders: strings('Wage orders covered.') }),
    'schools-basic-education': schoolEntry({ name: string('Source title.') }, {
      verifiedSchoolIds: integer('Count of verified DepEd School IDs.'),
      verifiedWebsites: integer('Count of verified websites.'),
      reconciledBarangays: integer('Count of rows matched to a barangay.'),
    }),
    'schools-higher-education': schoolEntry({ name: string('Source title.'), file: string('Source file name.') }, {
      websiteDispositions: integer('Count of source website corrections or removals.'),
    }),
  }),
});

export const schemas = {
  RegulatoryOrdinance: ordinanceSchema('One regulatory ordinance.', regulatoryProperties),
  CityOrdinance: ordinanceSchema('One revenue or appropriation ordinance.', cityOrdinanceProperties),
  CityOfficial: official,
  Barangay: barangay,
  EmergencyFacility: facility,
  MinimumWageRate: wage,
  BasicEducationSchool: basicSchool,
  HigherEducationInstitution: higherSchool,
  Metadata: metadata,
};

// Datasets, their sources and their limits

const repository = 'https://github.com/BetterZamboangaCity-org/betterzamboangacity/blob/master';
const citySummaries = 'Summaries, authors and fines were AI-generated from PDF text. The linked PDFs and city records are authoritative.';
export const officialsReuse = 'Credit OpenHalalan by Robert R. Leung for the election records. Credit the House of Representatives of the Philippines (2023) for Khymer Olaso and the Zamboanga City Council gallery for Beng Climaco and the 16 councilors. For commercial use of the portraits, see Republic Act 8293, section 176.';
const cityReuse = 'No reuse licence or redistribution grant is recorded for this dataset. Ask the City Government before you republish it.';
const schoolReuse = 'The maintainer confirmed that this cleaned list and its attribution may be redistributed on the public site. No broader upstream licence is inferred.';
const reconciliationRecord = (file: string) => `${repository}/docs/data/${file}`;

export type Dataset = {
  id: string;
  title: string;
  schema: keyof typeof schemas;
  routes: { path: string; operationId: string; description: string }[];
  note?: string;
  sources: [label: string, href: string][];
  verification: string;
  reuse: string;
};

export const datasets = [
  {
    id: 'regulatory',
    title: 'Regulatory ordinances',
    schema: 'RegulatoryOrdinance',
    routes: [
      { path: '/api/v1/ordinances/regulatory.json', operationId: 'getRegulatoryOrdinances', description: 'Regulatory ordinance records captured from Ley de Zamboanga.' },
      { path: '/api/v1/ordinances.json', operationId: 'getOrdinancesAlias', description: 'Compatibility alias. It returns the same bytes as the regulatory route.' },
    ],
    sources: [
      ['Ley de Zamboanga', 'https://zamboangacity-ordinance.vercel.app/'],
      ['Capture manifest', `${repository}/src/data/ordinances.manifest.json`],
      ['Ordinance reconciliation record', reconciliationRecord('ordinance-reconciliation-2026-12-07.md')],
    ],
    verification: 'Capture integrity and migration parity are checked. Legal accuracy is not certified.',
    reuse: 'Permission is recorded to publish this snapshot, with its source attribution, in the public repository. No broader upstream licence is inferred.',
  },
  {
    id: 'revenue',
    title: 'Revenue ordinances',
    schema: 'CityOrdinance',
    routes: [{ path: '/api/v1/ordinances/revenue.json', operationId: 'getRevenueOrdinances', description: 'Revenue ordinance records from the city inventory.' }],
    sources: [
      ['City revenue inventory', 'https://zamboangacity.gov.ph/revenue/'],
      ['Ordinance reconciliation record', reconciliationRecord('ordinance-reconciliation-2026-12-07.md')],
    ],
    verification: citySummaries,
    reuse: cityReuse,
  },
  {
    id: 'appropriation',
    title: 'Appropriation ordinances',
    schema: 'CityOrdinance',
    routes: [{ path: '/api/v1/ordinances/appropriation.json', operationId: 'getAppropriationOrdinances', description: 'Appropriation and budget ordinance records from the city inventory.' }],
    sources: [
      ['City appropriation inventory', 'https://zamboangacity.gov.ph/appropriation/'],
      ['Ordinance reconciliation record', reconciliationRecord('ordinance-reconciliation-2026-12-07.md')],
    ],
    verification: citySummaries,
    reuse: cityReuse,
  },
  {
    id: 'officials',
    title: 'City election results',
    schema: 'CityOfficial',
    routes: [{ path: '/api/v1/officials.json', operationId: 'getOfficials', description: 'City election results from 2001–2025. These records do not establish current tenure.' }],
    note: 'Records retain snapshot order. photoUrl is an absolute HTTPS URL or null when the portal provides no portrait. Matches require the same election year, office and full name.',
    sources: [
      ['OpenHalalan Project by Robert R. Leung', 'https://robertrleung.github.io/OpenHalalan'],
      ['Election snapshot', `${repository}/src/content/city-officials/zamboanga_city_officials.json`],
      ['Portrait sources and rights', `${repository}/src/content/city-officials/portraits.md`],
    ],
    verification: 'The repository capture covers seven elections. All 18 records from 2025 have portraits. The 100 earlier records have null photoUrl values.',
    reuse: officialsReuse,
  },
  {
    id: 'barangays',
    title: 'Barangays',
    schema: 'Barangay',
    routes: [{ path: '/api/v1/barangays.json', operationId: 'getBarangays', description: 'Barangay directory records with reconciled population and district.' }],
    note: 'A missing field does not mean that a barangay has no captain or phone.',
    sources: [
      ['PSA barangay table', 'https://psa.gov.ph/classification/psgc/barangays/0931700000'],
      ['City district directory', 'https://zamboangacity.gov.ph/by-district/'],
      ['Barangay reconciliation record', reconciliationRecord('reconciliation-2026-11-30.md')],
    ],
    verification: 'Population, category and district were checked on 30 November 2026. Other fields come from retained captures.',
    reuse: 'PSA states CC BY 4.0 unless otherwise stated. District facts are attributed to the City Government. No licence is recorded for the other retained fields.',
  },
  {
    id: 'emergency-facilities',
    title: 'Emergency facilities',
    schema: 'EmergencyFacility',
    routes: [{ path: '/api/v1/emergency-facilities.json', operationId: 'getEmergencyFacilities', description: 'Mapped emergency facilities with contacts and coordinates.' }],
    note: 'This list is not complete emergency coverage. In an emergency, use the current channels on the emergency contacts page.',
    sources: [
      ['Emergency contacts page', '/contact/disaster'],
      ['Hospital contact review', reconciliationRecord('emergency-contacts-2026-12-15.md')],
      ['Repository capture manifest', `${repository}/src/data/repository.manifest.json`],
      ['Reconciliation record', reconciliationRecord('reconciliation-2026-11-30.md')],
    ],
    verification: facilityVerification,
    reuse: 'No reuse licence is recorded for this dataset.',
  },
  {
    id: 'minimum-wage',
    title: 'Region IX minimum wage',
    schema: 'MinimumWageRate',
    routes: [{ path: '/api/v1/minimum-wage.json', operationId: 'getMinimumWageRates', description: 'Region IX private-sector and domestic worker minimum wage rates.' }],
    note: 'The example shows only the first tranche. The full response lists all tranches, including the one that sets currentAmount.',
    sources: [
      ['NWPC Region IX', 'https://nwpc.dole.gov.ph/region-ix/'],
      ['Minimum wage page and source notes', '/zamboanga-city/minimum-wage'],
    ],
    verification: 'Retrieved on the date in retrievedDate. Confirm the current rate with the wage board before you act.',
    reuse: 'No reuse licence is recorded for this dataset. Credit the publisher and link the official order.',
  },
  {
    id: 'schools-basic-education',
    title: 'Basic education schools',
    schema: 'BasicEducationSchool',
    routes: [{ path: '/api/v1/schools/basic-education.json', operationId: 'getBasicEducationSchools', description: 'Public and private basic education schools listed by DepEd.' }],
    sources: [
      ['DepEd EBEIS masterlist', 'https://ebeis.deped.gov.ph/beis/reports_info/masterlist'],
      ['School data manifest', `${repository}/src/data/schools.manifest.json`],
      ['School reconciliation record', reconciliationRecord('schools-reconciliation-2026-12-08.md')],
    ],
    verification: 'As-of snapshot. Current operation is not certified, and the source gives no school year.',
    reuse: schoolReuse,
  },
  {
    id: 'schools-higher-education',
    title: 'Higher education institutions',
    schema: 'HigherEducationInstitution',
    routes: [{ path: '/api/v1/schools/higher-education.json', operationId: 'getHigherEducationInstitutions', description: 'Higher education institutions listed by CHED.' }],
    sources: [
      ['CHED HEI directory', 'https://heida.ched.gov.ph/hei-directory'],
      ['School data manifest', `${repository}/src/data/schools.manifest.json`],
      ['School reconciliation record', reconciliationRecord('schools-reconciliation-2026-12-08.md')],
    ],
    verification: 'As-of snapshot. It does not certify complete or current coverage.',
    reuse: schoolReuse,
  },
  {
    id: 'metadata',
    title: 'Dataset metadata',
    schema: 'Metadata',
    routes: [{ path: '/api/v1/metadata.json', operationId: 'getMetadata', description: 'Dataset addresses, record counts, sources, dates and revisions.' }],
    sources: [['Metadata route source', `${repository}/src/pages/api/v1/metadata.json.ts`]],
    verification: 'Built from the dataset manifests and records.',
    reuse: 'Reuse terms follow each dataset that it describes.',
  },
] satisfies Dataset[];
