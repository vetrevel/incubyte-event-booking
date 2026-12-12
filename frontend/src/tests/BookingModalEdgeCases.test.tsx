import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../api/types';
import { AUTH_STORAGE_KEY, AuthProvider } from '../context/AuthContext';
import { EventsPage } from '../pages/EventsPage';

function makeEvent(seatsAvailable = 5): EventItem {
  return {
    id: 'evt-edge-1',
    eventCode: 'EDGE-01',
    name: 'Edge Case Festival',
    venue: 'Central Stage',
    category: 'concert',
    dateTime: '2030-07-01T19:00:00.000+05:30',
    ticketPrice: 250,
    seatsAvailable,
    createdAt: '2030-06-01T00:00:00.000Z',
    updatedAt: '2030-06-01T00:00:00.000Z',
  };
}

describe('E1.F7 — BookingModal edge cases (characterization, already passing)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-06-01T10:00:00.000Z'));
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('1, 11. displays 409 EVENT_STARTED inline and keeps submission usable after an error', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent(5)] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'EVENT_STARTED',
              message: 'Cannot book tickets for an event that has already started',
            },
          }),
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent(5)] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            booking: {
              id: 'b-recovered',
              eventId: 'evt-edge-1',
              tickets: 1,
              unitPrice: 250,
              totalPrice: 250,
              bookedAt: '2030-06-01T10:00:00.000Z',
              status: 'confirmed',
            },
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent(4)] }), {
          status: 200,
        }),
      );

    render(<EventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Edge Case Festival')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^book$/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /confirm booking/i }),
    );

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'Cannot book tickets for an event that has already started',
      );
    });

    const confirmBtn = within(dialog).getByRole('button', {
      name: /confirm booking/i,
    });
    expect(confirmBtn).toBeEnabled();
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(within(dialog).getByText(/booking confirmed/i)).toBeInTheDocument();
    });
  });

  it('2, 3, 4. shows network error fallback on fetch reject, and closing+reopening resets quantity and clears old errors', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent(5)] }), {
          status: 200,
        }),
      )
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent(5)] }), {
          status: 200,
        }),
      );

    render(<EventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Edge Case Festival')).toBeInTheDocument();
    });

    const bookBtn = screen.getByRole('button', { name: /^book$/i });
    await user.click(bookBtn);

    let dialog = screen.getByRole('dialog');
    const qtyInput = within(dialog).getByLabelText(/tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '3');

    await user.click(
      within(dialog).getByRole('button', { name: /confirm booking/i }),
    );

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        /unable to reach the server/i,
      );
    });

    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Reopen: quantity must be back to 1 and previous error must be cleared.
    await user.click(bookBtn);
    dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText(/tickets/i)).toHaveValue(1);
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('5, 6, 7. ignores Escape, Cancel, and Close while submitting is in flight', async () => {
    const user = userEvent.setup();
    let resolveBook!: (value: Response) => void;

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent(5)] }), {
          status: 200,
        }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveBook = resolve;
          }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent(4)] }), {
          status: 200,
        }),
      );

    render(<EventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Edge Case Festival')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^book$/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /confirm booking/i }),
    );

    const cancelBtn = within(dialog).getByRole('button', { name: /cancel/i });
    const closeBtn = within(dialog).getByRole('button', {
      name: /close dialog/i,
    });
    expect(cancelBtn).toBeDisabled();
    expect(closeBtn).toBeDisabled();

    await user.keyboard('{Escape}');
    await user.click(cancelBtn);
    await user.click(closeBtn);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    resolveBook(
      new Response(
        JSON.stringify({
          booking: {
            id: 'b-done',
            eventId: 'evt-edge-1',
            tickets: 1,
            unitPrice: 250,
            totalPrice: 250,
            bookedAt: '2030-06-01T10:00:00.000Z',
            status: 'confirmed',
          },
        }),
        { status: 201 },
      ),
    );

    await waitFor(() => {
      expect(within(dialog).getByText(/booking confirmed/i)).toBeInTheDocument();
    });
  });

  it('8, 9, 10, 12. returns focus after Cancel and Done, sends Bearer token with AuthProvider, and traps Tab inside Modal', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        token: 'user-secret-jwt',
        user: {
          id: 'u-1',
          name: 'Test Buyer',
          email: 'buyer@example.com',
          role: 'USER',
          createdAt: '2030-01-01T00:00:00.000Z',
        },
      }),
    );

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent(5)] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            booking: {
              id: 'b-auth-1',
              eventId: 'evt-edge-1',
              tickets: 1,
              unitPrice: 250,
              totalPrice: 250,
              bookedAt: '2030-06-01T10:00:00.000Z',
              status: 'confirmed',
            },
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent(4)] }), {
          status: 200,
        }),
      );

    render(
      <AuthProvider>
        <EventsPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Edge Case Festival')).toBeInTheDocument();
    });

    const bookBtn = screen.getByRole('button', { name: /^book$/i });
    await user.click(bookBtn);

    let dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Tab wraps around inside BookingModal (Close -> qty -> Cancel -> Confirm -> Close)
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);

    // 8. Cancel restores focus
    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));
    expect(document.activeElement).toBe(bookBtn);

    // Reopen, confirm booking, verify Bearer header, confirmation, and Done focus return
    await user.click(bookBtn);
    dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /confirm booking/i }),
    );

    await waitFor(() => {
      expect(within(dialog).getByText(/booking confirmed/i)).toBeInTheDocument();
    });
    expect(within(dialog).getByText(/b-auth-1/i)).toBeInTheDocument();

    const postHeaders = new Headers(fetchMock.mock.calls[1][1]?.headers);
    expect(postHeaders.get('Authorization')).toBe('Bearer user-secret-jwt');

    await user.click(within(dialog).getByRole('button', { name: /done/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(bookBtn);
  });
});
