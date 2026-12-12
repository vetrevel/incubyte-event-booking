import { type FormEvent, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { bookEvent } from '../api/events';
import type { BookingItem, EventItem } from '../api/types';
import { formatDateTimeIST, formatPriceINR } from '../lib/format';
import { parseBookingQuantity } from '../lib/validation';
import { Modal } from './Modal';

interface BookingModalProps {
  event: EventItem;
  onClose: () => void;
  onBookingComplete: () => void;
}

export function BookingModal({
  event,
  onClose,
  onBookingComplete,
}: BookingModalProps) {
  const [ticketsText, setTicketsText] = useState('1');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(
    null,
  );
  const submitLockRef = useRef(false);

  const isSoldOut = event.seatsAvailable <= 0;
  const validQuantity = parseBookingQuantity(ticketsText, event.seatsAvailable);

  const liveTotalRupees =
    validQuantity !== null
      ? (Math.round(event.ticketPrice * 100) * validQuantity) / 100
      : 0;

  async function handleSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    if (submitLockRef.current || isSubmitting || isSoldOut) {
      return;
    }

    setValidationError(null);
    setServerError(null);

    if (validQuantity === null) {
      setValidationError(
        `Tickets must be between 1 and ${event.seatsAvailable}`,
      );
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const response = await bookEvent(event.id, validQuantity);
      setConfirmedBooking(response.booking);
      onBookingComplete();
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to complete booking. Please try again.');
      }
      onBookingComplete();
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <Modal title="Book Tickets" onClose={onClose} busy={isSubmitting}>
      <p className="text-sm font-medium text-slate-700">{event.name}</p>
      <p className="text-xs text-slate-500">
        {formatDateTimeIST(event.dateTime)}
      </p>

      {confirmedBooking ? (
        <div className="mt-5 space-y-4">
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-1"
          >
            <p className="font-semibold">Booking confirmed</p>
            <p className="text-xs">
              Booking ID:{' '}
              <span className="font-mono">{confirmedBooking.id}</span>
            </p>
            <p>
              Tickets: {confirmedBooking.tickets} &middot; Total:{' '}
              {formatPriceINR(confirmedBooking.totalPrice)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {serverError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {serverError}
            </div>
          ) : null}

          {isSoldOut ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
              Sold out — no seats remaining for this event.
            </p>
          ) : null}

          <div className="flex items-center justify-between text-sm text-slate-600">
            <span>Unit price</span>
            <span className="font-medium text-slate-900">
              {formatPriceINR(event.ticketPrice)} / ticket
            </span>
          </div>

          <div>
            <label
              htmlFor="booking-tickets"
              className="block text-sm font-medium text-slate-700"
            >
              Tickets (available: {event.seatsAvailable})
            </label>
            <input
              id="booking-tickets"
              type="number"
              min={1}
              max={event.seatsAvailable}
              step={1}
              value={ticketsText}
              onChange={(e) => setTicketsText(e.target.value)}
              aria-invalid={Boolean(validationError)}
              aria-describedby={
                validationError ? 'booking-tickets-error' : undefined
              }
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {validationError ? (
              <p
                id="booking-tickets-error"
                className="mt-1 text-xs text-red-600"
              >
                {validationError}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
            <span className="text-sm font-medium text-slate-700">
              Total price
            </span>
            <span className="text-base font-bold text-slate-900">
              {formatPriceINR(liveTotalRupees)}
            </span>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isSoldOut}
              className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Booking...' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
