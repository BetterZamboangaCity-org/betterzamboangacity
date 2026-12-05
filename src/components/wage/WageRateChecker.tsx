import React, { useId, useMemo, useState } from 'react';
import { formatPhp, KASAMBAHAY_RATES, PRIVATE_SECTOR_RATES } from '../../data/regional-wage';

interface CheckerOption {
  id: string;
  label: string;
  scopeNote: string;
  minimumWage: number;
  unit: 'day' | 'month';
  orderNumber: string;
  effectiveDateLabel: string;
  retrievedDateLabel: string;
}

const zamboangaKasambahay = KASAMBAHAY_RATES.find((rate) => rate.appliesToZamboangaCity)!;

const CHECKER_OPTIONS: CheckerOption[] = [
  ...PRIVATE_SECTOR_RATES.map((rate) => ({
    id: rate.id,
    label: rate.shortLabel,
    scopeNote: rate.scopeNote,
    minimumWage: rate.currentAmount,
    unit: 'day' as const,
    orderNumber: rate.orderNumber,
    effectiveDateLabel: rate.effectiveDateLabel,
    retrievedDateLabel: rate.retrievedDateLabel,
  })),
  {
    id: zamboangaKasambahay.id,
    label: zamboangaKasambahay.shortLabel,
    scopeNote: zamboangaKasambahay.scopeNote,
    minimumWage: zamboangaKasambahay.currentAmount,
    unit: 'month' as const,
    orderNumber: zamboangaKasambahay.orderNumber,
    effectiveDateLabel: zamboangaKasambahay.effectiveDateLabel,
    retrievedDateLabel: zamboangaKasambahay.retrievedDateLabel,
  },
];

export const WageRateChecker: React.FC = () => {
  const inputId = useId();
  const helpId = useId();
  const [selectedId, setSelectedId] = useState<string>(CHECKER_OPTIONS[0].id);
  const [payInput, setPayInput] = useState<string>('');

  const selected = useMemo(
    () => CHECKER_OPTIONS.find((option) => option.id === selectedId) ?? CHECKER_OPTIONS[0],
    [selectedId],
  );

  const trimmed = payInput.trim();
  const parsedPay = trimmed === '' ? null : Number(trimmed);
  const isValidPositive = parsedPay !== null && Number.isFinite(parsedPay) && parsedPay > 0;

  const differenceCents = isValidPositive
    ? Math.round((parsedPay - selected.minimumWage) * 100)
    : null;

  return (
    <div className="bg-white border border-slate-200 rounded-[4px] p-5 sm:p-7 shadow-2xs space-y-6">
      <div className="space-y-1.5">
        <span className="inline-block px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider bg-blue-50 text-blue-800 border border-blue-200 rounded-[2px]">
          Interactive Check
        </span>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          Quick Pay Check
        </h2>
        <p className="text-sm text-slate-700">
          Compare your basic pay against the current Region IX statutory minimum wage for Zamboanga City.
        </p>
      </div>

      <form
        onSubmit={(event) => event.preventDefault()}
        className="space-y-6"
        noValidate
      >
        <fieldset className="space-y-3">
          <legend className="text-sm font-bold text-slate-900">
            1. Select your work classification in Zamboanga City
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {CHECKER_OPTIONS.map((option) => {
              const isSelected = option.id === selected.id;
              return (
                <label
                  key={option.id}
                  className={`relative flex flex-col justify-between gap-2 p-4 border rounded-[4px] cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-blue-600 focus-within:ring-offset-1 ${
                    isSelected
                      ? 'bg-blue-50/70 border-blue-600 text-slate-900'
                      : 'bg-slate-50/60 border-slate-200 hover:border-slate-400 text-slate-900'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="radio"
                      name="wage-classification"
                      value={option.id}
                      checked={isSelected}
                      onChange={() => setSelectedId(option.id)}
                      className="mt-1 h-4 w-4 text-blue-700 border-slate-400 focus:ring-blue-600 shrink-0"
                    />
                    <div className="space-y-1">
                      <span className="block text-sm font-bold text-slate-900 leading-snug">
                        {option.label}
                      </span>
                      <span className="block text-xs text-slate-700 leading-relaxed">
                        {option.scopeNote}
                      </span>
                    </div>
                  </div>
                  <div className="pl-6 pt-2 border-t border-slate-200/80 flex items-baseline justify-between gap-2">
                    <span className="text-base font-bold font-mono text-slate-900">
                      {formatPhp(option.minimumWage)} / {option.unit}
                    </span>
                    <span className="text-xs font-semibold text-slate-700">
                      {option.orderNumber}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-2">
            <label htmlFor={inputId} className="block text-sm font-bold text-slate-900">
              2. Enter your current basic pay (₱ per {selected.unit})
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm font-bold text-slate-700 font-mono"
                >
                  ₱
                </span>
                <input
                  id={inputId}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={payInput}
                  onChange={(event) => setPayInput(event.target.value)}
                  aria-describedby={helpId}
                  placeholder={selected.unit === 'day' ? 'e.g., 420' : 'e.g., 5000'}
                  className="w-full pl-8 pr-4 py-2.5 text-base font-mono text-slate-900 bg-white border border-slate-300 rounded-[4px] placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
              {trimmed !== '' && (
                <button
                  type="button"
                  onClick={() => setPayInput('')}
                  className="px-3.5 py-2.5 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-[4px] focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <p id={helpId} className="text-xs text-slate-700">
              Statutory rate: {formatPhp(selected.minimumWage)} per {selected.unit} ({selected.orderNumber}, effective {selected.effectiveDateLabel}).
            </p>
          </div>

          <div
            role="status"
            aria-live="polite"
            className={`lg:col-span-7 p-4 sm:p-5 border rounded-[4px] space-y-2 ${
              trimmed === ''
                ? 'bg-slate-50 border-slate-200 text-slate-800'
                : !isValidPositive
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : differenceCents !== null && differenceCents < 0
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-950'
            }`}
          >
            {trimmed === '' && (
              <>
                <div className="text-sm font-bold text-slate-900">
                  Selected minimum wage: {formatPhp(selected.minimumWage)} per {selected.unit}
                </div>
                <p className="text-sm text-slate-700">
                  Enter your basic {selected.unit === 'day' ? 'daily' : 'monthly'} pay to check whether it meets the statutory rate.
                </p>
                <p className="text-xs text-slate-700">
                  Source: {selected.orderNumber} · Effective {selected.effectiveDateLabel} · Retrieved {selected.retrievedDateLabel}.
                </p>
              </>
            )}

            {trimmed !== '' && !isValidPositive && (
              <>
                <div className="text-sm font-bold text-amber-950">
                  Enter a pay amount greater than ₱0.00.
                </div>
                <p className="text-xs text-amber-900">
                  Unknown or blank pay is not compared against the {formatPhp(selected.minimumWage)} per {selected.unit} statutory rate.
                </p>
              </>
            )}

            {isValidPositive && differenceCents !== null && differenceCents < 0 && (
              <>
                <div className="text-base font-black text-rose-950">
                  Below minimum wage by {formatPhp(Math.abs(differenceCents) / 100)} per {selected.unit}
                </div>
                <p className="text-sm text-rose-900">
                  Entered pay ({formatPhp(parsedPay!)}) is lower than the {formatPhp(selected.minimumWage)} per {selected.unit} rate for {selected.label}.
                </p>
                <p className="text-xs text-rose-900">
                  Cited rate: {selected.orderNumber} · Effective {selected.effectiveDateLabel} · Retrieved {selected.retrievedDateLabel}.
                </p>
                <div className="pt-1">
                  <a
                    href="#how-to-complain"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-rose-950 underline hover:text-rose-800 focus:outline-none focus:ring-2 focus:ring-blue-600 rounded-[2px]"
                  >
                    See how to file a DOLE SEnA complaint
                  </a>
                </div>
              </>
            )}

            {isValidPositive && differenceCents !== null && differenceCents >= 0 && (
              <>
                <div className="text-base font-black text-emerald-950">
                  {differenceCents === 0
                    ? `Matches the statutory minimum wage (${formatPhp(selected.minimumWage)} per ${selected.unit})`
                    : `Meets or exceeds minimum wage by ${formatPhp(differenceCents / 100)} per ${selected.unit}`}
                </div>
                <p className="text-sm text-emerald-900">
                  Entered pay ({formatPhp(parsedPay!)}) meets the {formatPhp(selected.minimumWage)} per {selected.unit} rate for {selected.label}.
                </p>
                <p className="text-xs text-emerald-900">
                  Cited rate: {selected.orderNumber} · Effective {selected.effectiveDateLabel} · Retrieved {selected.retrievedDateLabel}.
                </p>
              </>
            )}
          </div>
        </div>
      </form>

      <p className="text-xs text-slate-700 border-t border-slate-200 pt-3">
        Basic pay comparison only. It excludes overtime, holiday pay, night shift differential, allowances, and lawful deductions. Confirm formal wage computations with DOLE.
      </p>
    </div>
  );
};

export default WageRateChecker;
