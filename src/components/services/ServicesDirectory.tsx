import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ServiceSummary } from '../../types/service';
import { serviceCategories } from '../../data/service-categories';

const lifeEvents = [
  { title: 'Starting a Business', search: 'new business' },
  { title: 'Getting Married', search: 'marriage' },
  { title: 'Having a Baby', search: 'birth' },
  { title: 'Need Financial Help', search: 'financial assistance' },
  { title: 'Senior Citizen Services', search: 'senior citizen' },
  { title: 'Person with Disability', search: 'PWD' },
  { title: 'Building/Home Improvement', category: 'infrastructure-public-works' },
  { title: 'Public Safety & Assistance', category: 'public-safety' },
];

const normalizeCategory = (value: string) => value.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

interface Props {
  services: ServiceSummary[];
  initialSearch: string;
  initialCategoryQuery: string;
}

export const ServicesDirectory: React.FC<Props> = ({ services, initialSearch, initialCategoryQuery }) => {
  const [search, setSearch] = useState(initialSearch);
  const [categoryQuery, setCategoryQuery] = useState(initialCategoryQuery);
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const readLocation = () => {
      const params = new URLSearchParams(window.location.search);
      setSearch(params.get('search') ?? params.get('q') ?? '');
      setCategoryQuery(params.get('category') ?? '');
    };
    readLocation();
    window.addEventListener('popstate', readLocation);
    document.addEventListener('astro:page-load', readLocation);
    return () => {
      window.removeEventListener('popstate', readLocation);
      document.removeEventListener('astro:page-load', readLocation);
    };
  }, []);

  const updateFilters = (nextSearch: string, nextCategory = categoryQuery) => {
    setSearch(nextSearch);
    setCategoryQuery(nextCategory);
    const url = new URL(window.location.href);
    url.searchParams.delete('q');
    if (nextSearch) url.searchParams.set('search', nextSearch);
    else url.searchParams.delete('search');
    if (nextCategory) url.searchParams.set('category', nextCategory);
    else url.searchParams.delete('category');
    window.history.replaceState(window.history.state, '', url);
  };
  const clearFilters = (keepCategory = false) => {
    updateFilters('', keepCategory ? categoryQuery : '');
    searchInput.current?.focus();
  };
  const category = serviceCategories.find((item) => normalizeCategory(item.id) === normalizeCategory(categoryQuery) || normalizeCategory(item.title) === normalizeCategory(categoryQuery));
  const results = useMemo(() => {
    const phrase = search.toLowerCase().trim();
    return services.filter((service) => {
      const categoryTitle = serviceCategories.find((item) => item.id === service.categoryId)?.title || '';
      const fields = [service.title, service.summary, service.office, categoryTitle, ...service.aliases];
      // Match compound legacy topics exactly so one half does not match an unrelated branch.
      const matches = fields.some((field) => field.toLowerCase().includes(phrase)) || service.legacyQueries.some((query) => query.toLowerCase() === phrase);
      return (!categoryQuery || service.categoryId === category?.id) && matches;
    });
  }, [services, search, categoryQuery, category]);
  const serviceHref = (id: string) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (categoryQuery) params.set('category', categoryQuery);
    return `/services/${id}${params.size ? `?${params}` : ''}`;
  };

  return <div className="space-y-8 text-slate-900">
    <div className="bg-white border border-slate-200 shadow-xs rounded-[4px] overflow-hidden">
      <div aria-hidden="true" className="h-2 grid grid-cols-4"><span className="bg-[#0032A0]" /><span className="bg-[#1A9714]" /><span className="bg-[#F6CD18]" /><span className="bg-[#B32435]" /></div>
      <div className="p-6 sm:p-10 space-y-6">
        <div className="space-y-3 max-w-3xl">
          <p className="text-sm font-bold text-blue-700">Find a city service</p>
          <h1 className="text-3xl sm:text-4xl font-black leading-tight">Municipal Services Directory</h1>
          <p className="text-slate-600 leading-relaxed">Open a service to read its requirements, steps, fees and source notes from the 2026 Citizen’s Charter.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <div className="space-y-2">
            <label htmlFor="service-search" className="block text-sm font-bold">Search city services</label>
            <div className="relative">
              <input ref={searchInput} id="service-search" aria-label="Search city services" value={search} onChange={(event) => updateFilters(event.target.value)} type="text" placeholder="Try birth certificate, business permit, or tax" className="w-full border border-slate-300 rounded-[4px] bg-white px-4 py-3 pr-24 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600" />
              {search && <button type="button" aria-label="Clear search" onClick={() => clearFilters(true)} className="absolute right-3 top-3 text-sm font-bold text-blue-700 underline">Clear</button>}
            </div>
          </div>
          <div className="space-y-2">
            <label htmlFor="service-category" className="block text-sm font-bold">Service category</label>
            <select id="service-category" value={category?.id || (categoryQuery ? '__unknown' : '')} onChange={(event) => updateFilters(search, event.target.value)} className="w-full border border-slate-300 rounded-[4px] bg-white px-3 py-3 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600">
              <option value="">All categories</option>
              {categoryQuery && !category && <option value="__unknown">Unknown category</option>}
              {serviceCategories.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </div>
        </div>
      </div>
    </div>

    {!search.trim() && !categoryQuery && <section aria-labelledby="service-life-events" className="bg-white border border-slate-200 rounded-[4px] p-5 sm:p-6 space-y-4">
      <h2 id="service-life-events" className="text-xl font-black">Browse by Life Event</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{lifeEvents.map((event) => <a key={event.title} href={`/services?${event.search ? `search=${encodeURIComponent(event.search)}` : `category=${event.category}`}`} className="border border-slate-200 rounded-[4px] p-3 font-bold text-sm text-slate-700 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-600">{event.title}</a>)}</div>
    </section>}

    <div className="flex flex-wrap justify-between gap-3 items-center">
      <p role="status" className="text-sm text-slate-700">{results.length} {results.length === 1 ? 'service' : 'services'}{categoryQuery && <> · Category: <strong>{category?.title || 'Unknown category'}</strong></>}</p>
      {(search || categoryQuery) && <button type="button" onClick={() => clearFilters()} className="font-bold text-sm text-blue-700 underline">Clear filters</button>}
    </div>

    {results.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {results.map((service) => <a key={service.id} href={serviceHref(service.id)} className="group flex flex-col bg-white border border-slate-200 rounded-[4px] p-6 shadow-xs hover:border-blue-500 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-600">
        <p className="text-xs font-bold text-blue-700 mb-3">{serviceCategories.find((item) => item.id === service.categoryId)?.title}</p>
        <h2 className="text-lg font-black leading-snug group-hover:text-blue-700">{service.title}</h2>
        <p className="text-sm text-slate-600 mt-3 leading-relaxed">{service.summary}</p>
        <p className="text-xs text-slate-600 mt-4">{service.office}</p>
        <span className="mt-5 pt-4 border-t border-slate-100 text-sm font-bold text-blue-700">View requirements and steps <span aria-hidden="true">→</span></span>
      </a>)}
    </div> : <div className="bg-white border border-slate-200 rounded-[4px] p-8 space-y-4">
      <h2 className="text-xl font-black">No indexed services found</h2>
      <p className="text-slate-600">Try a different service name or clear the filters to browse the directory.</p>
      <button type="button" onClick={() => clearFilters()} className="text-blue-700 underline font-bold">Browse all services</button>
    </div>}


  </div>;
};

export default ServicesDirectory;
