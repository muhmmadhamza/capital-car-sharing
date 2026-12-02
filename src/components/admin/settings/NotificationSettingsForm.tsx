"use client";

import { useEffect, useState } from "react";
import { changedKeys, notificationsDraft, type NotificationsDraft } from "@/features/admin/settings";
import { useDraft } from "@/hooks/useDraft";
import { updateSettings } from "@/services/admin/settings.service";
import { errorMessage } from "@/services/errors";
import { AdminCard } from "../controls";
import { StatusPill, useAdminToast } from "../ui";
import { CardGrid, Notice, SectionForm, ToggleRow, type SectionProps } from "./parts";

export function NotificationSettingsForm({ state, onSaved, onDirtyChange }: SectionProps) {
  const notify = useAdminToast();
  const base = notificationsDraft(state.settings.notifications);
  const { draft, set, reset, dirty } = useDraft<NotificationsDraft>(base);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const providerReady = state.meta.emailProviderConfigured;

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  async function submit() {
    const keys = changedKeys(draft, base);
    if (!keys.length) return;
    const patch: Partial<NotificationsDraft> = {};
    for (const k of keys) patch[k] = draft[k];

    setSaving(true);
    setFormErrors([]);
    try {
      onSaved(await updateSettings({ notifications: patch }));
      notify("Notification settings saved.");
    } catch (err) {
      setFormErrors([errorMessage(err)]);
      notify("Notification settings were not saved. Try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  const off = !draft.emailEnabled;

  return (
    <SectionForm dirty={dirty} saving={saving} formErrors={formErrors} onSubmit={submit} onDiscard={() => { reset(); setFormErrors([]); }}>
      {!providerReady ? (
        <Notice>
          <p className="font-medium">No email server is set up for this website yet.</p>
          <p className="mt-0.5 text-muted">You can save these choices now, but no email will be sent until outgoing email is configured on the server. Ask whoever manages the hosting to set it up.</p>
        </Notice>
      ) : null}

      <CardGrid>
        <AdminCard
          title="Email"
          description="Email is the only notification channel the platform sends."
          action={<StatusPill tone={providerReady ? "success" : "gold"}>{providerReady ? "Email server ready" : "Email server not set up"}</StatusPill>}
        >
          <div className="divide-y divide-navy-900/10">
            <ToggleRow label="Send emails" description="The main switch. When it is off, none of the emails below are sent." checked={draft.emailEnabled} onChange={(v) => set("emailEnabled", v)} />
          </div>
        </AdminCard>

        <AdminCard title="Who gets which email" description={off ? "Turn on “Send emails” to use these." : "Choose the emails the platform sends on its own."}>
          <div className="divide-y divide-navy-900/10">
            <ToggleRow
              label="Booking emails to customers"
              description="Sent to a customer when their booking is received, approved, rejected, completed or cancelled."
              checked={draft.customerBookingEmails}
              disabled={off}
              onChange={(v) => set("customerBookingEmails", v)}
            />
            <ToggleRow
              label="Booking emails to partners"
              description="Sent to a partner when a new booking request arrives for one of their cars, and when a booking is cancelled."
              checked={draft.partnerBookingEmails}
              disabled={off}
              onChange={(v) => set("partnerBookingEmails", v)}
            />
            <ToggleRow
              label="Verification emails to customers"
              description="Sent to a customer when their identity documents are received and when a decision is made or more information is needed."
              checked={draft.customerVerificationEmails}
              disabled={off}
              onChange={(v) => set("customerVerificationEmails", v)}
            />
          </div>
        </AdminCard>
      </CardGrid>

      <p className="text-sm text-muted">Password reset emails are always sent, whatever is chosen here, so people can recover their accounts. SMS, push and admin alerts are not available.</p>
    </SectionForm>
  );
}
