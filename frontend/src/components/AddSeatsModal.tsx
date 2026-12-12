import { type FormEvent, type RefObject, useId, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { addSeats } from '../api/events';
import type { EventItem } from '../api/types';
import { Modal } from './Modal';

export interface AddSeatsModalProps {
  event: EventItem;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
  onSuccess: () => void;
}

const MAX_SEATS_ADD = 1_000_000;

export function AddSeatsModal({
  event,
  fallbackFocusRef,
  onClose,
  onSuccess,
}: AddSeatsModalProps) {
  const [seatsInput, setSeatsInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitLockRef = useRef(false);
  const inputId = useId();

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

    const trimmed = seatsInput.trim();
    if (!/^\d+$/.test(trimmed)) {
      setValidationError('Enter a whole number between 1 and 1,000,000.');
      setServerError(null);
      return;
    }

    const parsedSeats = Number(trimmed);
    if (
      !Number.isSafeInteger(parsedSeats) ||
      parsedSeats < 1 ||
      parsedSeats > MAX_SEATS_ADD
    ) {
      setValidationError('Enter a whole number between 1 and 1,000,000.');
      setServerError(null);
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    setValidationError(null);
    setServerError(null);

    try {
      await addSeats(event.id, parsedSeats);
      onSuccess();
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to add seats. Please try again.');
      }
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <Modal
      title="Add seats"
      onClose={handleClose}
      busy={isSubmitting}
      fallbackFocusRef={fallbackFocusRef}
    >
      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          <p className="font-semibold text-slate-900">{event.name}</p>
          <p className="mt-0.5 text-xs text-slate-600">
            Code: <span className="font-mono">{event.eventCode}</span> &middot;
            Current available seats: {event.seatsAvailable}
          </p>
        </div>

        <div>
          <label
            htmlFor={inputId}
            className="block text-sm font-medium text-slate-700"
          >
            Seats to add
          </label>
          <input
            id={inputId}
            type="text"
            inputMode="numeric"
            value={seatsInput}
            onChange={(e) => setSeatsInput(e.target.value)}
            disabled={isSubmitting}
            aria-invalid={validationError ? 'true' : undefined}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
          />
          {validationError && (
            <p className="mt-1 text-xs font-medium text-rose-700">
              {validationError}
            </p>
          )}
        </div>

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
            {isSubmitting ? 'Adding seats...' : 'Add seats'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
