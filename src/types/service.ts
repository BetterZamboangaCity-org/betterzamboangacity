export interface ServiceRecord {
  id: string;
  title: string;
  sourceTitle: string;
  office: string;
  contact?: { label: string; text: string; page: number };
  categoryId: string;
  summary: string;
  aliases: string[];
  legacyQueries?: string[];
  eligibility: string[];
  requirements: { item: string; where?: string; condition?: string }[];
  steps: { action: string; agencyAction?: string; fee?: string; time?: string }[];
  fees: string[];
  processingTime: string[];
  notes: string[];
  notStatedFields: string[];
  sourcePages: number[];
  sourceLocator: string;
  reviewedAt: string;
}

export interface ServiceSummary {
  id: string;
  title: string;
  office: string;
  categoryId: string;
  summary: string;
  aliases: string[];
  legacyQueries: string[];
}
