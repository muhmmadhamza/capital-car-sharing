"use client";

import { useEffect, useState } from "react";
import { FormField } from "@/components/ui/FormField";
import { TextareaField } from "@/components/ui/FormControls";
import {
  changedKeys,
  GENERAL_FIELDS,
  generalDraft,
  generalPatch,
  hasErrors,
  sortServerProblems,
  validateGeneral,
  type GeneralDraft,
} from "@/features/admin/settings";
import { useDraft } from "@/hooks/useDraft";
import { updateSettings } from "@/services/admin/settings.service";
import { AdminCard } from "../controls";
import { useAdminToast } from "../ui";
import { LogoUploader } from "./LogoUploader";
import { CardGrid, SectionForm, type SectionProps } from "./parts";

export function GeneralSettingsForm({ state, onSaved, onDirtyChange }: SectionProps) {
  const notify = useAdminToast();
  const base = generalDraft(state.settings.general);
  const { draft, errors, setErrors, set, reset, dirty } = useDraft<GeneralDraft>(base);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<string[]>([]);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  async function submit() {
    const found = validateGeneral(draft);
    setErrors(found);
    setFormErrors([]);
    if (hasErrors(found)) return;
    const keys = changedKeys(draft, base);
    if (!keys.length) return;

    setSaving(true);
    try {
      onSaved(await updateSettings({ general: generalPatch(draft, keys) }));
      notify("General settings saved.");
    } catch (err) {
      const problems = sortServerProblems(err, GENERAL_FIELDS);
      setErrors(problems.fields);
      setFormErrors(problems.general);
      notify("General settings were not saved. Check the form and try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SectionForm dirty={dirty} saving={saving} formErrors={formErrors} onSubmit={submit} onDiscard={() => { reset(); setFormErrors([]); }}>
      <CardGrid>
        <AdminCard title="Website" description="How Capital Car Sharing presents itself.">
          <div className="space-y-4">
            <FormField label="Website name" name="platformName" autoComplete="off" value={draft.platformName} error={errors.platformName} onChange={(e) => set("platformName", e.target.value)} />
            <LogoUploader logoUrl={state.settings.general.logoUrl} onChanged={onSaved} />
            <FormField
              label="Website address"
              name="websiteUrl"
              type="url"
              inputMode="url"
              autoComplete="off"
              placeholder="https://www.example.com"
              value={draft.websiteUrl}
              error={errors.websiteUrl}
              hint="The full address, starting with https://."
              onChange={(e) => set("websiteUrl", e.target.value)}
            />
            <TextareaField
              label="Website description"
              name="description"
              rows={4}
              maxLength={1000}
              value={draft.description}
              error={errors.description}
              hint={`${draft.description.length} / 1000 characters`}
              onChange={(e) => set("description", e.target.value)}
            />
          </div>
        </AdminCard>

        <AdminCard title="Contact" description="Shown to customers and partners who need to reach you.">
          <div className="space-y-4">
            <FormField label="Contact email" name="contactEmail" type="email" inputMode="email" autoComplete="off" value={draft.contactEmail} error={errors.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} />
            <FormField label="Contact phone" name="contactPhone" type="tel" inputMode="tel" autoComplete="off" value={draft.contactPhone} error={errors.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} />
            <FormField label="Contact hours" name="contactHours" autoComplete="off" placeholder="Mon–Fri, 9:00–18:00" value={draft.contactHours} error={errors.contactHours} onChange={(e) => set("contactHours", e.target.value)} />
            <FormField label="Business address" name="address" autoComplete="off" value={draft.address} error={errors.address} onChange={(e) => set("address", e.target.value)} />
          </div>
        </AdminCard>
      </CardGrid>
    </SectionForm>
  );
}
