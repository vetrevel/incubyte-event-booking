import { Calendar, MapPin } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { myBookings } from '../api/bookings';
import { ApiError } from '../api/client';
import type { MyBookingItem } from '../api/types';
import { CancelBookingModal } from '../components/CancelBookingModal';
import { formatDateTimeIST, formatPriceINR } from '../lib/format';

export function MyBookingsPage() {
  const [bookings, setBookings] = useState<MyBookingItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(
    null,
  );
  const [pendingFocusFallbackId, setPendingFocusFallbackId] = useState<
    string | null
  >(null);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const requestIdRef = useRef(0);

  const selectedBooking =
    bookings.find((item) => item.id === cancellingBookingId) ?? null;

  const loadBookings = useCallback(async (options?: { silent?: boolean }) => {
    const requestId = ++requestIdRef.current;
    const silent = options?.silent ?? false;

    if (!silent) {
      setIsLoading(true);
      setErrorMessage(null);
    }

    try {
      const response = await myBookings();
      if (requestId !== requestIdRef.current) {
        return;
      }
      setErrorMessage(null);
      setBookings(response.bookings);
    } catch (error) {
      if (requestId !== requestIdRef.current) {
        return;
      }
      if (!silent) {
        if (error instanceof ApiError) {
          setErrorMessage(error.message);
        } else {
          setErrorMessage('Unable to load bookings. Please try again.');
        }
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    if (!pendingFocusFallbackId || cancellingBookingId !== null) {
      return;
    }
    const target = bookings.find((b) => b.id === pendingFocusFallbackId);
    if (!target || !target.canCancel) {
      headingRef.current?.focus();
      setPendingFocusFallbackId(null);
    }
  }, [bookings, cancellingBookingId, pendingFocusFallbackId]);

  function handleCancellationSuccess() {
    if (cancellingBookingId) {
      setPendingFocusFallbackId(cancellingBookingId);
    }
    setCancellingBookingId(null);
    void loadBookings({ silent: true });
  }

  return (
    <section className="space-y-6">
      <div>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold tracking-tight text-slate-900 focus:outline-none"
        >
          My Bookings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Review your reservations and cancel eligible upcoming bookings. All
          times are shown in IST.
        </p>
      </div>

      {isLoading ? (
        <div
          role="status"
          aria-label="Loading bookings"
          className="space-y-4"
        >
          {[0, 1].map((item) => (
            <div
              key={item}
              className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="h-5 w-1/3 rounded bg-slate-200" />
              <div className="mt-3 h-4 w-1/2 rounded bg-slate-200" />
              <div className="mt-3 h-4 w-1/4 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center"
        >
          <p className="text-sm font-medium text-red-700">{errorMessage}</p>
          <button
            type="button"
            onClick={() => void loadBookings()}
            className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            Retry
          </button>
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">You have no bookings yet.</p>
          <Link
            to="/"
            className="mt-4 inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            Browse events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const isConfirmed = booking.status === 'confirmed';
            return (
              <article
                key={booking.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-slate-900">
                        {booking.event.name}
                      </h2>
                      <span className="text-xs font-mono text-slate-500">
                        {booking.event.eventCode}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin
                          className="h-4 w-4 text-slate-400"
                          aria-hidden="true"
                        />
                        {booking.event.venue}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar
                          className="h-4 w-4 text-slate-400"
                          aria-hidden="true"
                        />
                        {formatDateTimeIST(booking.event.dateTime)}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                      isConfirmed
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-slate-100 text-slate-700'
                    }`}
                  >
                    {isConfirmed ? 'Confirmed' : 'Cancelled'}
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-slate-500">Tickets</dt>
                    <dd className="font-medium text-slate-900">
                      {booking.tickets}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Unit price</dt>
                    <dd className="font-medium text-slate-900">
                      {formatPriceINR(booking.unitPrice)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Total price</dt>
                    <dd className="font-semibold text-slate-900">
                      {formatPriceINR(booking.totalPrice)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Booked at</dt>
                    <dd className="text-slate-700">
                      {formatDateTimeIST(booking.bookedAt)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <div className="text-xs text-slate-500">
                    {booking.status === 'cancelled' && booking.cancelledAt ? (
                      <span>
                        Cancelled at: {formatDateTimeIST(booking.cancelledAt)}
                      </span>
                    ) : null}
                  </div>

                  {booking.canCancel ? (
                    <button
                      type="button"
                      onClick={() => setCancellingBookingId(booking.id)}
                      className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selectedBooking ? (
        <CancelBookingModal
          booking={selectedBooking}
          fallbackFocusRef={headingRef}
          onClose={() => setCancellingBookingId(null)}
          onSuccess={handleCancellationSuccess}
          onErrorRefresh={() => void loadBookings({ silent: true })}
        />
      ) : null}
    </section>
  );
}
