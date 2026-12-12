import { apiRequest } from './client';
import type { CancelBookingResponse, MyBookingsResponse } from './types';

export function myBookings(): Promise<MyBookingsResponse> {
  return apiRequest<MyBookingsResponse>('/api/bookings/me', {
    method: 'GET',
  });
}

export function cancelBooking(
  bookingId: string,
): Promise<CancelBookingResponse> {
  return apiRequest<CancelBookingResponse>(`/api/bookings/${bookingId}/cancel`, {
    method: 'POST',
  });
}
