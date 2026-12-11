import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../api/types';
import { EventsPage } from '../pages/EventsPage';

function makeEvent(id: string, name: string): EventItem {
  return {
    id,
    eventCode: `CODE-${id}`,
    name,
    venue: 'Test Venue',
    category: 'concert',
    dateTime: '2030-07-10T18:00:00.000+05:30',
    ticketPrice: 500,
    seatsAvailable: 10,
    createdAt: '2030-06-01T00:00:00.000Z',
    updatedAt: '2030-06-01T00:00:00.000Z',
  };
}

describe('E5 — Event search and filters', () => {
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

  it('calls /api/events/search when filters are applied and /api/events when Reset or empty', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [makeEvent('1', 'Initial Event')] }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [makeEvent('2', 'Jazz Gala')] }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [makeEvent('1', 'Initial Event')] }),
          { status: 200 },
        ),
      );

    render(<EventsPage />);

    await waitFor(() => {
      expect(screen.getByText('Initial Event')).toBeInTheDocument();
    });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/events');

    await user.type(screen.getByLabelText(/^name$/i), 'Jazz');
    await user.type(screen.getByLabelText(/^venue$/i), 'Opera');
    await user.type(screen.getByLabelText(/^category$/i), 'concert');
    await user.type(screen.getByLabelText(/start date/i), '2030-07-01');
    await user.type(screen.getByLabelText(/end date/i), '2030-07-31');
    await user.type(screen.getByLabelText(/min price/i), '100');
    await user.type(screen.getByLabelText(/max price/i), '900');

    await user.click(screen.getByRole('button', { name: /apply/i }));

    await waitFor(() => {
      expect(screen.getByText('Jazz Gala')).toBeInTheDocument();
    });

    expect(fetchMock.mock.calls[1][0]).toBe(
      '/api/events/search?name=Jazz&venue=Opera&category=concert&startDate=2030-07-01&endDate=2030-07-31&minPrice=100&maxPrice=900',
    );

    await user.click(screen.getByRole('button', { name: /reset/i }));

    await waitFor(() => {
      expect(screen.getByText('Initial Event')).toBeInTheDocument();
    });
    expect(fetchMock.mock.calls[2][0]).toBe('/api/events');
  });

  it('validates minPrice <= maxPrice and startDate <= endDate inline without calling API', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ events: [] }), { status: 200 }),
    );

    render(<EventsPage />);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    await user.type(screen.getByLabelText(/start date/i), '2030-08-15');
    await user.type(screen.getByLabelText(/end date/i), '2030-08-01');
    await user.type(screen.getByLabelText(/min price/i), '1000');
    await user.type(screen.getByLabelText(/max price/i), '200');
    await user.click(screen.getByRole('button', { name: /apply/i }));

    expect(
      screen.getByText(/start date cannot be after end date/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/min price cannot exceed max price/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('ignores stale search responses when a newer request completes first', async () => {
    const user = userEvent.setup();

    let resolveFirstSearch!: (value: Response) => void;
    let resolveSecondSearch!: (value: Response) => void;

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [makeEvent('0', 'Default Event')] }),
          { status: 200 },
        ),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirstSearch = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecondSearch = resolve;
          }),
      );

    render(<EventsPage />);

    await waitFor(() => {
      expect(screen.getByText('Default Event')).toBeInTheDocument();
    });

    const nameInput = screen.getByLabelText(/^name$/i);
    await user.type(nameInput, 'First');
    await user.click(screen.getByRole('button', { name: /apply/i }));

    await user.clear(nameInput);
    await user.type(nameInput, 'Second');
    await user.click(screen.getByRole('button', { name: /apply/i }));

    expect(fetchMock).toHaveBeenCalledTimes(3);

    resolveSecondSearch(
      new Response(
        JSON.stringify({ events: [makeEvent('2', 'Newer Result')] }),
        { status: 200 },
      ),
    );

    await waitFor(() => {
      expect(screen.getByText('Newer Result')).toBeInTheDocument();
    });

    resolveFirstSearch(
      new Response(
        JSON.stringify({ events: [makeEvent('1', 'Stale Result')] }),
        { status: 200 },
      ),
    );

    await waitFor(() => {
      expect(screen.queryByText('Stale Result')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Newer Result')).toBeInTheDocument();
  });
});
