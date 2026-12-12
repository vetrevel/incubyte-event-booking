import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../api/types';
import { EventsPage } from '../pages/EventsPage';

function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  return {
    id: 'evt-book-1',
    eventCode: 'BOOK-101',
    name: 'Acoustic Evening',
    venue: 'Symphony Hall',
    category: 'concert',
    dateTime: '2030-06-15T18:00:00.000+05:30',
    ticketPrice: 499.5,
    seatsAvailable: 4,
    createdAt: '2030-06-01T00:00:00.000Z',
    updatedAt: '2030-06-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('E6 — Booking modal and actions', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-06-15T10:00:00.000+05:30'));
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('disables Book button when seatsAvailable is 0 or event has started', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          events: [
            makeEvent({ id: 'evt-open', name: 'Open Show', seatsAvailable: 3 }),
            makeEvent({ id: 'evt-sold', name: 'Sold Out Show', seatsAvailable: 0 }),
            makeEvent({
              id: 'evt-now',
              name: 'Starting Now Show',
              dateTime: '2030-06-15T10:00:00.000+05:30',
              seatsAvailable: 5,
            }),
            makeEvent({
              id: 'evt-past',
              name: 'Started Show',
              dateTime: '2030-06-15T09:59:59.000+05:30',
              seatsAvailable: 5,
            }),
          ],
        }),
        { status: 200 },
      ),
    );

    render(<EventsPage />);

    await waitFor(() => {
      expect(screen.getByText('Open Show')).toBeInTheDocument();
    });

    const openCard = screen.getByText('Open Show').closest('article')!;
    const soldCard = screen.getByText('Sold Out Show').closest('article')!;
    const nowCard = screen.getByText('Starting Now Show').closest('article')!;
    const pastCard = screen.getByText('Started Show').closest('article')!;

    expect(within(openCard).getByRole('button', { name: /^book$/i })).toBeEnabled();
    expect(within(soldCard).getByRole('button', { name: /^book$/i })).toBeDisabled();
    expect(within(nowCard).getByRole('button', { name: /^book$/i })).toBeDisabled();
    expect(within(pastCard).getByRole('button', { name: /^book$/i })).toBeDisabled();
  });

  it('opens an accessible dialog, moves focus inside, closes on Escape, and restores focus to trigger button', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ events: [makeEvent()] }), { status: 200 }),
    );

    render(<EventsPage />);

    await waitFor(() => {
      expect(screen.getByText('Acoustic Evening')).toBeInTheDocument();
    });

    const bookButton = screen.getByRole('button', { name: /^book$/i });
    await user.click(bookButton);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(document.activeElement).toBe(bookButton);
  });

  it('enforces quantity limits (1 to seatsAvailable) and updates live total price in INR', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ events: [makeEvent({ seatsAvailable: 4 })] }), {
        status: 200,
      }),
    );

    render(<EventsPage />);

    await waitFor(() => {
      expect(screen.getByText('Acoustic Evening')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^book$/i }));

    const dialog = screen.getByRole('dialog');
    const qtyInput = within(dialog).getByLabelText(/tickets/i);
    expect(qtyInput).toHaveAttribute('min', '1');
    expect(qtyInput).toHaveAttribute('max', '4');
    expect(qtyInput).toHaveValue(1);
    expect(within(dialog).getByText('₹499.50')).toBeInTheDocument();

    await user.clear(qtyInput);
    await user.type(qtyInput, '3');
    expect(within(dialog).getByText('₹1,498.50')).toBeInTheDocument();

    await user.clear(qtyInput);
    await user.type(qtyInput, '5');
    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));

    expect(
      within(dialog).getByText(/tickets must be between 1 and 4/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('prevents double submit, shows confirmation on 201, and refreshes events list', async () => {
    const user = userEvent.setup();
    let resolveBook!: (value: Response) => void;

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [makeEvent({ seatsAvailable: 4 })] }),
          { status: 200 },
        ),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveBook = resolve;
          }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [makeEvent({ seatsAvailable: 2 })] }),
          { status: 200 },
        ),
      );

    render(<EventsPage />);

    await waitFor(() => {
      expect(screen.getByText('4 seats left')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^book$/i }));
    const dialog = screen.getByRole('dialog');
    const qtyInput = within(dialog).getByLabelText(/tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '2');

    const confirmBtn = within(dialog).getByRole('button', {
      name: /confirm booking/i,
    });
    await user.click(confirmBtn);

    expect(confirmBtn).toBeDisabled();
    await user.click(confirmBtn);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/events/evt-book-1/book');
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST');
    expect(fetchMock.mock.calls[1][1]?.body).toBe(JSON.stringify({ tickets: 2 }));

    resolveBook(
      new Response(
        JSON.stringify({
          booking: {
            id: 'bkg-123',
            eventId: 'evt-book-1',
            tickets: 2,
            unitPrice: 499.5,
            totalPrice: 999,
            bookedAt: '2030-06-15T10:00:00.000+05:30',
            status: 'confirmed',
          },
        }),
        { status: 201 },
      ),
    );

    await waitFor(() => {
      expect(within(dialog).getByText(/booking confirmed/i)).toBeInTheDocument();
    });
    expect(within(dialog).getByText(/bkg-123/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('2 seats left')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('shows 409 server error (INSUFFICIENT_SEATS / EVENT_STARTED) inside modal and refreshes events', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [makeEvent({ seatsAvailable: 4 })] }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'INSUFFICIENT_SEATS',
              message: 'Insufficient seats available for this event',
            },
          }),
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [makeEvent({ seatsAvailable: 0 })] }),
          { status: 200 },
        ),
      );

    render(<EventsPage />);

    await waitFor(() => {
      expect(screen.getByText('4 seats left')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^book$/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /confirm booking/i }),
    );

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'Insufficient seats available for this event',
      );
    });

    await waitFor(() => {
      expect(screen.getByText('Sold out')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
