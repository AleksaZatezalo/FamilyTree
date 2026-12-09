import type { jsPDF } from 'jspdf';
import type { FamilyMember, Relationship } from '@familytree/shared';
import { formatLongDate } from './dates';
import { layoutTree } from './layout';
import { buildPdfGeometry, type PdfGeometry, type PdfRect, type PdfText } from './pdfGeometry';
import type { Rgb } from './palette';

export interface TreePdfInput {
  familyName: string;
  members: readonly FamilyMember[];
  relationships: readonly Relationship[];
  exportedAt?: Date;
}

const fill = (doc: jsPDF, [r, g, b]: Rgb) => doc.setFillColor(r, g, b);
const stroke = (doc: jsPDF, [r, g, b]: Rgb) => doc.setDrawColor(r, g, b);

function setDash(doc: jsPDF, dash: number[] | null) {
  doc.setLineDashPattern(dash ?? [], 0);
}

function roundedRect(doc: jsPDF, rect: PdfRect, style: 'F' | 'S') {
  doc.roundedRect(rect.x, rect.y, rect.width, rect.height, rect.radius, rect.radius, style);
}

function drawText(doc: jsPDF, text: PdfText) {
  doc.setFont('helvetica', text.style);
  doc.setFontSize(text.size);
  doc.setTextColor(...text.color);
  doc.text(text.text, text.x, text.y, { align: text.align });
}

/** The thin layer that turns the computed geometry into jsPDF calls. */
function draw(doc: jsPDF, geometry: PdfGeometry) {
  doc.setLineJoin('round');
  doc.setLineCap('butt');

  for (const line of geometry.lines) {
    const [first, ...rest] = line.points;
    if (!first || rest.length === 0) continue;
    stroke(doc, line.color);
    doc.setLineWidth(line.width);
    setDash(doc, line.dash);
    doc.lines(
      rest.map((point, index) => {
        const previous = index === 0 ? first : rest[index - 1]!;
        return [point.x - previous.x, point.y - previous.y];
      }),
      first.x,
      first.y,
      [1, 1],
      'S',
      false,
    );
  }
  setDash(doc, null);

  for (const card of geometry.cards) {
    fill(doc, card.accent);
    roundedRect(doc, card.outer, 'F');
    fill(doc, card.fill);
    roundedRect(doc, card.inner, 'F');

    stroke(doc, card.stroke);
    doc.setLineWidth(card.strokeWidth);
    setDash(doc, card.dash);
    roundedRect(doc, card.outer, 'S');
    setDash(doc, null);

    fill(doc, card.avatar.fill);
    doc.circle(card.avatar.x, card.avatar.y, card.avatar.radius, 'F');
    for (const text of card.texts) drawText(doc, text);
  }

  for (const text of geometry.texts) drawText(doc, text);
}

export function pdfFileName(familyName: string): string {
  const slug = familyName
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'family'}-tree.pdf`;
}

/** Builds a vector PDF of the tree; jsPDF is only loaded when somebody asks for one. */
export async function renderTreePdf(
  input: TreePdfInput,
): Promise<{ doc: jsPDF; fileName: string }> {
  const { jsPDF: PdfDocument } = await import('jspdf');
  const exportedAt = input.exportedAt ?? new Date();
  const layout = layoutTree(input.members, input.relationships);

  const ruler = new PdfDocument({ unit: 'pt' });
  const geometry = buildPdfGeometry({
    title: input.familyName,
    subtitle: `Exported on ${formatLongDate(exportedAt)} · ${input.members.length} ${
      input.members.length === 1 ? 'member' : 'members'
    }`,
    members: input.members,
    layout,
    measure: (text, size, style) => {
      ruler.setFont('helvetica', style);
      ruler.setFontSize(size);
      return ruler.getTextWidth(text);
    },
  });

  const doc = new PdfDocument({
    unit: 'pt',
    format: [geometry.page.width, geometry.page.height],
    orientation: geometry.page.orientation,
    compress: true,
  });
  doc.setProperties({
    title: `${input.familyName} – family tree`,
    creator: 'FamilyTree',
  });
  draw(doc, geometry);
  return { doc, fileName: pdfFileName(input.familyName) };
}

export async function downloadTreePdf(input: TreePdfInput): Promise<void> {
  const { doc, fileName } = await renderTreePdf(input);
  doc.save(fileName);
}
