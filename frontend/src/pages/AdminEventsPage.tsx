import { Calendar, MapPin, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { listEvents } from '../api/events';
import type { EventItem } from '../api/types';
import { AddSeatsModal } from '../components/AddSeatsModal';
import { DeleteEventModal } from '../components/DeleteEventModal';
import { EventFormModal } from '../components/EventFormModal';
import { formatDateTimeIST, formatPriceINR } from '../lib/format';

export function AdminEventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null);
  const [addingSeatsEventId, setAddingSeatsEventId] = useState<string | null>(
    null,
  );
  const [pendingDeleteFocusId, setPendingDeleteFocusId] = useState<
    string | null
  >(null);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const requestIdRef = useRef(0);

  const editingEvent = editingEventId
    ? (events.find((event) => event.id === editingEventId) ?? null)
    : null;
  const deletingEvent = deletingEventId
    ? (events.find((event) => event.id === deletingEventId) ?? null)
    : null;
  const addingSeatsEvent = addingSeatsEventId
    ? (events.find((event) => event.id === addingSeatsEventId) ?? null)
    : null;

  const loadEvents = useCallback(async (options?: { silent?: boolean }) => {
    const requestId = ++requestIdRef.current;
    const silent = options?.silent ?? false;

    if (!silent) {
      setIsLoading(true);
      setErrorMessage(null);
    }

    try {
      const response = await listEvents();
      if (requestId !== requestIdRef.current) {
        return;
      }
      setErrorMessage(null);
      setEvents(response.events);
    } catch (error) {
      if (requestId !== requestIdRef.current) {
        return;
      }
      if (!silent) {
        if (error instanceof ApiError) {
          setErrorMessage(error.message);
        } else {
          setErrorMessage('Unable to load events. Please try again.');
        }
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    if (!pendingDeleteFocusId || deletingEventId !== null) {
      return;
    }
    const stillPresent = events.some(
      (event) => event.id === pendingDeleteFocusId,
    );
    if (!stillPresent) {
      headingRef.current?.focus();
      setPendingDeleteFocusId(null);
    }
  }, [deletingEventId, events, pendingDeleteFocusId]);

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-2xl font-bold tracking-tight text-slate-900 focus:outline-none"
          >
            Admin Event Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Past events are not listed here. This page shows upcoming events
            only.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingEventId(null);
            setFormMode('create');
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New event
        </button>
      </div>

      {isLoading ? (
        <div
          aria-label="Loading admin events"
          className="grid gap-4 sm:grid-cols-2"
        >
          {[1, 2, 3, 4].map((index) => (
            <div
              key={index}
              className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="h-4 w-24 rounded bg-slate-200" />
              <div className="mt-3 h-6 w-2/3 rounded bg-slate-200" />
              <div className="mt-4 h-4 w-1/2 rounded bg-slate-200" />
              <div className="mt-6 h-8 w-full rounded bg-slate-200" />
            </div>
          ))}
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900"
        >
          <p className="text-sm font-medium">{errorMessage}</p>
          <button
            type="button"
            onClick={() => void loadEvents()}
            className="mt-4 rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800 focus:outline-none focus:ring-2 focus:ring-rose-500"
          >
            Retry
          </button>
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-base font-medium text-slate-900">
            No upcoming events found.
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Create an event using the New event button to publish upcoming
            tickets.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {events.map((event) => (
            <article
              key={event.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                    {event.eventCode}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                    {event.category}
                  </span>
                </div>

                <h2 className="mt-3 text-lg font-bold text-slate-900">
                  {event.name}
                </h2>

                <dl className="mt-3 space-y-1.5 text-sm text-slate-600">
                  <div className="flex items-center gap-2">
                    <MapPin
                      className="h-4 w-4 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                    <dd>{event.venue}</dd>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar
                      className="h-4 w-4 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                    <dd>{formatDateTimeIST(event.dateTime)}</dd>
                  </div>
                </dl>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-lg font-bold text-slate-900">
                    {formatPriceINR(event.ticketPrice)}
                  </span>
                  <span className="text-sm font-medium text-slate-700">
                    {event.seatsAvailable}{' '}
                    {event.seatsAvailable === 1 ? 'seat' : 'seats'}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEventId(event.id);
                      setFormMode('edit');
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingSeatsEventId(event.id)}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    Add Seats
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingEventId(event.id)}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {(formMode === 'create' ||
        (formMode === 'edit' && editingEvent !== null)) && (
        <EventFormModal
          mode={formMode}
          event={editingEvent ?? undefined}
          fallbackFocusRef={headingRef}
          onClose={() => {
            setFormMode(null);
            setEditingEventId(null);
          }}
          onSuccess={() => {
            setFormMode(null);
            setEditingEventId(null);
            void loadEvents({ silent: true });
          }}
        />
      )}

      {deletingEvent && (
        <DeleteEventModal
          event={deletingEvent}
          fallbackFocusRef={headingRef}
          onClose={() => setDeletingEventId(null)}
          onSuccess={() => {
            setPendingDeleteFocusId(deletingEvent.id);
            setDeletingEventId(null);
            void loadEvents({ silent: true });
          }}
        />
      )}

      {addingSeatsEvent && (
        <AddSeatsModal
          event={addingSeatsEvent}
          fallbackFocusRef={headingRef}
          onClose={() => setAddingSeatsEventId(null)}
          onSuccess={() => {
            setAddingSeatsEventId(null);
            void loadEvents({ silent: true });
          }}
        />
      )}
    </section>
  );
}
