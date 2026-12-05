// Zamboanga City school directory (issue #36).
// Cleaned from retained source snapshots in src/content/schools/.
// Missing/unknown fields are null (never guessed); see src/data/schools.manifest.json.

export type SchoolSector = 'Public' | 'Private';

// DepEd Modified Curricular Offering Classification, plus a documented
// "Purely Kindergarten" extension for kinder-only private centers.
export type CurricularClassification =
  | 'Purely Kindergarten'
  | 'Purely ES'
  | 'ES and JHS (K to 10)'
  | 'JHS with SHS'
  | 'Purely JHS'
  | 'Purely SHS'
  | 'All Offering (K to 12)';

export interface SchoolOffers {
  kindergarten: boolean;
  elementary: boolean;
  junior_high: boolean;
  senior_high: boolean;
}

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
  data_quality: string | null;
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
  data_quality: string | null;
}
