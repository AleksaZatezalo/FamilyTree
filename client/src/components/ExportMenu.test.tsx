import { screen } from '@testing-library/react';
import { apiError, createApiMock } from '../test/api';
import { assignGenerations, makeMember, parentChild } from '../test/builders';
import { renderWithProviders } from '../test/utils';
import { saveBlob } from '../lib/download';
import { downloadTreePdf } from '../lib/pdfExport';
import { ExportMenu } from './ExportMenu';

vi.mock('../lib/download', () => ({ saveBlob: vi.fn() }));
vi.mock('../lib/pdfExport', () => ({ downloadTreePdf: vi.fn() }));

const members = assignGenerations(
  [makeMember({ id: 'ann' }), makeMember({ id: 'ben' })],
  [parentChild('ann', 'ben')],
);
const relationships = [parentChild('ann', 'ben')];

const file = (body: string, name: string, type: string) =>
  new Response(body, {
    status: 200,
    headers: { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${name}"` },
  });

function setup(reply: unknown, props: { members?: typeof members } = {}) {
  const api = createApiMock({ 'GET /families/:id/export': reply });
  api.install();
  const view = renderWithProviders(
    <ExportMenu
      familyId="family-1"
      familyName="The Bakers"
      members={props.members ?? members}
      relationships={relationships}
    />,
  );
  return { api, ...view };
}

const openMenu = async (user: ReturnType<typeof setup>['user']) => {
  await user.click(screen.getByRole('button', { name: /Export/ }));
  return screen.getByRole('menu', { name: 'Export format' });
};

afterEach(() => vi.clearAllMocks());

describe('ExportMenu', () => {
  it('offers JSON, PDF and GEDCOM', async () => {
    const { user } = setup(file('{}', 'x.json', 'application/json'));
    const menu = await openMenu(user);
    const items = screen.getAllByRole('menuitem');
    expect(menu).toBeInTheDocument();
    expect(items.map((item) => item.querySelector('span span')?.textContent)).toEqual([
      'JSON',
      'PDF',
      'GEDCOM',
    ]);
    expect(screen.getByRole('button', { name: /Export/ })).toHaveAttribute('aria-expanded', 'true');
  });

  it('downloads JSON from the API under the name the server chose', async () => {
    const { user, api } = setup(
      file('{"format":"familytree-export"}', 'the-bakers-2026-12-09.json', 'application/json'),
    );
    await openMenu(user);
    await user.click(screen.getByRole('menuitem', { name: /JSON/ }));

    expect(await screen.findByText('Downloaded the-bakers-2026-12-09.json')).toBeInTheDocument();
    expect(api.callsTo('GET', '/families/family-1/export')[0]!.query.get('format')).toBe('json');
    expect(saveBlob).toHaveBeenCalledOnce();
    const [blob, name] = vi.mocked(saveBlob).mock.calls[0]!;
    expect(name).toBe('the-bakers-2026-12-09.json');
    expect(await blob.text()).toBe('{"format":"familytree-export"}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('downloads GEDCOM from the API', async () => {
    const { user, api } = setup(
      file('0 HEAD', 'the-bakers-2026-12-09.ged', 'application/x-gedcom'),
    );
    await openMenu(user);
    await user.click(screen.getByRole('menuitem', { name: /GEDCOM/ }));

    expect(await screen.findByText('Downloaded the-bakers-2026-12-09.ged')).toBeInTheDocument();
    expect(api.callsTo('GET', '/families/family-1/export')[0]!.query.get('format')).toBe('gedcom');
    expect(vi.mocked(saveBlob).mock.calls[0]![1]).toBe('the-bakers-2026-12-09.ged');
  });

  it('draws the PDF in the browser from what is shown, without calling the API', async () => {
    const { user, api } = setup(file('', 'unused', 'text/plain'));
    await openMenu(user);
    await user.click(screen.getByRole('menuitem', { name: /PDF/ }));

    expect(await screen.findByText('Your PDF is ready')).toBeInTheDocument();
    expect(downloadTreePdf).toHaveBeenCalledExactlyOnceWith({
      familyName: 'The Bakers',
      members,
      relationships,
    });
    expect(api.calls).toHaveLength(0);
  });

  it('reports a failed download and can be used again', async () => {
    const { user } = setup(apiError(500, 'INTERNAL_ERROR', 'Something went wrong'));
    await openMenu(user);
    await user.click(screen.getByRole('menuitem', { name: /JSON/ }));

    expect(await screen.findByText('Export failed: Something went wrong')).toBeInTheDocument();
    expect(saveBlob).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Export/ })).toBeEnabled();
  });

  it('reports a PDF that could not be created', async () => {
    vi.mocked(downloadTreePdf).mockRejectedValueOnce(new Error('out of memory'));
    const { user } = setup(file('', 'unused', 'text/plain'));
    await openMenu(user);
    await user.click(screen.getByRole('menuitem', { name: /PDF/ }));
    expect(await screen.findByText('Export failed: out of memory')).toBeInTheDocument();
  });

  it('cannot make a PDF of an empty tree', async () => {
    const { user } = setup(file('{}', 'x.json', 'application/json'), { members: [] });
    await openMenu(user);
    expect(screen.getByRole('menuitem', { name: /PDF/ })).toBeDisabled();
    expect(screen.getByRole('menuitem', { name: /JSON/ })).toBeEnabled();
  });
});
