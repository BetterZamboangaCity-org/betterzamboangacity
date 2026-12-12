import type { APIRoute } from 'astro';
import { createHash } from 'node:crypto';
import { fetchAppropriationOrdinances, fetchBarangays, fetchBasicEducationSchools, fetchEmergencyFacilities, fetchHigherEducationInstitutions, fetchMinimumWageRates, fetchOrdinances, fetchRevenueOrdinances } from '../../../lib/civic-data';
import { civicJsonResponse } from '../../../lib/civic-api';
import ordinanceSource from '../../../data/ordinances.manifest.json';
import repositorySource from '../../../data/repository.manifest.json';
import schoolSource from '../../../data/schools.manifest.json';
import ordinanceRaw from '../../../data/ordinances.json?raw';
import revenueOrdinanceRaw from '../../../data/revenue-ordinances.json?raw';
import appropriationOrdinanceRaw from '../../../data/appropriation-ordinances.json?raw';
import barangayRaw from '../../../data/barangays.json?raw';
import facilitiesRaw from '../../../data/emergency-facilities.json?raw';
import minimumWageRaw from '../../../data/minimum-wage.json?raw';
import basicEducationRaw from '../../../data/schools-basic-education.json?raw';
import higherEducationRaw from '../../../data/schools-higher-education.json?raw';
import reconciliation from '../../../data/barangay-reconciliation.json';
import reconciliationRaw from '../../../data/barangay-reconciliation.json?raw';

const basicEducationSource = schoolSource.datasets.find(dataset => dataset.dataset === 'basic-education')!;
const higherEducationSource = schoolSource.datasets.find(dataset => dataset.dataset === 'higher-education')!;

export const prerender = true;

function metadata(name: string, data: unknown[], capturedAt: string, rawSource: string) {
  return {
    url: `${import.meta.env.BASE_URL}api/v1/${name}.json`,
    recordCount: data.length,
    capturedAt,
    revision: `sha256:${createHash('sha256').update(JSON.stringify(data), 'utf8').digest('hex')}`,
    sourceRevision: `sha256:${createHash('sha256').update(rawSource, 'utf8').digest('hex')}`,
  };
}

export const GET: APIRoute = async () => {
  const [ordinances, revenueOrdinances, appropriationOrdinances, barangays, facilities, minimumWageRates, basicEducation, higherEducation] = await Promise.all([
    fetchOrdinances(), fetchRevenueOrdinances(), fetchAppropriationOrdinances(), fetchBarangays(), fetchEmergencyFacilities(), fetchMinimumWageRates(),
    fetchBasicEducationSchools(), fetchHigherEducationInstitutions(),
  ]);
  return civicJsonResponse({
    apiVersion: 'v1',
    datasets: {
      ordinances: {
        ...metadata('ordinances', ordinances.data, ordinanceSource.capturedFrom, ordinanceRaw),
        source: ordinanceSource.sourcePublisher,
      },
      'regulatory-ordinances': {
        ...metadata('ordinances/regulatory', ordinances.data, ordinanceSource.capturedFrom, ordinanceRaw),
        source: ordinanceSource.sourcePublisher,
      },
      'revenue-ordinances': {
        ...metadata('ordinances/revenue', revenueOrdinances.data, '2026-12-04', revenueOrdinanceRaw),
        source: { publisher: 'Zamboanga City Government', url: 'https://zamboangacity.gov.ph/revenue/' },
      },
      'appropriation-ordinances': {
        ...metadata('ordinances/appropriation', appropriationOrdinances.data, '2026-12-05', appropriationOrdinanceRaw),
        source: { publisher: 'Zamboanga City Government', url: 'https://zamboangacity.gov.ph/appropriation/' },
      },
      barangays: {
        ...metadata('barangays', barangays.data, repositorySource.capturedAt, barangayRaw),
        source: { kind: 'repository', baseCommit: repositorySource.baseCommit },
        reconciliation: {
          verifiedAt: reconciliation.verifiedAt,
          populationYear: reconciliation.populationYear,
          populationSource: reconciliation.populationSource,
          districtSource: reconciliation.districtSource,
          revision: `sha256:${createHash('sha256').update(reconciliationRaw, 'utf8').digest('hex')}`,
        },
      },
      'emergency-facilities': {
        ...metadata('emergency-facilities', facilities.data, repositorySource.capturedAt, facilitiesRaw),
        source: { kind: 'repository', baseCommit: repositorySource.baseCommit },
        verification: 'Retained repository capture. Facility contacts and coordinates have not been re-verified against current primary sources.',
      },
      'minimum-wage': {
        ...metadata('minimum-wage', minimumWageRates.data, '2026-12-07', minimumWageRaw),
        source: {
          publisher: 'National Wages and Productivity Commission (NWPC) – DOLE / RTWPB IX',
          url: 'https://nwpc.dole.gov.ph/region-ix/',
          wageOrders: ['Wage Order No. RIX-24', 'Wage Order No. RIX-DW-06'],
        },
      },
      'schools-basic-education': {
        ...metadata('schools/basic-education', basicEducation.data, basicEducationSource.retrievedAt, basicEducationRaw),
        source: { publisher: basicEducationSource.publisher, ...basicEducationSource.source },
        sourcePeriod: basicEducationSource.sourcePeriod,
        verification: basicEducationSource.verification,
        reconciliation: {
          reconciledAt: schoolSource.reconciledAt,
          coverageStatus: schoolSource.reconciliation.coverageStatus,
          verifiedSchoolIds: basicEducationSource.verifiedSchoolIds?.appliedCount ?? 0,
          verifiedWebsites: basicEducationSource.reconciledFields?.verifiedWebsitesCount ?? 0,
          reconciledBarangays: basicEducationSource.reconciledFields?.reconciledBarangayAndDistrictCount ?? 0,
        },
        redistribution: schoolSource.redistribution.status,
      },
      'schools-higher-education': {
        ...metadata('schools/higher-education', higherEducation.data, higherEducationSource.retrievedAt, higherEducationRaw),
        source: { publisher: higherEducationSource.publisher, ...higherEducationSource.source },
        sourcePeriod: higherEducationSource.sourcePeriod,
        verification: higherEducationSource.verification,
        reconciliation: {
          reconciledAt: schoolSource.reconciledAt,
          coverageStatus: schoolSource.reconciliation.coverageStatus,
          websiteDispositions: higherEducationSource.websiteCorrections?.length ?? 0,
        },
        redistribution: schoolSource.redistribution.status,
      },
    },
  });
};
