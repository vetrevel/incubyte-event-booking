import { X } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { bookEvent } from '../api/events';
import type { BookingItem, EventItem } from '../api/types';
import { formatDateTimeIST, formatPriceINR } from '../lib/format';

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

  const qtyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const previousActiveElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    qtyInputRef.current?.focus();

    return () => {
      previousActiveElement?.focus();
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(keyEvent: KeyboardEvent) {
      if (keyEvent.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSubmitting, onClose]);

  const parsedTickets = Number(ticketsText);
  const isQuantityValid =
    ticketsText.trim() !== '' &&
    Number.isInteger(parsedTickets) &&
    parsedTickets >= 1 &&
    parsedTickets <= event.seatsAvailable;

  const liveTotalRupees = isQuantityValid
    ? (Math.round(event.ticketPrice * 100) * parsedTickets) / 100
    : 0;

  async function handleSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    if (isSubmitting) {
      return;
    }

    setValidationError(null);
    setServerError(null);

    if (!isQuantityValid) {
      setValidationError(
        `Tickets must be between 1 and ${event.seatsAvailable}`,
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await bookEvent(event.id, parsedTickets);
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
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 py-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="booking-modal-title"
              className="text-lg font-bold text-slate-900"
            >
              Book Tickets
            </h2>
            <p className="mt-1 text-sm font-medium text-slate-700">
              {event.name}
            </p>
            <p className="text-xs text-slate-500">
              {formatDateTimeIST(event.dateTime)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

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
                ref={qtyInputRef}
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
                disabled={isSubmitting}
                className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? 'Booking...' : 'Confirm Booking'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
