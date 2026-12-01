import csv from "fast-csv";

const ALIASES = {
  firstName: ["firstname", "first name", "given name", "forename", "student name", "name"],
  middleName: ["middlename", "middle name", "other name", "other names"],
  lastName: ["lastname", "last name", "surname", "family name"],
  admissionNumber: ["admissionnumber", "admission number", "admission no", "adm no", "admno", "student id", "registration number", "reg no"],
  gender: ["gender", "sex"],
  dateOfBirth: ["dateofbirth", "date of birth", "dob", "birth date"],
  className: ["class", "class name", "classroom", "arm", "class/arm", "grade", "level"],
  phone: ["phone", "phone number", "mobile", "contact"],
  email: ["email", "email address"],
};

function normalizeHeader(value) {
  return String(value || "").toLowerCase().replace(/[_-]/g, " ").replace(/\s+/g, " ").trim();
}

function mapRow(row) {
  const source = new Map(Object.entries(row).map(([key, value]) => [normalizeHeader(key), String(value ?? "").trim()]));
  const mapped = {};
  for (const [field, aliases] of Object.entries(ALIASES)) {
    const match = aliases.map(normalizeHeader).find((alias) => source.has(alias));
    mapped[field] = match ? source.get(match) : "";
  }
  if (!mapped.firstName && source.has("student name")) {
    const parts = source.get("student name").split(/\s+/).filter(Boolean);
    mapped.firstName = parts.shift() || "";
    mapped.lastName = parts.pop() || "";
    if (parts.length) mapped.middleName = parts.join(" ");
  }
  return mapped;
}

export function parseImportCSV(buffer) {
  return new Promise((resolve, reject) => {
    const rows = [];
    csv.parseString(buffer.toString("utf8"), { headers: true, ignoreEmpty: true, trim: true })
      .on("error", reject)
      .on("data", (row) => rows.push(mapRow(row)))
      .on("end", () => resolve(rows));
  });
}
