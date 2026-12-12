export type Role = 'USER' | 'ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface EventItem {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}

export interface EventsResponse {
  events: EventItem[];
}

export interface EventResponse {
  event: EventItem;
}

export interface CreateEventRequest {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface UpdateEventRequest {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: string;
  dateTime?: string;
  ticketPrice?: number;
}

export interface AddSeatsRequest {
  seats: number;
}

export interface SearchEventsFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: number;
  maxPrice?: number;
}

export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingItem {
  id: string;
  eventId: string;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  bookedAt: string;
  status: BookingStatus;
  cancelledAt?: string;
}

export interface BookingEventSummary {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
}

export interface MyBookingItem extends BookingItem {
  event: BookingEventSummary;
  canCancel: boolean;
}

export interface MyBookingsResponse {
  bookings: MyBookingItem[];
}

export interface BookEventResponse {
  booking: BookingItem;
}

export interface CancelBookingResponse {
  booking: BookingItem;
}

export interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}
