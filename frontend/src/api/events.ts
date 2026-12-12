import { apiRequest } from './client';
import type {
  BookEventResponse,
  CreateEventRequest,
  EventResponse,
  EventsResponse,
  SearchEventsFilters,
  UpdateEventRequest,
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

export function createEvent(
  payload: CreateEventRequest,
): Promise<EventResponse> {
  return apiRequest<EventResponse>('/api/events', {
    method: 'POST',
    body: payload,
  });
}

export function updateEvent(
  eventId: string,
  payload: UpdateEventRequest,
): Promise<EventResponse> {
  return apiRequest<EventResponse>(`/api/events/${eventId}`, {
    method: 'PUT',
    body: payload,
  });
}

export function deleteEvent(eventId: string): Promise<void> {
  return apiRequest<void>(`/api/events/${eventId}`, {
    method: 'DELETE',
  });
}

export function addSeats(
  eventId: string,
  seats: number,
): Promise<EventResponse> {
  return apiRequest<EventResponse>(`/api/events/${eventId}/add-seats`, {
    method: 'POST',
    body: { seats },
  });
}
