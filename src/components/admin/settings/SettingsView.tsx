"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { formatIsoDateTime } from "@/features/admin/format";
import { useAsync } from "@/hooks/useAsync";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import { getSettings } from "@/services/admin/settings.service";
import { cn } from "@/lib/utils";
import type { AdminSettingsState } from "@/types/admin";
import { ErrorState, LoadingRows, PageHeader } from "../ui";
import { BookingSettingsForm } from "./BookingSettingsForm";
import { GeneralSettingsForm } from "./GeneralSettingsForm";
import { NotificationSettingsForm } from "./NotificationSettingsForm";
import { Notice } from "./parts";
import { PricingSettingsForm } from "./PricingSettingsForm";
import { SecuritySettings } from "./SecuritySettings";

const TABS = [
  { key: "general", label: "General" },
  { key: "booking", label: "Booking" },
  { key: "pricing", label: "Pricing" },
  { key: "security", label: "Security" },
  { key: "notifications", label: "Notifications" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const DESCRIPTION = "Website details, booking rules, pricing, your account and notifications.";

const isTab = (value: string): value is TabKey => TABS.some((t) => t.key === value);

/**
 * Admin > Settings. Every value is loaded from and saved to the API (PostgreSQL). All tabs stay mounted, so a
 * half-edited form is still there when the admin comes back to its tab; a tab with unsaved edits shows a dot and
 * leaving the page asks first.
 */
export function SettingsView() {
  const { data, loading, error, reload, setData } = useAsync(getSettings, []);
  const [tab, setTab] = useState<TabKey>("general");
  const [dirty, setDirty] = useState<Partial<Record<TabKey, boolean>>>({});
  const tabRefs = useRef<Partial<Record<TabKey, HTMLButtonElement | null>>>({});

  // Reopen the tab from the address (#booking) after a refresh. Read after mount so the server and browser agree.
  useEffect(() => {
    const fromHash = window.location.hash.slice(1);
    if (isTab(fromHash)) setTab(fromHash);
  }, []);

  const selectTab = useCallback((key: TabKey, focus = false) => {
    setTab(key);
    window.history.replaceState(null, "", `#${key}`);
    if (focus) tabRefs.current[key]?.focus();
  }, []);

  const setSectionDirty = useCallback((key: TabKey, value: boolean) => setDirty((prev) => (prev[key] === value ? prev : { ...prev, [key]: value })), []);
  const onDirty = useMemo(
    () => ({
      general: (v: boolean) => setSectionDirty("general", v),
      booking: (v: boolean) => setSectionDirty("booking", v),
      pricing: (v: boolean) => setSectionDirty("pricing", v),
      security: (v: boolean) => setSectionDirty("security", v),
      notifications: (v: boolean) => setSectionDirty("notifications", v),
    }),
    [setSectionDirty],
  );

  useUnsavedChangesWarning(Object.values(dirty).some(Boolean));

  function onTabKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const index = TABS.findIndex((t) => t.key === tab);
    let next = index;
    if (e.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    else return;
    e.preventDefault();
    selectTab(TABS[next].key, true);
  }

  if (loading && !data) {
    return (
      <>
        <PageHeader title="Settings" description={DESCRIPTION} />
        <LoadingRows label="Loading settings" rows={5} />
      </>
    );
  }
  if (error && !data) {
    return (
      <>
        <PageHeader title="Settings" description={DESCRIPTION} />
        <ErrorState message={error} onRetry={reload} />
      </>
    );
  }
  if (!data) return null;

  const state: AdminSettingsState = data;
  const { updatedAt, updatedBy } = state.meta;

  return (
    <>
      <PageHeader title="Settings" description={DESCRIPTION} />

      {updatedAt ? (
        <p className="mb-5 text-xs text-muted">
          Last saved {formatIsoDateTime(updatedAt)}
          {updatedBy?.name ? ` by ${updatedBy.name}` : ""}.
        </p>
      ) : null}

      {state.warnings.length ? (
        <div className="mb-6 space-y-3">
          {state.warnings.map((w) => (
            <Notice key={w}>{w}</Notice>
          ))}
        </div>
      ) : null}

      <div className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div role="tablist" aria-label="Settings sections" onKeyDown={onTabKeyDown} className="flex min-w-max gap-1 border-b border-navy-900/15">
          {TABS.map((t) => {
            const active = t.key === tab;
            return (
              <button
                key={t.key}
                ref={(el) => {
                  tabRefs.current[t.key] = el;
                }}
                type="button"
                role="tab"
                id={`settings-tab-${t.key}`}
                aria-selected={active}
                aria-controls={`settings-panel-${t.key}`}
                tabIndex={active ? 0 : -1}
                onClick={() => selectTab(t.key)}
                className={cn(
                  "relative -mb-px inline-flex h-11 items-center gap-2 border-b-2 px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold-500",
                  active ? "border-gold-500 text-navy-900" : "border-transparent text-muted hover:text-navy-900",
                )}
              >
                {t.label}
                {dirty[t.key] ? (
                  <>
                    <span aria-hidden="true" className="h-2 w-2 rounded-full bg-gold-500" />
                    <span className="sr-only">(unsaved changes)</span>
                  </>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <Panel tab="general" active={tab}>
        <GeneralSettingsForm state={state} onSaved={setData} onDirtyChange={onDirty.general} />
      </Panel>
      <Panel tab="booking" active={tab}>
        <BookingSettingsForm state={state} onSaved={setData} onDirtyChange={onDirty.booking} />
      </Panel>
      <Panel tab="pricing" active={tab}>
        <PricingSettingsForm state={state} onSaved={setData} onDirtyChange={onDirty.pricing} />
      </Panel>
      <Panel tab="security" active={tab}>
        <SecuritySettings onDirtyChange={onDirty.security} />
      </Panel>
      <Panel tab="notifications" active={tab}>
        <NotificationSettingsForm state={state} onSaved={setData} onDirtyChange={onDirty.notifications} />
      </Panel>
    </>
  );
}

function Panel({ tab, active, children }: { tab: TabKey; active: TabKey; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`settings-panel-${tab}`} aria-labelledby={`settings-tab-${tab}`} hidden={tab !== active} tabIndex={0} className="focus-visible:outline-none">
      {children}
    </div>
  );
}
