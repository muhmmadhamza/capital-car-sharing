"use client";

import { useEffect, useState } from "react";
import { FormField } from "@/components/ui/FormField";
import {
  changedKeys,
  EMPTY_PASSWORD,
  hasErrors,
  PASSWORD_FIELDS,
  PROFILE_FIELDS,
  profileDraft,
  sortServerProblems,
  validatePassword,
  validateProfile,
  type PasswordDraft,
  type ProfileDraft,
} from "@/features/admin/settings";
import { useAsync } from "@/hooks/useAsync";
import { useDraft } from "@/hooks/useDraft";
import { changePassword, getProfile, updateProfile } from "@/services/admin/settings.service";
import type { AdminProfile } from "@/types/admin";
import { useAdminAuth } from "../AdminAuthProvider";
import { AdminCard } from "../controls";
import { ErrorState, LoadingRows, useAdminToast } from "../ui";
import { CardGrid, SectionForm } from "./parts";

/** The signed-in admin's own account: name and phone, and the password. Nothing else here can touch another account. */
export function SecuritySettings({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { data, loading, error, reload, setData } = useAsync(getProfile, []);
  const [profileDirty, setProfileDirty] = useState(false);
  const [passwordDirty, setPasswordDirty] = useState(false);

  useEffect(() => onDirtyChange(profileDirty || passwordDirty), [profileDirty, passwordDirty, onDirtyChange]);

  if (loading && !data) return <LoadingRows label="Loading your account" rows={4} />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <CardGrid>
      <ProfileCard profile={data} onSaved={setData} onDirtyChange={setProfileDirty} />
      <PasswordCard onDirtyChange={setPasswordDirty} />
    </CardGrid>
  );
}

function ProfileCard({ profile, onSaved, onDirtyChange }: { profile: AdminProfile; onSaved: (p: AdminProfile) => void; onDirtyChange: (dirty: boolean) => void }) {
  const notify = useAdminToast();
  const { updateAdmin } = useAdminAuth();
  const base = profileDraft(profile);
  const { draft, errors, setErrors, set, reset, dirty } = useDraft<ProfileDraft>(base);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<string[]>([]);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  async function submit() {
    const found = validateProfile(draft);
    setErrors(found);
    setFormErrors([]);
    if (hasErrors(found)) return;
    const keys = changedKeys(draft, base);
    if (!keys.length) return;
    const changes: { name?: string; phone?: string } = {};
    for (const k of keys) changes[k] = draft[k].trim();

    setSaving(true);
    try {
      const saved = await updateProfile(changes);
      onSaved(saved);
      updateAdmin({ name: saved.name });
      notify("Your profile was updated.");
    } catch (err) {
      const problems = sortServerProblems(err, PROFILE_FIELDS);
      setErrors(problems.fields);
      setFormErrors(problems.general);
      notify("Your profile was not updated. Check the form and try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminCard title="Your profile" description="The name and phone number shown for your admin account.">
      <SectionForm dirty={dirty} saving={saving} formErrors={formErrors} onSubmit={submit} onDiscard={() => { reset(); setFormErrors([]); }} saveLabel="Save profile">
        <div className="space-y-4">
          <FormField label="Name" name="name" autoComplete="name" value={draft.name} error={errors.name} onChange={(e) => set("name", e.target.value)} />
          <FormField label="Email" name="email" type="email" value={profile.email} readOnly disabled hint="Your email is your sign-in and cannot be changed here." />
          <FormField label="Phone (optional)" name="phone" type="tel" inputMode="tel" autoComplete="tel" value={draft.phone} error={errors.phone} onChange={(e) => set("phone", e.target.value)} />
        </div>
      </SectionForm>
    </AdminCard>
  );
}

function PasswordCard({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const notify = useAdminToast();
  const [draft, setDraft] = useState<PasswordDraft>(EMPTY_PASSWORD);
  const [errors, setErrors] = useState<Partial<Record<keyof PasswordDraft, string>>>({});
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const dirty = Object.values(draft).some(Boolean);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  function set(key: keyof PasswordDraft, value: string) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  function clear() {
    setDraft(EMPTY_PASSWORD);
    setErrors({});
    setFormErrors([]);
  }

  async function submit() {
    const found = validatePassword(draft);
    setErrors(found);
    setFormErrors([]);
    if (hasErrors(found)) return;

    setSaving(true);
    try {
      await changePassword(draft);
      clear();
      notify("Password changed. Your other sessions were signed out.");
    } catch (err) {
      const problems = sortServerProblems(err, PASSWORD_FIELDS);
      setErrors(problems.fields);
      setFormErrors(problems.general);
      notify("Your password was not changed. Check the form and try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminCard title="Change password" description="Choose a new password. Signing in on your other devices will be required again.">
      <SectionForm dirty={dirty} saving={saving} formErrors={formErrors} onSubmit={submit} onDiscard={clear} saveLabel="Change password" savingLabel="Changing…" discardLabel="Clear">
        <div className="space-y-4">
          <FormField label="Current password" name="currentPassword" type="password" revealable autoComplete="current-password" value={draft.currentPassword} error={errors.currentPassword} onChange={(e) => set("currentPassword", e.target.value)} />
          <FormField
            label="New password"
            name="newPassword"
            type="password"
            revealable
            autoComplete="new-password"
            value={draft.newPassword}
            error={errors.newPassword}
            hint="8 to 72 characters, with at least one letter and one number."
            onChange={(e) => set("newPassword", e.target.value)}
          />
          <FormField label="Repeat new password" name="confirmPassword" type="password" revealable autoComplete="new-password" value={draft.confirmPassword} error={errors.confirmPassword} onChange={(e) => set("confirmPassword", e.target.value)} />
        </div>
      </SectionForm>
    </AdminCard>
  );
}
