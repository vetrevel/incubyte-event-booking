import { z } from 'zod';
import { ValidationError } from '../lib/errors';

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return paise / 100;
}

export const ticketPriceSchema = z
  .number()
  .finite('Ticket price must be a finite number')
  .min(0, 'Ticket price must be at least 0')
  .max(21474836.47, 'Ticket price must not exceed 21474836.47')
  .refine(
    (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
    'Ticket price must have at most 2 decimal places',
  );

export const futureIsoDateTimeSchema = z
  .string()
  .datetime({
    offset: true,
    message: 'dateTime must be a valid ISO timestamp with a timezone',
  })
  .refine(
    (value) => new Date(value).getTime() > Date.now(),
    'dateTime must be in the future',
  );

export const createEventSchema = z.object({
  eventCode: z
    .string()
    .trim()
    .min(1, 'eventCode is required')
    .transform((val) => val.toUpperCase()),
  name: z.string().trim().min(1, 'name is required'),
  venue: z.string().trim().min(1, 'venue is required'),
  category: z
    .string()
    .trim()
    .min(1, 'category is required')
    .transform((val) => val.toLowerCase()),
  dateTime: futureIsoDateTimeSchema,
  ticketPrice: ticketPriceSchema,
  seatsAvailable: z
    .number()
    .int('seatsAvailable must be a whole number')
    .min(0, 'seatsAvailable must be at least 0'),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;

export const updateEventSchema = z
  .object({
    eventCode: z
      .string()
      .trim()
      .min(1, 'eventCode cannot be empty')
      .transform((val) => val.toUpperCase())
      .optional(),
    name: z.string().trim().min(1, 'name cannot be empty').optional(),
    venue: z.string().trim().min(1, 'venue cannot be empty').optional(),
    category: z
      .string()
      .trim()
      .min(1, 'category cannot be empty')
      .transform((val) => val.toLowerCase())
      .optional(),
    dateTime: futureIsoDateTimeSchema.optional(),
    ticketPrice: ticketPriceSchema.optional(),
    seatsAvailable: z.unknown().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.seatsAvailable !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['seatsAvailable'],
        message:
          'seatsAvailable cannot be modified via PUT; use POST /api/events/:id/add-seats instead',
      });
      return;
    }

    const hasUpdatableField =
      data.eventCode !== undefined ||
      data.name !== undefined ||
      data.venue !== undefined ||
      data.category !== undefined ||
      data.dateTime !== undefined ||
      data.ticketPrice !== undefined;

    if (!hasUpdatableField) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one field must be provided for update',
      });
    }
  });

export type UpdateEventInput = z.infer<typeof updateEventSchema>;

export const addSeatsSchema = z.object({
  seats: z
    .number()
    .int('seats must be a whole number')
    .min(1, 'seats must be at least 1')
    .max(1_000_000, 'seats cannot exceed 1,000,000')
    .refine((value) => Number.isSafeInteger(value), 'seats must be a safe integer'),
});

export type AddSeatsInput = z.infer<typeof addSeatsSchema>;

export interface SearchEventsInput {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: Date;
  endDate?: Date;
  minPrice?: number;
  maxPrice?: number;
}

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const RUPEES_QUERY_REGEX = /^\d+(\.\d{1,2})?$/;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function readOptionalQueryString(
  value: unknown,
  fieldName: string,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new ValidationError(`${fieldName} must be a single string value`);
  }
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

function parseSearchDateBoundary(
  value: string,
  bound: 'start' | 'end',
  fieldName: string,
): Date {
  const dateOnlyMatch = DATE_ONLY_REGEX.exec(value);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const suffix =
      bound === 'start' ? 'T00:00:00.000+05:30' : 'T23:59:59.999+05:30';
    const parsed = new Date(`${value}${suffix}`);
    if (Number.isNaN(parsed.getTime())) {
      throw new ValidationError(`${fieldName} is not a valid date`);
    }

    const istCheck = new Date(parsed.getTime() + IST_OFFSET_MS);
    if (
      istCheck.getUTCFullYear() !== year ||
      istCheck.getUTCMonth() + 1 !== month ||
      istCheck.getUTCDate() !== day
    ) {
      throw new ValidationError(`${fieldName} is not a valid calendar date`);
    }
    return parsed;
  }

  const isoCheck = z.string().datetime({ offset: true }).safeParse(value);
  if (!isoCheck.success) {
    throw new ValidationError(
      `${fieldName} must be YYYY-MM-DD or an ISO timestamp with timezone`,
    );
  }
  return new Date(value);
}

function parseOptionalRupeesParam(
  rawValue: unknown,
  fieldName: string,
): number | undefined {
  const text = readOptionalQueryString(rawValue, fieldName);
  if (text === undefined) {
    return undefined;
  }
  if (!RUPEES_QUERY_REGEX.test(text)) {
    throw new ValidationError(
      `${fieldName} must be a non-negative number with at most 2 decimal places`,
    );
  }
  const numeric = Number(text);
  if (!Number.isFinite(numeric) || numeric < 0) {
    throw new ValidationError(`${fieldName} must be a non-negative number`);
  }
  return numeric;
}

export function parseSearchEventsQuery(
  query: Record<string, unknown>,
): SearchEventsInput {
  const name = readOptionalQueryString(query.name, 'name');
  const venue = readOptionalQueryString(query.venue, 'venue');
  const rawCategory = readOptionalQueryString(query.category, 'category');
  const category = rawCategory?.toLowerCase();

  const rawStartDate = readOptionalQueryString(query.startDate, 'startDate');
  const rawEndDate = readOptionalQueryString(query.endDate, 'endDate');

  const startDate = rawStartDate
    ? parseSearchDateBoundary(rawStartDate, 'start', 'startDate')
    : undefined;
  const endDate = rawEndDate
    ? parseSearchDateBoundary(rawEndDate, 'end', 'endDate')
    : undefined;

  if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
    throw new ValidationError('startDate must not be after endDate');
  }

  const minPrice = parseOptionalRupeesParam(query.minPrice, 'minPrice');
  const maxPrice = parseOptionalRupeesParam(query.maxPrice, 'maxPrice');

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw new ValidationError('minPrice must not exceed maxPrice');
  }

  return {
    name,
    venue,
    category,
    startDate,
    endDate,
    minPrice,
    maxPrice,
  };
}
