import minimumWageSnapshot from './minimum-wage.json';
import type { MinimumWageRate, PreviousWageOrder } from '../types/civic-data';

export interface PreviousWageOrderDisplay extends PreviousWageOrder {
  effectiveDateLabel: string;
}

export interface WageOrderMeta {
  orderNumber: string;
  title: string;
  issuingBoard: string;
  publisher: string;
  coverage: string;
  issuedDate: string;
  issuedDateLabel: string;
  publishedDate: string;
  publishedDateLabel: string;
  publishedIn: string;
  firstTrancheEffectiveDate?: string;
  firstTrancheEffectiveDateLabel?: string;
  effectiveDate: string;
  effectiveDateLabel: string;
  retrievedDate: string;
  retrievedDateLabel: string;
  officialOrderUrl: string;
  regionalSummaryUrl: string;
  previousOrders: PreviousWageOrderDisplay[];
  increaseSummary: string;
}

export interface PrivateSectorRate {
  id: 'non-agriculture' | 'agriculture';
  sector: string;
  shortLabel: string;
  scopeNote: string;
  previousAmount: number;
  firstTrancheAmount: number;
  currentAmount: number;
  period: 'Daily';
  orderNumber: string;
  effectiveDate: string;
  effectiveDateLabel: string;
  firstTrancheEffectiveDate: string;
  firstTrancheEffectiveDateLabel: string;
  previousOrders: PreviousWageOrderDisplay[];
  retrievedDate: string;
  retrievedDateLabel: string;
  officialOrderUrl: string;
}

export interface KasambahayRate {
  id: 'chartered-cities' | 'sulu-first-class' | 'other-municipalities';
  areaClassification: string;
  shortLabel: string;
  appliesToZamboangaCity: boolean;
  scopeNote: string;
  previousAmount: number;
  increaseAmount: number;
  currentAmount: number;
  period: 'Monthly';
  orderNumber: string;
  effectiveDate: string;
  effectiveDateLabel: string;
  previousOrders: PreviousWageOrderDisplay[];
  retrievedDate: string;
  retrievedDateLabel: string;
  officialOrderUrl: string;
}

export interface JurisdictionPath {
  id: 'kasambahay-dole' | 'private-dole' | 'private-nlrc';
  audience: string;
  venue: string;
  legalBasis: string;
  summary: string;
  contactAnchor: string;
  contactLabel: string;
}

export interface ComplaintStep {
  number: number;
  title: string;
  detail: string;
}

export interface AgencyPhone {
  display: string;
  href: string;
  label: string;
}

export interface AgencyContact {
  id: 'dole-zcfo' | 'dole-ro9' | 'rtwpb-9' | 'nlrc-rab9';
  name: string;
  role: string;
  verificationStatus: 'direct' | 'indexed-only';
  verificationBadge: string;
  address: string;
  addressNote?: string;
  phones: AgencyPhone[];
  email: string;
  officeHours: string | null;
  missingHoursText: string;
  websiteUrl: string;
  websiteLabel: string;
  verificationNote: string;
}

export interface OfficialChannel {
  id: 'dole-arms' | 'dole-hotline-1530';
  name: string;
  badge: string;
  summary: string;
  primaryLabel: string;
  primaryHref: string;
  copyValue?: string;
  isExternal: boolean;
  note: string;
}

export interface WageSourceRecord {
  title: string;
  publisher: string;
  url: string;
  period: string;
  retrievedDateLabel: string;
  accessNote: string;
}

const snapshotRecords = minimumWageSnapshot as MinimumWageRate[];
const recordsById = new Map<string, MinimumWageRate>(snapshotRecords.map((record) => [record.id, record]));

function requireRate(id: string): MinimumWageRate {
  const record = recordsById.get(id);
  if (!record) throw new Error(`Minimum wage source record is missing: ${id}`);
  return record;
}

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatDateLabel(isoDate: string): string {
  return dateFormatter.format(new Date(`${isoDate}T00:00:00Z`));
}

function toPreviousOrders(orders: PreviousWageOrder[]): PreviousWageOrderDisplay[] {
  return orders.map((order) => ({
    ...order,
    effectiveDateLabel: formatDateLabel(order.effectiveDate),
  }));
}

const nonAgriRecord = requireRate('rix-24-non-agriculture');
const agriRecord = requireRate('rix-24-agriculture');
const charteredKasambahayRecord = requireRate('rix-dw-06-chartered-cities');
const suluKasambahayRecord = requireRate('rix-dw-06-sulu-first-class');
const otherKasambahayRecord = requireRate('rix-dw-06-other-municipalities');

export const RETRIEVED_DATE = nonAgriRecord.retrievedDate;
export const RETRIEVED_DATE_LABEL = formatDateLabel(RETRIEVED_DATE);

export function formatPhp(amount: number): string {
  return `₱${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

export const WAGE_ORDERS: {
  privateSector: WageOrderMeta;
  domesticWorkers: WageOrderMeta;
} = {
  privateSector: {
    orderNumber: nonAgriRecord.orderNumber,
    title: 'Minimum Wage Rates for Private Sector Workers in Region IX',
    issuingBoard: nonAgriRecord.issuingBoard,
    publisher: nonAgriRecord.publisher,
    coverage:
      'Region IX (Zamboanga Peninsula): Cities of Dapitan, Dipolog, Isabela, Pagadian, and Zamboanga, and the Provinces of Zamboanga del Norte, Zamboanga del Sur, and Zamboanga Sibugay',
    issuedDate: nonAgriRecord.issuedDate,
    issuedDateLabel: formatDateLabel(nonAgriRecord.issuedDate),
    publishedDate: nonAgriRecord.publishedDate,
    publishedDateLabel: formatDateLabel(nonAgriRecord.publishedDate),
    publishedIn: 'Daily Zamboanga Times / Hardline Publication',
    firstTrancheEffectiveDate: nonAgriRecord.firstTrancheEffectiveDate ?? '2026-01-01',
    firstTrancheEffectiveDateLabel: formatDateLabel(nonAgriRecord.firstTrancheEffectiveDate ?? '2026-01-01'),
    effectiveDate: nonAgriRecord.effectiveDate,
    effectiveDateLabel: formatDateLabel(nonAgriRecord.effectiveDate),
    retrievedDate: nonAgriRecord.retrievedDate,
    retrievedDateLabel: formatDateLabel(nonAgriRecord.retrievedDate),
    officialOrderUrl: nonAgriRecord.officialOrderUrl,
    regionalSummaryUrl: nonAgriRecord.regionalSummaryUrl,
    previousOrders: toPreviousOrders(nonAgriRecord.previousOrders),
    increaseSummary:
      'Total +₱50.00/day basic wage increase over Wage Order No. RIX-23, implemented in two ₱25.00 tranches (1 January 2026 and 1 June 2026).',
  },
  domesticWorkers: {
    orderNumber: charteredKasambahayRecord.orderNumber,
    title: 'Minimum Wage Rates for Domestic Workers (Kasambahays) under RA No. 10361',
    issuingBoard: charteredKasambahayRecord.issuingBoard,
    publisher: charteredKasambahayRecord.publisher,
    coverage:
      'Domestic workers (live-in or live-out) in Region IX, including chartered cities, first-class municipalities, and Sulu municipalities placed under Region IX by Executive Order No. 91',
    issuedDate: charteredKasambahayRecord.issuedDate,
    issuedDateLabel: formatDateLabel(charteredKasambahayRecord.issuedDate),
    publishedDate: charteredKasambahayRecord.publishedDate,
    publishedDateLabel: formatDateLabel(charteredKasambahayRecord.publishedDate),
    publishedIn: 'Daily Zamboanga Times and Sibugay Express',
    effectiveDate: charteredKasambahayRecord.effectiveDate,
    effectiveDateLabel: formatDateLabel(charteredKasambahayRecord.effectiveDate),
    retrievedDate: suluKasambahayRecord.retrievedDate,
    retrievedDateLabel: formatDateLabel(suluKasambahayRecord.retrievedDate),
    officialOrderUrl: charteredKasambahayRecord.officialOrderUrl,
    regionalSummaryUrl: charteredKasambahayRecord.regionalSummaryUrl,
    previousOrders: toPreviousOrders([
      {
        orderNumber: charteredKasambahayRecord.previousOrders[0].orderNumber,
        territory: 'Region IX chartered cities (₱5,500.00/mo) and other Region IX municipalities (₱5,000.00/mo)',
        previousAmount: charteredKasambahayRecord.previousOrders[0].previousAmount,
        effectiveDate: charteredKasambahayRecord.previousOrders[0].effectiveDate,
        officialOrderUrl: charteredKasambahayRecord.previousOrders[0].officialOrderUrl,
      },
      {
        orderNumber: suluKasambahayRecord.previousOrders[0].orderNumber,
        territory: 'Sulu Province (prior to transfer under Executive Order No. 91)',
        previousAmount: suluKasambahayRecord.previousOrders[0].previousAmount,
        effectiveDate: suluKasambahayRecord.previousOrders[0].effectiveDate,
        officialOrderUrl: suluKasambahayRecord.previousOrders[0].officialOrderUrl,
      },
    ]),
    increaseSummary:
      '+₱500.00/month in chartered cities (including Zamboanga City), first-class municipalities, and other municipalities; +₱1,000.00/month in first-class municipalities of Sulu Province.',
  },
};

function toPrivateSectorRate(
  id: 'non-agriculture' | 'agriculture',
  record: MinimumWageRate,
  shortLabel: string,
): PrivateSectorRate {
  const firstTranche = record.tranches.find((t) => t.tranche === 1) ?? record.tranches[0];
  return {
    id,
    sector: record.sector,
    shortLabel,
    scopeNote: record.scopeNote,
    previousAmount: record.previousAmount,
    firstTrancheAmount: firstTranche.wageAmount,
    currentAmount: record.currentAmount,
    period: 'Daily',
    orderNumber: record.orderNumber,
    effectiveDate: record.effectiveDate,
    effectiveDateLabel: formatDateLabel(record.effectiveDate),
    firstTrancheEffectiveDate: firstTranche.effectiveDate,
    firstTrancheEffectiveDateLabel: formatDateLabel(firstTranche.effectiveDate),
    previousOrders: toPreviousOrders(record.previousOrders),
    retrievedDate: record.retrievedDate,
    retrievedDateLabel: formatDateLabel(record.retrievedDate),
    officialOrderUrl: record.officialOrderUrl,
  };
}

function toKasambahayRate(
  id: 'chartered-cities' | 'sulu-first-class' | 'other-municipalities',
  record: MinimumWageRate,
  shortLabel: string,
): KasambahayRate {
  return {
    id,
    areaClassification: record.areaClassification,
    shortLabel,
    appliesToZamboangaCity: record.appliesToZamboangaCity,
    scopeNote: record.scopeNote,
    previousAmount: record.previousAmount,
    increaseAmount: record.increaseAmount,
    currentAmount: record.currentAmount,
    period: 'Monthly',
    orderNumber: record.orderNumber,
    effectiveDate: record.effectiveDate,
    effectiveDateLabel: formatDateLabel(record.effectiveDate),
    previousOrders: toPreviousOrders(record.previousOrders),
    retrievedDate: record.retrievedDate,
    retrievedDateLabel: formatDateLabel(record.retrievedDate),
    officialOrderUrl: record.officialOrderUrl,
  };
}

export const PRIVATE_SECTOR_RATES: PrivateSectorRate[] = [
  toPrivateSectorRate('non-agriculture', nonAgriRecord, 'Non-Agriculture (incl. retail/service, 10+ workers)'),
  toPrivateSectorRate('agriculture', agriRecord, 'Agriculture (incl. retail/service, 1–9 workers)'),
];

export const KASAMBAHAY_RATES: KasambahayRate[] = [
  toKasambahayRate('chartered-cities', charteredKasambahayRecord, 'Domestic Worker / Kasambahay (Zamboanga City)'),
  toKasambahayRate('sulu-first-class', suluKasambahayRecord, 'First-Class Municipalities in Sulu Province'),
  toKasambahayRate('other-municipalities', otherKasambahayRecord, 'Other Municipalities (Region IX & Sulu)'),
];

export const COMPLAINT_STEPS: ComplaintStep[] = [
  {
    number: 1,
    title: 'Check your applicable minimum wage rate.',
    detail:
      'Match your work to Non-Agriculture (including retail or service with 10+ workers), Agriculture (including retail or service with 1–9 workers), or Domestic Work (kasambahay).',
  },
  {
    number: 2,
    title: 'Gather your records and employer details.',
    detail:
      "Collect a valid ID, pay records, proof of employment, and your employer's business name and address. You can still file even if some records are missing.",
  },
  {
    number: 3,
    title: "File a Request for Assistance (RFA) under DOLE's Single Entry Approach (SEnA).",
    detail:
      'Submit your RFA online through DOLE ARMS (https://arms.dole.gov.ph/) or in person at the DOLE Zamboanga City Field Office or DOLE Regional Office IX. Filing is free and does not require a lawyer.',
  },
  {
    number: 4,
    title: 'Wait for your SEnA Desk Officer (SEADO) and conference notice.',
    detail:
      'DOLE assigns a SEADO and sets a mandatory conciliation-mediation conference with your employer, online or onsite.',
  },
  {
    number: 5,
    title: 'Attend the SEnA conference (up to 30 calendar days).',
    detail:
      'State your claim and try to settle with your employer through the SEADO. Any signed settlement is final and binding.',
  },
  {
    number: 6,
    title: 'Follow the post-SEnA referral path if mediation fails.',
    detail:
      'If no settlement is reached within 30 calendar days, DOLE closes SEnA and routes the case by worker category and claim: kasambahay labor disputes stay with DOLE Regional Office IX for resolution (RA No. 10361 Sec. 37 and IRR Rule XI), private-sector simple money claims (₱5,000.00 or less without reinstatement) and workplace inspections stay with DOLE Regional Office IX, while illegal dismissal, reinstatement, damages, or private-sector money claims over ₱5,000.00 go to NLRC RAB IX.',
  },
];

export const DOCUMENTS_TO_PREPARE: string[] = [
  'Valid government-issued ID',
  'Employer details: business name, owner or manager name (if known), and complete workplace address',
  'Proof of employment: company ID, contract, certificate of employment, daily time records (DTR/timecards), or work schedules',
  'Proof of pay or underpayment: payslips, payroll sheets, bank or e-wallet transfer screenshots, or your written log of dates worked and pay received',
  'Supporting records (if available): text messages, chat logs, emails, memos, or suspension or termination notices',
];

export const POST_SENA_JURISDICTION: {
  summary: string;
  paths: JurisdictionPath[];
  prescriptiveNote: string;
} = {
  summary:
    'Under Republic Act No. 10396, SEnA conciliation-mediation (up to 30 calendar days) is the mandatory first step. If SEnA ends without a settlement, the next venue depends on whether you are a kasambahay or a private-sector worker and on the nature and amount of your claim.',
  paths: [
    {
      id: 'kasambahay-dole',
      audience: 'Domestic workers (kasambahays)',
      venue: 'DOLE Regional Office IX / Field Office (does not go to NLRC)',
      legalBasis: 'RA No. 10361, Section 37 & IRR Rule XI',
      summary:
        'All labor-related kasambahay disputes are filed with and resolved by the DOLE Regional or Field Office having jurisdiction over the household. When SEnA conciliation-mediation ends without settlement, DOLE Regional Office IX handles formal disposition and decision (appealable to the DOLE Secretary). Separate criminal or civil actions are filed with regular courts.',
      contactAnchor: '#contact-dole-ro9',
      contactLabel: 'View DOLE Regional Office IX contact details',
    },
    {
      id: 'private-dole',
      audience: 'Private-sector simple money claims & workplace inspections',
      venue: 'DOLE Regional Office IX',
      legalBasis: 'Labor Code Articles 128 & 129',
      summary:
        'Simple money claims of ₱5,000.00 or less per worker without a claim for reinstatement fall under the DOLE Regional Director (Art. 129). Active-workplace labor-standards inspections and compliance orders stay with DOLE Regional Office IX regardless of amount (Art. 128).',
      contactAnchor: '#contact-dole-ro9',
      contactLabel: 'View DOLE Regional Office IX contact details',
    },
    {
      id: 'private-nlrc',
      audience: 'Private-sector adversarial, reinstatement, or higher-value money claims',
      venue: 'NLRC Regional Arbitration Branch IX (RAB IX)',
      legalBasis: 'Labor Code Article 224 (formerly Art. 217)',
      summary:
        'After SEnA issues a Referral (Certificate of Non-Settlement), private-sector cases proceed to NLRC RAB IX only when they involve illegal dismissal, unfair labor practices, claims accompanied by reinstatement, damages, or monetary claims exceeding ₱5,000.00.',
      contactAnchor: '#contact-nlrc-rab9',
      contactLabel: 'View NLRC RAB IX Zamboanga City contact details',
    },
  ],
  prescriptiveNote:
    'Prescriptive period note: wage and money claims under the Labor Code generally prescribe within 3 years from when the cause of action accrued. Confirm filing deadlines and venue directly with DOLE or legal counsel.',
};

export const OFFICIAL_CHANNELS: OfficialChannel[] = [
  {
    id: 'dole-arms',
    name: 'DOLE ARMS (Online e-SEnA Filing & Tracking)',
    badge: 'Verified live · 5 December 2026',
    summary:
      'Submit and track an electronic Single Entry Approach (SEnA) Request for Assistance (RFA) 24/7 for private-sector or kasambahay wage claims.',
    primaryLabel: 'Open DOLE ARMS Portal',
    primaryHref: 'https://arms.dole.gov.ph/',
    isExternal: true,
    note: 'Verified live HTTP 200 on 5 December 2026 at https://arms.dole.gov.ph/.',
  },
  {
    id: 'dole-hotline-1530',
    name: 'DOLE Hotline 15/30 (1530)',
    badge: '24/7 Helpline · Replaced 1349',
    summary:
      'Nationwide 24/7 DOLE assistance line for unpaid or underpaid minimum wages, labor standards inquiries, and referral to regional offices.',
    primaryLabel: 'Call 1530',
    primaryHref: 'tel:1530',
    copyValue: '1530',
    isExternal: false,
    note: 'Confirmed on arms.dole.gov.ph on 5 December 2026 (DOLE launched Hotline 1530 in November 2026, replacing legacy hotline 1349; no test call was made).',
  },
];

export const AGENCY_CONTACTS: AgencyContact[] = [
  {
    id: 'dole-zcfo',
    name: 'DOLE Zamboanga City Field Office (ZCFO)',
    role: 'Local SEnA & Labor Standards Field Office',
    verificationStatus: 'indexed-only',
    verificationBadge: 'Indexed official directory · Confirm before visiting',
    address: 'Lot 4 Block 2, National Pasonanca Road, Brgy. Pasonanca, Zamboanga City',
    addressNote:
      'Conflicting official listings: newer indexed dole.gov.ph records list Pasonanca Road, while older DOLE Region IX archives list Room 200, Cortez Building, Evangelista St., Sta. Catalina. Call before visiting.',
    phones: [
      { display: '(062) 991-3376', href: 'tel:0629913376', label: 'Landline' },
      { display: '0917-724-4339', href: 'tel:09177244339', label: 'Mobile' },
    ],
    email: 'ro9_zamboanga@dole.gov.ph',
    officeHours: null,
    missingHoursText: 'Missing — not confirmed in accessible DOLE directory.',
    websiteUrl: 'https://ro9.dole.gov.ph/',
    websiteLabel: 'DOLE Region IX portal (ro9.dole.gov.ph)',
    verificationNote:
      'Indexed official DOLE directory listing. Direct fetch of ro9.dole.gov.ph returned HTTP 403 on 5 December 2026; no test call was made.',
  },
  {
    id: 'dole-ro9',
    name: 'DOLE Regional Office IX (Zamboanga Peninsula)',
    role: 'Regional Labor Office, Enforcement & Kasambahay Dispute Resolution',
    verificationStatus: 'indexed-only',
    verificationBadge: 'Indexed official directory · Confirm before visiting',
    address: 'Cortez Building, Evangelista Street, Sta. Catalina, Zamboanga City',
    addressNote:
      'Some older directories list QNS Building, Veterans Ave. Extension, Tumaga. Confirm before visiting.',
    phones: [
      { display: '(062) 991-2673', href: 'tel:0629912673', label: 'Landline' },
      { display: '(062) 955-0214', href: 'tel:0629550214', label: 'Landline' },
    ],
    email: 'ro9@dole.gov.ph',
    officeHours: null,
    missingHoursText: 'Missing — not confirmed in accessible DOLE directory.',
    websiteUrl: 'https://ro9.dole.gov.ph/',
    websiteLabel: 'DOLE Region IX portal (ro9.dole.gov.ph)',
    verificationNote:
      'Indexed official DOLE directory listing. Direct fetch of ro9.dole.gov.ph and dole.gov.ph returned HTTP 403 on 5 December 2026; no test call was made.',
  },
  {
    id: 'rtwpb-9',
    name: 'RTWPB IX — Regional Tripartite Wages and Productivity Board – IX',
    role: 'Wage Order Inquiries & Exemptions',
    verificationStatus: 'direct',
    verificationBadge: 'Verified live · 5 December 2026',
    address:
      'Compartment 2-F, H.C. Marketing Bldg., Gov. Camins Avenue, Zamboanga City 7000',
    phones: [{ display: '(062) 991-2672', href: 'tel:0629912672', label: 'Tel. / Telefax' }],
    email: 'rb9@nwpc.dole.gov.ph',
    officeHours: null,
    missingHoursText: 'Missing — not listed on the NWPC Region IX page.',
    websiteUrl: 'https://nwpc.dole.gov.ph/region-ix/',
    websiteLabel: 'NWPC Region IX page',
    verificationNote:
      'Directly verified on nwpc.dole.gov.ph/region-ix/ and nwpc.dole.gov.ph/connect-with-us/ on 5 December 2026 (NWPC National Office: (02) 8527-8013 · info@nwpc.dole.gov.ph); no test call was made.',
  },
  {
    id: 'nlrc-rab9',
    name: 'NLRC Regional Arbitration Branch IX (RAB IX)',
    role: 'Conditional Formal Arbitration (Private Sector After SEnA)',
    verificationStatus: 'indexed-only',
    verificationBadge: 'Indexed official directory · Confirm before visiting',
    address:
      'EFT Realty Building, S. Bulahan Drive, San Jose Road, Baliwasan, Zamboanga City 7000',
    phones: [
      { display: '(062) 991-4698', href: 'tel:0629914698', label: 'Telephone' },
      { display: '(062) 991-3771', href: 'tel:0629913771', label: 'Telefax' },
    ],
    email: 'rab9.admin@nlrc.dole.gov.ph',
    officeHours: null,
    missingHoursText: 'Missing — not confirmed in accessible NLRC directory.',
    websiteUrl: 'https://nlrc.dole.gov.ph/contact',
    websiteLabel: 'NLRC Contact Directory',
    verificationNote:
      'Indexed official NLRC directory listing. Direct fetch of nlrc.dole.gov.ph returned HTTP 403 on 5 December 2026; no test call was made.',
  },
];

export const WAGE_SOURCES: WageSourceRecord[] = [
  {
    title: 'NWPC Region IX (Zamboanga Peninsula) Wage Rates & Board Directory',
    publisher: 'National Wages and Productivity Commission (NWPC) – DOLE',
    url: 'https://nwpc.dole.gov.ph/region-ix/',
    period: 'Current as of 1 June 2026 (RIX-24) and 20 May 2026 (RIX-DW-06)',
    retrievedDateLabel: RETRIEVED_DATE_LABEL,
    accessNote: 'Direct HTTP 200 verification.',
  },
  {
    title: 'Wage Order No. RIX-24 (Private Sector Daily Minimum Wage)',
    publisher: 'RTWPB IX / NWPC – DOLE',
    url: 'https://nwpc.dole.gov.ph/wp-content/uploads/2025/12/Wage-Order-No.-RIX-24.pdf',
    period: 'Issued 24 Nov 2025; 1st tranche 1 Jan 2026; 2nd tranche 1 Jun 2026',
    retrievedDateLabel: RETRIEVED_DATE_LABEL,
    accessNote: 'Direct PDF HTTP 200 verification.',
  },
  {
    title: 'Wage Order No. RIX-23 (Previous Private Sector Order)',
    publisher: 'RTWPB IX / NWPC – DOLE',
    url: 'https://nwpc.dole.gov.ph/wp-content/uploads/2024/11/Wage-Order-No.-RIX-23.pdf',
    period: 'Effective 12 December 2024',
    retrievedDateLabel: RETRIEVED_DATE_LABEL,
    accessNote: 'Direct PDF HTTP 200 verification.',
  },
  {
    title: 'Wage Order No. RIX-DW-06 (Domestic Workers / Kasambahay)',
    publisher: 'RTWPB IX / NWPC – DOLE',
    url: 'https://nwpc.dole.gov.ph/wp-content/uploads/2026/05/Wage-Order-No.-RIX-DW-06.pdf',
    period: 'Issued 16 Apr 2026; published 4 May 2026; effective 20 May 2026',
    retrievedDateLabel: RETRIEVED_DATE_LABEL,
    accessNote: 'Direct PDF HTTP 200 verification.',
  },
  {
    title: 'Wage Order No. RIX-DW-05 (Previous Domestic Workers Order)',
    publisher: 'RTWPB IX / NWPC – DOLE',
    url: 'https://nwpc.dole.gov.ph/wp-content/uploads/2025/03/Wage-Order-No.-RIX-DW-05.pdf',
    period: 'Effective 3 April 2025',
    retrievedDateLabel: RETRIEVED_DATE_LABEL,
    accessNote: 'Direct PDF HTTP 200 verification.',
  },
  {
    title: 'Wage Order No. BARMM-DW-01 (Previous Sulu Domestic Workers Order)',
    publisher: 'BTWPB / MOLE-BARMM (via NWPC – DOLE)',
    url: 'https://nwpc.dole.gov.ph/wp-content/uploads/2024/09/WO-No.-BARMM-DW-01.pdf',
    period: 'Signed 19 Aug 2024; published 3 Sep 2024; effective 19 Sep 2024',
    retrievedDateLabel: '7 December 2026',
    accessNote: 'Direct PDF HTTP 200 verification.',
  },
  {
    title: 'Republic Act No. 10361 (Batas Kasambahay), Section 37',
    publisher: 'Supreme Court E-Library',
    url: 'https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/51514',
    period: 'Mechanism for Settlement of Disputes (DOLE Regional Office jurisdiction)',
    retrievedDateLabel: '7 December 2026',
    accessNote: 'Direct HTTP 200 verification.',
  },
  {
    title: 'Implementing Rules and Regulations of RA No. 10361 (Rule XI, p. 18)',
    publisher: 'DOLE / NWPC',
    url: 'https://nwpc.dole.gov.ph/wp-content/uploads/2023/04/IRR-of-RA-10361-Batas-Kasambahay.pdf',
    period: 'Post-SEnA dispute settlement and DOLE Regional Office disposition',
    retrievedDateLabel: '7 December 2026',
    accessNote: 'Direct PDF HTTP 200 verification.',
  },
  {
    title: 'NWPC Frequently Asked Questions (Normal 8-Hour Working Day Basis)',
    publisher: 'National Wages and Productivity Commission (NWPC) – DOLE',
    url: 'https://nwpc.dole.gov.ph/faqs/',
    period: 'Normal working hours (not exceeding 8 hours/day) and wage computation basis',
    retrievedDateLabel: '7 December 2026',
    accessNote: 'Direct HTTP 200 verification.',
  },
  {
    title: 'NWPC Connect With Us (National & RTWPB Directory)',
    publisher: 'National Wages and Productivity Commission (NWPC) – DOLE',
    url: 'https://nwpc.dole.gov.ph/connect-with-us/',
    period: 'Active board directory',
    retrievedDateLabel: RETRIEVED_DATE_LABEL,
    accessNote: 'Direct HTTP 200 verification.',
  },
  {
    title: 'DOLE Assistance for Request Management System (ARMS / e-SEnA) & Hotline 1530',
    publisher: 'Department of Labor and Employment (DOLE)',
    url: 'https://arms.dole.gov.ph/',
    period: 'Active online SEnA filing portal',
    retrievedDateLabel: RETRIEVED_DATE_LABEL,
    accessNote: 'Direct HTTP 200 verification.',
  },
  {
    title: 'DOLE Region IX & NLRC RAB IX Official Contact Directories',
    publisher: 'DOLE Region IX / NLRC',
    url: 'https://nlrc.dole.gov.ph/contact',
    period: 'Indexed official directory records',
    retrievedDateLabel: RETRIEVED_DATE_LABEL,
    accessNote:
      'Direct fetches to ro9.dole.gov.ph, www.dole.gov.ph, and nlrc.dole.gov.ph returned HTTP 403 on 5 December 2026; contact entries retain indexed official records with conflicting addresses and missing office hours flagged.',
  },
];
