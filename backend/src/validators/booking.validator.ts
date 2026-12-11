import { z } from 'zod';

export const MAX_SQLITE_INT32 = 2_147_483_647;

export const createBookingSchema = z.object({
  tickets: z
    .number()
    .refine((value) => Number.isSafeInteger(value), 'tickets must be a safe integer')
    .pipe(
      z
        .number()
        .int('tickets must be a whole number')
        .min(1, 'tickets must be at least 1')
        .max(MAX_SQLITE_INT32, `tickets cannot exceed ${MAX_SQLITE_INT32}`),
    ),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
