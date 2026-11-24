"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { EmptyBlock, ErrorBlock, LoadingBlock, PageHeader, Skeleton, panel } from "@/components/customer/States";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormField";
import { SelectField } from "@/components/ui/FormControls";
import { FormField } from "@/components/ui/FormField";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, TrashIcon } from "@/components/ui/Icons";
import { DAY_STATUS_LABELS } from "@/features/partners/catalog";
import { useAsync } from "@/hooks/useAsync";
import { usePartnerCars } from "@/hooks/usePartnerData";
import { addDays, addMonths, dateOf, formatDate, formatMonth, formatShortDate, nowWall, weekdayMon0 } from "@/lib/date";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/services/errors";
import { partnerData } from "@/services/partner";
import type { DateKey } from "@/types/booking";
import type { Availability, BlockedRange, CarDayStatus, PartnerCarView } from "@/types/partner";
import { usePartnerAuth } from "./PartnerAuthProvider";
import { CarStatusBadge, PartnerCarImage, carName, todayLabel, todayTone } from "./parts";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS_AHEAD = 12;
const MAX_REASON = 200;
const MAX_RANGE_DAYS = 366; // the API refuses longer requests

/** Every day from `from` to `to`, both included. */
function daysIn(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

const dayStyle: Record<CarDayStatus, string> = {
  available: "border-navy-900/15 bg-white text-navy-900 hover:border-navy-900/50",
  unavailable: "border-[#B3261E]/25 bg-[#FBEAE9] text-[#8E1D17] hover:border-[#B3261E]/60",
  booked: "cursor-not-allowed border-navy-900 bg-navy-900 text-white",
};

function MonthGrid({
  days,
  today,
  selected,
  onPick,
}: {
  days: Availability[];
  today: DateKey;
  selected: Set<DateKey>;
  onPick: (date: DateKey, shift: boolean) => void;
}) {
  const lead = days.length ? weekdayMon0(days[0].date) : 0;
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-muted sm:gap-2">
        {WEEKDAYS.map((d) => (
          <span key={d} className="py-1.5">
            {d}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {Array.from({ length: lead }, (_, i) => (
          <span key={`pad-${i}`} />
        ))}
        {days.map(({ date, status, reason }) => {
          const past = date < today;
          const readOnly = past || status === "booked";
          const isSelected = selected.has(date);
          const what = status === "unavailable" ? "blocked by you" : DAY_STATUS_LABELS[status].toLowerCase();
          const label = `${formatDate(date)}, ${past ? "in the past" : what}${status === "unavailable" && reason ? `, reason: ${reason}` : ""}${status === "booked" ? ", read-only" : ""}${isSelected ? ", selected" : ""}`;
          return (
            <button
              key={date}
              type="button"
              disabled={readOnly}
              aria-pressed={readOnly ? undefined : isSelected}
              aria-label={label}
              title={status === "booked" ? "Booked by a reservation. This cannot be changed." : status === "unavailable" ? (reason ? `Blocked: ${reason}` : "Blocked by you") : undefined}
              onClick={(e) => onPick(date, e.shiftKey)}
              className={cn(
                "relative flex aspect-square min-h-11 items-center justify-center rounded-lg border text-sm font-medium transition-colors",
                past ? "cursor-not-allowed border-transparent bg-transparent text-navy-900/30" : dayStyle[status],
                status === "booked" && past && "bg-navy-900/60",
                isSelected && "!border-gold-500 !bg-gold-500 !text-navy-950 ring-2 ring-gold-500/40",
                date === today && !isSelected && "ring-2 ring-inset ring-gold-700",
              )}
            >
              {Number(date.slice(8))}
              {status === "booked" && !past ? <span aria-hidden="true" className="absolute bottom-1 h-0.5 w-3 rounded-full bg-gold-400" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Legend() {
  const item = (swatch: string, label: string) => (
    <li className="inline-flex items-center gap-2">
      <span className={cn("h-4 w-4 rounded-md border", swatch)} /> {label}
    </li>
  );
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-navy-700">
      {item("border-navy-900/20 bg-white", "Available")}
      {item("border-[#B3261E]/30 bg-[#FBEAE9]", "Unavailable (blocked by you)")}
      {item("border-navy-900 bg-navy-900", "Booked (read-only)")}
      {item("border-gold-500 bg-gold-500", "Selected")}
    </ul>
  );
}

function Calendar({ car }: { car: PartnerCarView }) {
  const { partner } = usePartnerAuth();
  // The server's "today" (business time zone) so the calendar and My Cars always agree; the browser clock is only a fallback.
  const today = car.todayDate ?? dateOf(nowWall());
  const firstMonth: DateKey = `${today.slice(0, 7)}-01`;
  const lastMonth = addMonths(firstMonth, MONTHS_AHEAD);

  const [month, setMonth] = useState<DateKey>(firstMonth);
  const [selected, setSelected] = useState<Set<DateKey>>(new Set());
  const [anchor, setAnchor] = useState<DateKey>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [reason, setReason] = useState("");
  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");
  const [rangeError, setRangeError] = useState<string>();
  // Bumped after every change so the calendar AND the blocked-dates list reload from the server.
  const [version, setVersion] = useState(0);

  const partnerId = partner?.id ?? "";
  const { data, loading, error, reload } = useAsync(() => partnerData.getAvailability(partnerId, car.id, month), [partnerId, car.id, month, version]);
  const blocks = useAsync(() => partnerData.listBlockedRanges(partnerId, car.id), [partnerId, car.id, version]);

  const counts = useMemo(() => {
    const c = { available: 0, unavailable: 0, booked: 0 };
    for (const d of data ?? []) if (d.date >= today || d.status === "booked") c[d.status] += 1;
    return c;
  }, [data, today]);

  const statusOf = useMemo(() => new Map((data ?? []).map((d) => [d.date, d.status])), [data]);
  const selectable = useCallback((d: DateKey) => d >= today && statusOf.get(d) !== "booked", [today, statusOf]);

  function go(delta: number) {
    setMonth(addMonths(month, delta));
    setSelected(new Set());
    setAnchor(undefined);
    setNotice(undefined);
    setSaveError(undefined);
  }

  function onPick(date: DateKey, shift: boolean) {
    setNotice(undefined);
    setSaveError(undefined);
    setSelected((prev) => {
      const next = new Set(prev);
      if (shift && anchor) {
        const [from, to] = anchor <= date ? [anchor, date] : [date, anchor];
        for (let d = from; d <= to; d = addDays(d, 1)) if (selectable(d)) next.add(d);
      } else if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
    setAnchor(date);
  }

  function selectOpenDays() {
    setSelected(new Set((data ?? []).filter((d) => selectable(d.date)).map((d) => d.date)));
    setNotice(undefined);
  }

  /** One call for every change: the server re-checks ownership, dates and bookings, and the result is re-read afterwards. */
  async function change(dates: DateKey[], status: "available" | "unavailable", why?: string): Promise<boolean> {
    if (!partner || dates.length === 0) return false;
    setSaving(true);
    setSaveError(undefined);
    setNotice(undefined);
    try {
      await partnerData.setAvailability(partner.id, car.id, dates, status, status === "unavailable" ? why : undefined);
      const n = `${dates.length} ${dates.length === 1 ? "day" : "days"}`;
      setNotice(status === "unavailable" ? `${n} blocked${why?.trim() ? " with your reason" : ""}. Customers can no longer book ${dates.length === 1 ? "it" : "them"}.` : `${n} set available again.`);
      setVersion((v) => v + 1);
      return true;
    } catch (e) {
      setSaveError(errorMessage(e));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function apply(status: "available" | "unavailable") {
    if (await change([...selected].sort(), status, reason)) {
      setSelected(new Set());
      setAnchor(undefined);
      if (status === "unavailable") setReason("");
    }
  }

  async function blockRange() {
    setRangeError(undefined);
    if (!rangeFrom || !rangeTo) return setRangeError("Choose a first and a last day.");
    if (rangeFrom < today) return setRangeError("The first day cannot be in the past.");
    if (rangeTo < rangeFrom) return setRangeError("The last day must be on or after the first day.");
    if (daysIn(rangeFrom, rangeTo).length > MAX_RANGE_DAYS) return setRangeError(`A range can cover at most ${MAX_RANGE_DAYS} days.`);
    if (await change(daysIn(rangeFrom, rangeTo), "unavailable", reason)) {
      setMonth(`${rangeFrom.slice(0, 7)}-01`);
      setRangeFrom("");
      setRangeTo("");
      setReason("");
    }
  }

  async function removeBlock(r: BlockedRange) {
    await change(daysIn(r.startDate, r.endDate), "available");
  }

  return (
    <section className={cn(panel, "p-4 sm:p-6")} aria-label={`Availability calendar for ${carName(car)}`}>
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={month <= firstMonth}
          aria-label="Previous month"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-navy-900/20 text-navy-900 hover:bg-navy-900/5 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeftIcon />
        </button>
        <h2 className="text-base font-semibold text-navy-900 sm:text-lg" aria-live="polite">
          {formatMonth(month)}
        </h2>
        <button
          type="button"
          onClick={() => go(1)}
          disabled={month >= lastMonth}
          aria-label="Next month"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-navy-900/20 text-navy-900 hover:bg-navy-900/5 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRightIcon />
        </button>
      </div>

      <div className="mt-4">
        {error ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : loading && !data ? (
          <Skeleton className="h-80 rounded-xl" />
        ) : (
          <div className={cn(loading && "opacity-60 transition-opacity")}>
            <MonthGrid days={data ?? []} today={today} selected={selected} onPick={onPick} />
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-3 border-t border-navy-900/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <Legend />
        <p className="text-xs text-muted">
          {counts.available} available · {counts.unavailable} blocked · {counts.booked} booked
        </p>
      </div>

      <div className="mt-5 rounded-xl bg-navy-900/[0.04] p-4">
        <p className="text-sm font-medium text-navy-900" aria-live="polite">
          {selected.size === 0 ? "Select days to change them. Shift-click selects a range." : `${selected.size} ${selected.size === 1 ? "day" : "days"} selected`}
        </p>
        <FormField
          className="mt-3"
          label="Reason for blocking (optional)"
          placeholder="e.g. Family trip, servicing, personal use"
          value={reason}
          maxLength={MAX_REASON}
          onChange={(e) => setReason(e.target.value)}
          hint={`Only you can see this. ${reason.length}/${MAX_REASON}`}
        />
        {saveError ? (
          <div className="mt-3">
            <FormAlert>{saveError}</FormAlert>
          </div>
        ) : null}
        {notice ? (
          <p role="status" className="mt-3 flex items-center gap-2 text-sm font-medium text-[#14543A]">
            <CheckIcon width={16} height={16} /> {notice}
          </p>
        ) : null}
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button onClick={() => apply("available")} disabled={saving || selected.size === 0}>
            Set Available
          </Button>
          <Button variant="navy" onClick={() => apply("unavailable")} disabled={saving || selected.size === 0}>
            Block Selected Days
          </Button>
          <Button variant="outline-navy" onClick={selectOpenDays} disabled={saving || loading}>
            Select all open days
          </Button>
          <Button variant="outline-navy" onClick={() => setSelected(new Set())} disabled={saving || selected.size === 0}>
            Clear selection
          </Button>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">Booked days come from customer reservations and cannot be changed here. If a range includes a booked day, nothing is changed.</p>
      </div>

      <div className="mt-5 rounded-xl border border-navy-900/10 p-4">
        <p className="text-sm font-semibold text-navy-900">Block a date range</p>
        <p className="mt-0.5 text-xs text-muted">Useful for holidays or servicing, including dates months ahead. Uses the reason above.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <FormField label="First day" type="date" min={today} value={rangeFrom} onChange={(e) => setRangeFrom(e.target.value)} />
          <FormField label="Last day" type="date" min={rangeFrom || today} value={rangeTo} onChange={(e) => setRangeTo(e.target.value)} />
          <Button variant="navy" onClick={blockRange} disabled={saving || !rangeFrom || !rangeTo}>
            Block Range
          </Button>
        </div>
        {rangeError ? (
          <div className="mt-3">
            <FormAlert>{rangeError}</FormAlert>
          </div>
        ) : null}
      </div>

      <div className="mt-5">
        <h3 className="text-sm font-semibold text-navy-900">Your blocked dates</h3>
        <p className="mt-0.5 text-xs text-muted">Days you blocked from today on. Removing a block makes those days bookable again.</p>
        <div className="mt-3">
          {blocks.error ? (
            <ErrorBlock message={blocks.error} onRetry={blocks.reload} />
          ) : blocks.loading && !blocks.data ? (
            <Skeleton className="h-16 rounded-xl" />
          ) : !blocks.data?.length ? (
            <p className="rounded-xl bg-navy-900/[0.04] px-4 py-3 text-sm text-muted">No blocked dates. This car is open for booking on every day that is not already reserved.</p>
          ) : (
            <ul className="divide-y divide-navy-900/10 rounded-xl border border-navy-900/10">
              {blocks.data.map((r) => (
                <li key={`${r.startDate}_${r.endDate}`} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <button type="button" onClick={() => setMonth(`${r.startDate.slice(0, 7)}-01`)} className="text-left text-sm font-semibold text-navy-900 hover:text-gold-700">
                      {r.startDate === r.endDate ? formatShortDate(r.startDate) : `${formatShortDate(r.startDate)} – ${formatShortDate(r.endDate)}`}
                      <span className="ml-2 font-normal text-muted">
                        {r.days} {r.days === 1 ? "day" : "days"}
                      </span>
                    </button>
                    <p className="mt-0.5 break-words text-xs text-navy-700">{r.reason ?? "No reason given"}</p>
                  </div>
                  <Button variant="outline-navy" className="h-9 px-3" onClick={() => removeBlock(r)} disabled={saving} aria-label={`Remove block ${r.startDate} to ${r.endDate}`}>
                    <TrashIcon width={14} height={14} /> Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

/** Every car of the partner as a selectable card, with what today looks like on its calendar. */
function CarPicker({ cars, selectedId, onSelect }: { cars: PartnerCarView[]; selectedId: string; onSelect: (id: string) => void }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Your cars">
      {cars.map((c) => {
        const on = c.id === selectedId;
        return (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onSelect(c.id)}
              aria-pressed={on}
              className={cn(
                "flex w-full items-center gap-3 rounded-2xl border bg-white p-3 text-left shadow-card transition-colors",
                on ? "border-gold-500 ring-2 ring-gold-500/40" : "border-navy-900/10 hover:border-navy-900/40",
              )}
            >
              <span className="h-14 w-20 shrink-0 overflow-hidden rounded-lg">
                <PartnerCarImage car={c} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-navy-900">
                  {carName(c)} ({c.year})
                </span>
                <span className={cn("block text-xs font-medium", todayTone(c))}>{todayLabel(c)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function AvailabilityManager() {
  const cars = usePartnerCars();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const wanted = params.get("car");

  const car = useMemo(() => {
    const list = cars.data ?? [];
    return list.find((c) => c.id === wanted) ?? list[0];
  }, [cars.data, wanted]);

  return (
    <div>
      <PageHeader title="Availability" description="Choose a car, then block or re-open the days it can be rented. Changes are saved to your account straight away." />

      {cars.error ? (
        <ErrorBlock message={cars.error} onRetry={cars.reload} />
      ) : cars.loading ? (
        <LoadingBlock label="Loading your cars" rows={2} />
      ) : !car || !cars.data ? (
        <EmptyBlock title="Add a car first" text="You need at least one car before you can manage availability." action={<Button href="/partner/cars/new">Add Car</Button>} />
      ) : (
        <div className="space-y-5">
          <div className={cn(panel, "flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5")}>
            <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg">
              <PartnerCarImage car={car} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold text-navy-900">{carName(car)}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <CarStatusBadge status={car.status} />
                <Link href={`/partner/cars/${car.id}`} className="text-sm font-semibold text-navy-900 underline underline-offset-2 hover:text-gold-700">
                  View car
                </Link>
              </div>
            </div>
            {cars.data.length > 1 ? (
              <SelectField
                label="Filter by car"
                value={car.id}
                onChange={(e) => router.replace(`${pathname}?car=${encodeURIComponent(e.target.value)}`)}
                className="w-full sm:w-64"
              >
                {cars.data.map((c) => (
                  <option key={c.id} value={c.id}>
                    {carName(c)} ({c.year})
                  </option>
                ))}
              </SelectField>
            ) : null}
          </div>
          {cars.data.length > 1 ? <CarPicker cars={cars.data} selectedId={car.id} onSelect={(id) => router.replace(`${pathname}?car=${encodeURIComponent(id)}`)} /> : null}
          {car.status === "pending" ? (
            <p className="rounded-lg border border-gold-700/30 bg-gold-500/10 px-4 py-3 text-sm text-navy-900">
              This car is pending review. You can prepare its calendar now; it goes live once verified.
            </p>
          ) : null}
          {/* key: a fresh calendar (and cleared selection) for every car */}
          <Calendar key={car.id} car={car} />
        </div>
      )}
    </div>
  );
}
