import test from 'node:test';
import assert from 'node:assert/strict';
import { constituencySheets, sheetHeaders, toCsv } from '../scripts/generate-constituency-sheets.mjs';

const headers = ['registration_number', 'created_at', 'category', 'event', 'details'];
const registration = (number, createdAt, event, details) => [number, createdAt, 'Sports', event, JSON.stringify(details)];
const csv = (rows) => [headers, ...rows]
  .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','))
  .join('\r\n');
const person = (fullName, constituency, extra = {}) => ({ fullName, constituency, phone: '9999999999', ...extra });

test('builds one row per registration from the primary participant, grouped by constituency in sheet order', () => {
  const sheets = constituencySheets(csv([
    registration('CM-1', '2026-11-16T10:00:00Z', 'badminton', { participants: [person('Woman', 'Bicholim', { gender: 'Female', ageCategory: '16–30' })] }),
    registration('CM-2', '2026-11-16T09:00:00Z', 'badminton', { participants: [person('Man', 'Bicholim', { gender: 'Male', ageCategory: '31–50' })] }),
    registration('CM-3', '2026-11-16T08:00:00Z', 'cricket', { teamName: 'Tigers', participants: [person('Captain', 'Bicholim', { gender: 'Male' }), person('Player', 'Aldona')] }),
    registration('CM-4', '2026-11-16T08:30:00Z', 'rangoli', { eventOption: 'Creative (Portrait)', participants: [person('Artist', 'Aldona', { gender: 'Female' })] }),
    registration('CM-5', '2026-11-16T08:40:00Z', 'ghumat-aarti-women', { teamName: 'Aarti', participants: [person('Leader', 'Bicholim')] })
  ]));
  assert.deepEqual([...sheets.keys()], ['Aldona', 'Bicholim']);
  assert.deepEqual(sheets.get('Aldona'), [
    sheetHeaders,
    ['Rangoli', 'Aldona', '', 'Artist', '9999999999', 'Female', 'Creative (Portrait)']
  ]);
  assert.deepEqual(sheets.get('Bicholim').slice(1), [
    ['Cricket', 'Bicholim', 'Tigers', 'Captain', '9999999999', '', ''],
    ['Badminton M', 'Bicholim', '', 'Man', '9999999999', 'Male', '31–50'],
    ['Badminton W', 'Bicholim', '', 'Woman', '9999999999', 'Female', '16–30'],
    ['Ghumat Aarti W', 'Bicholim', 'Aarti', 'Leader', '9999999999', '', '']
  ]);
});

test('rejects invalid exports and quotes or neutralises unsafe CSV values', () => {
  assert.throws(() => constituencySheets('a,b\n1,2'), /registration table columns/);
  assert.throws(() => constituencySheets(csv([registration('CM-1', 'bad', 'cricket', { participants: [person('A', 'Aldona')] })])), /invalid creation timestamp/);
  assert.throws(() => constituencySheets(csv([registration('CM-1', '2026-11-16T10:00:00Z', 'cricket', { participants: [{ fullName: 'A' }] })])), /no primary participant/);
  assert.equal(toCsv([['=SUM(1)', 'A, "B"', '+91 98765 43210']]), "'=SUM(1),\"A, \"\"B\"\"\",+91 98765 43210\n");
});

test('groups state intercollege entries by college constituency', () => {
  const sheets = constituencySheets(csv([
    registration('CM-1', '2026-12-01T08:00:00Z', 'street-play-state', {
      eventOption: 'Intercollege', collegeConstituency: 'Panaji', teamName: 'Players',
      participants: [{ fullName: 'Captain', phone: '9999999999' }]
    })
  ]));
  assert.deepEqual(sheets.get('Panaji')[1], ['Street Play', 'Panaji', 'Players', 'Captain', '9999999999', '', 'Intercollege']);
});
