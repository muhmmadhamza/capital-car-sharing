"use client";

import { useCallback, useEffect, useState } from "react";
import type { Draft, FieldErrors } from "@/features/admin/settings";

/**
 * Editable copy of saved values. It starts from `base`, is replaced when the saved values change (after a save or a
 * reload), and knows whether it differs from them. Field errors clear as soon as their field is edited.
 */
export function useDraft<T extends Draft>(base: T) {
  const [draft, setDraft] = useState<T>(base);
  const [errors, setErrors] = useState<FieldErrors<T>>({});
  const baseKey = JSON.stringify(base);

  useEffect(() => {
    setDraft(base);
    setErrors({});
    // `base` is rebuilt on every render; its content (baseKey) is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseKey]);

  const dirty = (Object.keys(base) as (keyof T)[]).some((k) => draft[k] !== base[k]);

  const set = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  }, []);

  const reset = useCallback(() => {
    setDraft(base);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseKey]);

  return { draft, errors, setErrors, set, reset, dirty };
}
