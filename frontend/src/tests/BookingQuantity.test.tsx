import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../api/types';
import { BookingModal } from '../components/BookingModal';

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

describe('E1.F3 — Strict booking quantity validation (RED)', () => {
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
});
