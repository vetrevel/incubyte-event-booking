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
    dateTime: '2030-07-15T13:30:00.000Z', // 19:00 IST
    ticketPrice: 499.5,
    seatsAvailable: 40,
    createdAt: '2030-06-01T00:00:00.000Z',
    updatedAt: '2030-06-01T00:00:00.000Z',
    ...overrides,
  };
}

async function fillValidCreateForm(
  user: ReturnType<typeof userEvent.setup>,
  overrides?: Partial<{
    eventCode: string;
    name: string;
    venue: string;
    category: string;
    dateTime: string;
    ticketPrice: string;
    seatsAvailable: string;
  }>,
) {
  await user.type(
    screen.getByLabelText(/event code/i),
    overrides?.eventCode ?? 'NEW-202',
  );
  await user.type(
    screen.getByLabelText(/event name/i),
    overrides?.name ?? 'Indie Night',
  );
  await user.type(
    screen.getByLabelText(/venue/i),
    overrides?.venue ?? 'Blue Note Club',
  );
  await user.type(
    screen.getByLabelText(/category/i),
    overrides?.category ?? 'music',
  );
  fireEvent.change(screen.getByLabelText(/date and time \(ist\)/i), {
    target: { value: overrides?.dateTime ?? '2030-08-20T18:30' },
  });
  await user.type(
    screen.getByLabelText(/ticket price/i),
    overrides?.ticketPrice ?? '299.50',
  );
  await user.type(
    screen.getByLabelText(/seats available/i),
    overrides?.seatsAvailable ?? '120',
  );
}

describe('F4 — Admin Create and Edit EventFormModal', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-06-10T06:00:00.000Z'));
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('validates required, past date, negative/3-decimal price, and invalid seats without calling API', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ events: [makeEvent()] }), { status: 200 }),
    );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /new event/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    // Submit empty
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );
    expect(
      within(dialog).getByText(/event code is required/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Fill past date, >2 decimals price, invalid seats
    await fillValidCreateForm(user, {
      dateTime: '2030-06-09T10:00',
      ticketPrice: '12.345',
      seatsAvailable: '1.5',
    });
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );
    expect(
      within(dialog).getByText(/must be in the future/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/at most 2 decimal places/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/whole number of 0 or more/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Negative price rejected
    await user.clear(within(dialog).getByLabelText(/ticket price/i));
    await user.type(within(dialog).getByLabelText(/ticket price/i), '-5');
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );
    expect(
      within(dialog).getByText(/0 or more with at most 2 decimal places/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('creates an event with IST +05:30 dateTime, supports 0 price, silently refreshes, and returns focus to New event button', async () => {
    const user = userEvent.setup();
    const initialEvent = makeEvent();
    const createdEvent = makeEvent({
      id: 'evt-2',
      eventCode: 'FREE-01',
      name: 'Community Meetup',
      venue: 'Auditorium',
      category: 'meetup',
      dateTime: '2030-08-20T13:00:00.000Z', // 18:30 IST
      ticketPrice: 0,
      seatsAvailable: 80,
    });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [initialEvent] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event: createdEvent }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [initialEvent, createdEvent] }),
          { status: 200 },
        ),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    const newEventButton = screen.getByRole('button', { name: /new event/i });
    await user.click(newEventButton);

    await fillValidCreateForm(user, {
      eventCode: 'FREE-01',
      name: 'Community Meetup',
      venue: 'Auditorium',
      category: 'meetup',
      dateTime: '2030-08-20T18:30',
      ticketPrice: '0',
      seatsAvailable: '80',
    });

    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Silent refresh: skeleton never flashed and new event appears
    expect(
      screen.queryByLabelText(/loading admin events/i),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Community Meetup')).toBeInTheDocument();
    });
    expect(newEventButton).toHaveFocus();

    const postCall = fetchMock.mock.calls[1]!;
    expect(postCall[0]).toBe('/api/events');
    expect(postCall[1]?.method).toBe('POST');
    expect(JSON.parse(String(postCall[1]?.body))).toEqual({
      eventCode: 'FREE-01',
      name: 'Community Meetup',
      venue: 'Auditorium',
      category: 'meetup',
      dateTime: '2030-08-20T18:30:00.000+05:30',
      ticketPrice: 0,
      seatsAvailable: 80,
    });
  });

  it('shows inline 409 conflict error on eventCode field while keeping form retryable', async () => {
    const user = userEvent.setup();
    const initialEvent = makeEvent();
    const createdEvent = makeEvent({
      id: 'evt-2',
      eventCode: 'UNIQ-02',
      name: 'Indie Night',
    });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [initialEvent] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'CONFLICT',
              message: 'Event code already exists',
            },
          }),
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event: createdEvent }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [initialEvent, createdEvent] }),
          { status: 200 },
        ),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /new event/i }));
    await fillValidCreateForm(user, { eventCode: 'EVT-101' });

    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );

    await waitFor(() => {
      expect(
        within(dialog).getByText('Event code already exists'),
      ).toBeInTheDocument();
    });
    expect(within(dialog).getByLabelText(/event code/i)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    // Preserved values allow immediate retry
    expect(within(dialog).getByLabelText(/event name/i)).toHaveValue(
      'Indie Night',
    );

    await user.clear(within(dialog).getByLabelText(/event code/i));
    await user.type(within(dialog).getByLabelText(/event code/i), 'UNIQ-02');
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('edits an event without seatsAvailable, sends only changed fields, silently refreshes, and returns focus to Edit button', async () => {
    const user = userEvent.setup();
    const initialEvent = makeEvent();
    const updatedEvent = makeEvent({
      name: 'Tech Summit Deluxe',
      ticketPrice: 549.75,
    });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [initialEvent] }), {
          status: 200,
        }),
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

    const card = screen.getByText('Tech Summit').closest('article')!;
    const editButton = within(card).getByRole('button', { name: /^edit$/i });
    await user.click(editButton);

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).queryByLabelText(/seats available/i),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'To change available seats, use the Add Seats action.',
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByLabelText(/date and time \(ist\)/i),
    ).toHaveValue('2030-07-15T19:00');
    expect(within(dialog).getByLabelText(/ticket price/i)).toHaveValue('499.5');

    // No changes yet -> blocks submit with message
    await user.click(
      within(dialog).getByRole('button', { name: /save changes/i }),
    );
    expect(
      within(dialog).getByText(/make at least one change/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.clear(within(dialog).getByLabelText(/event name/i));
    await user.type(
      within(dialog).getByLabelText(/event name/i),
      'Tech Summit Deluxe',
    );
    await user.clear(within(dialog).getByLabelText(/ticket price/i));
    await user.type(within(dialog).getByLabelText(/ticket price/i), '549.75');

    await user.click(
      within(dialog).getByRole('button', { name: /save changes/i }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const putCall = fetchMock.mock.calls[1]!;
    expect(putCall[0]).toBe('/api/events/evt-1');
    expect(putCall[1]?.method).toBe('PUT');
    expect(JSON.parse(String(putCall[1]?.body))).toEqual({
      name: 'Tech Summit Deluxe',
      ticketPrice: 549.75,
    });

    await waitFor(() => {
      expect(screen.getByText('Tech Summit Deluxe')).toBeInTheDocument();
    });
    expect(
      screen.getByText('Tech Summit Deluxe')
        .closest('article')!
        .querySelector('button'),
    ).toBeTruthy();
    expect(editButton).toHaveFocus();
  });

  it('prevents same-tick double submit with synchronous ref lock and blocks Escape while busy', async () => {
    const user = userEvent.setup();
    let resolvePost!: (value: Response) => void;
    const initialEvent = makeEvent();
    const createdEvent = makeEvent({ id: 'evt-2', eventCode: 'LOCK-1' });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [initialEvent] }), {
          status: 200,
        }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePost = resolve;
          }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [initialEvent, createdEvent] }),
          { status: 200 },
        ),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /new event/i }));
    await fillValidCreateForm(user, { eventCode: 'LOCK-1' });

    const dialog = screen.getByRole('dialog');
    const form = dialog.querySelector('form')!;

    await act(async () => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      within(dialog).getByRole('button', { name: /saving/i }),
    ).toBeDisabled();

    // Escape does nothing while busy
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    resolvePost(
      new Response(JSON.stringify({ event: createdEvent }), { status: 201 }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('normalizes eventCode (trim+uppercase) and category (trim+lowercase) on create and edit diffing', async () => {
    const user = userEvent.setup();
    const initialEvent = makeEvent(); // EVT-101, conference
    const createdEvent = makeEvent({
      id: 'evt-2',
      eventCode: 'FR-01',
      name: 'Music Fest',
      category: 'music',
    });
    const updatedEvent = makeEvent({
      id: 'evt-1',
      eventCode: 'EVT-999',
    });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [initialEvent] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event: createdEvent }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [initialEvent, createdEvent] }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event: updatedEvent }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [updatedEvent, createdEvent] }),
          { status: 200 },
        ),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    // Create with surrounding whitespace and mixed case
    await user.click(screen.getByRole('button', { name: /new event/i }));
    await fillValidCreateForm(user, {
      eventCode: ' fr-01 ',
      category: ' Music ',
    });
    const createDialog = screen.getByRole('dialog');
    await user.click(
      within(createDialog).getByRole('button', { name: /create event/i }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const postBody = JSON.parse(String(fetchMock.mock.calls[1]![1]?.body));
    expect(postBody.eventCode).toBe('FR-01');
    expect(postBody.category).toBe('music');

    // Edit with case-only change -> treated as unchanged
    const card = screen.getByText('Tech Summit').closest('article')!;
    await user.click(within(card).getByRole('button', { name: /^edit$/i }));
    const editDialog = screen.getByRole('dialog');

    await user.clear(within(editDialog).getByLabelText(/event code/i));
    await user.type(within(editDialog).getByLabelText(/event code/i), 'evt-101');
    await user.clear(within(editDialog).getByLabelText(/category/i));
    await user.type(within(editDialog).getByLabelText(/category/i), 'Conference');
    await user.click(
      within(editDialog).getByRole('button', { name: /save changes/i }),
    );

    expect(
      within(editDialog).getByText(/make at least one change/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // Real code change -> sends uppercase value
    await user.clear(within(editDialog).getByLabelText(/event code/i));
    await user.type(
      within(editDialog).getByLabelText(/event code/i),
      ' evt-999 ',
    );
    await user.click(
      within(editDialog).getByRole('button', { name: /save changes/i }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const putBody = JSON.parse(String(fetchMock.mock.calls[3]![1]?.body));
    expect(putBody).toEqual({ eventCode: 'EVT-999' });
  });

  it('rejects ticketPrice 21474836.48 with clear message and accepts 21474836.47', async () => {
    const user = userEvent.setup();
    const initialEvent = makeEvent();
    const maxPriceEvent = makeEvent({
      id: 'evt-max',
      eventCode: 'MAX-P',
      ticketPrice: 21474836.47,
    });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [initialEvent] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event: maxPriceEvent }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [initialEvent, maxPriceEvent] }),
          { status: 200 },
        ),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /new event/i }));
    await fillValidCreateForm(user, {
      eventCode: 'MAX-P',
      ticketPrice: '21474836.48',
    });

    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );

    expect(
      within(dialog).getByText(/must not exceed 21,474,836\.47|must not exceed 21474836\.47/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.clear(within(dialog).getByLabelText(/ticket price/i));
    await user.type(
      within(dialog).getByLabelText(/ticket price/i),
      '21474836.47',
    );
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const postBody = JSON.parse(String(fetchMock.mock.calls[1]![1]?.body));
    expect(postBody.ticketPrice).toBe(21474836.47);
  });

  it('rejects abc, 1e2, .5, 5. and accepts 19.99 and 0 per price regex', async () => {
    const user = userEvent.setup();
    const initialEvent = makeEvent();
    const created1999 = makeEvent({
      id: 'evt-p1',
      eventCode: 'P-1999',
      ticketPrice: 19.99,
    });
    const created0 = makeEvent({
      id: 'evt-p0',
      eventCode: 'P-0',
      ticketPrice: 0,
    });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [initialEvent] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event: created1999 }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [initialEvent, created1999] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event: created0 }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [initialEvent, created1999, created0] }),
          { status: 200 },
        ),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /new event/i }));
    await fillValidCreateForm(user, { eventCode: 'P-1999', ticketPrice: '0' });
    const dialog = screen.getByRole('dialog');
    const priceInput = within(dialog).getByLabelText(/ticket price/i);

    for (const invalidPrice of ['abc', '1e2', '.5', '5.']) {
      await user.clear(priceInput);
      await user.type(priceInput, invalidPrice);
      await user.click(
        within(dialog).getByRole('button', { name: /create event/i }),
      );
      expect(
        within(dialog).getByText(/0 or more with at most 2 decimal places/i),
      ).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }

    // 19.99 accepted and sent as numeric 19.99
    await user.clear(priceInput);
    await user.type(priceInput, '19.99');
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      JSON.parse(String(fetchMock.mock.calls[1]![1]?.body)).ticketPrice,
    ).toBe(19.99);

    // 0 accepted and sent as numeric 0
    await user.click(screen.getByRole('button', { name: /new event/i }));
    await fillValidCreateForm(user, { eventCode: 'P-0', ticketPrice: '0' });
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /create event/i,
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      JSON.parse(String(fetchMock.mock.calls[3]![1]?.body)).ticketPrice,
    ).toBe(0);
  });

  it('shows 400 VALIDATION_ERROR and network failure alerts while keeping values editable', async () => {
    const user = userEvent.setup();
    const initialEvent = makeEvent();
    const createdEvent = makeEvent({ id: 'evt-ok', eventCode: 'OK-01' });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [initialEvent] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Server rejected venue format',
            },
          }),
          { status: 400 },
        ),
      )
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event: createdEvent }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [initialEvent, createdEvent] }),
          { status: 200 },
        ),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /new event/i }));
    await fillValidCreateForm(user, { eventCode: 'OK-01' });
    const dialog = screen.getByRole('dialog');

    // 400 VALIDATION_ERROR
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );
    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'Server rejected venue format',
      );
    });
    expect(within(dialog).getByLabelText(/event code/i)).toHaveValue('OK-01');
    expect(within(dialog).getByLabelText(/venue/i)).toHaveValue(
      'Blue Note Club',
    );
    expect(within(dialog).getByLabelText(/venue/i)).not.toBeDisabled();

    // Edit venue and hit network failure
    await user.clear(within(dialog).getByLabelText(/venue/i));
    await user.type(within(dialog).getByLabelText(/venue/i), 'Club Updated');
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );
    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        /unable to reach the server/i,
      );
    });
    expect(within(dialog).getByLabelText(/venue/i)).toHaveValue(
      'Club Updated',
    );

    // Retry succeeds
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('rejects dateTime equal to now, invalid seats, and validates per-field required errors while accepting 0 seats', async () => {
    const user = userEvent.setup();
    const initialEvent = makeEvent();
    const zeroSeatsEvent = makeEvent({
      id: 'evt-z',
      eventCode: 'ZERO-SEATS',
      seatsAvailable: 0,
    });

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [initialEvent] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event: zeroSeatsEvent }), {
          status: 201,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ events: [initialEvent, zeroSeatsEvent] }),
          { status: 200 },
        ),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /new event/i }));
    const dialog = screen.getByRole('dialog');

    // Empty submit checks all required messages
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );
    expect(
      within(dialog).getByText('Event code is required.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Event name is required.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Venue is required.')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Category is required.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Date and time is required.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Ticket price is required.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Seats available is required.'),
    ).toBeInTheDocument();

    // Exact boundary dateTime === now (2030-06-10T06:00:00Z == 2030-06-10T11:30 IST) and invalid seats
    await fillValidCreateForm(user, {
      eventCode: 'ZERO-SEATS',
      dateTime: '2030-06-10T11:30',
      seatsAvailable: '-1',
    });
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );
    expect(
      within(dialog).getByText('Date and time must be in the future.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Seats available must be a whole number of 0 or more.',
      ),
    ).toBeInTheDocument();

    // Seats > 2147483647 rejected
    await user.clear(within(dialog).getByLabelText(/seats available/i));
    await user.type(
      within(dialog).getByLabelText(/seats available/i),
      '2147483648',
    );
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );
    expect(
      within(dialog).getByText(
        'Seats available must be a whole number between 0 and 2,147,483,647.',
      ),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Fix dateTime to future and seats to "0" -> succeeds
    fireEvent.change(within(dialog).getByLabelText(/date and time \(ist\)/i), {
      target: { value: '2030-08-20T18:30' },
    });
    await user.clear(within(dialog).getByLabelText(/seats available/i));
    await user.type(within(dialog).getByLabelText(/seats available/i), '0');
    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      JSON.parse(String(fetchMock.mock.calls[1]![1]?.body)).seatsAvailable,
    ).toBe(0);
  });

  it('keeps existing admin cards mounted without skeleton while post-save GET is pending', async () => {
    const user = userEvent.setup();
    const initialEvent = makeEvent();
    const createdEvent = makeEvent({
      id: 'evt-2',
      eventCode: 'PEND-2',
      name: 'Refreshed Event',
    });
    let resolvePendingGet!: (value: Response) => void;

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [initialEvent] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ event: createdEvent }), { status: 201 }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePendingGet = resolve;
          }),
      );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    const cardBefore = screen.getByText('Tech Summit').closest('article');
    await user.click(screen.getByRole('button', { name: /new event/i }));
    await fillValidCreateForm(user, { eventCode: 'PEND-2' });
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /create event/i,
      }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // While silent GET /api/events is still pending:
    expect(
      screen.queryByLabelText(/loading admin events/i),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Tech Summit').closest('article')).toBe(cardBefore);

    resolvePendingGet(
      new Response(
        JSON.stringify({ events: [initialEvent, createdEvent] }),
        { status: 200 },
      ),
    );

    await waitFor(() => {
      expect(screen.getByText('Refreshed Event')).toBeInTheDocument();
    });
    expect(screen.getByText('Tech Summit').closest('article')).toBe(cardBefore);
  });

  it('shows IST invalid date message when datetime-local reports badInput on invalid calendar date', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ events: [makeEvent()] }), { status: 200 }),
    );

    render(<AdminEventsPage />);
    await waitFor(() => {
      expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /new event/i }));
    await fillValidCreateForm(user);

    const dialog = screen.getByRole('dialog');
    const dateInput = within(dialog).getByLabelText(
      /date and time \(ist\)/i,
    ) as HTMLInputElement;
    // HTML5 datetime-local sanitizes invalid dates (e.g. 2030-02-30) to "" and marks validity.badInput = true
    fireEvent.change(dateInput, { target: { value: '2030-02-30T10:00' } });
    Object.defineProperty(dateInput, 'validity', {
      value: { ...dateInput.validity, badInput: true },
      configurable: true,
    });

    await user.click(
      within(dialog).getByRole('button', { name: /create event/i }),
    );

    expect(
      within(dialog).getByText('Enter a valid date and time in IST.'),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
