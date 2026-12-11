import { type FormEvent, useState } from 'react';
import type { SearchEventsFilters } from '../api/types';

export interface FilterFormValues {
  name: string;
  venue: string;
  category: string;
  startDate: string;
  endDate: string;
  minPrice: string;
  maxPrice: string;
}

const EMPTY_FILTERS: FilterFormValues = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

const PRICE_REGEX = /^\d+(\.\d{1,2})?$/;

function parsePriceInput(raw: string, label: string): {
  value?: number;
  error?: string;
} {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return {};
  }
  if (!PRICE_REGEX.test(trimmed)) {
    return {
      error: `${label} must be a non-negative number with at most 2 decimals`,
    };
  }
  const numeric = Number(trimmed);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return { error: `${label} must be a non-negative number` };
  }
  return { value: numeric };
}

interface EventFilterBarProps {
  onApply: (filters?: SearchEventsFilters) => void;
  onReset: () => void;
}

export function EventFilterBar({ onApply, onReset }: EventFilterBarProps) {
  const [values, setValues] = useState<FilterFormValues>(EMPTY_FILTERS);
  const [errors, setErrors] = useState<string[]>([]);

  function updateField(field: keyof FilterFormValues, nextValue: string) {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationErrors: string[] = [];

    if (
      values.startDate &&
      values.endDate &&
      values.startDate > values.endDate
    ) {
      validationErrors.push('Start date cannot be after end date');
    }

    const parsedMin = parsePriceInput(values.minPrice, 'Min price');
    if (parsedMin.error) {
      validationErrors.push(parsedMin.error);
    }

    const parsedMax = parsePriceInput(values.maxPrice, 'Max price');
    if (parsedMax.error) {
      validationErrors.push(parsedMax.error);
    }

    if (
      parsedMin.value !== undefined &&
      parsedMax.value !== undefined &&
      parsedMin.value > parsedMax.value
    ) {
      validationErrors.push('Min price cannot exceed max price');
    }

    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors([]);

    const filters: SearchEventsFilters = {};
    if (values.name.trim()) {
      filters.name = values.name.trim();
    }
    if (values.venue.trim()) {
      filters.venue = values.venue.trim();
    }
    if (values.category.trim()) {
      filters.category = values.category.trim();
    }
    if (values.startDate) {
      filters.startDate = values.startDate;
    }
    if (values.endDate) {
      filters.endDate = values.endDate;
    }
    if (parsedMin.value !== undefined) {
      filters.minPrice = parsedMin.value;
    }
    if (parsedMax.value !== undefined) {
      filters.maxPrice = parsedMax.value;
    }

    onApply(Object.keys(filters).length > 0 ? filters : undefined);
  }

  function handleReset() {
    setValues(EMPTY_FILTERS);
    setErrors([]);
    onReset();
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Filter events"
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="filter-name"
            className="block text-xs font-medium text-slate-700"
          >
            Name
          </label>
          <input
            id="filter-name"
            type="text"
            value={values.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder="Event name"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="filter-venue"
            className="block text-xs font-medium text-slate-700"
          >
            Venue
          </label>
          <input
            id="filter-venue"
            type="text"
            value={values.venue}
            onChange={(e) => updateField('venue', e.target.value)}
            placeholder="Venue"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="filter-category"
            className="block text-xs font-medium text-slate-700"
          >
            Category
          </label>
          <input
            id="filter-category"
            type="text"
            value={values.category}
            onChange={(e) => updateField('category', e.target.value)}
            placeholder="e.g. concert"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="filter-start-date"
            className="block text-xs font-medium text-slate-700"
          >
            Start date
          </label>
          <input
            id="filter-start-date"
            type="date"
            value={values.startDate}
            onChange={(e) => updateField('startDate', e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="filter-end-date"
            className="block text-xs font-medium text-slate-700"
          >
            End date
          </label>
          <input
            id="filter-end-date"
            type="date"
            value={values.endDate}
            onChange={(e) => updateField('endDate', e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="filter-min-price"
            className="block text-xs font-medium text-slate-700"
          >
            Min price (INR)
          </label>
          <input
            id="filter-min-price"
            type="number"
            min={0}
            step="0.01"
            value={values.minPrice}
            onChange={(e) => updateField('minPrice', e.target.value)}
            placeholder="0"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="filter-max-price"
            className="block text-xs font-medium text-slate-700"
          >
            Max price (INR)
          </label>
          <input
            id="filter-max-price"
            type="number"
            min={0}
            step="0.01"
            value={values.maxPrice}
            onChange={(e) => updateField('maxPrice', e.target.value)}
            placeholder="Any"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="flex-1 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            Reset
          </button>
        </div>
      </div>

      {errors.length > 0 ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 space-y-1"
        >
          {errors.map((err) => (
            <p key={err}>{err}</p>
          ))}
        </div>
      ) : null}
    </form>
  );
}
