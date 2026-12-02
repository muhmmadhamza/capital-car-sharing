"use client";

import { useId, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormField";
import { AlertIcon } from "@/components/ui/Icons";
import { cn } from "@/lib/utils";
import type { AdminSettingsState } from "@/types/admin";

/** What every settings section receives from the page. */
export interface SectionProps {
  state: AdminSettingsState;
  /** Call with the state a save returned, so every tab shows what is stored. */
  onSaved: (state: AdminSettingsState) => void;
  /** Tells the page whether this section has edits that are not saved yet. */
  onDirtyChange: (dirty: boolean) => void;
}

/** A form with the shared footer: unsaved-changes note, discard and save. */
export function SectionForm({
  dirty,
  saving,
  formErrors,
  onSubmit,
  onDiscard,
  saveLabel = "Save changes",
  savingLabel = "Saving…",
  discardLabel = "Discard changes",
  children,
}: {
  dirty: boolean;
  saving: boolean;
  formErrors: string[];
  onSubmit: () => void;
  onDiscard: () => void;
  saveLabel?: string;
  savingLabel?: string;
  discardLabel?: string;
  children: ReactNode;
}) {
  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit();
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      {formErrors.length ? (
        <FormAlert>
          {formErrors.length === 1 ? (
            formErrors[0]
          ) : (
            <ul className="list-disc space-y-1 pl-4">
              {formErrors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </FormAlert>
      ) : null}

      {children}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
        {dirty ? (
          <p className="text-sm text-muted sm:mr-auto" role="status">
            You have unsaved changes.
          </p>
        ) : null}
        <Button variant="outline-navy" onClick={onDiscard} disabled={!dirty || saving}>
          {discardLabel}
        </Button>
        <Button type="submit" variant="navy" disabled={!dirty || saving}>
          {saving ? savingLabel : saveLabel}
        </Button>
      </div>
    </form>
  );
}

/** Grid used by every section: one column on phones, two from the large breakpoint. */
export function CardGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">{children}</div>;
}

/** On/off switch with a title and a sentence of explanation. */
export function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p id={`${id}-label`} className={cn("text-sm font-medium", disabled ? "text-muted" : "text-navy-900")}>
          {label}
        </p>
        <p id={`${id}-desc`} className="mt-0.5 text-sm text-muted">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-desc`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:cursor-not-allowed disabled:opacity-50",
          checked ? "bg-navy-900" : "bg-navy-900/25",
        )}
      >
        <span aria-hidden="true" className={cn("absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-150", checked && "translate-x-5")} />
      </button>
    </div>
  );
}

/** Information the admin should read: a gold-edged note (warning) or a plain navy one. */
export function Notice({ tone = "warning", children }: { tone?: "warning" | "info"; children: ReactNode }) {
  return (
    <div
      role={tone === "warning" ? "alert" : "note"}
      className={cn("flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm text-navy-900", tone === "warning" ? "border-gold-500/50 bg-gold-500/10" : "border-navy-900/15 bg-navy-900/5")}
    >
      <AlertIcon width={18} height={18} className={cn("mt-0.5 shrink-0", tone === "warning" ? "text-gold-500" : "text-navy-700")} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
