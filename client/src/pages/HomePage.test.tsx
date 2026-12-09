import { screen, within } from '@testing-library/react';
import { Route, Routes, useParams } from 'react-router';
import type { FamilySummary } from '@familytree/shared';
import { apiError, createApiMock, created, noContent } from '../test/api';
import type { RecordedCall } from '../test/api';
import { makeFamilyDetail, makeFamilySummary, makeFixture } from '../test/builders';
import { renderWithProviders } from '../test/utils';
import { HomePage } from './HomePage';

function Opened() {
  const { familyId } = useParams();
  return <p>Opened family {familyId}</p>;
}

function renderHome() {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/families/:familyId" element={<Opened />} />
    </Routes>,
  );
}

const bakers = makeFamilySummary({
  id: 'bakers',
  name: 'The Bakers',
  description: 'From Leeds',
  memberCount: 3,
});
const cooks = makeFamilySummary({ id: 'cooks', name: 'The Cooks', memberCount: 1 });

describe('HomePage', () => {
  it('lists the families with their details and links to them', async () => {
    createApiMock({ 'GET /families': [bakers, cooks] }).install();
    renderHome();

    expect(screen.getByRole('status')).toHaveTextContent('Loading families');
    const link = await screen.findByRole('link', { name: /The Bakers/ });
    expect(link).toHaveAttribute('href', '/families/bakers');
    expect(link).toHaveTextContent('3 members · Created 1 Jan 2026');
    expect(link).toHaveTextContent('From Leeds');
    expect(screen.getByRole('link', { name: /The Cooks/ })).toHaveTextContent('1 member ·');
    expect(screen.getByRole('heading', { level: 1, name: 'Your families' })).toBeInTheDocument();
  });

  it('invites you to create the first family', async () => {
    createApiMock({ 'GET /families': [] }).install();
    const { user } = renderHome();

    expect(await screen.findByText('No families yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create your first family' }));
    expect(screen.getByRole('dialog', { name: 'New family' })).toBeInTheDocument();
  });

  it('explains a failed load and tries again on request', async () => {
    let healthy = false;
    createApiMock({
      'GET /families': () =>
        healthy ? [bakers] : apiError(500, 'INTERNAL_ERROR', 'Database is down'),
    }).install();
    const { user } = renderHome();

    expect(await screen.findByRole('alert')).toHaveTextContent('Database is down');
    healthy = true;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: /The Bakers/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('creates a family and opens it', async () => {
    const detail = makeFamilyDetail(makeFixture(['ann'], []), {
      id: 'brand-new',
      name: 'The Hills',
    });
    const api = createApiMock({ 'GET /families': [], 'POST /families': created(detail) });
    api.install();
    const { user } = renderHome();

    await user.click(await screen.findByRole('button', { name: 'New Family' }));
    const dialog = screen.getByRole('dialog', { name: 'New family' });
    await user.type(within(dialog).getByLabelText('Family name'), 'The Hills');
    await user.type(within(dialog).getByLabelText('First name'), 'Ann');
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));

    expect(await screen.findByText('Opened family brand-new')).toBeInTheDocument();
    expect(api.callsTo('POST', '/families')).toHaveLength(1);
  });

  describe('deleting', () => {
    function setup(deleteReply?: unknown) {
      let families: FamilySummary[] = [bakers, cooks];
      const api = createApiMock({
        'GET /families': () => families,
        'DELETE /families/:id': (_call: RecordedCall, { id }: Record<string, string>) => {
          if (deleteReply) return deleteReply;
          families = families.filter((family) => family.id !== id);
          return noContent();
        },
      });
      api.install();
      return { api, ...renderHome() };
    }

    it('asks first and spells out what is lost', async () => {
      const { user, api } = setup();
      await user.click(await screen.findByRole('button', { name: 'Delete The Bakers' }));

      const dialog = screen.getByRole('dialog', { name: 'Delete The Bakers?' });
      expect(dialog).toHaveTextContent('3 members');
      expect(dialog).toHaveTextContent('cannot be undone');
      expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();

      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(api.callsTo('DELETE', /./)).toHaveLength(0);
    });

    it('deletes the family and updates the list', async () => {
      const { user, api } = setup();
      await user.click(await screen.findByRole('button', { name: 'Delete The Bakers' }));
      await user.click(screen.getByRole('button', { name: 'Delete family' }));

      expect(await screen.findByText('Deleted The Bakers')).toBeInTheDocument();
      expect(api.callsTo('DELETE', '/families/bakers')).toHaveLength(1);
      expect(screen.queryByRole('link', { name: /The Bakers/ })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: /The Cooks/ })).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('keeps the dialog open and says why when the server refuses', async () => {
      const { user } = setup(apiError(500, 'INTERNAL_ERROR', 'Something went wrong'));
      await user.click(await screen.findByRole('button', { name: 'Delete The Bakers' }));
      await user.click(screen.getByRole('button', { name: 'Delete family' }));

      const dialog = await screen.findByRole('dialog', { name: 'Delete The Bakers?' });
      expect(within(dialog).getByRole('alert')).toHaveTextContent('Something went wrong');
      expect(screen.getByRole('link', { name: /The Bakers/ })).toBeInTheDocument();
    });
  });

  it('renames a family from its card', async () => {
    let families: FamilySummary[] = [bakers];
    const api = createApiMock({
      'GET /families': () => families,
      'PUT /families/:id': (call: RecordedCall) => {
        families = [{ ...bakers, ...(call.body as Partial<FamilySummary>) }];
        return families[0];
      },
    });
    api.install();
    const { user } = renderHome();

    await user.click(await screen.findByRole('button', { name: 'Rename The Bakers' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename family' });
    const name = within(dialog).getByLabelText('Family name');
    expect(name).toHaveValue('The Bakers');
    await user.clear(name);
    await user.type(name, 'The Baker-Smiths');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('link', { name: /The Baker-Smiths/ })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
