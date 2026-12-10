import { describe, expect, it } from 'vitest';
import type { Member, Relationship } from '@familytree/shared';
import { formatGedcomDate, toGedcom } from './gedcom';

let counter = 0;
const person = (overrides: Partial<Member>): Member => ({
  id: `m${++counter}`.padStart(8, '0'),
  familyId: 'family',
  firstName: 'First',
  lastName: null,
  maidenName: null,
  gender: 'UNKNOWN',
  birthDate: null,
  birthYear: null,
  birthPlace: null,
  deathDate: null,
  deathYear: null,
  deathPlace: null,
  isLiving: true,
  notes: null,
  isFounder: false,
  isPlaceholder: false,
  createdAt: new Date(2026, 0, 1, 0, 0, counter).toISOString(),
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const link = (
  type: Relationship['type'],
  fromId: string,
  toId: string,
  extra: Partial<Relationship> = {},
): Relationship => ({
  id: `r${++counter}`,
  familyId: 'family',
  type,
  fromId,
  toId,
  parentalType: type === 'PARENT_CHILD' ? 'BIOLOGICAL' : null,
  partnerStatus: type === 'PARTNERSHIP' ? 'MARRIED' : null,
  startDate: null,
  endDate: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...extra,
});

const longNote = `${'word '.repeat(80)}end`;

const dad = person({
  firstName: 'Anton',
  lastName: 'Novak',
  gender: 'MALE',
  birthDate: '1950-03-12',
  birthPlace: 'Zagreb',
  notes: `Line one\nLine two with an @ sign\n${longNote}`,
});
const mum = person({
  firstName: 'Marija',
  lastName: 'Novak',
  maidenName: 'Horvat',
  gender: 'FEMALE',
  birthDate: '1952-07-01',
  isLiving: false,
  deathDate: '2020-01-02',
  deathPlace: 'Split',
});
const kid = person({ firstName: 'Ivan', lastName: 'Novak', gender: 'MALE' });
const adopted = person({ firstName: 'Petra', gender: 'FEMALE', isLiving: false });
const stepKid = person({ firstName: 'Luka', gender: 'MALE' });
const ex = person({ firstName: 'Eva', lastName: 'Kovač', gender: 'FEMALE' });
const placeholder = person({ firstName: 'Unknown', isPlaceholder: true });
const sibling = person({ firstName: 'Sibling' });

const members = [dad, mum, kid, adopted, stepKid, ex, placeholder, sibling];
const relationships = [
  link('PARTNERSHIP', dad.id, mum.id, { startDate: '1975-06-20' }),
  link('PARTNERSHIP', dad.id, ex.id, {
    partnerStatus: 'DIVORCED',
    startDate: '1970-01-01',
    endDate: '1974-05-05',
  }),
  link('PARENT_CHILD', dad.id, kid.id),
  link('PARENT_CHILD', mum.id, kid.id),
  link('PARENT_CHILD', dad.id, adopted.id, { parentalType: 'ADOPTIVE' }),
  link('PARENT_CHILD', dad.id, stepKid.id, { parentalType: 'STEP' }),
  link('PARENT_CHILD', placeholder.id, sibling.id),
];

const output = toGedcom({
  familyName: 'The Novaks',
  members,
  relationships,
  exportedAt: new Date('2026-12-09T14:05:09Z'),
  appVersion: '1.0.0',
});
const lines = output.split('\r\n');

/** Lines belonging to the level-0 record that starts with `header`. */
const record = (header: RegExp) => {
  const start = lines.findIndex((line) => header.test(line));
  expect(start, `record ${header} not found`).toBeGreaterThanOrEqual(0);
  const end = lines.findIndex((line, index) => index > start && line.startsWith('0 '));
  return lines.slice(start, end);
};

const idOf = (member: Member) => `@I${members.indexOf(member) + 1}@`;

/** Reads a NOTE back the way a GEDCOM parser does: CONT starts a new line, CONC continues one. */
const readNote = (recordLines: string[]) => {
  const start = recordLines.findIndex((line) => line.startsWith('1 NOTE '));
  let text = recordLines[start]!.slice('1 NOTE '.length);
  for (const line of recordLines.slice(start + 1)) {
    if (line.startsWith('2 CONT')) text += `\n${line.slice('2 CONT '.length)}`;
    else if (line.startsWith('2 CONC ')) text += line.slice('2 CONC '.length);
    else break;
  }
  return text.replace(/@@/g, '@');
};

const familyRecords = lines
  .join('\n')
  .split(/\n(?=0 )/)
  .filter((chunk) => /^0 @F\d+@ FAM/.test(chunk))
  .map((chunk) => chunk.split('\n'));

/** The FAM record that contains all of the given lines. */
const familyWith = (...needles: string[]) => {
  const found = familyRecords.find((family) => needles.every((needle) => family.includes(needle)));
  expect(found, `no family with ${needles.join(', ')}`).toBeDefined();
  return found!;
};

describe('formatGedcomDate', () => {
  it('uses day, upper-case month and year', () => {
    expect(formatGedcomDate('1950-03-12')).toBe('12 MAR 1950');
    expect(formatGedcomDate('0950-12-01')).toBe('1 DEC 950');
  });
});

describe('toGedcom', () => {
  it('has a GEDCOM 5.5.1 header and trailer with CRLF line endings', () => {
    expect(output.startsWith('0 HEAD\r\n')).toBe(true);
    expect(output.endsWith('0 TRLR\r\n')).toBe(true);
    expect(lines).toContain('2 VERS 5.5.1');
    expect(lines).toContain('1 CHAR UTF-8');
    expect(lines).toContain('1 DATE 9 DEC 2026');
    expect(lines).toContain('2 TIME 14:05:09');
    expect(output).not.toMatch(/(?<!\r)\n/);
  });

  it('writes one INDI per member and keeps every line within 255 characters', () => {
    expect(lines.filter((line) => /^0 @I\d+@ INDI$/.test(line))).toHaveLength(members.length);
    expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(255);
  });

  it('only points at records that exist', () => {
    const defined = new Set(lines.flatMap((line) => line.match(/^0 (@\w+@) \w+$/)?.slice(1) ?? []));
    const pointers = lines.flatMap((line) =>
      /^\d+ (FAMC|FAMS|HUSB|WIFE|CHIL|SUBM) (@\w+@)$/.test(line) ? [line.split(' ')[2]!] : [],
    );
    expect(pointers.length).toBeGreaterThan(0);
    for (const pointer of pointers) expect(defined.has(pointer), pointer).toBe(true);
  });

  it('writes names, maiden names, sex and life events', () => {
    const mumRecord = record(new RegExp(`^0 ${idOf(mum)} INDI`));
    expect(mumRecord).toContain('1 NAME Marija /Novak/');
    expect(mumRecord).toContain('1 NAME Marija /Horvat/');
    expect(mumRecord).toContain('2 TYPE maiden');
    expect(mumRecord).toContain('1 SEX F');
    expect(mumRecord.join('\n')).toMatch(/1 BIRT\n2 DATE 1 JUL 1952/);
    expect(mumRecord.join('\n')).toMatch(/1 DEAT\n2 DATE 2 JAN 2020\n2 PLAC Split/);

    const dadRecord = record(new RegExp(`^0 ${idOf(dad)} INDI`));
    expect(dadRecord.join('\n')).toMatch(/1 BIRT\n2 DATE 12 MAR 1950\n2 PLAC Zagreb/);
    expect(dadRecord).toContain('1 SEX M');

    expect(record(new RegExp(`^0 ${idOf(adopted)} INDI`))).toContain('1 DEAT Y');
    expect(record(new RegExp(`^0 ${idOf(kid)} INDI`)).join('\n')).not.toContain('DEAT');
    expect(record(new RegExp(`^0 ${idOf(placeholder)} INDI`))).toContain('1 NAME Unknown //');
  });

  it('escapes @ and continues multi-line and long notes with CONT and CONC', () => {
    const dadRecord = record(new RegExp(`^0 ${idOf(dad)} INDI`));
    expect(dadRecord).toContain('1 NOTE Line one');
    expect(dadRecord).toContain('2 CONT Line two with an @@ sign');
    expect(dadRecord.some((line) => line.startsWith('2 CONC '))).toBe(true);
    expect(readNote(dadRecord)).toBe(dad.notes);
  });

  it('turns partnerships into families with husband, wife, children and marriage events', () => {
    const family = familyWith(`1 HUSB ${idOf(dad)}`, `1 WIFE ${idOf(mum)}`);
    expect(family).toContain(`1 CHIL ${idOf(kid)}`);
    expect(family.join('\n')).toMatch(/1 MARR\n2 DATE 20 JUN 1975/);
    expect(family.join('\n')).not.toContain('1 DIV');
  });

  it('records divorces with their dates', () => {
    const family = familyWith(`1 HUSB ${idOf(dad)}`, `1 WIFE ${idOf(ex)}`).join('\n');
    expect(family).toMatch(/1 MARR\n2 DATE 1 JAN 1970/);
    expect(family).toMatch(/1 DIV\n2 DATE 5 MAY 1974/);
  });

  it('marks adoptive links with PEDI and puts them in a single-parent family', () => {
    const adoptedRecord = record(new RegExp(`^0 ${idOf(adopted)} INDI`));
    const famcIndex = adoptedRecord.findIndex((line) => line.startsWith('1 FAMC'));
    expect(famcIndex).toBeGreaterThan(-1);
    expect(adoptedRecord[famcIndex + 1]).toBe('2 PEDI adopted');

    const familyId = adoptedRecord[famcIndex]!.split(' ')[2]!;
    const family = record(new RegExp(`^0 ${familyId} FAM$`));
    expect(family).toContain(`1 HUSB ${idOf(dad)}`);
    expect(family.some((line) => line.startsWith('1 WIFE'))).toBe(false);
  });

  it('omits step-parent links, which GEDCOM cannot express', () => {
    expect(
      record(new RegExp(`^0 ${idOf(stepKid)} INDI`)).some((line) => line.includes('FAMC')),
    ).toBe(false);
  });

  it('keeps siblings of an unknown parent together through the placeholder', () => {
    const siblingRecord = record(new RegExp(`^0 ${idOf(sibling)} INDI`));
    const familyId = siblingRecord.find((line) => line.startsWith('1 FAMC'))!.split(' ')[2]!;
    expect(record(new RegExp(`^0 ${familyId} FAM$`))).toContain(`1 HUSB ${idOf(placeholder)}`);
  });

  it('is deterministic', () => {
    const again = toGedcom({
      familyName: 'The Novaks',
      members: [...members].reverse(),
      relationships: [...relationships].reverse(),
      exportedAt: new Date('2026-12-09T14:05:09Z'),
      appVersion: '1.0.0',
    });
    expect(again).toBe(output);
  });
});

describe('toGedcom with years only', () => {
  const eve = person({ firstName: 'Eve', birthYear: 1923, isLiving: false, deathYear: 1999 });
  const kai = person({ firstName: 'Kai', birthYear: 1990, birthPlace: 'Graz' });
  const text = toGedcom({
    familyName: 'Years',
    members: [eve, kai],
    relationships: [],
    exportedAt: new Date('2026-12-09T14:05:09Z'),
    appVersion: '1.0.0',
  }).replace(/\r\n/g, '\n');

  it('writes a bare year as the date of the event', () => {
    expect(text).toContain('1 BIRT\n2 DATE 1923\n1 DEAT\n2 DATE 1999\n');
  });

  it('keeps the place next to a year', () => {
    expect(text).toContain('1 BIRT\n2 DATE 1990\n2 PLAC Graz\n');
  });
});
