import csv from "fast-csv";
import { inflateRawSync } from "node:zlib";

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
  // Canonicalize headers so camelCase, spaces, underscores and punctuation match.
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function decodeXml(value = "") {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, entity) => {
    const key = entity.toLowerCase();
    if (key === "amp") return "&";
    if (key === "lt") return "<";
    if (key === "gt") return ">";
    if (key === "quot") return '"';
    if (key === "apos") return "'";
    if (key.startsWith("#x")) return String.fromCodePoint(parseInt(key.slice(2), 16));
    if (key.startsWith("#")) return String.fromCodePoint(parseInt(key.slice(1), 10));
    return _;
  });
}

function excelSerialToISO(value) {
  const raw = String(value || "").trim();
  if (!/^[0-9]{1,6}(\.[0-9]+)?$/.test(raw)) return raw;
  const serial = Number(raw);
  if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) return raw;
  const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
  return Number.isNaN(date.getTime()) ? raw : date.toISOString().slice(0, 10);
}

function mapRow(row, customMapping = {}) {
  const source = new Map(Object.entries(row).map(([key, value]) => [normalizeHeader(key), String(value ?? "").trim()]));
  const mapped = {};
  for (const [field, aliases] of Object.entries(ALIASES)) {
    const selectedHeader = customMapping[field];
    const selectedKey = selectedHeader ? normalizeHeader(selectedHeader) : null;
    const match = selectedKey && source.has(selectedKey)
      ? selectedKey
      : aliases.map(normalizeHeader).find((alias) => source.has(alias));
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

export function parseImportCSV(buffer, customMapping = {}) {
  return new Promise((resolve, reject) => {
    const rows = [];
    csv.parseString(buffer.toString("utf8").replace(/^\uFEFF/, ""), { headers: true, ignoreEmpty: true, trim: true })
      .on("error", reject)
      .on("data", (row) => rows.push({ ...mapRow(row, customMapping), __sourceHeaders: Object.keys(row) }))
      .on("end", () => resolve(rows));
  });
}

// Small, dependency-free XLSX reader. XLSX is a ZIP package containing XML files.
function unzipEntries(buffer) {
  const eocdSignature = 0x06054b50;
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === eocdSignature) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("This is not a valid XLSX workbook.");
  const count = buffer.readUInt16LE(eocd + 10);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  const entries = new Map();
  let offset = centralOffset;
  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error("The Excel workbook directory is invalid.");
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString("utf8", offset + 46, offset + 46 + nameLength);
    if (!name.endsWith("/")) {
      if (buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error("The Excel workbook entry is invalid.");
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
      let data;
      if (method === 0) data = compressed;
      else if (method === 8) data = inflateRawSync(compressed, { maxOutputLength: 20 * 1024 * 1024 });
      else throw new Error("This Excel workbook uses an unsupported compression method.");
      if (data.length > 20 * 1024 * 1024) throw new Error("An Excel workbook entry is too large.");
      entries.set(name, data.toString("utf8"));
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function columnIndex(reference) {
  const letters = String(reference || "").replace(/[0-9]/g, "").toUpperCase();
  let index = 0;
  for (const char of letters) index = index * 26 + char.charCodeAt(0) - 64;
  return index - 1;
}

function parseSharedStrings(xml = "") {
  return [...xml.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map((match) =>
    [...match[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((item) => decodeXml(item[1])).join("")
  );
}

function parseWorksheet(xml, sharedStrings) {
  const output = [];
  for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2];
      const ref = attrs.match(/\br="([^"]+)"/)?.[1];
      const type = attrs.match(/\bt="([^"]+)"/)?.[1];
      const raw = body.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "";
      const inline = [...body.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decodeXml(m[1])).join("");
      const value = type === "s" ? (sharedStrings[Number(raw)] ?? "") : type === "inlineStr" ? inline : decodeXml(raw);
      if (ref) cells[columnIndex(ref)] = value;
    }
    output.push(cells);
  }
  return output;
}

export function parseImportXLSX(buffer, customMapping = {}) {
  const entries = unzipEntries(buffer);
  const workbook = entries.get("xl/workbook.xml");
  if (!workbook) throw new Error("The Excel workbook does not contain a readable workbook.");
  const rels = entries.get("xl/_rels/workbook.xml.rels") || "";
  const relationships = [...rels.matchAll(/<Relationship\b([^>]*)\/>/g)].map((match) => ({
    id: match[1].match(/\bId="([^"]+)"/)?.[1],
    target: match[1].match(/\bTarget="([^"]+)"/)?.[1],
  }));
  const sharedStrings = parseSharedStrings(entries.get("xl/sharedStrings.xml") || "");
  const sheets = [...workbook.matchAll(/<sheet\b([^>]*)\/>/g)];
  if (!sheets.length) throw new Error("No worksheets were found in this Excel workbook.");
  const output = [];
  for (const sheet of sheets) {
    const name = decodeXml(sheet[1].match(/\bname="([^"]+)"/)?.[1] || "");
    const relationId = sheet[1].match(/\br:id="([^"]+)"/)?.[1];
    const target = relationships.find((item) => item.id === relationId)?.target;
    if (!target) continue;
    const worksheetPath = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
    const worksheet = entries.get(worksheetPath);
    if (!worksheet) continue;
    const grid = parseWorksheet(worksheet, sharedStrings).filter((row) => row.some((value) => String(value ?? "").trim() !== ""));
    if (grid.length < 2) continue;
    const headers = grid[0].map((value) => String(value ?? "").trim());
    if (!headers.some(Boolean)) continue;
    for (const cells of grid.slice(1)) {
      const row = {};
      headers.forEach((header, index) => { if (header) row[header] = cells[index] ?? ""; });
      const dateAliases = ALIASES.dateOfBirth.map(normalizeHeader);
      const selectedDateHeader = customMapping.dateOfBirth ? normalizeHeader(customMapping.dateOfBirth) : normalizeHeader(headers.find((header) => dateAliases.includes(normalizeHeader(header))) || "");
      const dateColumn = headers.find((header) => normalizeHeader(header) === selectedDateHeader);
      if (dateColumn && row[dateColumn] !== undefined) row[dateColumn] = excelSerialToISO(row[dateColumn]);
      output.push({ ...mapRow(row, customMapping), className: mapRow(row, customMapping).className || name, __sourceHeaders: headers });
    }
  }
  return output;
}

function extractWordText(xml = "") {
  return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
    .map((match) => decodeXml(match[1]))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function splitStudentName(value) {
  const parts = String(value || "").trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts.shift() || "",
    middleName: parts.length > 1 ? parts.slice(0, -1).join(" ") : "",
    lastName: parts.length ? parts[parts.length - 1] : "",
  };
}

// DOCX registers commonly use one table per class, with the class heading
// in the document paragraph immediately before its table.
export function parseImportDOCX(buffer) {
  const entries = unzipEntries(buffer);
  const document = entries.get("word/document.xml");
  if (!document) throw new Error("The Word document does not contain a readable document body.");

  const classNames = [...document.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)]
    .map((match) => extractWordText(match[1]))
    .map((text) => text.match(/\b(PRIMARY|NURSERY|KG|JSS|SSS)\s*[:\-]?\s*([0-9]+[A-Z]?)\b/i))
    .filter(Boolean)
    .map((match) => match[1].toUpperCase() + " " + match[2].toUpperCase());

  const tables = [...document.matchAll(/<w:tbl\b[^>]*>([\s\S]*?)<\/w:tbl>/g)];
  if (!tables.length) {
    throw new Error("No student tables were found. Use a Word document with class headings and student-name tables.");
  }

  const rows = [];
  tables.forEach((tableMatch, tableIndex) => {
    const className = classNames[tableIndex] || "";
    const tableRows = [...tableMatch[1].matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)];
    for (const rowMatch of tableRows) {
      const cells = [...rowMatch[1].matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g)]
        .map((cell) => extractWordText(cell[1]));
      if (!cells.length) continue;
      const candidate = cells.length > 1 ? cells.slice(1).find(Boolean) || "" : cells[0];
      if (!candidate || /^(NAMES?|STUDENT NAME)$/i.test(candidate)) continue;
      if (/^(SN|S\.?N\.?|NO\.?|SERIAL)$/i.test(cells[0] || "")) continue;
      const name = candidate.replace(/^\d+\s*[.)-]?\s*/, "").trim();
      if (!name || !/[A-Za-zÀ-ÿ]/.test(name)) continue;
      const nameParts = splitStudentName(name);
      if (nameParts.firstName.length < 2 || nameParts.lastName.length < 2) continue;
      rows.push({
        ...nameParts,
        admissionNumber: "",
        gender: "",
        dateOfBirth: "",
        className,
        phone: "",
        email: "",
        __sourceHeaders: ["Student name", "Class"],
      });
    }
  });

  if (!rows.length) {
    throw new Error("No student names could be extracted. Check that each class has a table with student names.");
  }
  return rows;
}

export async function parseImportFile(buffer, originalName, customMapping = {}) {
  const extension = String(originalName || "").toLowerCase().split(".").pop();
  if (extension === "csv") return parseImportCSV(buffer, customMapping);
  if (extension === "xlsx") return parseImportXLSX(buffer, customMapping);
  if (extension === "docx") return parseImportDOCX(buffer);
  throw new Error("Unsupported file type. Upload a .csv, .xlsx or .docx file. Legacy .xls files are not supported yet.");
}
