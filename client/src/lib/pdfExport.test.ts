import { bakerFamily } from '../test/builders';
import { layoutTree } from './layout';
import { pdfFileName, renderTreePdf } from './pdfExport';

describe('renderTreePdf', () => {
  it('renders the tree as a one-page vector PDF sized to the diagram', async () => {
    const { members, relationships } = bakerFamily();
    const { doc, fileName } = await renderTreePdf({
      familyName: 'The Bakers',
      members,
      relationships,
      exportedAt: new Date('2026-12-09T12:00:00Z'),
    });

    const { bounds } = layoutTree(members, relationships);
    expect(fileName).toBe('the-bakers-tree.pdf');
    expect(doc.getNumberOfPages()).toBe(1);
    expect(doc.internal.pageSize.getWidth()).toBeCloseTo(bounds.width + 80, 1);
    expect(doc.internal.pageSize.getHeight()).toBeCloseTo(bounds.height + 80 + 68, 1);

    const bytes = new Uint8Array(doc.output('arraybuffer'));
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(2000);
  });

  it('produces a document for an empty family too', async () => {
    const { doc } = await renderTreePdf({ familyName: 'Nobody', members: [], relationships: [] });
    expect(doc.getNumberOfPages()).toBe(1);
  });
});

describe('pdfFileName', () => {
  it('builds a safe file name from the family name', () => {
    expect(pdfFileName('Müller & Söhne')).toBe('muller-sohne-tree.pdf');
    expect(pdfFileName('  ')).toBe('family-tree.pdf');
    expect(pdfFileName('Милош')).toBe('family-tree.pdf');
  });
});
