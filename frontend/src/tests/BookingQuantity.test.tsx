import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../api/types';
import { BookingModal } from '../components/BookingModal';
import { parseBookingQuantity } from '../lib/validation';

function makeEvent(seatsAvailable = 150): EventItem {
  return {
    id: 'evt-qty-1',
    eventCode: 'QTY-01',
    name: 'Stadium Show',
    venue: 'Arena',
    category: 'concert',
    dateTime: '2030-06-15T18:00:00.000+05:30',
    ticketPrice: 500,
    seatsAvailable,
    createdAt: '2030-06-01T00:00:00.000Z',
    updatedAt: '2030-06-01T00:00:00.000Z',
  };
}

describe('E1.F3 — Strict booking quantity validation', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejects scientific notation 1e2 even when 100 is within seatsAvailable without calling booking API', async () => {
    const user = userEvent.setup();
    render(
      <BookingModal
        event={makeEvent(150)}
        onClose={vi.fn()}
        onBookingComplete={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    const qtyInput = within(dialog).getByLabelText(/tickets/i);
    fireEvent.change(qtyInput, { target: { value: '1e2' } });

    await user.click(
      within(dialog).getByRole('button', { name: /confirm booking/i }),
    );

    expect(
      within(dialog).getByText(/tickets must be between 1 and 150/i),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'empty string', raw: '' },
    { label: 'whitespace only', raw: ' ' },
    { label: 'zero', raw: '0' },
    { label: 'negative integer', raw: '-1' },
    { label: 'decimal', raw: '1.5' },
    { label: 'scientific notation in range', raw: '1e2' },
    { label: 'scientific notation huge', raw: '1e20' },
    { label: 'alphabetic string', raw: 'abc' },
    { label: 'hexadecimal notation', raw: '0x10' },
    { label: 'above seatsAvailable', raw: '151' },
  ])(
    'parseBookingQuantity rejects $label ($raw) cleanly and modal sends no request',
    async ({ raw }) => {
      // Raw validator enforces trim() + /^\d+$/ so scientific/hex strings cannot slip through.
      expect(parseBookingQuantity(raw, 150)).toBeNull();

      const user = userEvent.setup();
      render(
        <BookingModal
          event={makeEvent(150)}
          onClose={vi.fn()}
          onBookingComplete={vi.fn()}
        />,
      );

      const dialog = screen.getByRole('dialog');
      const qtyInput = within(dialog).getByLabelText(/tickets/i);
      fireEvent.change(qtyInput, { target: { value: raw } });
      await user.click(
        within(dialog).getByRole('button', { name: /confirm booking/i }),
      );

      expect(
        within(dialog).getByText(/tickets must be between 1 and 150/i),
      ).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  // parseBookingQuantity trims surrounding whitespace (" 3 " -> 3) and accepts leading zeros ("04" -> 4) per /^\d+$/ after trim().
  it.each([
    { label: 'surrounding whitespace (" 3 " -> 3)', raw: ' 3 ', expected: 3 },
    { label: 'leading zero ("04" -> 4)', raw: '04', expected: 4 },
    { label: 'minimum valid boundary (1)', raw: '1', expected: 1 },
    { label: 'maximum valid boundary (150)', raw: '150', expected: 150 },
  ])(
    'parseBookingQuantity accepts $label as $expected',
    ({ raw, expected }) => {
      expect(parseBookingQuantity(raw, 150)).toBe(expected);
    },
  );

  it('submits 4 for leading-zero "04" and submits min/max boundary values via BookingModal UI', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            booking: {
              id: 'b-04',
              eventId: 'evt-qty-1',
              tickets: 4,
              unitPrice: 500,
              totalPrice: 2000,
              bookedAt: '2030-06-15T10:00:00.000Z',
              status: 'confirmed',
            },
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            booking: {
              id: 'b-150',
              eventId: 'evt-qty-1',
              tickets: 150,
              unitPrice: 500,
              totalPrice: 75000,
              bookedAt: '2030-06-15T10:00:00.000Z',
              status: 'confirmed',
            },
          }),
          { status: 201 },
        ),
      );

    const firstMount = render(
      <BookingModal
        event={makeEvent(150)}
        onClose={vi.fn()}
        onBookingComplete={vi.fn()}
      />,
    );
    const qty1 = within(screen.getByRole('dialog')).getByLabelText(/tickets/i);
    await user.clear(qty1);
    await user.type(qty1, '04');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /confirm booking/i,
      }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    expect(fetchMock.mock.calls[0][1]?.body).toBe(JSON.stringify({ tickets: 4 }));
    firstMount.unmount();

    render(
      <BookingModal
        event={makeEvent(150)}
        onClose={vi.fn()}
        onBookingComplete={vi.fn()}
      />,
    );
    const qty2 = within(screen.getByRole('dialog')).getByLabelText(/tickets/i);
    await user.clear(qty2);
    await user.type(qty2, '150');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /confirm booking/i,
      }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(fetchMock.mock.calls[1][1]?.body).toBe(
      JSON.stringify({ tickets: 150 }),
    );
  });
});
