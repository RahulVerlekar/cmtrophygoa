import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'csv-parse/sync';
import { events } from '../public/register/events.js';

const requiredColumns = ['created_at', 'event', 'details'];
export const sheetHeaders = ['Event', 'Constituency', 'Team Name', 'Full Name', 'Phone', 'Gender', 'Age Category / Event Option'];
const eventLabels = {
  marathon: 'Marathon', cricket: 'Cricket', 'football-men': 'Football M', 'football-women': 'Football W',
  volleyball: 'Volleyball', badminton: 'Badminton', carrom: 'Carrom', 'group-dance': 'Group Dance',
  fugdi: 'Fugdi', 'ghumat-aarti-men': 'Ghumat Aarti M', 'ghumat-aarti-women': 'Ghumat Aarti W',
  'street-play': 'Street Play', 'solo-singing': 'Solo Singing', rangoli: 'Rangoli', painting: 'Painting',
  'street-play-state': 'Street Play', 'volleyball-women': 'Volleyball W', 'cricket-women': 'Cricket W',
  yogasana: 'Yogasana', 'short-film': 'Short Film', 'reel-making': 'Reel Making'
};
const genderSuffixed = new Set(['badminton', 'carrom']);
const genderShown = new Set(['badminton', 'carrom', 'rangoli']);
const eventOrder = Object.keys(events);
const genderOrder = { Male: 0, Female: 1 };

const text = (value) => value == null ? '' : String(value).trim();

function eventLabel(event, gender) {
  if (!genderSuffixed.has(event)) return eventLabels[event];
  return `${eventLabels[event]} ${gender === 'Male' ? 'M' : gender === 'Female' ? 'W' : ''}`.trim();
}

export function constituencySheets(csv) {
  let rows;
  try {
    rows = parse(csv, { bom: true, skip_empty_lines: true });
  } catch (error) {
    if (error.code?.startsWith('CSV_')) throw new Error(`Could not parse the CSV (${error.code}).`);
    throw error;
  }
  const headers = rows.shift();
  if (!headers || requiredColumns.some((column) => !headers.includes(column))) {
    throw new Error('The CSV must have all registration table columns.');
  }
  const indices = Object.fromEntries(headers.map((header, index) => [header, index]));
  const entries = [];
  for (const [index, row] of rows.entries()) {
    const rowNumber = index + 2;
    const event = row[indices.event];
    const time = Date.parse(row[indices.created_at]);
    if (!Object.hasOwn(events, event)) throw new Error(`CSV row ${rowNumber} has an unrecognized event.`);
    if (!Number.isFinite(time)) throw new Error(`CSV row ${rowNumber} has an invalid creation timestamp.`);
    let details;
    try {
      details = JSON.parse(row[indices.details]);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new Error(`CSV row ${rowNumber} has invalid details JSON.`);
    }
    const person = Array.isArray(details?.participants) ? details.participants[0] : null;
    const constituency = (event === 'street-play' || event === 'street-play-state') && details.eventOption === 'Intercollege'
      ? text(details.collegeConstituency) : text(person?.constituency);
    if (!person || typeof person !== 'object' || !constituency) {
      throw new Error(`CSV row ${rowNumber} has no primary participant with a constituency.`);
    }
    const gender = text(person.gender);
    entries.push({
      constituency,
      event,
      gender,
      time,
      values: [
        eventLabel(event, gender), constituency, text(details.teamName), text(person.fullName),
        text(person.phone), genderShown.has(event) ? gender : '', text(person.ageCategory) || text(details.eventOption)
      ]
    });
  }
  entries.sort((a, b) => eventOrder.indexOf(a.event) - eventOrder.indexOf(b.event) ||
    (genderOrder[a.gender] ?? 2) - (genderOrder[b.gender] ?? 2) || a.time - b.time);
  const sheets = new Map();
  for (const entry of entries) {
    if (!sheets.has(entry.constituency)) sheets.set(entry.constituency, [sheetHeaders]);
    sheets.get(entry.constituency).push(entry.values);
  }
  return new Map([...sheets].sort(([a], [b]) => a.localeCompare(b, 'en')));
}

// Prefix formula-like values so spreadsheet apps treat them as text.
const csvCell = (value) => {
  const safe = /^[=+@-]/.test(value) && !/^\+?\d[\d\s-]*$/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
export const toCsv = (rows) => `${rows.map((row) => row.map(csvCell).join(',')).join('\n')}\n`;
export const fileName = (constituency) => `${constituency.replace(/[^A-Za-z0-9 ._-]/g, '_')}.csv`;

async function main() {
  const [csvPath, outputDirectory, ...extra] = process.argv.slice(2);
  if (!csvPath || !outputDirectory || extra.length) {
    throw new Error('Usage: node scripts/generate-constituency-sheets.mjs <export.csv> <output-directory>');
  }
  const sheets = constituencySheets(await readFile(csvPath, 'utf8'));
  if (!sheets.size) throw new Error('The CSV contains no registrations; no files were written.');
  await mkdir(outputDirectory, { recursive: true });
  for (const [constituency, rows] of sheets) {
    await writeFile(join(outputDirectory, fileName(constituency)), toCsv(rows));
    console.log(`${constituency}: ${rows.length - 1} registrations`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
