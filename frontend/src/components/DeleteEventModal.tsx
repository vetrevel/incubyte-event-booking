import { type RefObject, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { deleteEvent } from '../api/events';
import type { EventItem } from '../api/types';
import { Modal } from './Modal';

export interface DeleteEventModalProps {
  event: EventItem;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
  onSuccess: () => void;
}

export function DeleteEventModal({
  event,
  fallbackFocusRef,
  onClose,
  onSuccess,
}: DeleteEventModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const submitLockRef = useRef(false);

  function handleClose() {
    if (isSubmitting || submitLockRef.current) {
      return;
    }
    onClose();
  }

  async function handleConfirm() {
    if (submitLockRef.current) {
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await deleteEvent(event.id);
      onSuccess();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'EVENT_HAS_BOOKINGS') {
          setErrorMessage("Events with bookings can't be deleted.");
        } else {
          setErrorMessage(error.message);
        }
      } else {
        setErrorMessage('Unable to delete event. Please try again.');
      }
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <Modal
      title="Delete event"
      onClose={handleClose}
      busy={isSubmitting}
      fallbackFocusRef={fallbackFocusRef}
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-700">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-slate-900">{event.name}</span> (
          <span className="font-mono text-xs text-slate-700">
            {event.eventCode}
          </span>
          )? This action cannot be undone.
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
          >
            {errorMessage}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Keep event
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={isSubmitting}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? 'Deleting...' : 'Confirm delete'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
