export const SETTINGS_SECTIONS = [
  { id: "account", group: "You", label: "Account" },
  { id: "targets", group: "You", label: "Targets and goal" },
  { id: "units", group: "You", label: "Units and food" },
  { id: "coach-preferences", group: "Coach", label: "Intake answers" },
  { id: "check-ins", group: "Coach", label: "Check-ins" },
  { id: "coach-activity", group: "Coach", label: "Coach activity" },
  { id: "garmin", group: "Data and help", label: "Garmin" },
  { id: "data", group: "Data and help", label: "Data and privacy" },
  { id: "help", group: "Data and help", label: "Help and about" },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];

export const DEFAULT_SETTINGS_SECTION: SettingsSectionId = "account";

// Links written before SHL-07 point at #anchors on one long page. They still
// land on the section that now holds that content.
const LEGACY_HASHES: Record<string, SettingsSectionId> = {
  account: "account",
  session: "account",
  "delete-account": "account",
  preferences: "units",
  "health-profile": "targets",
  "coach-preferences": "coach-preferences",
  data: "data",
  privacy: "data",
  subscription: "data",
  support: "help",
};

export function isSettingsSection(value: string | null | undefined): value is SettingsSectionId {
  return SETTINGS_SECTIONS.some((section) => section.id === value);
}

/** The section to show: `?section=` first, else an old `#anchor`, else none. */
export function resolveSettingsSection(param: string | null, hash: string): SettingsSectionId | null {
  if (isSettingsSection(param)) return param;
  return LEGACY_HASHES[hash.replace(/^#/, "")] ?? null;
}

export function settingsSection(id: SettingsSectionId) {
  return SETTINGS_SECTIONS.find((section) => section.id === id)!;
}

// Every setting by the words people use for it, so search finds "allergies"
// or "password" even though no row carries that name.
const SEARCH_INDEX: Array<{ label: string; section: SettingsSectionId; terms: string }> = [
  { label: "Display name", section: "account", terms: "name account profile" },
  { label: "Email", section: "account", terms: "email address account login" },
  { label: "Delete account", section: "account", terms: "delete remove close account erase" },
  { label: "Weight and height", section: "targets", terms: "weight height body kg lb cm" },
  { label: "Goal and activity", section: "targets", terms: "goal lose gain maintain activity active" },
  { label: "Calorie and macro targets", section: "targets", terms: "calories kcal protein carbs fat macros targets" },
  { label: "Birthday and gender", section: "targets", terms: "birthday date of birth age gender sex" },
  { label: "Diet, training level, meals per day", section: "targets", terms: "diet vegetarian vegan training experience meals equipment" },
  { label: "Allergies and restrictions", section: "targets", terms: "allergies allergy restrictions shellfish sesame gluten dairy nuts" },
  { label: "Units", section: "units", terms: "units metric imperial kilograms pounds" },
  { label: "Food style", section: "units", terms: "food style diet preference dietary" },
  { label: "Allergies", section: "units", terms: "allergies allergy food rules sesame shellfish gluten dairy nuts" },
  { label: "Intake answers", section: "coach-preferences", terms: "intake answers pace timeline budget cooking coach style workout location" },
  { label: "Retake setup", section: "coach-preferences", terms: "retake setup quiz onboarding" },
  { label: "Check-ins", section: "check-ins", terms: "check-ins notifications nudges reminders" },
  { label: "Coach activity", section: "coach-activity", terms: "coach activity history actions memory" },
  { label: "Garmin", section: "garmin", terms: "garmin watch steps sleep integration connect" },
  { label: "Export your data", section: "data", terms: "export download data json" },
  { label: "Privacy", section: "data", terms: "privacy data memory attachments" },
  { label: "Plan and billing", section: "data", terms: "subscription plan billing invoices" },
  { label: "Help", section: "help", terms: "help support problem issue contact" },
  { label: "Version", section: "help", terms: "about version app" },
];

export function searchSettings(query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return SEARCH_INDEX.filter((entry) => {
    const haystack = `${entry.label} ${entry.terms}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
