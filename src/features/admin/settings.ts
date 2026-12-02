import { errorMessage, isServiceError } from "@/services/errors";
import type {
  AdminBookingSettings,
  AdminGeneralSettings,
  AdminNotificationSettings,
  AdminPasswordChange,
  AdminPricingSettings,
  AdminProfile,
  AdminSettingsLimits,
} from "@/types/admin";

// Form logic for Admin > Settings: turning API values into editable drafts, checking them before they are sent,
// and turning the API's rejections back into messages next to the right field. The API validates again with the
// same rules (it is the authority); the limits below come from the API so the two cannot drift apart.

/** Currencies offered in the dropdown. The API accepts any ISO 4217 code, and a saved code outside this list is kept. */
export const CURRENCIES: { code: string; label: string }[] = [
  { code: "USD", label: "US dollar (USD)" },
  { code: "EUR", label: "Euro (EUR)" },
  { code: "GBP", label: "British pound (GBP)" },
  { code: "AED", label: "UAE dirham (AED)" },
  { code: "CAD", label: "Canadian dollar (CAD)" },
  { code: "AUD", label: "Australian dollar (AUD)" },
  { code: "PKR", label: "Pakistani rupee (PKR)" },
];

/** Largest logo the form accepts before sending (the API has its own limit and checks the file contents). */
export const LOGO_MAX_BYTES = 5 * 1024 * 1024;
export const LOGO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type Draft = Record<string, string | boolean>;
export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export const hasErrors = (errors: object) => Object.values(errors).some(Boolean);

/** Keys whose value differs from the saved one. */
export function changedKeys<T extends Draft>(draft: T, base: T): (keyof T)[] {
  return (Object.keys(base) as (keyof T)[]).filter((k) => draft[k] !== base[k]);
}

// ----------------------------------------------------------------------------------------------- helpers

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[0-9+()\-\s.]{7,30}$/;
const INT_RE = /^\d+$/;
const DECIMAL_RE = /^\d+(\.\d{1,2})?$/;
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001f\u007f]/;

const hasControlChars = (s: string) => CONTROL_RE.test(s.replace(/[\n\r\t]/g, ""));

function checkText(value: string, label: string, max: number): string | undefined {
  const s = value.trim();
  if (s.length > max) return `${label} must be at most ${max} characters.`;
  if (hasControlChars(s)) return `${label} contains invalid characters.`;
  return undefined;
}

function checkPhone(value: string, label: string): string | undefined {
  const s = value.trim();
  if (!s) return undefined;
  const digits = s.replace(/\D/g, "");
  return PHONE_RE.test(s) && digits.length >= 7 && digits.length <= 15 ? undefined : `${label} must be a valid phone number.`;
}

function checkUrl(value: string): string | undefined {
  const s = value.trim();
  if (!s) return undefined;
  if (s.length > 300) return "Website address must be at most 300 characters.";
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return "Enter a full address such as https://example.com.";
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return "The address must start with http:// or https://.";
  if (u.username || u.password) return "The address must not contain a user name or password.";
  if (u.search || u.hash) return "The address must not contain a query string or fragment.";
  return undefined;
}

function checkInt(value: string, label: string, { min, max }: { min: number; max: number }): string | undefined {
  const s = value.trim();
  if (!INT_RE.test(s)) return `${label} must be a whole number from ${min} to ${max}.`;
  const n = Number(s);
  return n < min || n > max ? `${label} must be a whole number from ${min} to ${max}.` : undefined;
}

function checkPercent(value: string, label: string, { min, max }: { min: number; max: number }): string | undefined {
  const s = value.trim();
  if (!DECIMAL_RE.test(s)) return `${label} must be a number from ${min} to ${max} with at most 2 decimals.`;
  const n = Number(s);
  return n < min || n > max ? `${label} must be a number from ${min} to ${max} with at most 2 decimals.` : undefined;
}

const numberText = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
const nullable = (s: string) => s.trim();

// --------------------------------------------------------------------------------------------- general

export type GeneralDraft = {
  platformName: string;
  websiteUrl: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  contactHours: string;
  address: string;
};

export const generalDraft = (g: AdminGeneralSettings): GeneralDraft => ({
  platformName: g.platformName,
  websiteUrl: g.websiteUrl ?? "",
  description: g.description ?? "",
  contactEmail: g.contactEmail ?? "",
  contactPhone: g.contactPhone ?? "",
  contactHours: g.contactHours ?? "",
  address: g.address ?? "",
});

export function validateGeneral(d: GeneralDraft): FieldErrors<GeneralDraft> {
  const e: FieldErrors<GeneralDraft> = {};
  const name = d.platformName.trim();
  if (name.length < 2) e.platformName = "Enter the website name (at least 2 characters).";
  else e.platformName = checkText(d.platformName, "Website name", 120);
  e.websiteUrl = checkUrl(d.websiteUrl);
  e.description = checkText(d.description, "Description", 1000);
  const email = d.contactEmail.trim();
  if (email && !EMAIL_RE.test(email)) e.contactEmail = "Enter a valid email address.";
  else if (email.length > 254) e.contactEmail = "Contact email must be at most 254 characters.";
  e.contactPhone = checkPhone(d.contactPhone, "Contact phone");
  e.contactHours = checkText(d.contactHours, "Contact hours", 120);
  e.address = checkText(d.address, "Address", 300);
  return e;
}

/** The values to send for the changed keys. Cleared optional text is sent as an empty string (the API stores null). */
export function generalPatch(d: GeneralDraft, keys: (keyof GeneralDraft)[]): Partial<Omit<AdminGeneralSettings, "logoUrl">> {
  const out: Record<string, string> = {};
  for (const k of keys) out[k] = nullable(d[k]);
  return out;
}

// --------------------------------------------------------------------------------------------- booking

export type BookingDraft = { [K in keyof AdminBookingSettings]: string };

export const bookingDraft = (b: AdminBookingSettings): BookingDraft => ({
  minBookingHours: numberText(b.minBookingHours),
  maxBookingDays: numberText(b.maxBookingDays),
  maxAdvanceDays: numberText(b.maxAdvanceDays),
  advanceMinHours: numberText(b.advanceMinHours),
  cancelMinHours: numberText(b.cancelMinHours),
});

export function validateBooking(d: BookingDraft, limits: AdminSettingsLimits): FieldErrors<BookingDraft> {
  const e: FieldErrors<BookingDraft> = {
    minBookingHours: checkInt(d.minBookingHours, "Minimum booking duration", limits.minBookingHours),
    maxBookingDays: checkInt(d.maxBookingDays, "Maximum booking duration", limits.maxBookingDays),
    maxAdvanceDays: checkInt(d.maxAdvanceDays, "Furthest pickup", limits.maxAdvanceDays),
    advanceMinHours: checkInt(d.advanceMinHours, "Advance lead time", limits.advanceMinHours),
    cancelMinHours: checkInt(d.cancelMinHours, "Cancellation cut-off", limits.cancelMinHours),
  };
  // Rules that involve two fields (the API checks the same ones).
  if (!e.minBookingHours && !e.maxBookingDays && Number(d.minBookingHours) > Number(d.maxBookingDays) * 24) {
    e.minBookingHours = "The minimum booking cannot be longer than the maximum booking.";
  }
  if (!e.advanceMinHours && !e.maxAdvanceDays && Number(d.advanceMinHours) > Number(d.maxAdvanceDays) * 24) {
    e.advanceMinHours = `The lead time cannot be longer than the furthest pickup (${Number(d.maxAdvanceDays) * 24} hours).`;
  }
  return e;
}

export function bookingPatch(d: BookingDraft, keys: (keyof BookingDraft)[]): Partial<AdminBookingSettings> {
  const out: Record<string, number> = {};
  for (const k of keys) out[k] = Number(d[k].trim());
  return out;
}

// --------------------------------------------------------------------------------------------- pricing

export type PricingDraft = { [K in keyof AdminPricingSettings]: string };

export const pricingDraft = (p: AdminPricingSettings): PricingDraft => ({
  currency: p.currency,
  defaultDailyRate: numberText(p.defaultDailyRate),
  serviceFeePercent: numberText(p.serviceFeePercent),
  taxPercent: numberText(p.taxPercent),
  platformCommissionPercent: numberText(p.platformCommissionPercent),
});

export function validatePricing(d: PricingDraft, limits: AdminSettingsLimits): FieldErrors<PricingDraft> {
  const e: FieldErrors<PricingDraft> = {};
  if (!/^[A-Z]{3}$/.test(d.currency)) e.currency = "Choose a currency.";
  if (d.defaultDailyRate.trim()) {
    const err = checkPercent(d.defaultDailyRate, "Default daily rate", limits.dailyRate);
    e.defaultDailyRate = err ? `Enter a daily rate above 0 and up to ${limits.dailyRate.max.toLocaleString("en-US")}, with at most 2 decimals, or leave it empty.` : undefined;
  }
  e.serviceFeePercent = checkPercent(d.serviceFeePercent, "Service fee", limits.percent);
  e.taxPercent = checkPercent(d.taxPercent, "Tax", limits.percent);
  e.platformCommissionPercent = checkPercent(d.platformCommissionPercent, "Platform commission", limits.percent);
  return e;
}

export function pricingPatch(d: PricingDraft, keys: (keyof PricingDraft)[]): Partial<AdminPricingSettings> {
  const out: Partial<AdminPricingSettings> = {};
  for (const k of keys) {
    if (k === "currency") out.currency = d.currency;
    else if (k === "defaultDailyRate") out.defaultDailyRate = d.defaultDailyRate.trim() ? Number(d.defaultDailyRate.trim()) : null;
    else out[k] = Number(d[k].trim());
  }
  return out;
}

// ---------------------------------------------------------------------------------------- notifications

export type NotificationsDraft = { [K in keyof AdminNotificationSettings]: boolean };

export const notificationsDraft = (n: AdminNotificationSettings): NotificationsDraft => ({ ...n });

// -------------------------------------------------------------------------------------------- security

export type ProfileDraft = { name: string; phone: string };

export const profileDraft = (p: AdminProfile): ProfileDraft => ({ name: p.name, phone: p.phone });

export function validateProfile(d: ProfileDraft): FieldErrors<ProfileDraft> {
  const e: FieldErrors<ProfileDraft> = {};
  if (!d.name.trim()) e.name = "Enter your name.";
  else e.name = checkText(d.name, "Name", 120);
  e.phone = checkPhone(d.phone, "Phone");
  return e;
}

export type PasswordDraft = AdminPasswordChange;
export const EMPTY_PASSWORD: PasswordDraft = { currentPassword: "", newPassword: "", confirmPassword: "" };

export function validatePassword(d: PasswordDraft): FieldErrors<PasswordDraft> {
  const e: FieldErrors<PasswordDraft> = {};
  if (!d.currentPassword) e.currentPassword = "Enter your current password.";
  if (d.newPassword.length < 8 || d.newPassword.length > 72 || !/[A-Za-z]/.test(d.newPassword) || !/\d/.test(d.newPassword)) {
    e.newPassword = "Use 8 to 72 characters with at least one letter and one number.";
  } else if (d.newPassword === d.currentPassword) {
    e.newPassword = "The new password must be different from the current one.";
  }
  if (!d.confirmPassword) e.confirmPassword = "Repeat the new password.";
  else if (d.confirmPassword !== d.newPassword) e.confirmPassword = "The two passwords do not match.";
  return e;
}

// --------------------------------------------------------------------------------- API error messages

type FieldTable<K extends string> = [prefix: string, field: K][];

// The API reports validation problems as sentences that start with the field's label. Order matters: the more
// specific sentence goes first.
export const GENERAL_FIELDS: FieldTable<keyof GeneralDraft> = [
  ["Website name", "platformName"],
  ["Website address", "websiteUrl"],
  ["Description", "description"],
  ["Contact email", "contactEmail"],
  ["Contact phone", "contactPhone"],
  ["Contact hours", "contactHours"],
  ["Address", "address"],
];

export const BOOKING_FIELDS: FieldTable<keyof BookingDraft> = [
  ["Minimum booking duration cannot", "minBookingHours"],
  ["Minimum booking duration", "minBookingHours"],
  ["Maximum booking duration", "maxBookingDays"],
  ["Furthest pickup", "maxAdvanceDays"],
  ["Advance reservation lead time", "advanceMinHours"],
  ["Confirmed-booking cancellation", "cancelMinHours"],
];

export const PRICING_FIELDS: FieldTable<keyof PricingDraft> = [
  ["Currency", "currency"],
  ["Default daily rate", "defaultDailyRate"],
  ["Service fee", "serviceFeePercent"],
  ["Tax", "taxPercent"],
  ["Platform commission", "platformCommissionPercent"],
];

export const PROFILE_FIELDS: FieldTable<keyof ProfileDraft> = [
  ["Name", "name"],
  ["Phone", "phone"],
];

export const PASSWORD_FIELDS: FieldTable<keyof PasswordDraft> = [
  ["Current password", "currentPassword"],
  ["New password and confirmation", "confirmPassword"],
  ["New password", "newPassword"],
];

export interface ServerProblems<K extends string> {
  /** Messages that belong next to a field. */
  fields: Partial<Record<K, string>>;
  /** Everything else (connection problems, rules that name no field). */
  general: string[];
}

/** Sorts what the API (or the network) said into messages for fields and messages for the form as a whole. */
export function sortServerProblems<K extends string>(error: unknown, table: FieldTable<K>): ServerProblems<K> {
  const fields: Partial<Record<K, string>> = {};
  const general: string[] = [];
  const messages = isServiceError(error) && error.details?.length ? error.details : [errorMessage(error)];
  for (const message of messages) {
    const hit = table.find(([prefix]) => message.startsWith(prefix));
    if (hit && !fields[hit[1]]) fields[hit[1]] = message;
    else if (!hit) general.push(message);
  }
  return { fields, general };
}
