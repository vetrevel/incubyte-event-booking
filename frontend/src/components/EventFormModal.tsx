import { type FormEvent, type RefObject, useId, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { createEvent, updateEvent } from '../api/events';
import type { EventItem, UpdateEventRequest } from '../api/types';
import { fromIstDateTimeLocal, toIstDateTimeLocal } from '../lib/dateTime';
import { Modal } from './Modal';

export interface EventFormModalProps {
  mode: 'create' | 'edit';
  event?: EventItem;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
  onSuccess: () => void;
}

interface FormFieldErrors {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: string;
  dateTime?: string;
  ticketPrice?: string;
  seatsAvailable?: string;
}

const MAX_INT_32 = 2147483647;
const MAX_TICKET_PRICE = 21474836.47;

export function EventFormModal({
  mode,
  event,
  fallbackFocusRef,
  onClose,
  onSuccess,
}: EventFormModalProps) {
  const isEdit = mode === 'edit' && event !== undefined;
  const initialDateTimeLocal = isEdit
    ? toIstDateTimeLocal(event.dateTime)
    : '';

  const [eventCode, setEventCode] = useState(isEdit ? event.eventCode : '');
  const [name, setName] = useState(isEdit ? event.name : '');
  const [venue, setVenue] = useState(isEdit ? event.venue : '');
  const [category, setCategory] = useState(isEdit ? event.category : '');
  const [dateTime, setDateTime] = useState(initialDateTimeLocal);
  const [ticketPrice, setTicketPrice] = useState(
    isEdit ? String(event.ticketPrice) : '',
  );
  const [seatsAvailable, setSeatsAvailable] = useState('');

  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitLockRef = useRef(false);
  const dateTimeInputRef = useRef<HTMLInputElement>(null);

  const eventCodeId = useId();
  const nameId = useId();
  const venueId = useId();
  const categoryId = useId();
  const dateTimeId = useId();
  const ticketPriceId = useId();
  const seatsAvailableId = useId();

  function handleClose() {
    if (isSubmitting || submitLockRef.current) {
      return;
    }
    onClose();
  }

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (submitLockRef.current) {
      return;
    }

    const errors: FormFieldErrors = {};
    const normalizedCode = eventCode.trim().toUpperCase();
    const trimmedName = name.trim();
    const trimmedVenue = venue.trim();
    const normalizedCategory = category.trim().toLowerCase();
    const trimmedPrice = ticketPrice.trim();
    const trimmedSeats = seatsAvailable.trim();

    if (!normalizedCode) {
      errors.eventCode = 'Event code is required.';
    }
    if (!trimmedName) {
      errors.name = 'Event name is required.';
    }
    if (!trimmedVenue) {
      errors.venue = 'Venue is required.';
    }
    if (!normalizedCategory) {
      errors.category = 'Category is required.';
    }

    let parsedIso: string | null = null;
    if (!dateTime.trim()) {
      errors.dateTime = dateTimeInputRef.current?.validity?.badInput
        ? 'Enter a valid date and time in IST.'
        : 'Date and time is required.';
    } else {
      parsedIso = fromIstDateTimeLocal(dateTime);
      if (!parsedIso) {
        errors.dateTime = 'Enter a valid date and time in IST.';
      } else if (Date.parse(parsedIso) <= Date.now()) {
        errors.dateTime = 'Date and time must be in the future.';
      }
    }

    let parsedPrice: number | null = null;
    if (!trimmedPrice) {
      errors.ticketPrice = 'Ticket price is required.';
    } else if (!/^\d+(\.\d{1,2})?$/.test(trimmedPrice)) {
      errors.ticketPrice =
        'Ticket price must be 0 or more with at most 2 decimal places.';
    } else {
      const numericPrice = Number(trimmedPrice);
      if (!Number.isFinite(numericPrice) || numericPrice < 0) {
        errors.ticketPrice =
          'Ticket price must be 0 or more with at most 2 decimal places.';
      } else if (numericPrice > MAX_TICKET_PRICE) {
        errors.ticketPrice = 'Ticket price must not exceed 21474836.47.';
      } else {
        parsedPrice = numericPrice;
      }
    }

    let parsedSeats: number | null = null;
    if (!isEdit) {
      if (!trimmedSeats) {
        errors.seatsAvailable = 'Seats available is required.';
      } else if (!/^\d+$/.test(trimmedSeats)) {
        errors.seatsAvailable =
          'Seats available must be a whole number of 0 or more.';
      } else {
        const numericSeats = Number(trimmedSeats);
        if (
          !Number.isSafeInteger(numericSeats) ||
          numericSeats < 0 ||
          numericSeats > MAX_INT_32
        ) {
          errors.seatsAvailable =
            'Seats available must be a whole number between 0 and 2,147,483,647.';
        } else {
          parsedSeats = numericSeats;
        }
      }
    }

    if (
      Object.keys(errors).length > 0 ||
      !parsedIso ||
      parsedPrice === null ||
      (!isEdit && parsedSeats === null)
    ) {
      setFieldErrors(errors);
      setServerError(null);
      return;
    }

    let editPayload: UpdateEventRequest | null = null;
    if (isEdit) {
      editPayload = {};
      if (normalizedCode !== event.eventCode.trim().toUpperCase()) {
        editPayload.eventCode = normalizedCode;
      }
      if (trimmedName !== event.name) {
        editPayload.name = trimmedName;
      }
      if (trimmedVenue !== event.venue) {
        editPayload.venue = trimmedVenue;
      }
      if (normalizedCategory !== event.category.trim().toLowerCase()) {
        editPayload.category = normalizedCategory;
      }
      if (
        dateTime !== initialDateTimeLocal &&
        Date.parse(parsedIso) !== Date.parse(event.dateTime)
      ) {
        editPayload.dateTime = parsedIso;
      }
      if (
        Math.round(parsedPrice * 100) !== Math.round(event.ticketPrice * 100)
      ) {
        editPayload.ticketPrice = parsedPrice;
      }

      if (Object.keys(editPayload).length === 0) {
        setFieldErrors({});
        setServerError('Make at least one change before saving.');
        return;
      }
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    setFieldErrors({});
    setServerError(null);

    try {
      if (isEdit && editPayload) {
        await updateEvent(event.id, editPayload);
      } else if (parsedSeats !== null) {
        await createEvent({
          eventCode: normalizedCode,
          name: trimmedName,
          venue: trimmedVenue,
          category: normalizedCategory,
          dateTime: parsedIso,
          ticketPrice: parsedPrice,
          seatsAvailable: parsedSeats,
        });
      }
      onSuccess();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 409 || error.code === 'CONFLICT') {
          setFieldErrors({ eventCode: error.message });
        } else {
          setServerError(error.message);
        }
      } else {
        setServerError('Unable to save event. Please try again.');
      }
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <Modal
      title={isEdit ? 'Edit event' : 'Create event'}
      onClose={handleClose}
      busy={isSubmitting}
      fallbackFocusRef={fallbackFocusRef}
    >
      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={eventCodeId}
              className="block text-sm font-medium text-slate-700"
            >
              Event code
            </label>
            <input
              id={eventCodeId}
              type="text"
              value={eventCode}
              onChange={(e) => setEventCode(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={fieldErrors.eventCode ? 'true' : undefined}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
            />
            {fieldErrors.eventCode && (
              <p className="mt-1 text-xs font-medium text-rose-700">
                {fieldErrors.eventCode}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={categoryId}
              className="block text-sm font-medium text-slate-700"
            >
              Category
            </label>
            <input
              id={categoryId}
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={fieldErrors.category ? 'true' : undefined}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
            />
            {fieldErrors.category && (
              <p className="mt-1 text-xs font-medium text-rose-700">
                {fieldErrors.category}
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor={nameId}
            className="block text-sm font-medium text-slate-700"
          >
            Event name
          </label>
          <input
            id={nameId}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={isSubmitting}
            aria-invalid={fieldErrors.name ? 'true' : undefined}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
          />
          {fieldErrors.name && (
            <p className="mt-1 text-xs font-medium text-rose-700">
              {fieldErrors.name}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={venueId}
            className="block text-sm font-medium text-slate-700"
          >
            Venue
          </label>
          <input
            id={venueId}
            type="text"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            disabled={isSubmitting}
            aria-invalid={fieldErrors.venue ? 'true' : undefined}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
          />
          {fieldErrors.venue && (
            <p className="mt-1 text-xs font-medium text-rose-700">
              {fieldErrors.venue}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={dateTimeId}
              className="block text-sm font-medium text-slate-700"
            >
              Date and time (IST)
            </label>
            <input
              ref={dateTimeInputRef}
              id={dateTimeId}
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={fieldErrors.dateTime ? 'true' : undefined}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
            />
            {fieldErrors.dateTime && (
              <p className="mt-1 text-xs font-medium text-rose-700">
                {fieldErrors.dateTime}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={ticketPriceId}
              className="block text-sm font-medium text-slate-700"
            >
              Ticket price (INR)
            </label>
            <input
              id={ticketPriceId}
              type="text"
              inputMode="decimal"
              value={ticketPrice}
              onChange={(e) => setTicketPrice(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={fieldErrors.ticketPrice ? 'true' : undefined}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
            />
            {fieldErrors.ticketPrice && (
              <p className="mt-1 text-xs font-medium text-rose-700">
                {fieldErrors.ticketPrice}
              </p>
            )}
          </div>
        </div>

        {!isEdit ? (
          <div>
            <label
              htmlFor={seatsAvailableId}
              className="block text-sm font-medium text-slate-700"
            >
              Seats available
            </label>
            <input
              id={seatsAvailableId}
              type="text"
              inputMode="numeric"
              value={seatsAvailable}
              onChange={(e) => setSeatsAvailable(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={fieldErrors.seatsAvailable ? 'true' : undefined}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
            />
            {fieldErrors.seatsAvailable && (
              <p className="mt-1 text-xs font-medium text-rose-700">
                {fieldErrors.seatsAvailable}
              </p>
            )}
          </div>
        ) : (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            To change available seats, use the Add Seats action.
          </p>
        )}

        {serverError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
          >
            {serverError}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting
              ? 'Saving...'
              : isEdit
                ? 'Save changes'
                : 'Create event'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
