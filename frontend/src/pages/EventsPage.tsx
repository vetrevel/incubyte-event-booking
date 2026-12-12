import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { listEvents, searchEvents } from '../api/events';
import type { EventItem, SearchEventsFilters } from '../api/types';
import { BookingModal } from '../components/BookingModal';
import { EventCard } from '../components/EventCard';
import { EventFilterBar } from '../components/EventFilterBar';

export function EventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeFilters, setActiveFilters] = useState<
    SearchEventsFilters | undefined
  >(undefined);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const selectedEvent =
    events.find((item) => item.id === selectedEventId) ?? null;

  const loadEvents = useCallback(
    async (filters?: SearchEventsFilters, options?: { silent?: boolean }) => {
      const requestId = ++requestIdRef.current;
      const silent = options?.silent ?? false;

      if (!silent) {
        setIsLoading(true);
        setErrorMessage(null);
      }

      try {
        const response = filters
          ? await searchEvents(filters)
          : await listEvents();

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
    },
    [],
  );

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    if (
      selectedEventId &&
      !events.some((item) => item.id === selectedEventId)
    ) {
      setSelectedEventId(null);
    }
  }, [events, selectedEventId]);

  function handleApplyFilters(filters?: SearchEventsFilters) {
    setActiveFilters(filters);
    void loadEvents(filters);
  }

  function handleResetFilters() {
    setActiveFilters(undefined);
    void loadEvents(undefined);
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Upcoming Events
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Browse upcoming events and reserve your tickets. All times are shown
          in IST.
        </p>
      </div>

      <EventFilterBar
        onApply={handleApplyFilters}
        onReset={handleResetFilters}
      />

      {isLoading ? (
        <div
          role="status"
          aria-label="Loading events"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="flex justify-between">
                <div className="h-5 w-16 rounded-full bg-slate-200" />
                <div className="h-5 w-16 rounded-full bg-slate-200" />
              </div>
              <div className="mt-4 h-6 w-3/4 rounded bg-slate-200" />
              <div className="mt-4 h-4 w-1/2 rounded bg-slate-200" />
              <div className="mt-2 h-4 w-2/3 rounded bg-slate-200" />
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
            onClick={() => void loadEvents(activeFilters)}
            className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            Retry
          </button>
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">No upcoming events found.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              onBook={(chosen) => setSelectedEventId(chosen.id)}
            />
          ))}
        </div>
      )}

      {selectedEvent ? (
        <BookingModal
          event={selectedEvent}
          onClose={() => setSelectedEventId(null)}
          onBookingComplete={() =>
            void loadEvents(activeFilters, { silent: true })
          }
        />
      ) : null}
    </section>
  );
}
