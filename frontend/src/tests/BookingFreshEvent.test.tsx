import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../api/types';
import { EventsPage } from '../pages/EventsPage';

function makeEvent(seatsAvailable: number): EventItem {
  return {
    id: 'evt-fresh-1',
    eventCode: 'FRSH-01',
    name: 'Fresh State Concert',
    venue: 'Live Arena',
    category: 'concert',
    dateTime: '2030-06-25T19:00:00.000+05:30',
    ticketPrice: 500,
    seatsAvailable,
    createdAt: '2030-06-01T00:00:00.000Z',
    updatedAt: '2030-06-01T00:00:00.000Z',
  };
}

describe('E1.F6 — Fresh event data in BookingModal', () => {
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

  it('updates open modal seat count and max attribute after 409 refresh returns fewer seats', async () => {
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

    await user.click(screen.getByRole('button', { name: /^book$/i }));
    const dialog = screen.getByRole('dialog');
    const qtyInput = within(dialog).getByLabelText(/tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '4');
    await user.click(
      within(dialog).getByRole('button', { name: /confirm booking/i }),
    );

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'Only 2 seats remaining',
      );
    });

    await waitFor(() => {
      expect(
        within(dialog).getByLabelText(/tickets \(available: 2\)/i),
      ).toHaveAttribute('max', '2');
    });
    expect(screen.getByText('2 seats left')).toBeInTheDocument();
  });

  it('shows Sold out and disables Confirm inside modal when 409 refresh returns 0 seats', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent(4)] }), {
          status: 200,
        }),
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
        new Response(JSON.stringify({ events: [makeEvent(0)] }), {
          status: 200,
        }),
      );

    render(<EventsPage />);

    await waitFor(() => {
      expect(screen.getByText('4 seats left')).toBeInTheDocument();
    });

    const bookButton = screen.getByRole('button', { name: /^book$/i });
    await user.click(bookButton);

    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /confirm booking/i }),
    );

    await waitFor(() => {
      expect(within(dialog).getByText(/sold out/i)).toBeInTheDocument();
    });

    expect(
      within(dialog).getByRole('button', { name: /confirm booking/i }),
    ).toBeDisabled();
    expect(bookButton).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).not.toBe(bookButton);
  });

  it('closes the open modal when refreshed event list no longer contains the selected event', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [makeEvent(4)] }), {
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
        new Response(JSON.stringify({ events: [] }), { status: 200 }),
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
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText(/no upcoming events found/i)).toBeInTheDocument();
  });
});
