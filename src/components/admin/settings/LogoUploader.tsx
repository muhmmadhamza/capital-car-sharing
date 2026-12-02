"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormAlert } from "@/components/ui/FormField";
import { ImageIcon } from "@/components/ui/Icons";
import { LOGO_MAX_BYTES, LOGO_TYPES } from "@/features/admin/settings";
import { errorMessage } from "@/services/errors";
import { removeLogo, uploadLogo } from "@/services/admin/settings.service";
import type { AdminSettingsState } from "@/types/admin";
import { useAdminToast } from "../ui";

/**
 * Site logo. Unlike the text fields, a logo is stored the moment it is chosen (the API has separate upload and remove
 * calls), so it is not part of the form's Save button and does not count as an unsaved change.
 */
export function LogoUploader({ logoUrl, onChanged }: { logoUrl: string | null; onChanged: (state: AdminSettingsState) => void }) {
  const notify = useAdminToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState<string>();
  const [broken, setBroken] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string>();
  const uploading = progress !== undefined;

  async function onPick(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = ""; // so choosing the same file again still triggers a change
    if (!file) return;
    setError(undefined);
    if (!LOGO_TYPES.includes(file.type)) {
      setError("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      setError(`That file is too large. Choose an image under ${LOGO_MAX_BYTES / (1024 * 1024)} MB.`);
      return;
    }
    setProgress(0);
    try {
      const next = await uploadLogo(file, setProgress);
      setBroken(false);
      onChanged(next);
      notify("Logo updated.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setProgress(undefined);
    }
  }

  async function onRemove() {
    setRemoving(true);
    setRemoveError(undefined);
    try {
      const next = await removeLogo();
      onChanged(next);
      setConfirmRemove(false);
      notify("Logo removed.");
    } catch (err) {
      setRemoveError(errorMessage(err));
    } finally {
      setRemoving(false);
    }
  }

  const showImage = logoUrl && !broken;

  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-navy-900">Logo</p>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex h-24 w-40 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-navy-900/15 bg-white">
          {showImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="Current logo" className="max-h-full max-w-full object-contain p-2" onError={() => setBroken(true)} />
          ) : (
            <span className="flex flex-col items-center gap-1 px-2 text-center text-xs text-muted">
              <ImageIcon width={22} height={22} aria-hidden="true" />
              {logoUrl ? "The logo could not be displayed" : "No logo uploaded"}
            </span>
          )}
        </div>

        <div className="min-w-0 space-y-2">
          <input ref={inputRef} type="file" accept={LOGO_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-label="Choose a logo image" onChange={(e) => onPick(e.target.files?.[0])} />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline-navy" onClick={() => inputRef.current?.click()} disabled={uploading}>
              {uploading ? `Uploading… ${progress}%` : logoUrl ? "Replace logo" : "Upload logo"}
            </Button>
            {logoUrl ? (
              <Button variant="outline-navy" onClick={() => setConfirmRemove(true)} disabled={uploading}>
                Remove
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted">JPG, PNG or WebP, up to {LOGO_MAX_BYTES / (1024 * 1024)} MB. A new logo is saved straight away.</p>
          {uploading ? (
            <div role="progressbar" aria-label="Logo upload" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-navy-900/10">
              <div className="h-full bg-gold-500 transition-[width]" style={{ width: `${progress}%` }} />
            </div>
          ) : null}
        </div>
      </div>
      {error ? (
        <div className="mt-3">
          <FormAlert>{error}</FormAlert>
        </div>
      ) : null}

      {confirmRemove ? (
        <ConfirmDialog title="Remove the logo?" confirmLabel="Remove logo" cancelLabel="Keep it" busy={removing} error={removeError} onConfirm={onRemove} onCancel={() => setConfirmRemove(false)}>
          The logo file is deleted and the website goes back to showing no logo. You can upload a new one at any time.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
