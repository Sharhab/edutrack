/**
 * Display subject names in consistent title case without changing
 * the saved subject name. Short all-caps abbreviations such as ICT
 * and JSS remain uppercase.
 */
export function formatSubjectName(value: string | null | undefined): string {
  const name = String(value ?? "").trim().replace(/\s+/g, " ");
  if (!name) return "";

  return name.replace(/\b[\p{L}][\p{L}\p{M}'’.-]*/gu, (word) => {
    const letters = word.replace(/[^\p{L}]/gu, "");
    const isShortAcronym =
      letters.length > 0 &&
      letters.length <= 4 &&
      letters === letters.toLocaleUpperCase("en");

    if (isShortAcronym) return word;

    return (
      word.charAt(0).toLocaleUpperCase("en") +
      word.slice(1).toLocaleLowerCase("en")
    );
  });
}
