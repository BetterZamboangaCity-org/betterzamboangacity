export interface CityOfficial {
  id?: string;
  lastName: string;
  firstName: string;
  middleName?: string;
  middleNameSource?: string;
  title?: string;
  fullName: string;
  position: string;
  party?: string;
  year: number;
  province: string;
  city: string;
  region?: string;
  sex?: string;
  sexSource?: string;
  district?: string;
  photoUrl?: string;
}

export interface Barangay {
  id: string;
  slug: string;
  name: string;
  district: number;
  coast: string;
  category: string;
  zipCode?: string;
  population?: string;
  barangayCaptain?: string;
  hallAddress?: string;
  phone?: string;
  psgcUrl?: string;
  sourceName?: string;
  populationYear?: number;
}

export interface EmergencyFacility {
  id: string;
  name: string;
  category: string;
  catLabel: string;
  lat: number;
  lng: number;
  phone: string;
  address: string;
}

export interface WageTranche {
  tranche: number;
  effectiveDate: string;
  increaseAmount: number;
  wageAmount: number;
}

export interface PreviousWageOrder {
  orderNumber: string;
  territory: string;
  previousAmount: number;
  effectiveDate: string;
  officialOrderUrl: string;
}

export interface MinimumWageRate {
  id: string;
  psgcCode: string;
  psgcCorrespondenceCode: string;
  region: string;
  category: 'private-sector' | 'domestic-workers';
  sector: string;
  scopeNote: string;
  areaClassification: string;
  appliesToZamboangaCity: boolean;
  wagePeriod: 'Daily' | 'Monthly';
  currency: string;
  currentAmount: number;
  previousAmount: number;
  increaseAmount: number;
  tranches: WageTranche[];
  orderNumber: string;
  status: string;
  issuingBoard: string;
  publisher: string;
  issuedDate: string;
  publishedDate: string;
  effectiveDate: string;
  firstTrancheEffectiveDate: string | null;
  officialOrderUrl: string;
  previousOrders: PreviousWageOrder[];
  regionalSummaryUrl: string;
  retrievedDate: string;
}
