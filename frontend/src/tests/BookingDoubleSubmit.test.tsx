import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../api/types';
import { BookingModal } from '../components/BookingModal';

function makeEvent(): EventItem {
  return {
    id: 'evt-lock-1',
    eventCode: 'LOCK-01',
    name: 'Sync Lock Show',
    venue: 'Main Stage',
    category: 'concert',
    dateTime: '2030-06-15T18:00:00.000+05:30',
    ticketPrice: 500,
    seatsAvailable: 5,
    createdAt: '2030-06-01T00:00:00.000Z',
    updatedAt: '2030-06-01T00:00:00.000Z',
  };
}

describe('E1.F4 — Synchronous double-submit lock', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('dispatches only one booking POST when two submit events fire in the same tick inside act()', async () => {
    let resolveBook!: (value: Response) => void;
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveBook = resolve;
        }),
    );

    render(
      <BookingModal
        event={makeEvent()}
        onClose={vi.fn()}
        onBookingComplete={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    const form = within(dialog).getByLabelText(/tickets/i).closest('form')!;

    await act(async () => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveBook(
        new Response(
          JSON.stringify({
            booking: {
              id: 'b-sync-1',
              eventId: 'evt-lock-1',
              tickets: 1,
              unitPrice: 500,
              totalPrice: 500,
              bookedAt: '2030-06-15T10:00:00.000Z',
              status: 'confirmed',
            },
          }),
          { status: 201 },
        ),
      );
    });

    await waitFor(() => {
      expect(within(dialog).getByText(/booking confirmed/i)).toBeInTheDocument();
    });
  });

  it('releases the synchronous lock in finally after an error so subsequent submits succeed', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'INSUFFICIENT_SEATS',
              message: 'Insufficient seats',
            },
          }),
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            booking: {
              id: 'b-retry-ok',
              eventId: 'evt-lock-1',
              tickets: 1,
              unitPrice: 500,
              totalPrice: 500,
              bookedAt: '2030-06-15T10:00:00.000Z',
              status: 'confirmed',
            },
          }),
          { status: 201 },
        ),
      );

    render(
      <BookingModal
        event={makeEvent()}
        onClose={vi.fn()}
        onBookingComplete={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    const form = within(dialog).getByLabelText(/tickets/i).closest('form')!;

    await act(async () => {
      fireEvent.submit(form);
    });

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'Insufficient seats',
      );
    });

    await act(async () => {
      fireEvent.submit(form);
    });

    await waitFor(() => {
      expect(within(dialog).getByText(/booking confirmed/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
