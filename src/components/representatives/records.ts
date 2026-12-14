import districtOneSnapshot from '../../content/congressman/congresswoman_L020_bills.json' with { type: 'json' };
import districtTwoSnapshot from '../../content/congressman/congressman_L095_bills.json' with { type: 'json' };
import type { Bill, RepresentativeData } from './types';

const principal = 'Principal Authored Bills';
const coauthor = 'Co-Authored Bills';

// September 2026 captures. Each pair names the copy and the original filing.
// A separately filed substitute can share the copy's bill number.
type Copy = [role: string, copy: string, original: string];

function reviewedRecords(data: RepresentativeData, member: string, pairs: Copy[]): RepresentativeData {
  if (data.profile.memberId !== member) throw new Error(`Expected House capture for ${member}`);
  const copies = new Set<Bill>();
  for (const [role, copy, original] of pairs) {
    const sources = data.bills.filter(b => b.billNo === original);
    const duplicates = data.bills.filter(b => b.billNo === copy && b.billStatus === `Substituted by ${copy}`);
    const source = sources[0];
    const duplicate = duplicates[0];
    if (sources.length !== 1 || duplicates.length !== 1 ||
        source.authorshipType !== role || duplicate.authorshipType !== role ||
        source.billStatus !== duplicate.billStatus || source.significance !== duplicate.significance ||
        source.primaryReferral !== duplicate.primaryReferral ||
        source.fullTitle !== duplicate.fullTitle || source.dateFiled !== duplicate.dateFiled ||
        source.dateRead !== duplicate.dateRead || source.principalAuthors !== duplicate.principalAuthors ||
        !source.history.fullHistoryText?.includes(`House Bill/Resolution No.: ${original}`) ||
        !duplicate.history.fullHistoryText?.includes(original)) {
      throw new Error(`Review House records for ${member}: ${copy} and ${original}`);
    }
    copies.add(duplicate);
  }

  const bills = data.bills.filter(b => !copies.has(b));
  const summary = {
    totalBills: bills.length,
    principalAuthoredCount: bills.filter(b => b.authorshipType === principal).length,
    coAuthoredCount: bills.filter(b => b.authorshipType === coauthor).length,
  };
  return { ...data, bills, summary };
}

export const districtOneRepresentative = reviewedRecords(districtOneSnapshot, 'L020', [
  [principal, 'HB06762', 'HB04934'],
  [principal, 'HB09048', 'HB06670'],
  [coauthor, 'HB06276', 'HB00484'],
  [coauthor, 'HB06739', 'HB05649'],
  [coauthor, 'HB06789', 'HB05831'],
  [coauthor, 'HB08043', 'HB05893'],
  [coauthor, 'HB08413', 'HB07417'],
  [coauthor, 'HB08420', 'HB06812'],
  [coauthor, 'HB08464', 'HB07443'],
  [coauthor, 'HB08476', 'HB06825'],
  [coauthor, 'HB08477', 'HB05481'],
  [coauthor, 'HB09305', 'HB08834'],
  [coauthor, 'HB09377', 'HB05759'],
  [coauthor, 'HB09461', 'HB05494'],
  [coauthor, 'HB09466', 'HB02425'],
  [coauthor, 'HB10923', 'HB06832'],
]);

export const districtTwoRepresentative = reviewedRecords(districtTwoSnapshot, 'L095', [
  [coauthor, 'HB08389', 'HB06771'],
]);
