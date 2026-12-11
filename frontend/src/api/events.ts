import { apiRequest } from './client';
import type {
  BookEventResponse,
  EventsResponse,
  SearchEventsFilters,
} from './types';

export function listEvents(): Promise<EventsResponse> {
  return apiRequest<EventsResponse>('/api/events');
}

export function searchEvents(
  filters: SearchEventsFilters,
): Promise<EventsResponse> {
  const params = new URLSearchParams();

  if (filters.name) {
    params.set('name', filters.name);
  }
  if (filters.venue) {
    params.set('venue', filters.venue);
  }
  if (filters.category) {
    params.set('category', filters.category);
  }
  if (filters.startDate) {
    params.set('startDate', filters.startDate);
  }
  if (filters.endDate) {
    params.set('endDate', filters.endDate);
  }
  if (filters.minPrice !== undefined) {
    params.set('minPrice', String(filters.minPrice));
  }
  if (filters.maxPrice !== undefined) {
    params.set('maxPrice', String(filters.maxPrice));
  }

  const query = params.toString();
  const path = query ? `/api/events/search?${query}` : '/api/events/search';
  return apiRequest<EventsResponse>(path);
}

export function bookEvent(
  eventId: string,
  tickets: number,
): Promise<BookEventResponse> {
  return apiRequest<BookEventResponse>(`/api/events/${eventId}/book`, {
    method: 'POST',
    body: { tickets },
  });
}
