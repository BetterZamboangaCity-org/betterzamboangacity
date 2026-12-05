import type { APIRoute } from 'astro';
import { createHash } from 'node:crypto';
import { fetchBarangays, fetchEmergencyFacilities, fetchMinimumWageRates, fetchOrdinances } from '../../../lib/civic-data';
import { civicJsonResponse } from '../../../lib/civic-api';
import ordinanceSource from '../../../data/ordinances.manifest.json';
import repositorySource from '../../../data/repository.manifest.json';
import ordinanceRaw from '../../../data/ordinances.json?raw';
import barangayRaw from '../../../data/barangays.json?raw';
import facilitiesRaw from '../../../data/emergency-facilities.json?raw';
import minimumWageRaw from '../../../data/minimum-wage.json?raw';
import reconciliation from '../../../data/barangay-reconciliation.json';
import reconciliationRaw from '../../../data/barangay-reconciliation.json?raw';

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
  const [ordinances, barangays, facilities, minimumWageRates] = await Promise.all([
    fetchOrdinances(), fetchBarangays(), fetchEmergencyFacilities(), fetchMinimumWageRates(),
  ]);
  return civicJsonResponse({
    apiVersion: 'v1',
    datasets: {
      ordinances: {
        ...metadata('ordinances', ordinances.data, ordinanceSource.capturedFrom, ordinanceRaw),
        source: ordinanceSource.sourcePublisher,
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
        ...metadata('minimum-wage', minimumWageRates.data, '2026-12-05', minimumWageRaw),
        source: {
          publisher: 'National Wages and Productivity Commission (NWPC) – DOLE / RTWPB IX',
          url: 'https://nwpc.dole.gov.ph/region-ix/',
          wageOrders: ['Wage Order No. RIX-24', 'Wage Order No. RIX-DW-06'],
        },
      },
    },
  });
};
