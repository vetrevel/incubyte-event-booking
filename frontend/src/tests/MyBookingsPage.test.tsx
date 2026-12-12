import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MyBookingItem } from '../api/types';
import { MyBookingsPage } from '../pages/MyBookingsPage';

function makeBooking(overrides: Partial<MyBookingItem> = {}): MyBookingItem {
  return {
    id: 'bkg-1',
    eventId: 'evt-1',
    tickets: 2,
    unitPrice: 499.5,
    totalPrice: 999,
    bookedAt: '2030-06-01T10:00:00.000Z',
    status: 'confirmed',
    canCancel: true,
    event: {
      eventCode: 'CONC-101',
      name: 'Acoustic Night',
      venue: 'Grand Hall',
      category: 'concert',
      dateTime: '2030-06-20T13:30:00.000Z',
    },
    ...overrides,
  };
}

function renderMyBookings() {
  return render(
    <MemoryRouter initialEntries={['/bookings']}>
      <Routes>
        <Route path="/bookings" element={<MyBookingsPage />} />
        <Route path="/" element={<div>Events Page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('F1 — MyBookingsPage & cancellation dialog', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-06-05T10:00:00.000Z'));
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.style.overflow = '';
  });

  it('14. shows loading skeleton while fetching bookings', async () => {
    let resolveFetch!: (value: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    renderMyBookings();
    expect(screen.getByLabelText(/loading bookings/i)).toBeInTheDocument();

    resolveFetch(
      new Response(JSON.stringify({ bookings: [] }), { status: 200 }),
    );
    await waitFor(() => {
      expect(
        screen.queryByLabelText(/loading bookings/i),
      ).not.toBeInTheDocument();
    });
  });

  it('15. shows empty state with link to events page', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ bookings: [] }), { status: 200 }),
    );

    renderMyBookings();

    await waitFor(() => {
      expect(screen.getByText(/you have no bookings yet/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('link', { name: /browse events/i }));
    expect(screen.getByText('Events Page')).toBeInTheDocument();
  });

  it('16. shows error state and retries on Retry click', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: 'INTERNAL_SERVER_ERROR', message: 'Database down' },
          }),
          { status: 500 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ bookings: [makeBooking()] }), {
          status: 200,
        }),
      );

    renderMyBookings();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Database down');
    });

    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText('Acoustic Night')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('1-5. renders all booking fields with IST dates, INR prices, Confirmed/Cancelled badges, cancelledAt, and Cancel only when canCancel is true', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          bookings: [
            makeBooking({
              id: 'b-confirmed-cancelable',
              canCancel: true,
              status: 'confirmed',
            }),
            makeBooking({
              id: 'b-confirmed-locked',
              canCancel: false,
              status: 'confirmed',
              event: {
                eventCode: 'PAST-02',
                name: 'Past Show',
                venue: 'Old Stage',
                category: 'theatre',
                dateTime: '2030-06-04T12:00:00.000Z',
              },
            }),
            makeBooking({
              id: 'b-cancelled',
              canCancel: false,
              status: 'cancelled',
              cancelledAt: '2030-06-03T12:30:00.000Z',
              event: {
                eventCode: 'CANC-03',
                name: 'Cancelled Gala',
                venue: 'City Hall',
                category: 'concert',
                dateTime: '2030-06-25T14:00:00.000Z',
              },
            }),
          ],
        }),
        { status: 200 },
      ),
    );

    renderMyBookings();

    await waitFor(() => {
      expect(screen.getByText('Acoustic Night')).toBeInTheDocument();
    });

    const firstCard = screen.getByText('Acoustic Night').closest('article')!;
    const secondCard = screen.getByText('Past Show').closest('article')!;
    const thirdCard = screen.getByText('Cancelled Gala').closest('article')!;

    expect(within(firstCard).getByText('CONC-101')).toBeInTheDocument();
    expect(within(firstCard).getByText('Grand Hall')).toBeInTheDocument();
    expect(within(firstCard).getByText('2')).toBeInTheDocument();
    expect(within(firstCard).getByText('₹499.50')).toBeInTheDocument();
    expect(within(firstCard).getByText('₹999.00')).toBeInTheDocument();
    expect(within(firstCard).getByText('Confirmed')).toBeInTheDocument();
    expect(within(firstCard).getAllByText(/IST$/).length).toBeGreaterThanOrEqual(2);
    expect(
      within(firstCard).getByRole('button', { name: /^cancel$/i }),
    ).toBeInTheDocument();

    expect(within(secondCard).getByText('Confirmed')).toBeInTheDocument();
    expect(
      within(secondCard).queryByRole('button', { name: /^cancel$/i }),
    ).not.toBeInTheDocument();

    expect(within(thirdCard).getByText('Cancelled')).toBeInTheDocument();
    expect(within(thirdCard).getByText(/cancelled at/i)).toBeInTheDocument();
    expect(
      within(thirdCard).queryByRole('button', { name: /^cancel$/i }),
    ).not.toBeInTheDocument();
  });

  it('6-7. opens shared Modal showing event name & ticket count, closes without API call, and returns focus to Cancel button', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ bookings: [makeBooking({ tickets: 3 })] }), {
        status: 200,
      }),
    );

    renderMyBookings();
    await waitFor(() => {
      expect(screen.getByText('Acoustic Night')).toBeInTheDocument();
    });

    const cancelBtn = screen.getByRole('button', { name: /^cancel$/i });
    await user.click(cancelBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText(/acoustic night/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/3 tickets/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /keep booking/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(cancelBtn);
  });

  it('8, 12, 13. disables buttons while pending, enforces synchronous double-submit lock, silently refreshes without skeleton, and moves focus to heading when Cancel button disappears', async () => {
    const user = userEvent.setup();
    let resolveCancel!: (value: Response) => void;
    let resolveRefresh!: (value: Response) => void;

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ bookings: [makeBooking()] }), {
          status: 200,
        }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveCancel = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRefresh = resolve;
          }),
      );

    renderMyBookings();
    await waitFor(() => {
      expect(screen.getByText('Acoustic Night')).toBeInTheDocument();
    });
    const card = screen.getByText('Acoustic Night').closest('article')!;

    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    const dialog = screen.getByRole('dialog');
    const confirmBtn = within(dialog).getByRole('button', {
      name: /confirm cancellation/i,
    });
    const keepBtn = within(dialog).getByRole('button', { name: /keep booking/i });
    const closeBtn = within(dialog).getByRole('button', { name: /close dialog/i });

    // Same-tick synchronous double submit inside one act() fires only one POST
    await act(async () => {
      fireEvent.click(confirmBtn);
      fireEvent.click(confirmBtn);
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/bookings/bkg-1/cancel');
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST');
    expect(confirmBtn).toBeDisabled();
    expect(keepBtn).toBeDisabled();
    expect(closeBtn).toBeDisabled();

    // Busy ignores Escape
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    resolveCancel(
      new Response(
        JSON.stringify({
          booking: {
            id: 'bkg-1',
            eventId: 'evt-1',
            tickets: 2,
            unitPrice: 499.5,
            totalPrice: 999,
            bookedAt: '2030-06-01T10:00:00.000Z',
            status: 'cancelled',
            cancelledAt: '2030-06-05T10:00:00.000Z',
          },
        }),
        { status: 200 },
      ),
    );

    // Dialog closes and silent refresh runs without unmounting cards or showing skeleton
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.queryByLabelText(/loading bookings/i)).not.toBeInTheDocument();
    expect(screen.getByText('Acoustic Night').closest('article')).toBe(card);

    resolveRefresh(
      new Response(
        JSON.stringify({
          bookings: [
            makeBooking({
              status: 'cancelled',
              canCancel: false,
              cancelledAt: '2030-06-05T10:00:00.000Z',
            }),
          ],
        }),
        { status: 200 },
      ),
    );

    await waitFor(() => {
      expect(within(card).getByText('Cancelled')).toBeInTheDocument();
    });
    expect(
      within(card).queryByRole('button', { name: /^cancel$/i }),
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: /my bookings/i }),
    );
  });

  it('9, 10, 11. shows BOOKING_ALREADY_CANCELLED, EVENT_STARTED, and other API errors inside dialog and refreshes list', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ bookings: [makeBooking()] }), {
          status: 200,
        }),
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
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ bookings: [makeBooking()] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'EVENT_STARTED',
              message: 'Cannot cancel a booking after the event has started',
            },
          }),
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ bookings: [makeBooking()] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'INTERNAL_SERVER_ERROR',
              message: 'Temporary server glitch',
            },
          }),
          { status: 500 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ bookings: [makeBooking()] }), {
          status: 200,
        }),
      );

    renderMyBookings();
    await waitFor(() => {
      expect(screen.getByText('Acoustic Night')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    const dialog = screen.getByRole('dialog');

    await user.click(
      within(dialog).getByRole('button', { name: /confirm cancellation/i }),
    );
    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'Booking is already cancelled',
      );
    });

    await user.click(
      within(dialog).getByRole('button', { name: /confirm cancellation/i }),
    );
    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'Cannot cancel a booking after the event has started',
      );
    });

    await user.click(
      within(dialog).getByRole('button', { name: /confirm cancellation/i }),
    );
    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'Temporary server glitch',
      );
    });

    expect(fetchMock).toHaveBeenCalledTimes(7);
  });
});
