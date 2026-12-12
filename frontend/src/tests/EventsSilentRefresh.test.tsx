import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../api/types';
import { EventsPage } from '../pages/EventsPage';

function makeEvent(seatsAvailable = 4): EventItem {
  return {
    id: 'evt-silent-1',
    eventCode: 'SIL-01',
    name: 'Silent Refresh Concert',
    venue: 'Echo Hall',
    category: 'concert',
    dateTime: '2030-06-20T19:00:00.000+05:30',
    ticketPrice: 500,
    seatsAvailable,
    createdAt: '2030-06-01T00:00:00.000Z',
    updatedAt: '2030-06-01T00:00:00.000Z',
  };
}

describe('E1.F5 — Silent post-booking refresh', () => {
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

  it('1-2. keeps event cards mounted without showing Loading events skeleton while post-booking refresh is pending', async () => {
    const user = userEvent.setup();
    let resolveRefresh!: (value: Response) => void;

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
              id: 'b-sil-1',
              eventId: 'evt-silent-1',
              tickets: 2,
              unitPrice: 500,
              totalPrice: 1000,
              bookedAt: '2030-06-01T10:00:00.000Z',
              status: 'confirmed',
            },
          }),
          { status: 201 },
        ),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRefresh = resolve;
          }),
      );

    render(<EventsPage />);

    await waitFor(() => {
      expect(screen.getByText('Silent Refresh Concert')).toBeInTheDocument();
    });
    const initialCard = screen
      .getByText('Silent Refresh Concert')
      .closest('article')!;

    await user.click(screen.getByRole('button', { name: /^book$/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /confirm booking/i }),
    );

    await waitFor(() => {
      expect(within(dialog).getByText(/booking confirmed/i)).toBeInTheDocument();
    });

    // While silent refresh is still pending, skeleton must NOT appear and original card DOM stays mounted.
    expect(screen.queryByLabelText(/loading events/i)).not.toBeInTheDocument();
    expect(
      screen
        .getByRole('heading', { name: 'Silent Refresh Concert' })
        .closest('article'),
    ).toBe(initialCard);

    resolveRefresh(
      new Response(JSON.stringify({ events: [makeEvent(3)] }), { status: 200 }),
    );

    await waitFor(() => {
      expect(screen.getByText('3 seats left')).toBeInTheDocument();
    });
  });

  it('6. restores focus to the event Book button when closing modal after a 409 and silent refresh if still available', async () => {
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
              code: 'INSUFFICIENT_SEATS',
              message: 'Only 2 seats remaining',
            },
          }),
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent(2)] }), {
          status: 200,
        }),
      );

    render(<EventsPage />);

    await waitFor(() => {
      expect(screen.getByText('5 seats left')).toBeInTheDocument();
    });

    const bookButton = screen.getByRole('button', { name: /^book$/i });
    await user.click(bookButton);

    const dialog = screen.getByRole('dialog');
    const qtyInput = within(dialog).getByLabelText(/tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '4');
    await user.click(
      within(dialog).getByRole('button', { name: /confirm booking/i }),
    );

    await waitFor(() => {
      expect(screen.getByText('2 seats left')).toBeInTheDocument();
    });

    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(bookButton);
  });

  it('3-5. shows Loading events skeleton on initial load and filter changes, and ignores stale silent refresh after newer filter request', async () => {
    const user = userEvent.setup();
    let resolveInitial!: (value: Response) => void;
    let resolveSilentRefresh!: (value: Response) => void;
    let resolveFilterSearch!: (value: Response) => void;

    fetchMock
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveInitial = resolve;
          }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            booking: {
              id: 'b-sil-race',
              eventId: 'evt-silent-1',
              tickets: 1,
              unitPrice: 500,
              totalPrice: 500,
              bookedAt: '2030-06-01T10:00:00.000Z',
              status: 'confirmed',
            },
          }),
          { status: 201 },
        ),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSilentRefresh = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFilterSearch = resolve;
          }),
      );

    render(<EventsPage />);
    expect(screen.getByLabelText(/loading events/i)).toBeInTheDocument();

    resolveInitial(
      new Response(JSON.stringify({ events: [makeEvent(5)] }), {
        status: 200,
      }),
    );

    await waitFor(() => {
      expect(screen.getByText('Silent Refresh Concert')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^book$/i }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /confirm booking/i,
      }),
    );

    await waitFor(() => {
      expect(
        within(screen.getByRole('dialog')).getByText(/booking confirmed/i),
      ).toBeInTheDocument();
    });
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /done/i }),
    );

    await user.type(screen.getByLabelText(/^name$/i), 'Filtered');
    await user.click(screen.getByRole('button', { name: /apply/i }));

    expect(screen.getByLabelText(/loading events/i)).toBeInTheDocument();

    resolveFilterSearch(
      new Response(
        JSON.stringify({
          events: [
            {
              ...makeEvent(9),
              id: 'evt-filtered',
              name: 'Filtered Winner',
            },
          ],
        }),
        { status: 200 },
      ),
    );

    await waitFor(() => {
      expect(screen.getByText('Filtered Winner')).toBeInTheDocument();
    });

    // Late silent refresh from earlier booking must be ignored.
    resolveSilentRefresh(
      new Response(JSON.stringify({ events: [makeEvent(4)] }), {
        status: 200,
      }),
    );

    await waitFor(() => {
      expect(
        screen.queryByText('Silent Refresh Concert'),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText('Filtered Winner')).toBeInTheDocument();
  });
});
