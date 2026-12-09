import type { FamilyMember } from '@familytree/shared';
import { bakerFamily, makeFixture, makeMember, parentChild, partnership } from '../test/builders';
import { layoutTree, type TreeLayout } from './layout';
import { MAX_PDF_PAGE, buildPdfGeometry, fitText, type TextMeasure } from './pdfGeometry';
import { toPdfText } from './pdfText';

const measure: TextMeasure = (text, size) => text.length * size * 0.5;

function geometryFor(members: FamilyMember[], layout: TreeLayout, title = 'The Bakers') {
  return buildPdfGeometry({
    title,
    subtitle: 'Exported on 9 December 2026',
    members,
    layout,
    measure,
  });
}

describe('buildPdfGeometry', () => {
  const { members, relationships } = bakerFamily();
  const layout = layoutTree(members, relationships);

  it('sizes the page to the diagram plus margins', () => {
    const geometry = geometryFor(members, layout);
    expect(geometry.scale).toBe(1);
    expect(geometry.page.width).toBe(layout.bounds.width + 80);
    expect(geometry.page.height).toBe(layout.bounds.height + 80 + 68);
    expect(geometry.page.orientation).toBe('landscape');
  });

  it('gives small trees a page of reasonable size and centres the diagram', () => {
    const small = makeFixture(['solo'], []);
    const smallLayout = layoutTree(small.members, small.relationships);
    const geometry = geometryFor(small.members, smallLayout);
    expect(geometry.page.width).toBe(595);
    expect(geometry.page.height).toBe(420);

    const [only] = geometry.cards;
    expect(only!.outer.x + only!.outer.width / 2).toBeCloseTo(595 / 2, 5);
  });

  it('scales down trees that would exceed the largest PDF page', () => {
    const huge: TreeLayout = {
      ...layout,
      bounds: { x: 0, y: 0, width: 40000, height: 9000 },
    };
    const geometry = geometryFor(members, huge);
    expect(geometry.scale).toBeLessThan(1);
    expect(geometry.page.width).toBeLessThanOrEqual(MAX_PDF_PAGE);
    expect(geometry.page.height).toBeLessThanOrEqual(MAX_PDF_PAGE);
    expect(geometry.page.width).toBeCloseTo(MAX_PDF_PAGE, 5);

    const tall: TreeLayout = { ...layout, bounds: { x: 0, y: 0, width: 500, height: 50000 } };
    const tallGeometry = geometryFor(members, tall);
    expect(tallGeometry.page.height).toBeCloseTo(MAX_PDF_PAGE, 5);
    expect(tallGeometry.page.orientation).toBe('portrait');
  });

  it('keeps everything inside the page, below the title', () => {
    const geometry = geometryFor(members, layout);
    for (const card of geometry.cards) {
      expect(card.outer.x).toBeGreaterThanOrEqual(40 - 1e-9);
      expect(card.outer.x + card.outer.width).toBeLessThanOrEqual(geometry.page.width - 40 + 1e-9);
      expect(card.outer.y).toBeGreaterThanOrEqual(40 + 68 - 1e-9);
      expect(card.outer.y + card.outer.height).toBeLessThanOrEqual(
        geometry.page.height - 40 + 1e-9,
      );
    }
    for (const line of geometry.lines) {
      for (const point of line.points) {
        expect(point.x).toBeGreaterThanOrEqual(0);
        expect(point.x).toBeLessThanOrEqual(geometry.page.width);
        expect(point.y).toBeLessThanOrEqual(geometry.page.height);
      }
    }
  });

  it('draws one card per member and one line per link', () => {
    const geometry = geometryFor(members, layout);
    expect(geometry.cards).toHaveLength(members.length);
    expect(geometry.lines).toHaveLength(layout.partnerLinks.length + layout.parentLinks.length);
  });

  it('writes the family name, the date and every name', () => {
    const geometry = geometryFor(members, layout);
    const texts = geometry.texts.map((text) => text.text);
    expect(texts).toContain('The Bakers');
    expect(texts).toContain('Exported on 9 December 2026');

    const arthur = geometry.cards.find((card) => card.memberId === 'arthur')!;
    const cardTexts = arthur.texts.map((text) => text.text);
    expect(cardTexts).toContain('Arthur');
    expect(cardTexts).toContain('Gen 2');
    expect(cardTexts).toContain('A');
    expect(cardTexts.some((text) => text.includes('1920'))).toBe(true);
  });

  it('draws divorced partners and non-biological parents dashed', () => {
    const geometry = geometryFor(members, layout);
    layout.partnerLinks.forEach((link, index) => {
      expect(geometry.lines[index]!.dash === null, link.id).toBe(link.status === 'MARRIED');
    });
    expect(layout.partnerLinks.some((link) => link.status === 'DIVORCED')).toBe(true);

    const step = makeFixture(['mum', 'kid'], [parentChild('mum', 'kid', 'STEP')]);
    const stepGeometry = geometryFor(step.members, layoutTree(step.members, step.relationships));
    expect(stepGeometry.lines[0]!.dash).not.toBeNull();
    expect(geometry.lines.at(-1)!.dash).toBeNull();
  });

  it('marks placeholders with a dashed border and an italic "Unknown"', () => {
    const geometry = geometryFor(members, layout);
    const unknown = geometry.cards.find((card) => card.memberId === 'unknown')!;
    expect(unknown.dash).not.toBeNull();
    const name = unknown.texts.find((text) => text.text === 'Unknown')!;
    expect(name.style).toBe('italic');
    expect(geometry.cards.find((card) => card.memberId === 'arthur')!.dash).toBeNull();
  });

  it('shortens names that do not fit and strips characters the PDF font lacks', () => {
    const long = makeMember({
      id: 'long',
      generation: 1,
      firstName: 'Đorđe Aleksandar',
      lastName: 'Petrović-Njegoš of the Very Long Name',
    });
    const fixture = { members: [long], relationships: [] };
    const geometry = geometryFor(fixture.members, layoutTree(fixture.members, []));
    const name = geometry.cards[0]!.texts.find((text) => text.text.startsWith('Djordje'))!;
    expect(name.text.endsWith('...')).toBe(true);
    expect(measure(name.text, name.size, name.style)).toBeLessThanOrEqual(
      220 - 4 - 14 - 40 - 10 - 10,
    );
  });

  it('is deterministic', () => {
    expect(geometryFor(members, layout)).toEqual(geometryFor(members, layout));
  });

  it('draws partner lines of a childless couple', () => {
    const couple = makeFixture(['a', 'b'], [partnership('a', 'b')]);
    const geometry = geometryFor(couple.members, layoutTree(couple.members, couple.relationships));
    expect(geometry.lines).toHaveLength(1);
    expect(geometry.lines[0]!.points).toHaveLength(2);
  });
});

describe('fitText', () => {
  it('keeps text that fits and shortens text that does not', () => {
    expect(fitText('Anna', 100, 10, 'normal', measure)).toBe('Anna');
    const short = fitText('Alexandra Montgomery', 60, 10, 'normal', measure);
    expect(short.endsWith('...')).toBe(true);
    expect(measure(short, 10, 'normal')).toBeLessThanOrEqual(60);
    expect(fitText('Anna', 5, 10, 'normal', measure)).toBe('...');
  });
});

describe('toPdfText', () => {
  it('keeps what the built-in fonts can draw', () => {
    expect(toPdfText('José Müller – Šimon 1950')).toBe('José Müller – Šimon 1950');
  });

  it('replaces other letters by Latin look-alikes', () => {
    expect(toPdfText('Đorđe Petrović')).toBe('Djordje Petrovic');
    expect(toPdfText('Łukasz Wałęsa')).toBe('Lukasz Walesa');
    expect(toPdfText('Милош Петровић')).toBe('Miloš Petrovic');
    expect(toPdfText('Ćirilo İstanbul')).toBe('Cirilo Istanbul');
  });

  it('never returns characters that cannot be drawn', () => {
    expect(toPdfText('日本')).toBe('??');
    expect(toPdfText('a\tb\u0000')).toBe('a b?');
  });
});
