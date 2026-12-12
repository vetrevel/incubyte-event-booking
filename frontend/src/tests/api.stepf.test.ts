import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelBooking, myBookings } from '../api/bookings';
import { configureApiClient, resetApiClientConfig } from '../api/client';
import {
  addSeats,
  createEvent,
  deleteEvent,
  updateEvent,
} from '../api/events';

describe('F0 — Booking & Admin API client wrappers', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    resetApiClientConfig();
    configureApiClient({ getToken: () => 'admin-or-user-jwt' });
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetApiClientConfig();
  });

  it('calls GET /api/bookings/me with Authorization header and parses bookings', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          bookings: [
            {
              id: 'b-1',
              eventId: 'e-1',
              tickets: 2,
              unitPrice: 499.5,
              totalPrice: 999,
              bookedAt: '2030-06-01T10:00:00.000Z',
              status: 'confirmed',
              canCancel: true,
              event: {
                eventCode: 'EVT-1',
                name: 'Show',
                venue: 'Hall',
                category: 'concert',
                dateTime: '2030-06-20T18:00:00.000+05:30',
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const data = await myBookings();
    expect(data.bookings).toHaveLength(1);
    expect(data.bookings[0].canCancel).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/bookings/me');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('GET');
    expect(
      new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization'),
    ).toBe('Bearer admin-or-user-jwt');
  });

  it('calls POST /api/bookings/:id/cancel and propagates 409 ApiError', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            booking: {
              id: 'b-1',
              eventId: 'e-1',
              tickets: 2,
              unitPrice: 499.5,
              totalPrice: 999,
              bookedAt: '2030-06-01T10:00:00.000Z',
              status: 'cancelled',
              cancelledAt: '2030-06-02T10:00:00.000Z',
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'BOOKING_ALREADY_CANCELLED',
              message: 'Booking is already cancelled',
            },
          }),
          { status: 409 },
        ),
      );

    const cancelled = await cancelBooking('b-1');
    expect(cancelled.booking.status).toBe('cancelled');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/bookings/b-1/cancel');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');

    await expect(cancelBooking('b-1')).rejects.toMatchObject({
      status: 409,
      code: 'BOOKING_ALREADY_CANCELLED',
      message: 'Booking is already cancelled',
    });
  });

  it('calls POST /api/events, PUT /api/events/:id, POST /api/events/:id/add-seats, and DELETE /api/events/:id (204)', async () => {
    const sampleEvent = {
      id: 'e-1',
      eventCode: 'CONC-1',
      name: 'Rock Fest',
      venue: 'Stadium',
      category: 'concert',
      dateTime: '2030-07-01T18:00:00.000+05:30',
      ticketPrice: 750,
      seatsAvailable: 100,
      createdAt: '2030-06-01T00:00:00.000Z',
      updatedAt: '2030-06-01T00:00:00.000Z',
    };

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event: sampleEvent }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ event: { ...sampleEvent, name: 'Rock Fest II' } }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ event: { ...sampleEvent, seatsAvailable: 120 } }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce({
        ok: true,
        status: 204,
        json: vi.fn(),
      } as unknown as Response)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'EVENT_HAS_BOOKINGS',
              message: 'Cannot delete an event with existing booking history',
            },
          }),
          { status: 409 },
        ),
      );

    const created = await createEvent({
      eventCode: 'CONC-1',
      name: 'Rock Fest',
      venue: 'Stadium',
      category: 'concert',
      dateTime: '2030-07-01T18:00:00.000+05:30',
      ticketPrice: 750,
      seatsAvailable: 100,
    });
    expect(created.event.id).toBe('e-1');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/events');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');

    const updated = await updateEvent('e-1', { name: 'Rock Fest II' });
    expect(updated.event.name).toBe('Rock Fest II');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/events/e-1');
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT');
    expect(fetchMock.mock.calls[1][1]?.body).toBe(
      JSON.stringify({ name: 'Rock Fest II' }),
    );

    const added = await addSeats('e-1', 20);
    expect(added.event.seatsAvailable).toBe(120);
    expect(fetchMock.mock.calls[2][0]).toBe('/api/events/e-1/add-seats');
    expect(fetchMock.mock.calls[2][1]?.method).toBe('POST');
    expect(fetchMock.mock.calls[2][1]?.body).toBe(JSON.stringify({ seats: 20 }));

    await expect(deleteEvent('e-1')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[3][0]).toBe('/api/events/e-1');
    expect(fetchMock.mock.calls[3][1]?.method).toBe('DELETE');

    await expect(deleteEvent('e-1')).rejects.toMatchObject({
      status: 409,
      code: 'EVENT_HAS_BOOKINGS',
    });
  });
});
