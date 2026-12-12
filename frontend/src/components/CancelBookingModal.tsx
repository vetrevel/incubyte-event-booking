import { type RefObject, useRef, useState } from 'react';
import { cancelBooking } from '../api/bookings';
import { ApiError } from '../api/client';
import type { MyBookingItem } from '../api/types';
import { formatPriceINR } from '../lib/format';
import { Modal } from './Modal';

interface CancelBookingModalProps {
  booking: MyBookingItem;
  fallbackFocusRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onSuccess: () => void;
  onErrorRefresh: () => void;
}

export function CancelBookingModal({
  booking,
  fallbackFocusRef,
  onClose,
  onSuccess,
  onErrorRefresh,
}: CancelBookingModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  async function handleConfirm() {
    if (submitLockRef.current || isSubmitting) {
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    setServerError(null);

    try {
      await cancelBooking(booking.id);
      onSuccess();
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to cancel booking. Please try again.');
      }
      onErrorRefresh();
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <Modal
      title="Cancel Booking"
      onClose={onClose}
      busy={isSubmitting}
      fallbackFocusRef={fallbackFocusRef}
    >
      <div className="space-y-4">
        {serverError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {serverError}
          </div>
        ) : null}

        <p className="text-sm text-slate-700">
          Are you sure you want to cancel your booking for{' '}
          <span className="font-semibold text-slate-900">
            {booking.event.name}
          </span>
          ?
        </p>

        <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700 space-y-1">
          <p>
            Quantity:{' '}
            <span className="font-medium text-slate-900">
              {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}
            </span>
          </p>
          <p>
            Total amount:{' '}
            <span className="font-medium text-slate-900">
              {formatPriceINR(booking.totalPrice)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
          >
            Keep Booking
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={isSubmitting}
            className="flex-1 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 focus:outline-none focus:ring-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
