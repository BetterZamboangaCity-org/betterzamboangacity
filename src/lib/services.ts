import records from '../data/services.json';
import type { ServiceRecord, ServiceSummary } from '../types/service';

export const charter = {
  title: 'Zamboanga City Citizen’s Charter 2026, first edition',
  url: 'https://zamboangacity.gov.ph/wp-content/uploads/2026/03/LGU-ZAMBOANGA_CITIZENS-CHARTER-1ST-EDITION-2026_compressed.pdf',
  sha256: '828d81b5b5bae8ffc8d96ce3edd22185ac47cdf9c420204ac357a46fe82e1adc',
};

export const services: ServiceRecord[] = records;

// The directory needs search fields, not every requirement and procedure.
export const serviceIndex: ServiceSummary[] = services.map(({ id, title, sourceTitle, office, categoryId, summary, aliases, legacyQueries = [] }) =>
  ({ id, title, office, categoryId, summary, aliases: [...new Set([...aliases, sourceTitle])], legacyQueries })
);

// These office-directory rows were checked in the parent reconciliation.
const officeContacts = [
  { office: /civil registrar/i, text: '(062) 991-0807 · 09359684001', page: 762 },
  { office: /city health/i, text: '(062) 991-3781', page: 762 },
  { office: /city agricultur/i, text: '(062) 985-0910', page: 762 },
  { office: /city engineer/i, text: '(062) 991-0101', page: 762 },
  { office: /city environment|OCENR/i, text: '(062) 992-1306', page: 762 },
  { office: /city social welfare|CSWDO/i, text: '(062) 991-2896', page: 763 },
  { office: /city treasurer/i, text: '(062) 991-2938', page: 763 },
  { office: /disaster.*management|CDRRMO/i, text: '(062) 955-9601 (listed as 24/7)', page: 762 },
];

export const officeContactFor = (office: string) => officeContacts.find((contact) => contact.office.test(office));
