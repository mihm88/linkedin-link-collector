/*
 * Edit this file only.
 *
 * endpoint:
 *   - Google Sheets backend → paste the Apps Script "Web app" URL (ends in /exec)
 *   - Node.js server (server/server.js) → leave it empty ""
 */
window.COLLECTOR_CONFIG = {
  endpoint: "",

  // Shown in the consent sentence, e.g. "Olive Arabia – Cost Engineering Team"
  organiser: "",

  // Optional title line above the form, e.g. "UEL CEM Cohort 2025"
  eventName: "",

  // Country code used when someone writes their number locally (05XXXXXXXX)
  defaultCountry: "966",

  // "ar" or "en" — the visitor can switch at any time
  defaultLang: "ar"
};
