import React, { useState } from 'react';

const searchExamples = [
  { label: 'Birth Certificate', query: 'birth certificate' },
  { label: 'Marriage Certificate', query: 'marriage certificate' },
  { label: 'Business Permit', query: 'business permit' },
  { label: 'Health Certificate', query: 'health certificate' },
];

const suggestedServices = [
  { id: '1', title: 'Civil Registry & Birth Certificate', category: 'Certificates & Vital Records', link: '/services?search=birth' },
  { id: '2', title: 'Business Permit Application & Renewal', category: 'Business & Trade', link: '/services?search=business' },
  { id: '3', title: 'Marriage License Request', category: 'Certificates & Vital Records', link: '/services?search=marriage' },
  { id: '4', title: 'Health Clearance & Sanitary Permit', category: 'Health & Wellness', link: '/services?search=health' },
  { id: '5', title: 'Tax Assessment & Payment', category: 'Finance & Taxation', link: '/services?search=tax' },
];

export const ServiceSearch: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isFocused, setIsFocused] = useState(false);

  const filteredServices = searchTerm.trim()
    ? suggestedServices.filter(s =>
        s.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.category.toLowerCase().includes(searchTerm.toLowerCase())
      )
    : [];

  return (
    <div className="w-full max-w-lg rounded-[4px] border border-slate-200 bg-white p-4 font-sans sm:p-6">
      <h2 className="mb-3 text-lg font-bold text-slate-900 sm:text-xl">Find a Service</h2>

      {/* Search Input Form */}
      <form
        action="/services"
        method="get"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setIsFocused(false);
        }}
        className="relative mb-4"
      >
        <div className="relative flex items-center">
          <input
            type="text"
            name="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onFocus={() => setIsFocused(true)}
            placeholder="e.g. birth certificate"
            className="w-full pl-4 pr-12 py-3.5 sm:py-4 bg-slate-50 border border-slate-300 text-slate-900 text-sm placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white rounded-[4px]"
            aria-label="Search for city services"
          />
          
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-14 text-slate-400 hover:text-slate-600 p-1 rounded-[2px]"
              aria-label="Clear search"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}

          <button
            type="submit"
            className="absolute right-1 flex size-11 items-center justify-center rounded-[4px] bg-slate-900 text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            aria-label="Submit search"
          >
            <svg aria-hidden="true" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </button>
        </div>

        {/* Dynamic Instant Search Suggestions Overlay */}
        {isFocused && filteredServices.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 shadow-xl z-50 overflow-hidden divide-y divide-slate-100 rounded-[4px]">
            <div className="px-4 py-2 bg-slate-50 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
              Matching Services ({filteredServices.length})
            </div>
            {filteredServices.map(service => (
              <a
                key={service.id}
                href={service.link}
                // Keep the suggestion mounted until its click completes in WebKit.
                onMouseDown={(event) => event.preventDefault()}
                className="block px-4 py-2.5 hover:bg-blue-50 transition-colors text-left"
              >
                <div className="text-xs font-semibold text-slate-800">{service.title}</div>
                <div className="text-[10px] text-blue-600 font-medium">{service.category}</div>
              </a>
            ))}
          </div>
        )}
      </form>

      <p className="text-sm text-slate-600">Search examples</p>
      <ul className="grid grid-cols-2 gap-x-3">
        {searchExamples.map(({ label, query }) => (
          <li key={query}>
            <a
              href={`/services?search=${encodeURIComponent(query)}`}
              className="inline-flex min-h-11 items-center text-sm text-blue-800 underline underline-offset-4 hover:text-blue-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default ServiceSearch;
