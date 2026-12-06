/**
 * Render subject names in uppercase on every report card format.
 * This is display-only and does not change the saved subject name.
 */
export function formatSubjectName(value: string | null | undefined): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").toLocaleUpperCase("en");
}
