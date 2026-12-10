import type { Gender, Member, Relationship } from '@familytree/shared';

export interface GedcomInput {
  familyName: string;
  members: Member[];
  relationships: Relationship[];
  exportedAt: Date;
  appVersion: string;
}

type Pedigree = 'birth' | 'adopted' | 'foster';

interface FamilyRecord {
  partners: string[];
  partnership: Relationship | undefined;
  children: { id: string; pedigree: Pedigree }[];
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MAX_VALUE_LENGTH = 200;
const PEDIGREE_BY_PARENTAL_TYPE = {
  BIOLOGICAL: 'birth',
  ADOPTIVE: 'adopted',
  FOSTER: 'foster',
} as const;

/** 1950-03-12 → "12 MAR 1950" */
export function formatGedcomDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return `${day} ${MONTHS[(month ?? 1) - 1]} ${year}`;
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const sanitize = (value: string) =>
  // eslint-disable-next-line no-control-regex
  value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/@/g, '@@');

const namePart = (value: string | null | undefined) =>
  sanitize(value ?? '')
    .replace(/\//g, ' ')
    .trim();

/** Cuts at most `limit` characters, avoiding a cut next to a space (which readers may trim). */
function splitValue(value: string, limit = MAX_VALUE_LENGTH): string[] {
  const characters = Array.from(value);
  const parts: string[] = [];
  let start = 0;
  while (characters.length - start > limit) {
    let end = start + limit;
    for (let candidate = end; candidate > start + limit / 2; candidate--) {
      if (characters[candidate - 1] !== ' ' && characters[candidate] !== ' ') {
        end = candidate;
        break;
      }
    }
    parts.push(characters.slice(start, end).join(''));
    start = end;
  }
  parts.push(characters.slice(start).join(''));
  return parts;
}

class GedcomWriter {
  readonly lines: string[] = [];

  record(level: number, tag: string, value?: string) {
    this.lines.push(value ? `${level} ${tag} ${value}` : `${level} ${tag}`);
  }

  recordWithId(id: string, tag: string) {
    this.lines.push(`0 ${id} ${tag}`);
  }

  /** Writes free text, continuing over several lines with CONT (new line) and CONC (long line). */
  text(level: number, tag: string, raw: string) {
    sanitize(raw)
      .split(/\r\n|\r|\n/)
      .forEach((line, lineIndex) => {
        splitValue(line).forEach((part, partIndex) => {
          if (lineIndex === 0 && partIndex === 0) this.record(level, tag, part);
          else if (partIndex === 0) this.record(level + 1, 'CONT', part);
          else this.record(level + 1, 'CONC', part);
        });
      });
  }

  event(
    level: number,
    tag: string,
    details: { date?: string | null; year?: number | null; place?: string | null; flag?: boolean },
  ) {
    if (!details.date && !details.year && !details.place) {
      this.record(level, tag, details.flag ? 'Y' : undefined);
      return;
    }
    this.record(level, tag);
    if (details.date) this.record(level + 1, 'DATE', formatGedcomDate(details.date));
    else if (details.year) this.record(level + 1, 'DATE', String(details.year));
    if (details.place) this.text(level + 1, 'PLAC', details.place);
  }
}

/** GEDCOM 5.5.1 only knows husband and wife; same-sex and unknown-gender couples keep id order. */
function assignSpouses(
  partners: string[],
  genderOf: (id: string) => Gender,
): { husband?: string; wife?: string } {
  const [a, b] = partners;
  if (a === undefined) return {};
  if (b === undefined) return genderOf(a) === 'FEMALE' ? { wife: a } : { husband: a };
  if (genderOf(a) === 'FEMALE' && genderOf(b) !== 'FEMALE') return { husband: b, wife: a };
  if (genderOf(b) === 'MALE' && genderOf(a) !== 'MALE') return { husband: b, wife: a };
  return { husband: a, wife: b };
}

/**
 * Serialises one family as GEDCOM 5.5.1 (UTF-8). Partnerships become FAM records, children join
 * the FAM of their parents; adoptive and foster links carry a PEDI tag. Step-parent links have no
 * GEDCOM equivalent and are omitted.
 */
export function toGedcom(input: GedcomInput): string {
  const members = [...input.members].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || compare(a.id, b.id),
  );
  const memberIndex = new Map(members.map((member, index) => [member.id, index]));
  const memberById = new Map(members.map((member) => [member.id, member]));
  const individualId = (id: string) => `@I${(memberIndex.get(id) ?? 0) + 1}@`;
  const byIndex = (a: string, b: string) => (memberIndex.get(a) ?? 0) - (memberIndex.get(b) ?? 0);

  const families = new Map<string, FamilyRecord>();
  const familyFor = (partners: string[]) => {
    const sorted = [...partners].sort(byIndex);
    const key = sorted.join('+');
    let record = families.get(key);
    if (!record) {
      record = { partners: sorted, partnership: undefined, children: [] };
      families.set(key, record);
    }
    return record;
  };

  for (const relationship of input.relationships) {
    if (relationship.type !== 'PARTNERSHIP') continue;
    if (!memberById.has(relationship.fromId) || !memberById.has(relationship.toId)) continue;
    familyFor([relationship.fromId, relationship.toId]).partnership = relationship;
  }

  for (const child of members) {
    const links = input.relationships.filter(
      (relationship) =>
        relationship.type === 'PARENT_CHILD' &&
        relationship.toId === child.id &&
        relationship.parentalType !== 'STEP' &&
        memberById.has(relationship.fromId),
    );
    for (const parentalType of ['BIOLOGICAL', 'ADOPTIVE', 'FOSTER'] as const) {
      const parents = links
        .filter((link) => link.parentalType === parentalType)
        .map((link) => link.fromId)
        .sort(byIndex);
      for (let index = 0; index < parents.length; index += 2) {
        familyFor(parents.slice(index, index + 2)).children.push({
          id: child.id,
          pedigree: PEDIGREE_BY_PARENTAL_TYPE[parentalType],
        });
      }
    }
  }

  const sortKey = (record: FamilyRecord) =>
    record.partners.map((id) => String(memberIndex.get(id) ?? 0).padStart(9, '0')).join('-');
  const orderedFamilies = [...families.values()].sort((a, b) => compare(sortKey(a), sortKey(b)));
  const familyIds = new Map(orderedFamilies.map((record, index) => [record, `@F${index + 1}@`]));

  const spouseOf = new Map<string, string[]>();
  const childOf = new Map<string, { familyId: string; pedigree: Pedigree }[]>();
  for (const record of orderedFamilies) {
    const familyId = familyIds.get(record)!;
    for (const partner of record.partners) {
      spouseOf.set(partner, [...(spouseOf.get(partner) ?? []), familyId]);
    }
    for (const child of record.children) {
      childOf.set(child.id, [
        ...(childOf.get(child.id) ?? []),
        { familyId, pedigree: child.pedigree },
      ]);
    }
  }

  const out = new GedcomWriter();
  const exportedAt = input.exportedAt;

  out.record(0, 'HEAD');
  out.record(1, 'SOUR', 'FamilyTree');
  out.record(2, 'NAME', 'FamilyTree');
  out.record(2, 'VERS', input.appVersion);
  out.record(1, 'DEST', 'ANY');
  out.record(1, 'DATE', formatGedcomDate(exportedAt.toISOString().slice(0, 10)));
  out.record(2, 'TIME', exportedAt.toISOString().slice(11, 19));
  out.record(1, 'SUBM', '@SUBM@');
  out.record(1, 'GEDC');
  out.record(2, 'VERS', '5.5.1');
  out.record(2, 'FORM', 'LINEAGE-LINKED');
  out.record(1, 'CHAR', 'UTF-8');
  out.text(1, 'NOTE', `Family: ${input.familyName}`);
  out.recordWithId('@SUBM@', 'SUBM');
  out.record(1, 'NAME', 'FamilyTree');

  for (const member of members) {
    out.recordWithId(individualId(member.id), 'INDI');
    out.record(1, 'NAME', `${namePart(member.firstName)} /${namePart(member.lastName)}/`);
    out.record(2, 'GIVN', namePart(member.firstName));
    if (member.lastName) out.record(2, 'SURN', namePart(member.lastName));
    if (member.maidenName) {
      out.record(1, 'NAME', `${namePart(member.firstName)} /${namePart(member.maidenName)}/`);
      out.record(2, 'TYPE', 'maiden');
      out.record(2, 'GIVN', namePart(member.firstName));
      out.record(2, 'SURN', namePart(member.maidenName));
    }
    out.record(1, 'SEX', member.gender === 'MALE' ? 'M' : member.gender === 'FEMALE' ? 'F' : 'U');
    if (member.birthDate || member.birthYear || member.birthPlace) {
      out.event(1, 'BIRT', {
        date: member.birthDate,
        year: member.birthYear,
        place: member.birthPlace,
      });
    }
    if (!member.isLiving || member.deathDate || member.deathYear || member.deathPlace) {
      out.event(1, 'DEAT', {
        date: member.deathDate,
        year: member.deathYear,
        place: member.deathPlace,
        flag: true,
      });
    }
    for (const link of childOf.get(member.id) ?? []) {
      out.record(1, 'FAMC', link.familyId);
      if (link.pedigree !== 'birth') out.record(2, 'PEDI', link.pedigree);
    }
    for (const familyId of spouseOf.get(member.id) ?? []) out.record(1, 'FAMS', familyId);
    if (member.notes) out.text(1, 'NOTE', member.notes);
  }

  for (const record of orderedFamilies) {
    out.recordWithId(familyIds.get(record)!, 'FAM');
    const { husband, wife } = assignSpouses(
      record.partners,
      (id) => memberById.get(id)?.gender ?? 'UNKNOWN',
    );
    if (husband) out.record(1, 'HUSB', individualId(husband));
    if (wife) out.record(1, 'WIFE', individualId(wife));
    for (const child of [...record.children].sort((a, b) => byIndex(a.id, b.id))) {
      out.record(1, 'CHIL', individualId(child.id));
    }
    const partnership = record.partnership;
    if (partnership && partnership.partnerStatus !== 'PARTNERED') {
      out.event(1, 'MARR', { date: partnership.startDate, flag: true });
      if (partnership.partnerStatus === 'DIVORCED') {
        out.event(1, 'DIV', { date: partnership.endDate, flag: true });
      } else if (partnership.partnerStatus === 'SEPARATED') {
        out.record(1, 'EVEN');
        out.record(2, 'TYPE', 'Separation');
        if (partnership.endDate) out.record(2, 'DATE', formatGedcomDate(partnership.endDate));
      }
    }
  }

  out.record(0, 'TRLR');
  return `${out.lines.join('\r\n')}\r\n`;
}
