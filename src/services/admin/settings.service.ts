import { apiAdminSettings } from "./api-repository";
import type { AdminSettingsRepository } from "./contracts";

/** Platform settings and the admin's own account. Screens import these functions, never the API client. */
const repo: AdminSettingsRepository = apiAdminSettings;

export const getSettings: AdminSettingsRepository["getSettings"] = () => repo.getSettings();
export const updateSettings: AdminSettingsRepository["updateSettings"] = (patch) => repo.updateSettings(patch);
export const uploadLogo: AdminSettingsRepository["uploadLogo"] = (file, onProgress) => repo.uploadLogo(file, onProgress);
export const removeLogo: AdminSettingsRepository["removeLogo"] = () => repo.removeLogo();
export const getProfile: AdminSettingsRepository["getProfile"] = () => repo.getProfile();
export const updateProfile: AdminSettingsRepository["updateProfile"] = (changes) => repo.updateProfile(changes);
export const changePassword: AdminSettingsRepository["changePassword"] = (input) => repo.changePassword(input);
