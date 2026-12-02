"use client";

import { useEffect, useState } from "react";
import { FormField } from "@/components/ui/FormField";
import { SelectField } from "@/components/ui/FormControls";
import {
  changedKeys,
  CURRENCIES,
  hasErrors,
  PRICING_FIELDS,
  pricingDraft,
  pricingPatch,
  sortServerProblems,
  validatePricing,
  type PricingDraft,
} from "@/features/admin/settings";
import { useDraft } from "@/hooks/useDraft";
import { updateSettings } from "@/services/admin/settings.service";
import { AdminCard } from "../controls";
import { useAdminToast } from "../ui";
import { CardGrid, SectionForm, type SectionProps } from "./parts";

export function PricingSettingsForm({ state, onSaved, onDirtyChange }: SectionProps) {
  const notify = useAdminToast();
  const { limits } = state.meta;
  const saved = state.settings.pricing;
  const base = pricingDraft(saved);
  const { draft, errors, setErrors, set, reset, dirty } = useDraft<PricingDraft>(base);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<string[]>([]);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  // A currency saved earlier that is not in the standard list must still be selectable.
  const currencies = CURRENCIES.some((c) => c.code === saved.currency) ? CURRENCIES : [...CURRENCIES, { code: saved.currency, label: saved.currency }];

  async function submit() {
    const found = validatePricing(draft, limits);
    setErrors(found);
    setFormErrors([]);
    if (hasErrors(found)) return;
    const keys = changedKeys(draft, base);
    if (!keys.length) return;

    setSaving(true);
    try {
      onSaved(await updateSettings({ pricing: pricingPatch(draft, keys) }));
      notify("Pricing settings saved.");
    } catch (err) {
      const problems = sortServerProblems(err, PRICING_FIELDS);
      setErrors(problems.fields);
      setFormErrors(problems.general);
      notify("Pricing settings were not saved. Check the form and try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  const percent = (key: "serviceFeePercent" | "taxPercent" | "platformCommissionPercent", label: string, hint: string) => (
    <FormField
      label={label}
      name={key}
      type="number"
      inputMode="decimal"
      min={limits.percent.min}
      max={limits.percent.max}
      step="0.01"
      value={draft[key]}
      error={errors[key]}
      hint={hint}
      onChange={(e) => set(key, e.target.value)}
    />
  );

  return (
    <SectionForm dirty={dirty} saving={saving} formErrors={formErrors} onSubmit={submit} onDiscard={() => { reset(); setFormErrors([]); }}>
      <CardGrid>
        <AdminCard title="Currency and default rate" description="What prices are shown in and the suggested starting price.">
          <div className="space-y-4">
            <SelectField label="Currency" name="currency" value={draft.currency} error={errors.currency} hint="Changing it does not convert existing prices." onChange={(e) => set("currency", e.target.value)}>
              {currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </SelectField>
            <FormField
              label="Default daily rate (optional)"
              name="defaultDailyRate"
              type="number"
              inputMode="decimal"
              min={limits.dailyRate.min}
              step="0.01"
              value={draft.defaultDailyRate}
              error={errors.defaultDailyRate}
              hint="A suggested daily price. It is saved and published with the public settings but is not applied to any car automatically."
              onChange={(e) => set("defaultDailyRate", e.target.value)}
            />
          </div>
        </AdminCard>

        <AdminCard title="Service fee and tax" description="Added to what the customer pays on every new booking.">
          <div className="space-y-4">
            {percent("serviceFeePercent", "Service fee (%)", "A percentage of the rental price.")}
            {percent("taxPercent", "Tax (%)", "A percentage of the rental price plus the service fee.")}
          </div>
        </AdminCard>

        <AdminCard title="Platform commission" description="What the platform keeps from each booking.">
          <div className="space-y-4">
            {percent(
              "platformCommissionPercent",
              "Platform commission (%)",
              "A percentage of the rental price, recorded on each booking when it is made. It does not change what the customer pays and is visible to admins only.",
            )}
          </div>
        </AdminCard>
      </CardGrid>
    </SectionForm>
  );
}
