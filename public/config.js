/*
 * Edit this file only.
 *
 * endpoint:
 *   - Google Sheets backend → the Apps Script "Web app" URL (ends in /exec)
 *   - Node.js server (server/server.js) → leave it empty ""
 *
 * organiser and eventDate can be one text, or { ar: …, en: … }.
 */
window.COLLECTOR_CONFIG = {
  endpoint: "https://script.google.com/macros/s/AKfycbx-RYWpLQA9M_jrpv4E0wQfuTSr4BLGtnZsJ5T5-ZR1PtBLwrvxfh-6HjYGJvN8DPg/exec",

  // Shown in the consent sentence
  organiser: { ar: "نادي المحترفين السودانيين", en: "the Sudanese Professionals Club" },

  // Shown under the event logo (each item is one underlined part)
  eventDate: {
    ar: ["الخميس 24", "الجمعة 25 ديسمبر 2026"],
    en: ["Thu 24", "Fri 25 December 2026"]
  },

  // Country code used when someone writes their number locally (05XXXXXXXX)
  defaultCountry: "966",

  // "ar" or "en" — the visitor can switch at any time
  defaultLang: "ar"
};
