import React, { useId, useMemo, useState } from 'react';
import { formatPhp, KASAMBAHAY_RATES, PRIVATE_SECTOR_RATES } from '../../data/regional-wage';

interface CheckerOption {
  id: string;
  label: string;
  scopeNote: string;
  minimumWage: number;
  unit: 'day' | 'month';
  basisLabel: string;
  orderNumber: string;
  effectiveDateLabel: string;
  retrievedDateLabel: string;
}

interface ComparisonResult {
  tone: 'slate' | 'amber' | 'rose' | 'emerald';
  headline: string;
  detail: string;
  extraNote?: string;
  citation?: string;
  showComplaintLink: boolean;
}

const zamboangaKasambahay = KASAMBAHAY_RATES.find((rate) => rate.appliesToZamboangaCity)!;

const CHECKER_OPTIONS: CheckerOption[] = [
  ...PRIVATE_SECTOR_RATES.map((rate) => ({
    id: rate.id,
    label: rate.shortLabel,
    scopeNote: rate.scopeNote,
    minimumWage: rate.currentAmount,
    unit: 'day' as const,
    basisLabel: 'Normal 8-hour working day',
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
    basisLabel: 'Full month of service',
    orderNumber: zamboangaKasambahay.orderNumber,
    effectiveDateLabel: zamboangaKasambahay.effectiveDateLabel,
    retrievedDateLabel: zamboangaKasambahay.retrievedDateLabel,
  },
];

const TONE_CLASSES: Record<ComparisonResult['tone'], { box: string; headline: string; body: string; link: string }> = {
  slate: {
    box: 'bg-slate-50 border-slate-200 text-slate-800',
    headline: 'text-slate-900',
    body: 'text-slate-700',
    link: 'text-blue-800 hover:text-blue-950',
  },
  amber: {
    box: 'bg-amber-50 border-amber-300 text-amber-950',
    headline: 'text-amber-950',
    body: 'text-amber-950',
    link: 'text-amber-950 hover:text-amber-800',
  },
  rose: {
    box: 'bg-rose-50 border-rose-300 text-rose-950',
    headline: 'text-rose-950',
    body: 'text-rose-900',
    link: 'text-rose-950 hover:text-rose-800',
  },
  emerald: {
    box: 'bg-emerald-50 border-emerald-300 text-emerald-950',
    headline: 'text-emerald-950',
    body: 'text-emerald-900',
    link: 'text-emerald-950 hover:text-emerald-800',
  },
};

function parseDecimalInput(raw: string): number | null {
  const normalized = raw.trim().replace(/,/g, '');
  if (normalized === '') return null;
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return Number.NaN;
  return Number(normalized);
}

function formatHours(hours: number): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(hours);
}

function buildComparisonResult(
  selected: CheckerOption,
  parsedHours: number | null,
  parsedPay: number | null,
): ComparisonResult {
  const isDaily = selected.unit === 'day';
  const isValidHours =
    !isDaily || (parsedHours !== null && Number.isFinite(parsedHours) && parsedHours > 0 && parsedHours <= 24);

  if (!isValidHours) {
    return {
      tone: 'amber',
      headline: 'Enter valid hours worked (more than 0 and up to 24 hours).',
      detail:
        'Daily pay cannot be compared without knowing the hours worked for that pay (normal working day = 8 hours).',
      citation: `Statutory rate: ${selected.orderNumber} · Effective ${selected.effectiveDateLabel} · Retrieved ${selected.retrievedDateLabel}.`,
      showComplaintLink: false,
    };
  }

  const validHours = isDaily ? (parsedHours as number) : 8;
  const hoursLabel = formatHours(validHours);
  const isProrated = isDaily && validHours < 8;
  const isOvertimeHours = isDaily && validHours > 8;
  const targetMinimumCents = !isDaily
    ? Math.round(selected.minimumWage * 100)
    : isProrated
      ? Math.round(selected.minimumWage * (validHours / 8) * 100)
      : Math.round(selected.minimumWage * 100);
  const targetMinimum = targetMinimumCents / 100;
  const baseCitation = `Cited rate: ${selected.orderNumber} · Effective ${selected.effectiveDateLabel} · Retrieved ${selected.retrievedDateLabel}.`;

  if (parsedPay === null) {
    const headline = !isDaily
      ? `Selected minimum wage: ${formatPhp(selected.minimumWage)} per month (full month)`
      : isProrated
        ? `Prorated minimum wage: ${formatPhp(targetMinimum)} for ${hoursLabel} hours (${hoursLabel}/8 of ${formatPhp(selected.minimumWage)} 8-hour rate)`
        : `Selected minimum wage: ${formatPhp(selected.minimumWage)} per day (normal 8-hour working day)`;

    return {
      tone: 'slate',
      headline,
      detail:
        'Leave blank if your pay is unknown — blank input is not compared against the statutory rate. Enter 0 if you worked the period and received no pay.',
      extraNote: isOvertimeHours
        ? `Hours beyond 8 hours (${hoursLabel} total) also require separate statutory overtime pay on top of the 8-hour basic daily minimum.`
        : undefined,
      citation: `Source: ${selected.orderNumber} · Effective ${selected.effectiveDateLabel} · Retrieved ${selected.retrievedDateLabel}.`,
      showComplaintLink: false,
    };
  }

  if (!Number.isFinite(parsedPay) || parsedPay < 0) {
    return {
      tone: 'amber',
      headline: 'Enter ₱0.00 or a positive pay amount.',
      detail:
        'Negative or non-numeric values cannot be compared. Enter 0 if you worked the period and received no pay, or clear the field if your pay is unknown.',
      showComplaintLink: false,
    };
  }

  if (parsedPay === 0) {
    const headline = !isDaily
      ? `Unpaid work (₱0.00 received): below minimum wage by ${formatPhp(targetMinimum)} per month`
      : isProrated
        ? `Unpaid work (₱0.00 received): below prorated minimum wage by ${formatPhp(targetMinimum)} for ${hoursLabel} hours`
        : isOvertimeHours
          ? `Unpaid work (₱0.00 received): below 8-hour basic minimum wage by ${formatPhp(targetMinimum)} (plus overtime pay)`
          : `Unpaid work (₱0.00 received): below minimum wage by ${formatPhp(targetMinimum)} per day`;

    const periodPhrase = !isDaily
      ? 'a full month'
      : isProrated
        ? `${hoursLabel} hours (${hoursLabel}/8 of an 8-hour working day)`
        : 'a normal 8-hour working day';

    return {
      tone: 'rose',
      headline,
      detail: `Known zero pay (₱0.00 received) for ${periodPhrase} under ${selected.label} leaves ${formatPhp(targetMinimum)} in required basic pay unpaid or withheld.`,
      extraNote: isOvertimeHours
        ? `Because ${hoursLabel} hours exceed a normal 8-hour working day, separate overtime pay is also required for ${formatHours(validHours - 8)} hour(s) beyond 8 hours.`
        : undefined,
      citation: baseCitation,
      showComplaintLink: true,
    };
  }

  const differenceCents = Math.round(parsedPay * 100) - targetMinimumCents;

  if (differenceCents < 0) {
    const shortfall = formatPhp(Math.abs(differenceCents) / 100);
    const headline = !isDaily
      ? `Below minimum wage by ${shortfall} per month`
      : isProrated
        ? `Below prorated minimum wage by ${shortfall} for ${hoursLabel} hours`
        : isOvertimeHours
          ? `Below 8-hour basic minimum wage by ${shortfall} per day (plus overtime pay)`
          : `Below minimum wage by ${shortfall} per day`;

    const targetDetail = !isDaily
      ? `the ${formatPhp(selected.minimumWage)} per month rate for a full month`
      : isProrated
        ? `the ${formatPhp(targetMinimum)} prorated minimum for ${hoursLabel} hours (${hoursLabel}/8 of ${formatPhp(selected.minimumWage)} per 8-hour day)`
        : `the ${formatPhp(selected.minimumWage)} per day rate for a normal 8-hour working day`;

    return {
      tone: 'rose',
      headline,
      detail: `Entered pay (${formatPhp(parsedPay)}) is lower than ${targetDetail} for ${selected.label}.`,
      extraNote: isOvertimeHours
        ? `Work beyond 8 hours (${hoursLabel} hours total) also requires separate statutory overtime pay for ${formatHours(validHours - 8)} hour(s).`
        : undefined,
      citation: baseCitation,
      showComplaintLink: true,
    };
  }

  if (isOvertimeHours) {
    return {
      tone: 'amber',
      headline: `Meets the 8-hour basic daily minimum (${formatPhp(selected.minimumWage)}), but overtime pay is still required`,
      detail: `Entered pay (${formatPhp(parsedPay)}) covers the ${formatPhp(selected.minimumWage)} basic rate for the first 8 hours, but ${hoursLabel} hours exceed a normal 8-hour working day.`,
      extraNote: `Separate statutory overtime pay (at least +25% of the hourly rate on ordinary working days) is required for the extra ${formatHours(validHours - 8)} hour(s). Confirm total overtime pay with DOLE.`,
      citation: baseCitation,
      showComplaintLink: true,
    };
  }

  const surplus = formatPhp(differenceCents / 100);
  const headline = !isDaily
    ? differenceCents === 0
      ? `Matches the statutory minimum wage (${formatPhp(selected.minimumWage)} per month)`
      : `Meets or exceeds minimum wage by ${surplus} per month`
    : isProrated
      ? differenceCents === 0
        ? `Matches the prorated minimum wage (${formatPhp(targetMinimum)} for ${hoursLabel} hours)`
        : `Meets or exceeds prorated minimum wage by ${surplus} for ${hoursLabel} hours`
      : differenceCents === 0
        ? `Matches the statutory minimum wage (${formatPhp(selected.minimumWage)} per day)`
        : `Meets or exceeds minimum wage by ${surplus} per day`;

  const metBasis = !isDaily
    ? `${formatPhp(selected.minimumWage)} per month rate (full month)`
    : isProrated
      ? `${formatPhp(targetMinimum)} prorated minimum (${hoursLabel}/8 of ${formatPhp(selected.minimumWage)} 8-hour day)`
      : `${formatPhp(selected.minimumWage)} per day rate (normal 8-hour working day)`;

  return {
    tone: 'emerald',
    headline,
    detail: `Entered pay (${formatPhp(parsedPay)}) meets the ${metBasis} for ${selected.label}.`,
    citation: baseCitation,
    showComplaintLink: false,
  };
}

export const WageRateChecker: React.FC = () => {
  const inputId = useId();
  const helpId = useId();
  const hoursInputId = useId();
  const hoursHelpId = useId();
  const [selectedId, setSelectedId] = useState<string>(CHECKER_OPTIONS[0].id);
  const [hoursInput, setHoursInput] = useState<string>('8');
  const [payInput, setPayInput] = useState<string>('');

  const selected = useMemo(
    () => CHECKER_OPTIONS.find((option) => option.id === selectedId) ?? CHECKER_OPTIONS[0],
    [selectedId],
  );

  const isDaily = selected.unit === 'day';
  const parsedHours = isDaily ? parseDecimalInput(hoursInput) : null;
  const parsedPay = parseDecimalInput(payInput);
  const payTrimmed = payInput.trim();
  const hoursValid =
    !isDaily || (parsedHours !== null && Number.isFinite(parsedHours) && parsedHours > 0 && parsedHours <= 24);
  const effectiveTarget =
    isDaily && hoursValid && (parsedHours as number) < 8
      ? Math.round(selected.minimumWage * ((parsedHours as number) / 8) * 100) / 100
      : selected.minimumWage;

  const result = buildComparisonResult(selected, parsedHours, parsedPay);
  const styles = TONE_CLASSES[result.tone];

  return (
    <div className="bg-white border border-slate-200 rounded-[4px] p-5 sm:p-7 shadow-2xs space-y-6">
      <div className="space-y-1.5">
        <span className="inline-block px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider bg-blue-50 text-blue-900 border border-blue-200 rounded-[2px]">
          Interactive Check
        </span>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          Quick Pay Check
        </h2>
        <p className="text-sm text-slate-700">
          Compare your basic pay against the current Region IX statutory minimum wage for Zamboanga City. Daily minimum wage rates cover a normal 8-hour working day (prorated when fewer than 8 hours are worked); kasambahay rates cover a full month of service.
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
                  <div className="pl-6 pt-2 border-t border-slate-200/80 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-base font-bold font-mono text-slate-900">
                        {formatPhp(option.minimumWage)} / {option.unit}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {option.orderNumber}
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-700">
                      Basis: {option.basisLabel}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-4">
            {isDaily && (
              <div className="space-y-2">
                <label htmlFor={hoursInputId} className="block text-sm font-bold text-slate-900">
                  2. Hours worked for that daily pay (normal working day = 8 hours)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id={hoursInputId}
                    name="hours-worked"
                    type="text"
                    inputMode="decimal"
                    value={hoursInput}
                    onChange={(event) => setHoursInput(event.target.value)}
                    aria-describedby={hoursHelpId}
                    placeholder="8"
                    className="w-32 px-3.5 py-2 text-base font-mono text-slate-900 bg-white border border-slate-300 rounded-[4px] placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  <span className="text-sm font-semibold text-slate-700">hours / day</span>
                  {hoursInput.trim() !== '8' && (
                    <button
                      type="button"
                      onClick={() => setHoursInput('8')}
                      className="px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-[4px] focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
                    >
                      Reset to 8h
                    </button>
                  )}
                </div>
                <p id={hoursHelpId} className="text-xs text-slate-700">
                  8 hours = full daily minimum; under 8 hours = proportionate prorated minimum; over 8 hours = 8-hour basic floor plus separate overtime pay.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor={inputId} className="block text-sm font-bold text-slate-900">
                {isDaily
                  ? '3. Enter your basic pay received for those hours (₱)'
                  : '2. Enter your basic monthly pay received for a full month (₱)'}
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
                    name="basic-pay"
                    type="text"
                    inputMode="decimal"
                    value={payInput}
                    onChange={(event) => setPayInput(event.target.value)}
                    aria-describedby={helpId}
                    placeholder={isDaily ? 'e.g., 420 or 0' : 'e.g., 5000 or 0'}
                    className="w-full pl-8 pr-4 py-2.5 text-base font-mono text-slate-900 bg-white border border-slate-300 rounded-[4px] placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
                {payTrimmed !== '' && (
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
                {isDaily && hoursValid && (parsedHours as number) < 8
                  ? `Prorated target for ${formatHours(parsedHours as number)} hours: ${formatPhp(effectiveTarget)} (${selected.orderNumber}). Enter 0 if unpaid.`
                  : `Statutory rate: ${formatPhp(selected.minimumWage)} per ${selected.unit} (${selected.basisLabel}; ${selected.orderNumber}, effective ${selected.effectiveDateLabel}). Enter 0 if unpaid.`}
              </p>
            </div>
          </div>

          <div
            role="status"
            aria-live="polite"
            className={`lg:col-span-7 p-4 sm:p-5 border rounded-[4px] space-y-2 ${styles.box}`}
          >
            <div className={`text-base font-black ${styles.headline}`}>
              {result.headline}
            </div>
            <p className={`text-sm ${styles.body}`}>
              {result.detail}
            </p>
            {result.extraNote && (
              <p className={`text-xs font-medium ${styles.body}`}>
                {result.extraNote}
              </p>
            )}
            {result.citation && (
              <p className={`text-xs ${styles.body}`}>
                {result.citation}
              </p>
            )}
            {result.showComplaintLink && (
              <div className="pt-1">
                <a
                  href="#how-to-complain"
                  className={`inline-flex items-center gap-1.5 text-sm font-bold underline focus:outline-none focus:ring-2 focus:ring-blue-600 rounded-[2px] ${styles.link}`}
                >
                  See how to file a DOLE SEnA complaint
                </a>
              </div>
            )}
          </div>
        </div>
      </form>

      <p className="text-xs text-slate-700 border-t border-slate-200 pt-3">
        Basic pay comparison only. It excludes overtime premiums, holiday pay, night shift differential, allowances, and lawful deductions. Confirm formal wage computations with DOLE.
      </p>
    </div>
  );
};

export default WageRateChecker;
