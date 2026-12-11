import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../api/types';
import { EventsPage } from '../pages/EventsPage';

function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  return {
    id: 'evt-1',
    eventCode: 'EVT-001',
    name: 'Rock Night',
    venue: 'Main Arena',
    category: 'concert',
    dateTime: '2030-06-15T13:30:00.000Z',
    ticketPrice: 499.5,
    seatsAvailable: 20,
    createdAt: '2030-06-01T00:00:00.000Z',
    updatedAt: '2030-06-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('E4 — Events dashboard', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-06-01T10:00:00.000Z'));
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows a loading skeleton while fetching and then renders event cards with IST dates, INR prices, and seat badges', async () => {
    let resolveFetch!: (value: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    render(<EventsPage />);

    expect(screen.getByLabelText(/loading events/i)).toBeInTheDocument();

    resolveFetch(
      new Response(
        JSON.stringify({
          events: [
            makeEvent({
              id: 'evt-avail',
              name: 'Symphony Live',
              venue: 'Grand Hall',
              category: 'music',
              dateTime: '2030-06-15T13:30:00.000Z',
              ticketPrice: 1500,
              seatsAvailable: 12,
            }),
            makeEvent({
              id: 'evt-few',
              name: 'Indie Showcase',
              venue: 'Club Stage',
              category: 'concert',
              dateTime: '2030-06-16T14:00:00.000Z',
              ticketPrice: 499.5,
              seatsAvailable: 5,
            }),
            makeEvent({
              id: 'evt-sold',
              name: 'Comedy Special',
              venue: 'Laugh Loft',
              category: 'comedy',
              dateTime: '2030-06-17T15:00:00.000Z',
              ticketPrice: 0,
              seatsAvailable: 0,
            }),
          ],
        }),
        { status: 200 },
      ),
    );

    await waitFor(() => {
      expect(screen.getByText('Symphony Live')).toBeInTheDocument();
    });

    expect(screen.queryByLabelText(/loading events/i)).not.toBeInTheDocument();
    expect(screen.getByText('Grand Hall')).toBeInTheDocument();
    expect(screen.getByText('music')).toBeInTheDocument();
    expect(screen.getByText('₹1,500.00')).toBeInTheDocument();
    expect(screen.getByText('₹499.50')).toBeInTheDocument();
    expect(screen.getByText('₹0.00')).toBeInTheDocument();
    expect(screen.getAllByText(/IST$/).length).toBeGreaterThanOrEqual(3);

    expect(screen.getByText('Available')).toBeInTheDocument();
    expect(screen.getByText('Few left')).toBeInTheDocument();
    expect(screen.getByText('Sold out')).toBeInTheDocument();
  });

  it('shows an empty state when no events are returned', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ events: [] }), { status: 200 }),
    );

    render(<EventsPage />);

    await waitFor(() => {
      expect(screen.getByText(/no upcoming events found/i)).toBeInTheDocument();
    });
  });

  it('shows an error state and retries when clicking Retry', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'INTERNAL_SERVER_ERROR',
              message: 'Failed to load events',
            },
          }),
          { status: 500 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            events: [makeEvent({ id: 'evt-retry', name: 'Recovered Event' })],
          }),
          { status: 200 },
        ),
      );

    render(<EventsPage />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Failed to load events',
      );
    });

    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText('Recovered Event')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
