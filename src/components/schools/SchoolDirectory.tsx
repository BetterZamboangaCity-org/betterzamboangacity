import React, { useEffect, useMemo, useState } from 'react';
import {
  CURRICULAR_CLASSIFICATIONS,
  type BasicEducationSchool,
  type HigherEducationInstitution,
  type SchoolAdditionalSource,
  type SchoolRosterStatus,
  type SchoolSource,
} from '../../types/school';
import {
  fetchBasicEducationSchools,
  fetchHigherEducationInstitutions,
} from '../../lib/civic-data-client';

type Dataset = 'basic' | 'higher';

const LEVELS: { value: string; label: string; key: keyof BasicEducationSchool['offers'] }[] = [
  { value: 'kindergarten', label: 'Kindergarten', key: 'kindergarten' },
  { value: 'elementary', label: 'Elementary', key: 'elementary' },
  { value: 'junior_high', label: 'Junior High (7–10)', key: 'junior_high' },
  { value: 'senior_high', label: 'Senior High (11–12)', key: 'senior_high' },
];

const CHED_TYPES: { value: string; label: string }[] = [
  { value: 'SUC', label: 'SUC — State University/College' },
  { value: 'LUC', label: 'LUC — Local University/College' },
  { value: 'OGS', label: 'OGS — Other Government School' },
  { value: 'Private', label: 'Private' },
];

const SOURCE_NOTE =
  'As-of source snapshots (retrieved 6 Dec 2026; reconciled 8 Dec 2026). Every record cites its primary source and retrieval date, plus secondary official sources where DepEd ESC School IDs (14), official institution websites (17), or PSA/City barangay-district localities (56) were verified. Unverified or unresolvable fields show as Not listed — never guessed. These snapshots do not certify complete current operational coverage: conflicting entries (such as STI Zamboanga, whose 2022 corporate disclosure records 2021 cessation while DepEd/CHED lists retain it, and AMA / Western Mindanao Foundation College, which appear in DepEd SHS and CHED’s online directory but not the 20-row CHED CSV extract) remain flagged pending primary agency reconciliation under issue #16.';

function Missing() {
  // slate-600 (#475569) clears WCAG AA (>=4.5:1) on both white and slate-50.
  return <span className="text-slate-600 italic">Not listed</span>;
}

function RosterStatusBadge({ status }: { status: SchoolRosterStatus }) {
  if (status === 'retained_snapshot') return null;
  const meta: Record<Exclude<SchoolRosterStatus, 'retained_snapshot'>, { label: string; styles: string }> = {
    conflicting_closure_evidence: {
      label: 'Closure conflict',
      styles: 'bg-rose-50 text-rose-900 border-rose-200',
    },
    renamed_institution: {
      label: 'Renamed in sources',
      styles: 'bg-amber-50 text-amber-900 border-amber-200',
    },
    source_omission_conflict: {
      label: 'Cross-source conflict',
      styles: 'bg-amber-50 text-amber-900 border-amber-200',
    },
  };
  const item = meta[status];
  return (
    <span className={`inline-flex items-center rounded-[2px] border px-2 py-0.5 text-xs font-bold ${item.styles}`}>
      {item.label}
    </span>
  );
}

function SourceCitation({
  source,
  additionalSources,
}: {
  source: SchoolSource;
  additionalSources: SchoolAdditionalSource[];
}) {
  const uniqueExtras = useMemo(() => {
    const seen = new Set<string>();
    return additionalSources.filter((item) => {
      const key = `${item.name}|${item.url}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [additionalSources]);

  return (
    <span className="text-xs leading-snug text-slate-700">
      <a
        href={source.url}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-blue-700 underline decoration-blue-300 underline-offset-2 hover:text-blue-900"
      >
        {source.name}
      </a>{' '}
      <span className="text-slate-600">(retrieved {source.retrievedAt})</span>
      {uniqueExtras.map((extra) => (
        <React.Fragment key={`${extra.name}|${extra.url}`}>
          {' · '}
          <a
            href={extra.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-blue-700 underline decoration-blue-300 underline-offset-2 hover:text-blue-900"
          >
            {extra.name}
          </a>{' '}
          <span className="text-slate-600">(verified {extra.verifiedAt})</span>
        </React.Fragment>
      ))}
    </span>
  );
}

function SelectField({
  id,
  label,
  value,
  onChange,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-[2px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200"
      >
        {children}
      </select>
    </div>
  );
}

function SectorBadge({ sector }: { sector: 'Public' | 'Private' }) {
  const styles = sector === 'Public'
    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
    : 'bg-violet-50 text-violet-800 border-violet-200';
  return (
    <span className={`inline-flex items-center rounded-[2px] border px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${styles}`}>
      {sector}
    </span>
  );
}

function TypeBadge({ type }: { type: string }) {
  const isGov = type === 'SUC' || type === 'LUC' || type === 'OGS';
  const styles = isGov
    ? 'bg-blue-50 text-blue-800 border-blue-200'
    : 'bg-violet-50 text-violet-800 border-violet-200';
  return (
    <span className={`inline-flex items-center rounded-[2px] border px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${styles}`}>
      {type}
    </span>
  );
}

function WebsiteLink({ website }: { website: string | null }) {
  if (!website) return <Missing />;
  const href = /^https?:\/\//i.test(website) ? website : `https://${website}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="break-all font-semibold text-blue-700 underline decoration-blue-300 underline-offset-2 hover:text-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-200"
    >
      {website.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
    </a>
  );
}

export const SchoolDirectory: React.FC = () => {
  const [dataset, setDataset] = useState<Dataset>('basic');
  const [basic, setBasic] = useState<BasicEducationSchool[]>([]);
  const [higher, setHigher] = useState<HigherEducationInstitution[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [search, setSearch] = useState('');
  const [level, setLevel] = useState('all');
  const [sector, setSector] = useState('all');
  const [classification, setClassification] = useState('all');
  const [chedType, setChedType] = useState('all');

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchBasicEducationSchools(controller.signal),
      fetchHigherEducationInstitutions(controller.signal),
    ])
      .then(([basicResult, higherResult]) => {
        if (controller.signal.aborted) return;
        setBasic(basicResult.data);
        setHigher(higherResult.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, []);

  const query = search.trim().toLowerCase();

  const filteredBasic = useMemo(() => {
    return basic.filter((school) => {
      if (
        query &&
        !`${school.name} ${school.address ?? ''} ${school.barangay ?? ''} ${school.deped_school_id ?? ''}`
          .toLowerCase()
          .includes(query)
      ) {
        return false;
      }
      if (sector !== 'all' && school.sector !== sector) return false;
      if (classification !== 'all' && school.curricular_classification !== classification) return false;
      if (level !== 'all') {
        const def = LEVELS.find((item) => item.value === level);
        if (def && !school.offers[def.key]) return false;
      }
      return true;
    });
  }, [basic, query, sector, classification, level]);

  const filteredHigher = useMemo(() => {
    return higher.filter((inst) => {
      if (query && !inst.name.toLowerCase().includes(query)) return false;
      if (chedType !== 'all' && inst.institution_type !== chedType) return false;
      return true;
    });
  }, [higher, query, chedType]);

  const resultCount = dataset === 'basic' ? filteredBasic.length : filteredHigher.length;
  const totalCount = dataset === 'basic' ? basic.length : higher.length;

  if (isLoading) {
    return (
      <div className="rounded-[2px] border border-slate-200 bg-white p-10 text-center text-slate-600" role="status">
        Loading the school directory…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-[2px] border border-red-200 bg-red-50 p-10 text-center text-red-800" role="alert">
        The school directory data is unavailable right now. Please try again later.
      </div>
    );
  }

  return (
    <section aria-label="Zamboanga City school directory" className="space-y-6">
      {/* Dataset toggle */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="School sector">
        {([
          { id: 'basic', label: `Basic Education (DepEd) · ${basic.length}` },
          { id: 'higher', label: `Higher Education (CHED) · ${higher.length}` },
        ] as const).map((tab) => {
          const active = dataset === tab.id;
          return (
            <button
              key={tab.id}
              id={`school-tab-${tab.id}`}
              role="tab"
              aria-selected={active}
              aria-controls="school-panel"
              tabIndex={active ? 0 : -1}
              onClick={() => setDataset(tab.id)}
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const order: Dataset[] = ['basic', 'higher'];
                const i = order.indexOf(tab.id);
                const nextIndex =
                  event.key === 'Home' ? 0 :
                  event.key === 'End' ? order.length - 1 :
                  event.key === 'ArrowLeft' ? (i - 1 + order.length) % order.length :
                  (i + 1) % order.length;
                const next = order[nextIndex];
                setDataset(next);
                document.getElementById(`school-tab-${next}`)?.focus();
              }}
              className={`rounded-[2px] border px-4 py-2 text-sm font-bold transition focus:outline-none focus:ring-2 focus:ring-blue-300 ${
                active
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div id="school-panel" role="tabpanel" aria-labelledby={`school-tab-${dataset}`} className="space-y-6">
        {/* Filters */}
        <div className="rounded-[2px] border border-slate-200 bg-white p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-1">
              <label htmlFor="school-search" className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Search
              </label>
              <input
                id="school-search"
                type="search"
                value={search}
                placeholder="School name, ID, or address…"
                onChange={(event) => setSearch(event.target.value)}
                className="rounded-[2px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200"
              />
            </div>

            {dataset === 'basic' ? (
              <>
                <SelectField id="filter-level" label="Level" value={level} onChange={setLevel}>
                  <option value="all">All levels</option>
                  {LEVELS.map((item) => (
                    <option key={item.value} value={item.value}>{item.label}</option>
                  ))}
                </SelectField>
                <SelectField id="filter-sector" label="Public / Private" value={sector} onChange={setSector}>
                  <option value="all">All sectors</option>
                  <option value="Public">Public</option>
                  <option value="Private">Private</option>
                </SelectField>
                <SelectField id="filter-classification" label="Curricular classification" value={classification} onChange={setClassification}>
                  <option value="all">All classifications</option>
                  {CURRICULAR_CLASSIFICATIONS.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </SelectField>
              </>
            ) : (
              <SelectField id="filter-ched" label="CHED type" value={chedType} onChange={setChedType}>
                <option value="all">All types</option>
                {CHED_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </SelectField>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-700" aria-live="polite">
              Showing {resultCount} of {totalCount}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setLevel('all');
                setSector('all');
                setClassification('all');
                setChedType('all');
              }}
              className="rounded-[2px] border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-200"
            >
              Reset filters
            </button>
          </div>
        </div>

        {/* Results */}
        {resultCount === 0 ? (
          <div className="rounded-[2px] border border-slate-200 bg-white p-10 text-center text-slate-600">
            No schools match these filters.
          </div>
        ) : dataset === 'basic' ? (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Basic education schools">
            {filteredBasic.map((school) => (
              <li key={school.id} className="min-w-0 flex flex-col gap-3 rounded-[2px] border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="min-w-0 break-words text-base font-bold leading-snug text-slate-900">{school.name}</h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <RosterStatusBadge status={school.roster_status} />
                    <SectorBadge sector={school.sector} />
                  </div>
                </div>
                <dl className="space-y-1.5 text-sm">
                  <div className="flex gap-2">
                    <dt className="w-24 sm:w-28 shrink-0 font-semibold text-slate-600">Classification</dt>
                    <dd className="min-w-0 break-words text-slate-800">{school.curricular_classification ?? <Missing />}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 sm:w-28 shrink-0 font-semibold text-slate-600">Levels</dt>
                    <dd className="min-w-0 break-words text-slate-800">{school.levels_offered_raw}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 sm:w-28 shrink-0 font-semibold text-slate-600">Address</dt>
                    <dd className="min-w-0 break-words text-slate-800">{school.address ?? <Missing />}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 sm:w-28 shrink-0 font-semibold text-slate-600">Locality</dt>
                    <dd className="min-w-0 break-words text-slate-800">
                      {school.barangay ? (
                        `${school.barangay}${school.district ? ` · ${school.district}` : ''}`
                      ) : (
                        <Missing />
                      )}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 sm:w-28 shrink-0 font-semibold text-slate-600">DepEd ID</dt>
                    <dd className="min-w-0 break-words text-slate-800">{school.deped_school_id ?? <Missing />}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 sm:w-28 shrink-0 font-semibold text-slate-600">Website</dt>
                    <dd className="min-w-0 break-words text-slate-800"><WebsiteLink website={school.website} /></dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 sm:w-28 shrink-0 font-semibold text-slate-600">Source</dt>
                    <dd className="min-w-0 break-words text-slate-800">
                      <SourceCitation source={school.source} additionalSources={school.additional_sources} />
                    </dd>
                  </div>
                </dl>
                {school.data_quality && (
                  <p className="break-words rounded-[2px] border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                    {school.data_quality}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Higher education institutions">
            {filteredHigher.map((inst) => (
              <li key={inst.id} className="min-w-0 flex flex-col gap-3 rounded-[2px] border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="min-w-0 break-words text-base font-bold leading-snug text-slate-900">{inst.name}</h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <RosterStatusBadge status={inst.roster_status} />
                    <TypeBadge type={inst.institution_type} />
                  </div>
                </div>
                <dl className="space-y-1.5 text-sm">
                  <div className="flex gap-2">
                    <dt className="w-24 sm:w-28 shrink-0 font-semibold text-slate-600">Website</dt>
                    <dd className="min-w-0 break-words text-slate-800"><WebsiteLink website={inst.website} /></dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 sm:w-28 shrink-0 font-semibold text-slate-600">Contact</dt>
                    <dd className="min-w-0 break-words text-slate-800">{inst.contact_numbers?.join(', ') ?? <Missing />}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 sm:w-28 shrink-0 font-semibold text-slate-600">Source</dt>
                    <dd className="min-w-0 break-words text-slate-800">
                      <SourceCitation source={inst.source} additionalSources={inst.additional_sources} />
                    </dd>
                  </div>
                </dl>
                {inst.data_quality && (
                  <p className="break-words rounded-[2px] border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                    {inst.data_quality}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-xs leading-relaxed text-slate-600">{SOURCE_NOTE}</p>
    </section>
  );
};

export default SchoolDirectory;
