'use client';

// The end date of a free promotion, shown under each editor's "Available to everyone" switch.
// The hourly sweep turns the switch off after this day (lib/free-promotions.ts); cohorts and plans
// keep their access throughout, so nothing has to be put back when it ends.

import { DateField, type PickerColors } from '@/components/DatePicker';

export function FreeUntilField({ value, onChange, C }: {
  /** "YYYY-MM-DD", or empty for no end date. */
  value: string;
  onChange: (value: string) => void;
  C: PickerColors;
}) {
  // The sweep counts days in UTC, so the earliest choice is today in UTC too.
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold" style={{ color: C.text }}>Free until</p>
        <p className="text-xs mt-0.5" style={{ color: C.muted }}>Ends by itself after this day (UTC). Leave empty to keep it free until you turn it off.</p>
      </div>
      <DateField label="Free until" placeholder="No end date" value={value} onChange={onChange} min={today} utc className="w-52" C={C} />
    </div>
  );
}
