import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../api/types';
import { AdminEventsPage } from '../pages/AdminEventsPage';

function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  return {
    id: 'evt-1',
    eventCode: 'EVT-101',
    name: 'Tech Summit',
    venue: 'Convention Center',
    category: 'conference',
    dateTime: '2030-07-15T13:30:00.000Z',
    ticketPrice: 500,
    seatsAvailable: 40,
    createdAt: '2030-06-01T00:00:00.000Z',
    updatedAt: '2030-06-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('F5 — Admin DeleteEventModal and AddSeatsModal', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('Delete modal dismisses without request and restores focus to Delete button', async () => {
    const user = userEvent.setup();
    const event = makeEvent();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ events: [event] }), { status: 200 }),
    );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    const deleteButton = screen.getByRole('button', { name: /^delete$/i });
    await user.click(deleteButton);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText(/Tech Summit/)).toBeInTheDocument();
    expect(within(dialog).getByText(/EVT-101/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /keep event/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(deleteButton).toHaveFocus();
  });

  it('Delete modal prevents same-tick double submit, blocks Escape while busy, refreshes silently, removes card, and focuses heading', async () => {
    const user = userEvent.setup();
    let resolveDelete!: (value: Response) => void;
    const targetEvent = makeEvent({
      id: 'evt-1',
      eventCode: 'EVT-DEL',
      name: 'Event To Delete',
    });
    const remainingEvent = makeEvent({
      id: 'evt-2',
      eventCode: 'EVT-KEEP',
      name: 'Remaining Event',
    });

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [targetEvent, remainingEvent] }),
          { status: 200 },
        ),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveDelete = resolve;
          }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [remainingEvent] }), {
          status: 200,
        }),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Event To Delete')).toBeInTheDocument();
    });

    const remainingCardBefore = screen
      .getByText('Remaining Event')
      .closest('article');
    const targetCard = screen.getByText('Event To Delete').closest('article')!;
    await user.click(within(targetCard).getByRole('button', { name: /^delete$/i }));

    const dialog = screen.getByRole('dialog');
    const confirmDelete = within(dialog).getByRole('button', {
      name: /confirm delete/i,
    });

    await act(async () => {
      fireEvent.click(confirmDelete);
      fireEvent.click(confirmDelete);
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      within(dialog).getByRole('button', { name: /deleting/i }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole('button', { name: /keep event/i }),
    ).toBeDisabled();

    // Escape does nothing while busy
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    resolveDelete(new Response(null, { status: 204 }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Silent refresh without loading skeleton and without unmounting remaining card
    expect(
      screen.queryByLabelText(/loading admin events/i),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('Event To Delete')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Remaining Event').closest('article')).toBe(
      remainingCardBefore,
    );

    const heading = screen.getByRole('heading', {
      level: 1,
      name: /admin event management/i,
    });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });

    const deleteCall = fetchMock.mock.calls[1]!;
    expect(deleteCall[0]).toBe('/api/events/evt-1');
    expect(deleteCall[1]?.method).toBe('DELETE');
  });

  it('Delete modal displays clear 409 EVENT_HAS_BOOKINGS message, keeps event visible, and avoids locking after failure', async () => {
    const user = userEvent.setup();
    const event = makeEvent();

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [event] }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'EVENT_HAS_BOOKINGS',
              message: 'Cannot delete an event with existing bookings',
            },
          }),
          { status: 409 },
        ),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    const deleteButton = screen.getByRole('button', { name: /^delete$/i });
    await user.click(deleteButton);

    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /confirm delete/i }),
    );

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        "Events with bookings can't be deleted.",
      );
    });

    // Not permanently locked — user can close cleanly
    expect(
      within(dialog).getByRole('button', { name: /confirm delete/i }),
    ).not.toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: /keep event/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    expect(deleteButton).toHaveFocus();
  });

  it('Add Seats modal validates 1..1,000,000 integers, submits once on same tick, refreshes seat count silently, and returns focus', async () => {
    const user = userEvent.setup();
    let resolveAdd!: (value: Response) => void;
    const initialEvent = makeEvent({ seatsAvailable: 40 });
    const updatedEvent = makeEvent({ seatsAvailable: 50 });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [initialEvent] }), {
          status: 200,
        }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveAdd = resolve;
          }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [updatedEvent] }), {
          status: 200,
        }),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('40 seats')).toBeInTheDocument();
    });

    const addSeatsButton = screen.getByRole('button', { name: /add seats/i });
    await user.click(addSeatsButton);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const seatsInput = within(dialog).getByLabelText(/seats to add/i);

    for (const invalidValue of ['0', '1.5', '-3', '1000001']) {
      await user.clear(seatsInput);
      await user.type(seatsInput, invalidValue);
      await user.click(
        within(dialog).getByRole('button', { name: /^add seats$/i }),
      );
      expect(
        within(dialog).getByText(/whole number between 1 and 1,000,000/i),
      ).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }

    await user.clear(seatsInput);
    await user.type(seatsInput, '10');
    const form = dialog.querySelector('form')!;

    await act(async () => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      within(dialog).getByRole('button', { name: /adding seats/i }),
    ).toBeDisabled();

    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    resolveAdd(
      new Response(JSON.stringify({ event: updatedEvent }), { status: 200 }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(
      screen.queryByLabelText(/loading admin events/i),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('50 seats')).toBeInTheDocument();
    });
    expect(addSeatsButton).toHaveFocus();

    const addCall = fetchMock.mock.calls[1]!;
    expect(addCall[0]).toBe('/api/events/evt-1/add-seats');
    expect(addCall[1]?.method).toBe('POST');
    expect(JSON.parse(String(addCall[1]?.body))).toEqual({ seats: 10 });
  });

  it('Add Seats modal shows 409 SEATS_LIMIT_EXCEEDED error inline and remains retryable', async () => {
    const user = userEvent.setup();
    const event = makeEvent({ seatsAvailable: 2147483000 });
    const updatedEvent = makeEvent({ seatsAvailable: 2147483500 });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [event] }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'SEATS_LIMIT_EXCEEDED',
              message: 'Seat capacity would exceed maximum integer limit',
            },
          }),
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event: updatedEvent }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [updatedEvent] }), {
          status: 200,
        }),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /add seats/i }));
    const dialog = screen.getByRole('dialog');
    const seatsInput = within(dialog).getByLabelText(/seats to add/i);

    await user.type(seatsInput, '1000');
    await user.click(
      within(dialog).getByRole('button', { name: /^add seats$/i }),
    );

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'Seat capacity would exceed maximum integer limit',
      );
    });

    await user.clear(seatsInput);
    await user.type(seatsInput, '500');
    await user.click(
      within(dialog).getByRole('button', { name: /^add seats$/i }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('2147483500 seats')).toBeInTheDocument();
  });
});
