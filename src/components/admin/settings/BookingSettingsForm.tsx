"use client";

import { useEffect, useState } from "react";
import { FormField } from "@/components/ui/FormField";
import { BOOKING_FIELDS, bookingDraft, bookingPatch, changedKeys, hasErrors, sortServerProblems, validateBooking, type BookingDraft } from "@/features/admin/settings";
import { useDraft } from "@/hooks/useDraft";
import { updateSettings } from "@/services/admin/settings.service";
import type { NumberLimit } from "@/types/admin";
import { AdminCard } from "../controls";
import { useAdminToast } from "../ui";
import { CardGrid, SectionForm, type SectionProps } from "./parts";

const range = ({ min, max }: NumberLimit) => `Between ${min} and ${max}.`;

export function BookingSettingsForm({ state, onSaved, onDirtyChange }: SectionProps) {
  const notify = useAdminToast();
  const { limits } = state.meta;
  const base = bookingDraft(state.settings.booking);
  const { draft, errors, setErrors, set, reset, dirty } = useDraft<BookingDraft>(base);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<string[]>([]);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  async function submit() {
    const found = validateBooking(draft, limits);
    setErrors(found);
    setFormErrors([]);
    if (hasErrors(found)) return;
    const keys = changedKeys(draft, base);
    if (!keys.length) return;

    setSaving(true);
    try {
      onSaved(await updateSettings({ booking: bookingPatch(draft, keys) }));
      notify("Booking settings saved.");
    } catch (err) {
      const problems = sortServerProblems(err, BOOKING_FIELDS);
      setErrors(problems.fields);
      setFormErrors(problems.general);
      notify("Booking settings were not saved. Check the form and try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  const number = (key: keyof BookingDraft, label: string, limit: NumberLimit, hint: string) => (
    <FormField
      label={label}
      name={key}
      type="number"
      inputMode="numeric"
      min={limit.min}
      max={limit.max}
      step={1}
      value={draft[key]}
      error={errors[key]}
      hint={`${hint} ${range(limit)}`}
      onChange={(e) => set(key, e.target.value)}
    />
  );

  return (
    <SectionForm dirty={dirty} saving={saving} formErrors={formErrors} onSubmit={submit} onDiscard={() => { reset(); setFormErrors([]); }}>
      <p className="text-sm text-muted">These rules are enforced by the server on every quote, booking and cancellation. A change applies to new requests straight away; existing bookings keep their status.</p>
      <CardGrid>
        <AdminCard title="Booking length" description="How short and how long one booking may be.">
          <div className="space-y-4">
            {number("minBookingHours", "Minimum booking duration (hours)", limits.minBookingHours, "The shortest rental a customer can book.")}
            {number("maxBookingDays", "Maximum booking duration (days)", limits.maxBookingDays, "The longest rental a customer can book.")}
          </div>
        </AdminCard>

        <AdminCard title="Advance booking" description="Bookings made ahead of the pickup date.">
          <div className="space-y-4">
            {number("maxAdvanceDays", "Furthest pickup (days ahead)", limits.maxAdvanceDays, "How far into the future a pickup can be booked.")}
            {number("advanceMinHours", "Advance booking lead time (hours)", limits.advanceMinHours, "The fewest hours between booking and pickup for an advance reservation.")}
          </div>
        </AdminCard>

        <AdminCard title="Cancellation" description="When customers can cancel on their own.">
          <div className="space-y-4">
            {number("cancelMinHours", "Cancellation cut-off (hours before pickup)", limits.cancelMinHours, "A confirmed booking can be cancelled by the customer until this long before pickup. Use 0 to allow it until pickup.")}
          </div>
        </AdminCard>
      </CardGrid>
    </SectionForm>
  );
}
