import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../api/types';
import { AppRoutes } from '../App';
import { AUTH_STORAGE_KEY, AuthProvider } from '../context/AuthContext';
import { AdminEventsPage } from '../pages/AdminEventsPage';

function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  return {
    id: 'evt-adm-1',
    eventCode: 'ADM-101',
    name: 'Tech Summit',
    venue: 'Convention Center',
    category: 'conference',
    dateTime: '2030-07-15T13:30:00.000Z',
    ticketPrice: 1250.5,
    seatsAvailable: 45,
    createdAt: '2030-06-01T00:00:00.000Z',
    updatedAt: '2030-06-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('F3 — AdminEventsPage list and states', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('shows loading skeleton while fetching GET /api/events', async () => {
    let resolveFetch!: (value: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    render(<AdminEventsPage />);
    expect(screen.getByLabelText(/loading admin events/i)).toBeInTheDocument();

    resolveFetch(
      new Response(JSON.stringify({ events: [] }), { status: 200 }),
    );
    await waitFor(() => {
      expect(
        screen.queryByLabelText(/loading admin events/i),
      ).not.toBeInTheDocument();
    });
  });

  it('renders upcoming events, past-events note, New event button, and Edit/Delete/Add Seats per event', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          events: [
            makeEvent({ id: 'evt-1', eventCode: 'EVT-1', name: 'First Show' }),
            makeEvent({
              id: 'evt-2',
              eventCode: 'EVT-2',
              name: 'Second Show',
              venue: 'Open Air',
              category: 'concert',
              ticketPrice: 0,
              seatsAvailable: 12,
            }),
          ],
        }),
        { status: 200 },
      ),
    );

    render(<AdminEventsPage />);

    await waitFor(() => {
      expect(screen.getByText('First Show')).toBeInTheDocument();
    });

    expect(
      screen.getByText(
        'Past events are not listed here. This page shows upcoming events only.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /new event/i }),
    ).toBeInTheDocument();

    const card1 = screen.getByText('First Show').closest('article')!;
    expect(within(card1).getByText('EVT-1')).toBeInTheDocument();
    expect(within(card1).getByText('conference')).toBeInTheDocument();
    expect(within(card1).getByText('Convention Center')).toBeInTheDocument();
    expect(within(card1).getByText('₹1,250.50')).toBeInTheDocument();
    expect(within(card1).getByText(/45\s*seats/i)).toBeInTheDocument();
    expect(within(card1).getByText(/IST$/)).toBeInTheDocument();
    expect(
      within(card1).getByRole('button', { name: /^edit$/i }),
    ).toBeInTheDocument();
    expect(
      within(card1).getByRole('button', { name: /^delete$/i }),
    ).toBeInTheDocument();
    expect(
      within(card1).getByRole('button', { name: /add seats/i }),
    ).toBeInTheDocument();

    const card2 = screen.getByText('Second Show').closest('article')!;
    expect(within(card2).getByText('EVT-2')).toBeInTheDocument();
    expect(within(card2).getByText('₹0.00')).toBeInTheDocument();
    expect(
      within(card2).getByRole('button', { name: /^edit$/i }),
    ).toBeInTheDocument();
  });

  it('shows empty state when no upcoming events exist', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ events: [] }), { status: 200 }),
    );

    render(<AdminEventsPage />);

    await waitFor(() => {
      expect(screen.getByText(/no upcoming events/i)).toBeInTheDocument();
    });
    expect(
      screen.getByRole('button', { name: /new event/i }),
    ).toBeInTheDocument();
  });

  it('shows error state with Retry and displays 403 without logging out admin', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        token: 'admin-jwt',
        user: {
          id: 'u-adm',
          name: 'Admin User',
          email: 'admin@example.com',
          role: 'ADMIN',
          createdAt: '2030-01-01T00:00:00.000Z',
        },
      }),
    );

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'FORBIDDEN',
              message: 'Admin privileges required for this action',
            },
          }),
          { status: 403 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent()] }), {
          status: 200,
        }),
      );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Admin privileges required for this action',
      );
    });

    // Must NOT log out admin on 403
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toContain('admin-jwt');

    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
