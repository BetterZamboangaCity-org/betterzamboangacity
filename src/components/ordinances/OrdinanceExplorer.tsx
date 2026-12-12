import React, { useState, useMemo, useEffect } from 'react';
import type { Ordinance } from '../../types/ordinance';
import { fetchAppropriationOrdinances, fetchOrdinances, fetchRevenueOrdinances } from '../../lib/civic-data-client';
import { OrdinanceFilterSidebar } from './OrdinanceFilterSidebar';
import { OrdinanceTable } from './OrdinanceTable';
import { OrdinanceMobileCard } from './OrdinanceMobileCard';
import { OrdinancePreviewModal } from './OrdinancePreviewModal';
import { OrdinancePagination } from './OrdinancePagination';
import { OrdinanceFooterCredit } from './OrdinanceFooterCredit';

const LEY_DE_ZAMBOANGA_URL = 'https://zamboangacity-ordinance.vercel.app/';

function sourceSubjects(ordinance: Ordinance): string[] {
  if (Array.isArray(ordinance.ordinance_category_links)) {
    return ordinance.ordinance_category_links.flatMap(link => {
      const name = link?.ordinance_categories?.name;
      return typeof name === 'string' && name ? [name] : [];
    });
  }
  return [];
}

// Convert category string to URL-safe slug
function toSlug(name: string): string {
  return name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

// Clean ordinance number for URL route e.g., "Ordinance No. 948" -> "948"
function cleanOrdinanceNum(numStr: string): string {
  if (!numStr) return '';
  return numStr.replace(/^Ordinance\s*(?:No\.?)?\s*/i, '').trim();
}

function parseOrdinanceSortKey(numStr: string): [number, number, string] {
  const cleaned = cleanOrdinanceNum(numStr);
  const seriesSeq = cleaned.match(/^(\d{2,4})-(\d+)/);
  if (seriesSeq) {
    let series = parseInt(seriesSeq[1], 10);
    if (seriesSeq[1].length === 2) {
      series = series >= 50 ? 1900 + series : 2000 + series;
    }
    return [series, parseInt(seriesSeq[2], 10), cleaned];
  }
  const single = cleaned.match(/^(\d+)/);
  return [0, single ? parseInt(single[1], 10) : 0, cleaned];
}

function compareOrdinanceNumberAsc(a: Ordinance, b: Ordinance): number {
  const [serA, seqA, rawA] = parseOrdinanceSortKey(a.ordinance_number);
  const [serB, seqB, rawB] = parseOrdinanceSortKey(b.ordinance_number);
  if (serA !== serB) return serA - serB;
  if (seqA !== seqB) return seqA - seqB;
  return rawA.localeCompare(rawB, undefined, { numeric: true });
}

// Format string into formal Title Case
function toFormalTitleCase(str: string): string {
  if (!str) return '';
  if (/[a-z]/.test(str)) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  const minorWords = new Set([
    'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'so', 'the', 'to', 'up', 'yet', 'with'
  ]);

  return str
    .toLowerCase()
    .split(' ')
    .map((word, index, arr) => {
      if (!word) return '';
      const isFirstOrLast = index === 0 || index === arr.length - 1;
      if (isFirstOrLast || !minorWords.has(word)) {
        return word.charAt(0).toUpperCase() + word.slice(1);
      }
      return word;
    })
    .join(' ');
}

// Date Formatter Helper
function formatDateStr(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return dateStr;
  }
}

interface Props {
  initialCategory?: string;
}

export const OrdinanceExplorer: React.FC<Props> = ({ initialCategory = 'all' }) => {
  const [ordinances, setOrdinances] = useState<Ordinance[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Filters & State
  const isCityWebsite = initialCategory === 'revenue' || initialCategory === 'appropriation';
  const cityWebsiteUrl = initialCategory === 'appropriation'
    ? 'https://zamboangacity.gov.ph/appropriation/'
    : 'https://zamboangacity.gov.ph/revenue/';
  const sourceLabel = initialCategory === 'appropriation'
    ? 'zamboangacity.gov.ph/appropriation/'
    : 'zamboangacity.gov.ph/revenue/';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(isCityWebsite ? 'all' : initialCategory);
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [sidebarMode, setSidebarMode] = useState<'categories' | 'years'>('categories');
  const [sortBy, setSortBy] = useState<'number-desc' | 'number-asc' | 'year-desc' | 'year-asc'>('number-desc');
  const [itemsPerPage, setItemsPerPage] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Active modal preview
  const [activeModalOrdinance, setActiveModalOrdinance] = useState<Ordinance | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const loader = initialCategory === 'revenue'
      ? fetchRevenueOrdinances
      : initialCategory === 'appropriation'
        ? fetchAppropriationOrdinances
        : fetchOrdinances;
    loader(controller.signal).then(result => {
      if (!controller.signal.aborted) setOrdinances(result.data);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setIsLoading(false);
    });
    return () => controller.abort();
  }, [initialCategory]);

  // All records in the selected dataset belong to the route's scope.
  const scopedOrdinances = ordinances;

  // Compute Categories list with counts (excluding redundant regulatory category)
  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    scopedOrdinances.forEach((ord) => {
      sourceSubjects(ord).forEach((cat) => {
        const count = map.get(cat) || 0;
        map.set(cat, count + 1);
      });
    });
    return Array.from(map.entries())
      .filter(([name]) => {
        const slug = toSlug(name);
        return slug !== 'regulatory' && slug !== 'regulatory-ordinances' && slug !== 'regulatory-ordinance';
      })
      .map(([name, count]) => ({
        id: toSlug(name),
        name,
        count,
      }));
  }, [scopedOrdinances]);

  // Extract unique available years from dataset
  const availableYears = useMemo(() => {
    const yearsSet = new Set<string>();
    scopedOrdinances.forEach((ord) => {
      if (ord.ordinance_year) {
        yearsSet.add(String(ord.ordinance_year).trim());
      } else if (ord.date_approved) {
        try {
          const y = new Date(ord.date_approved).getFullYear();
          if (!isNaN(y)) yearsSet.add(String(y));
        } catch {
          // ignore
        }
      }
    });
    return Array.from(yearsSet).sort((a, b) => parseInt(b, 10) - parseInt(a, 10));
  }, [scopedOrdinances]);

  const handleCategorySelect = (slug: string) => {
    setSelectedCategory(slug);
    setSelectedYear('all');
    setCurrentPage(1);
  };

  const handleYearSelect = (year: string) => {
    setSelectedYear(year);
    setSelectedCategory('all');
    setCurrentPage(1);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  };

  // Filter ordinances
  const filteredOrdinances = useMemo(() => {
    return scopedOrdinances.filter((ord) => {
      if (selectedCategory !== 'all' && selectedCategory !== 'regulatory') {
        if (selectedCategory === 'revenue') {
          const isRevenue = sourceSubjects(ord).includes('Taxation & Revenue');
          if (!isRevenue) return false;
        } else if (selectedCategory === 'appropriation') {
          const isAppropriation = sourceSubjects(ord).includes('Appropriation');
          if (!isAppropriation) return false;
        } else {
          const selectedSlug = toSlug(selectedCategory);
          const matchesCat = sourceSubjects(ord).some(
            (cat) => toSlug(cat) === selectedSlug || cat.toLowerCase() === selectedCategory.toLowerCase()
          );
          if (!matchesCat) return false;
        }
      }

      if (selectedYear !== 'all') {
        const ordYearStr = String(ord.ordinance_year || '').trim();
        const dateApprovedYearStr = ord.date_approved ? String(new Date(ord.date_approved).getFullYear()) : '';
        if (ordYearStr !== selectedYear && dateApprovedYearStr !== selectedYear) {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const numMatch = ord.ordinance_number?.toLowerCase().includes(q);
        const titleMatch = ord.official_title?.toLowerCase().includes(q);
        const summaryMatch = ord.eli5_summary?.toLowerCase().includes(q);
        const catMatch = sourceSubjects(ord).some((cat) => cat.toLowerCase().includes(q));

        if (!numMatch && !titleMatch && !summaryMatch && !catMatch) {
          return false;
        }
      }

      return true;
    });
  }, [scopedOrdinances, selectedCategory, selectedYear, searchQuery]);

  // Sort ordinances
  const sortedOrdinances = useMemo(() => {
    return [...filteredOrdinances].sort((a, b) => {
      const yearA = parseInt(String(a.ordinance_year || 0), 10);
      const yearB = parseInt(String(b.ordinance_year || 0), 10);

      switch (sortBy) {
        case 'number-desc':
          return compareOrdinanceNumberAsc(b, a);
        case 'number-asc':
          return compareOrdinanceNumberAsc(a, b);
        case 'year-desc':
          return (yearB - yearA) || compareOrdinanceNumberAsc(b, a);
        case 'year-asc':
          return (yearA - yearB) || compareOrdinanceNumberAsc(a, b);
        default:
          return compareOrdinanceNumberAsc(b, a);
      }
    });
  }, [filteredOrdinances, sortBy]);

  // Pagination logic
  const totalPages = Math.ceil(sortedOrdinances.length / itemsPerPage) || 1;
  const paginatedOrdinances = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return sortedOrdinances.slice(start, start + itemsPerPage);
  }, [sortedOrdinances, currentPage, itemsPerPage]);

  const getExternalLink = (ord: Ordinance) => {
    if (isCityWebsite) {
      return ord.pdf_url || cityWebsiteUrl;
    }
    const cleanNum = cleanOrdinanceNum(ord.ordinance_number);
    return cleanNum ? `${LEY_DE_ZAMBOANGA_URL}ordinance/${cleanNum}` : LEY_DE_ZAMBOANGA_URL;
  };

  if (loadError || (!isLoading && ordinances.length === 0)) {
    return (
      <div className="w-full font-sans space-y-6">
        <p role="status" className="p-8 text-center text-slate-600">
          {loadError ? 'Ordinance records are unavailable. Try again later.' : 'No ordinance records are included in this snapshot.'}
        </p>
        <OrdinanceFooterCredit isCityWebsite={isCityWebsite} cityWebsiteUrl={cityWebsiteUrl} />
      </div>
    );
  }

  return (
    <div className="w-full font-sans space-y-6">

      {/* MOBILE LAYOUT */}
      <div className="block lg:hidden w-full space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3.5">
          {/* Mode Switch */}
          <div className="flex items-center justify-between p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              onClick={() => setSidebarMode('categories')}
              className={`flex-1 py-1.5 text-xs font-bold rounded transition-all ${
                sidebarMode === 'categories'
                  ? 'bg-[#0032A0] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Categories
            </button>
            <button
              onClick={() => setSidebarMode('years')}
              className={`flex-1 py-1.5 text-xs font-bold rounded transition-all ${
                sidebarMode === 'years'
                  ? 'bg-[#0032A0] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Years
            </button>
          </div>

          {/* Tab Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1.5 pt-0.5 scrollbar-none">
            <button
              onClick={() => {
                if (sidebarMode === 'categories') handleCategorySelect('all');
                else handleYearSelect('all');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-all flex items-center gap-1.5 ${
                (sidebarMode === 'categories' && (selectedCategory === 'all' || selectedCategory === 'regulatory')) ||
                (sidebarMode === 'years' && selectedYear === 'all')
                  ? 'bg-[#0032A0] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span>Overall</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200 text-slate-800 font-bold">
                {scopedOrdinances.length}
              </span>
            </button>

            {sidebarMode === 'categories' &&
              categoryCounts.map((cat) => {
                const isSelected = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => handleCategorySelect(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[#0032A0] text-white font-bold'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span>{cat.name}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-bold ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {cat.count}
                    </span>
                  </button>
                );
              })}

            {sidebarMode === 'years' &&
              availableYears.map((yr) => {
                const isSelected = selectedYear === yr;
                const yearCount = scopedOrdinances.filter(
                  (o) => String(o.ordinance_year).trim() === yr || (o.date_approved && String(new Date(o.date_approved).getFullYear()) === yr)
                ).length;
                return (
                  <button
                    key={yr}
                    onClick={() => handleYearSelect(yr)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[#0032A0] text-white font-bold'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span>{yr}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-bold ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {yearCount}
                    </span>
                  </button>
                );
              })}
          </div>

          {/* Search Box */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
            <div className="relative flex-1">
              <input
                type="text"
                aria-label="Search ordinances"
                value={searchQuery}
                onChange={handleSearchChange}
                placeholder="Search ordinances..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium text-xs focus:outline-none focus:ring-2 focus:ring-[#0032A0]"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear ordinance search"
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 text-xs"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <select
                aria-label="Entries per page"
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-slate-50 text-slate-800 border border-slate-200 rounded-lg px-2 py-1 font-bold focus:outline-none"
              >
                <option value={10}>10</option>
                <option value={15}>15</option>
                <option value={25}>25</option>
              </select>
            </div>
          </div>
        </div>

        {/* Mobile Cards List */}
        <OrdinanceMobileCard
          ordinances={paginatedOrdinances}
          cleanOrdinanceNum={cleanOrdinanceNum}
          getExternalLink={getExternalLink}
          formatDateStr={formatDateStr}
          toFormalTitleCase={toFormalTitleCase}
          setActiveModalOrdinance={setActiveModalOrdinance}
          isCityWebsite={isCityWebsite}
        />
      </div>

      {/* DESKTOP UNIFIED CONTAINER CARD */}
      <div className="hidden lg:flex w-full bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden flex-row items-stretch">
        
        {/* LEFT VERTICAL TAB FILTER PANEL */}
        <OrdinanceFilterSidebar
          sidebarMode={sidebarMode}
          setSidebarMode={setSidebarMode}
          selectedCategory={selectedCategory}
          handleCategorySelect={handleCategorySelect}
          selectedYear={selectedYear}
          handleYearSelect={handleYearSelect}
          categoryCounts={categoryCounts}
          availableYears={availableYears}
          totalOrdinancesCount={scopedOrdinances.length}
          ordinances={scopedOrdinances}
        />

        {/* RIGHT DESKTOP TABLE AREA */}
        <div className="flex-1 w-full flex flex-col min-w-0">
          {/* Top Controls */}
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/50">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
              <select
                id="ordinance-page-size"
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-white text-slate-900 border border-slate-300 rounded px-2.5 py-1 font-bold shadow-xs focus:outline-none focus:ring-2 focus:ring-[#0032A0]"
              >
                <option value={10}>10</option>
                <option value={15}>15</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
              <label htmlFor="ordinance-page-size">Entries per page</label>
            </div>

            {/* Search Box */}
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600 w-full sm:w-auto">
              <label htmlFor="ordinance-search" className="shrink-0">Search:</label>
              <div className="relative flex-1 sm:w-80">
                <input
                  type="text"
                  id="ordinance-search"
                  aria-label="Search ordinances"
                  value={searchQuery}
                  onChange={handleSearchChange}
                  placeholder="Search title, ordinance number..."
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-slate-900 font-semibold text-xs focus:outline-none focus:ring-2 focus:ring-[#0032A0] shadow-xs"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear ordinance search"
                    className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* TABLE */}
          <OrdinanceTable
            ordinances={paginatedOrdinances}
            isLoading={isLoading}
            sortBy={sortBy}
            setSortBy={setSortBy}
            cleanOrdinanceNum={cleanOrdinanceNum}
            getExternalLink={getExternalLink}
            formatDateStr={formatDateStr}
            toFormalTitleCase={toFormalTitleCase}
            setActiveModalOrdinance={setActiveModalOrdinance}
            setSearchQuery={setSearchQuery}
            setSelectedCategory={setSelectedCategory}
            setSelectedYear={setSelectedYear}
            isCityWebsite={isCityWebsite}
          />

        </div>
      </div>

      <OrdinancePagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalEntriesCount={sortedOrdinances.length}
        setCurrentPage={setCurrentPage}
      />

      {/* Clean Footer Credit */}
      <OrdinanceFooterCredit isCityWebsite={isCityWebsite} cityWebsiteUrl={cityWebsiteUrl} />

      {/* LIGHT & CLEAN QUICK PREVIEW MODAL */}
      <OrdinancePreviewModal
        ordinance={activeModalOrdinance}
        onClose={() => setActiveModalOrdinance(null)}
        getExternalLink={getExternalLink}
        toFormalTitleCase={toFormalTitleCase}
        isCityWebsite={isCityWebsite}
        sourceLabel={sourceLabel}
      />
    </div>
  );
};

export default OrdinanceExplorer;
