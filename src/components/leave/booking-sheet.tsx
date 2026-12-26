"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { airlineShort, dayWord, fmtDate, num, type RankedWindow } from "@/lib/domain";
import { bookedLeave, bookingFrom, bookingProblem } from "@/lib/data/bookings";
import type { Booking, Trip } from "@/lib/data/types";
import { useSettings } from "@/lib/settings-store";
import { useTripStore } from "@/lib/trips-store";
import { Button, Icon, Sheet } from "@/components/ui";
import { peopleOn } from "./trips";

const EMPTY = { depart: "", ret: "" };

/** Sheet · What was booked: starts from the window being looked at, and everything in it can be changed. */
export function BookingSheet({ trip, windows, focus, closeHref, onError }: {
  trip: Trip; windows: RankedWindow[]; focus?: RankedWindow; closeHref: string; onError: (m: string) => void;
}) {
  const { settings } = useSettings();
  const { book, trips } = useTripStore();
  const router = useRouter();
  const [b, setB] = useState<Booking>(() => trip.booking ?? (focus ? bookingFrom(trip, focus) : { ...EMPTY, destinationCode: trip.airports[0] }));
  const [saving, setSaving] = useState(false);
  const set = (p: Partial<Booking>) => setB((x) => ({ ...x, ...p }));

  /** Other dates mean another flight, so what came from the window's own flight goes. */
  const setDates = (p: Partial<Pick<Booking, "depart" | "ret">>) => {
    const w = windows.find((x) => x.depart === b.depart && x.ret === b.ret);
    const from = w && bookingFrom(trip, w);
    set({
      ...p,
      ...(from && b.carrier === from.carrier && { carrier: undefined }),
      ...(from && b.outTime === from.outTime && { outTime: undefined }),
      ...(from && b.paid === from.paid && { paid: undefined }),
    });
  };

  const problem = bookingProblem(b);
  // Counted among the other booked trips, so it says what the ticket will.
  const leave = problem ? null : bookedLeave([...trips.filter((t) => t.id !== trip.id), { ...trip, status: "booked", booking: b }], settings).leave.get(trip.id);
  const people = peopleOn(trip);
  const airlines = [...new Set([...(b.carrier ? [b.carrier] : []), ...settings.allowlist])].sort((x, y) => airlineShort(x).localeCompare(airlineShort(y)));

  const save = async () => {
    setSaving(true);
    if (await book(trip.id, b)) return router.replace(`/trips/${trip.id}`);
    setSaving(false);
    onError("Couldn't save the booking. Check your connection and try again.");
  };

  return (
    <Sheet title={trip.booking ? "Edit booking" : "What did you book?"} closeHref={closeHref} labelId="booking-title" footer={
      <>
        <p className="caption sdw-muted" role="status" style={{ margin: 0, textAlign: "center" }}>
          {leave ? `${leave.daysOff} ${dayWord(leave.daysOff)} away, using ${num(leave.leaveDays)} leave ${dayWord(leave.leaveDays)}` : problem}
        </p>
        <Button variant="primary" block onClick={save} disabled={!!problem || saving}>{saving ? "Saving…" : "Save booking"}</Button>
      </>
    }>
      {!trip.booking && windows.length > 0 && (
        <div className="lv-pickrow" role="group" aria-label="Which dates">
          {windows.map((w) => (
            <button key={w.key} type="button" className="lv-option" aria-pressed={b.depart === w.depart && b.ret === w.ret} onClick={() => setB(bookingFrom(trip, w))}>
              No.{w.rank}<small>{fmtDate(w.depart).slice(4)}</small>
            </button>
          ))}
        </div>
      )}
      <div className="lv-pair">
        <label className="sdw-field">
          <span className="sdw-field__label">Depart</span>
          <input type="date" className="sdw-input" value={b.depart} onChange={(e) => setDates({ depart: e.target.value })} />
        </label>
        <label className="sdw-field">
          <span className="sdw-field__label">Return</span>
          <input type="date" className="sdw-input" value={b.ret} min={b.depart || undefined} aria-invalid={(!!b.depart && !!b.ret && !!problem) || undefined} onChange={(e) => setDates({ ret: e.target.value })} />
        </label>
      </div>
      <div className="lv-pair">
        <label className="sdw-field">
          <span className="sdw-field__label">Departure time</span>
          <input type="time" className="sdw-input" value={b.outTime ?? ""} onChange={(e) => set({ outTime: e.target.value || undefined })} />
        </label>
        <Pick label="Airline" value={b.carrier ?? ""} onChange={(v) => set({ carrier: v || undefined })}
          options={[["", "Not set"], ...airlines.map((c): [string, string] => [c, airlineShort(c)])]} />
      </div>
      <div className={trip.airports.length > 1 ? "lv-pair" : undefined}>
        <label className="sdw-field">
          <span className="sdw-field__label">{people > 1 ? `Paid for all ${people}, S$` : "Paid, S$"}</span>
          <input type="text" inputMode="numeric" autoComplete="off" className="sdw-input" value={b.paid ?? ""} placeholder="Optional"
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
              set({ paid: digits ? Number(digits) : undefined });
            }} />
        </label>
        {trip.airports.length > 1 && (
          <Pick label="Flying to" value={b.destinationCode} onChange={(v) => set({ destinationCode: v })} options={trip.airports.map((c): [string, string] => [c, c])} />
        )}
      </div>
    </Sheet>
  );
}

function Pick({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <label className="sdw-field">
      <span className="sdw-field__label">{label}</span>
      <span className="sdw-select-wrap">
        <select className="sdw-select" value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
        </select>
        <Icon name="chevron-down" />
      </span>
    </label>
  );
}
