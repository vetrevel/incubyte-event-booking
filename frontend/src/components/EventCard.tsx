import { Calendar, MapPin } from 'lucide-react';
import type { EventItem } from '../api/types';
import { formatDateTimeIST, formatPriceINR } from '../lib/format';

function getSeatBadge(seatsAvailable: number): {
  label: string;
  className: string;
} {
  if (seatsAvailable <= 0) {
    return {
      label: 'Sold out',
      className: 'bg-red-50 text-red-700 border-red-200',
    };
  }
  if (seatsAvailable <= 5) {
    return {
      label: 'Few left',
      className: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  return {
    label: 'Available',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
}

interface EventCardProps {
  event: EventItem;
}

export function EventCard({ event }: EventCardProps) {
  const seatBadge = getSeatBadge(event.seatsAvailable);

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <div className="flex items-start justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
            {event.category}
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${seatBadge.className}`}
          >
            {seatBadge.label}
          </span>
        </div>

        <h2 className="mt-3 text-lg font-semibold text-slate-900">
          {event.name}
        </h2>
        <p className="mt-0.5 text-xs font-mono text-slate-500">
          {event.eventCode}
        </p>

        <dl className="mt-4 space-y-2 text-sm text-slate-600">
          <div className="flex items-start gap-2">
            <MapPin
              className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
              aria-hidden="true"
            />
            <dd>{event.venue}</dd>
          </div>
          <div className="flex items-start gap-2">
            <Calendar
              className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
              aria-hidden="true"
            />
            <dd>{formatDateTimeIST(event.dateTime)}</dd>
          </div>
        </dl>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
        <div>
          <p className="text-base font-bold text-slate-900">
            {formatPriceINR(event.ticketPrice)}
          </p>
          <p className="text-xs text-slate-500">
            {event.seatsAvailable}{' '}
            {event.seatsAvailable === 1 ? 'seat' : 'seats'} left
          </p>
        </div>
      </div>
    </article>
  );
}
