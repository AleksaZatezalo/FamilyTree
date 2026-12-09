import type { FamilyMember } from '@familytree/shared';
import { displayName, initials, lifespanLabel } from '@familytree/shared';
import type { Point } from './geometry';
import type { TreeLayout } from './layout';
import { GENDER_COLORS, hexToRgb, type Rgb } from './palette';
import { toPdfText } from './pdfText';

/** A page of a PDF may not be wider or taller than this many points. */
export const MAX_PDF_PAGE = 14400;

export type TextMeasure = (text: string, fontSize: number, style: PdfFontStyle) => number;
export type PdfFontStyle = 'normal' | 'bold' | 'italic';

export interface PdfText {
  text: string;
  x: number;
  y: number;
  size: number;
  style: PdfFontStyle;
  color: Rgb;
  align: 'left' | 'center' | 'right';
}

export interface PdfRect {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

export interface PdfLine {
  points: Point[];
  width: number;
  color: Rgb;
  dash: number[] | null;
}

export interface PdfCard {
  memberId: string;
  outer: PdfRect;
  inner: PdfRect;
  accent: Rgb;
  fill: Rgb;
  stroke: Rgb;
  strokeWidth: number;
  dash: number[] | null;
  avatar: { x: number; y: number; radius: number; fill: Rgb };
  texts: PdfText[];
}

export interface PdfGeometry {
  page: { width: number; height: number; orientation: 'landscape' | 'portrait' };
  scale: number;
  texts: PdfText[];
  lines: PdfLine[];
  cards: PdfCard[];
}

export interface PdfGeometryInput {
  title: string;
  subtitle: string;
  members: readonly FamilyMember[];
  layout: TreeLayout;
  measure: TextMeasure;
}

const MARGIN = 40;
const TITLE_BLOCK = 68;
const MIN_PAGE_WIDTH = 595;
const MIN_PAGE_HEIGHT = 420;

const SLATE_900: Rgb = hexToRgb('#0f172a');
const SLATE_500: Rgb = hexToRgb('#64748b');
const SLATE_400: Rgb = hexToRgb('#94a3b8');
const SLATE_300: Rgb = hexToRgb('#cbd5e1');
const WHITE: Rgb = [255, 255, 255];

/** Shortens text with "..." until it fits into `maxWidth`. */
export function fitText(
  text: string,
  maxWidth: number,
  size: number,
  style: PdfFontStyle,
  measure: TextMeasure,
): string {
  if (measure(text, size, style) <= maxWidth) return text;
  const characters = Array.from(text);
  let low = 0;
  let high = characters.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const candidate = `${characters.slice(0, middle).join('').trimEnd()}...`;
    if (measure(candidate, size, style) <= maxWidth) low = middle;
    else high = middle - 1;
  }
  return low === 0 ? '...' : `${characters.slice(0, low).join('').trimEnd()}...`;
}

function pageFor(layout: TreeLayout) {
  const { width, height } = layout.bounds;
  const room = {
    width: MAX_PDF_PAGE - 2 * MARGIN,
    height: MAX_PDF_PAGE - 2 * MARGIN - TITLE_BLOCK,
  };
  const scale = Math.min(
    1,
    width > 0 ? room.width / width : 1,
    height > 0 ? room.height / height : 1,
  );
  const pageWidth = Math.min(MAX_PDF_PAGE, Math.max(MIN_PAGE_WIDTH, width * scale + 2 * MARGIN));
  const pageHeight = Math.min(
    MAX_PDF_PAGE,
    Math.max(MIN_PAGE_HEIGHT, height * scale + 2 * MARGIN + TITLE_BLOCK),
  );
  return { scale, pageWidth, pageHeight };
}

/**
 * Everything that has to be drawn into the PDF, in page coordinates (points, origin top left).
 * The page is as large as the diagram plus margins and is scaled down when it would exceed the
 * largest page a PDF allows.
 */
export function buildPdfGeometry(input: PdfGeometryInput): PdfGeometry {
  const { layout, measure } = input;
  const { scale, pageWidth, pageHeight } = pageFor(layout);
  const members = new Map(input.members.map((member) => [member.id, member]));

  const originX = (pageWidth - layout.bounds.width * scale) / 2 - layout.bounds.x * scale;
  const originY = MARGIN + TITLE_BLOCK - layout.bounds.y * scale;
  const toPage = (point: Point): Point => ({
    x: originX + point.x * scale,
    y: originY + point.y * scale,
  });
  const dash = (...pattern: number[]) => pattern.map((value) => value * scale);

  const textWidth = pageWidth - 2 * MARGIN;
  const texts: PdfText[] = [
    {
      text: fitText(toPdfText(input.title), textWidth, 24, 'bold', measure),
      x: MARGIN,
      y: MARGIN + 22,
      size: 24,
      style: 'bold',
      color: SLATE_900,
      align: 'left',
    },
    {
      text: fitText(toPdfText(input.subtitle), textWidth, 10, 'normal', measure),
      x: MARGIN,
      y: MARGIN + 42,
      size: 10,
      style: 'normal',
      color: SLATE_500,
      align: 'left',
    },
  ];

  const lines: PdfLine[] = [
    ...layout.partnerLinks.map((link) => ({
      points: link.points.map(toPage),
      width: 1.6 * scale,
      color: SLATE_400,
      dash: link.status === 'MARRIED' ? null : dash(5, 4),
    })),
    ...layout.parentLinks.map((link) => ({
      points: link.points.map(toPage),
      width: 1.6 * scale,
      color: SLATE_500,
      dash: link.parentalType === null || link.parentalType === 'BIOLOGICAL' ? null : dash(6, 4),
    })),
  ];

  const cards: PdfCard[] = [];
  for (const placed of layout.cards) {
    const member = members.get(placed.memberId);
    if (!member) continue;
    const colors = GENDER_COLORS[member.gender];
    const topLeft = toPage(placed);
    const width = placed.width * scale;
    const height = placed.height * scale;
    const accentWidth = 4 * scale;
    const avatarRadius = 20 * scale;
    const avatarX = topLeft.x + accentWidth + 14 * scale + avatarRadius;
    const centreY = topLeft.y + height / 2;
    const textX = avatarX + avatarRadius + 10 * scale;
    const textRoom = topLeft.x + width - 10 * scale - textX;

    const name = member.isPlaceholder ? 'Unknown' : displayName(member);
    const span = member.isPlaceholder ? '' : lifespanLabel(member);
    const text = (
      value: string,
      at: { x: number; y: number; room: number; align?: PdfText['align'] },
      size: number,
      style: PdfFontStyle,
      color: Rgb,
    ): PdfText => ({
      text: fitText(toPdfText(value), at.room, size * scale, style, measure),
      x: at.x,
      y: at.y,
      size: size * scale,
      style,
      color,
      align: at.align ?? 'left',
    });

    const texts: PdfText[] = [
      text(
        member.isPlaceholder ? '?' : initials(member),
        { x: avatarX, y: centreY + 4.5 * scale, room: avatarRadius * 2, align: 'center' },
        13,
        'bold',
        hexToRgb(colors.text),
      ),
      text(
        name,
        { x: textX, y: centreY + (span ? -1 : 4) * scale, room: textRoom },
        13,
        member.isPlaceholder ? 'italic' : 'bold',
        SLATE_900,
      ),
      text(
        `Gen ${member.generation}`,
        {
          x: topLeft.x + width - 10 * scale,
          y: topLeft.y + 16 * scale,
          room: 40 * scale,
          align: 'right',
        },
        8,
        'normal',
        SLATE_400,
      ),
    ];
    if (span) {
      texts.push(
        text(span, { x: textX, y: centreY + 15 * scale, room: textRoom }, 10, 'normal', SLATE_500),
      );
    }

    const radius = 10 * scale;
    cards.push({
      memberId: member.id,
      outer: { x: topLeft.x, y: topLeft.y, width, height, radius },
      inner: {
        x: topLeft.x + accentWidth,
        y: topLeft.y,
        width: width - accentWidth,
        height,
        radius,
      },
      accent: hexToRgb(colors.accent),
      fill: WHITE,
      stroke: member.isPlaceholder ? SLATE_400 : SLATE_300,
      strokeWidth: scale,
      dash: member.isPlaceholder ? dash(4, 3) : null,
      avatar: { x: avatarX, y: centreY, radius: avatarRadius, fill: hexToRgb(colors.tint) },
      texts,
    });
  }

  return {
    page: {
      width: pageWidth,
      height: pageHeight,
      orientation: pageWidth >= pageHeight ? 'landscape' : 'portrait',
    },
    scale,
    texts,
    lines,
    cards,
  };
}
