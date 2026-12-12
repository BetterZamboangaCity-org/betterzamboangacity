// Zamboanga City school directory (issue #36).
// Cleaned from retained source snapshots in src/content/schools/.
// Missing/unknown fields are null (never guessed); see src/data/schools.manifest.json
// and docs/data/schools-reconciliation-2026-12-08.md.

export type SchoolSector = 'Public' | 'Private';

// DepEd Modified Curricular Offering Classification, plus a documented
// "Purely Kindergarten" extension for kinder-only private centers.
// Uses "ES and JHS" (without assuming Kindergarten) so Grades 1-10 schools
// with offers.kindergarten === false are not mislabelled as offering Kinder.
export const CURRICULAR_CLASSIFICATIONS = [
  'Purely Kindergarten',
  'Purely ES',
  'ES and JHS',
  'JHS with SHS',
  'Purely JHS',
  'Purely SHS',
  'All Offering (K to 12)',
] as const;

export type CurricularClassification = (typeof CURRICULAR_CLASSIFICATIONS)[number];

export interface SchoolOffers {
  kindergarten: boolean;
  elementary: boolean;
  junior_high: boolean;
  senior_high: boolean;
}

// Per-record primary source attribution so each exported row is independently citable.
export interface SchoolSource {
  dataset: string;
  publisher: string;
  name: string;
  url: string;
  retrievedAt: string;
}

// Secondary primary-source citation for any backfilled or reconciled field on a row.
export interface SchoolAdditionalSource {
  field: string;
  name: string;
  url: string;
  verifiedAt: string;
}

export type SchoolRosterStatus =
  | 'retained_snapshot'
  | 'conflicting_closure_evidence'
  | 'renamed_institution'
  | 'source_omission_conflict';

export interface BasicEducationSchool {
  id: string;
  name: string;
  sector: SchoolSector;
  deped_school_id: string | null;
  levels_offered_raw: string;
  curricular_classification: CurricularClassification | null;
  offers: SchoolOffers;
  address: string | null;
  barangay: string | null;
  district: string | null;
  website: string | null;
  roster_status: SchoolRosterStatus;
  data_quality: string | null;
  source: SchoolSource;
  additional_sources: SchoolAdditionalSource[];
}

// CHED institution type. SUC/LUC/OGS are government; Private is non-government.
export type HigherEducationType = 'SUC' | 'LUC' | 'OGS' | 'Private';

export interface HigherEducationInstitution {
  id: string;
  name: string;
  institution_type: HigherEducationType;
  municipality: string;
  province_as_listed: string | null;
  website: string | null;
  contact_numbers: string[] | null;
  roster_status: SchoolRosterStatus;
  data_quality: string | null;
  source: SchoolSource;
  additional_sources: SchoolAdditionalSource[];
}
