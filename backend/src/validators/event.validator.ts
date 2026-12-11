import { z } from 'zod';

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
