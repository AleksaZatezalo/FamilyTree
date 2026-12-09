import { configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router';
import type { FamilyDetail, MemberProfile } from '@familytree/shared';
import { displayName, normalizeSearchText } from '@familytree/shared';
import { apiError, createApiMock, created } from '../test/api';
import { bakerFamily, makeFamilyDetail, makeMember } from '../test/builders';
import { renderWithProviders } from '../test/utils';
import { FamilyPage } from './FamilyPage';

const baker = bakerFamily();
const detail: FamilyDetail = makeFamilyDetail(baker, { id: 'f1', name: 'The Bakers' });

const profileOf = (id: string): MemberProfile => ({
  member: detail.members.find((member) => member.id === id)!,
  relatives: {
    parents: [],
    children: [],
    partners: [],
    siblings: [],
    grandparents: [],
    grandchildren: [],
    auntsUncles: [],
    niecesNephews: [],
    cousins: [],
  },
});

function Location() {
  return <output data-testid="location">{useLocation().pathname}</output>;
}

function setup(route = '/families/f1', handlers: Record<string, unknown> = {}) {
  const api = createApiMock({
    'GET /families/f1': detail,
    'GET /families/f1/members/:id': (_call: unknown, params: Record<string, string>) =>
      profileOf(params.id!),
    'GET /families/f1/members': (call: { query: URLSearchParams }) => {
      const q = normalizeSearchText(call.query.get('q') ?? '');
      return detail.members.filter((member) =>
        normalizeSearchText(displayName(member)).includes(q),
      );
    },
    ...handlers,
  });
  api.install();
  const view = renderWithProviders(
    <>
      <Routes>
        <Route path="/families/:familyId" element={<FamilyPage />} />
        <Route path="/families/:familyId/members/:memberId" element={<FamilyPage />} />
      </Routes>
      <Location />
    </>,
    { route },
  );
  return { ...view, api };
}

// The page renders a whole diagram per test; leave room for slow machines.
configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20_000 });

const card = (name: RegExp) => screen.findByRole('button', { name });
const nodeTransform = (id: string) => screen.getByTestId(`rf__node-${id}`).style.transform;

describe('FamilyPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the family with its header, filter and a card for every member', async () => {
    setup();
    expect(await screen.findByRole('heading', { name: 'The Bakers' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All families/ })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: 'Rename family' })).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add person' })).toBeInTheDocument();

    const filter = screen.getByRole('group', { name: 'Filter by generation' });
    expect(
      within(filter)
        .getAllByRole('button')
        .map((chip) => chip.textContent),
    ).toEqual(['All', 'Gen 1', 'Gen 2', 'Gen 3', 'Gen 4']);

    await card(/^Arthur/);
    expect(screen.getAllByRole('button', { name: /^Add relative to / })).toHaveLength(21);
    expect(screen.queryByRole('complementary', { name: 'Member profile' })).not.toBeInTheDocument();
    expect(document.title).toBe('The Bakers · FamilyTree');
  });

  it('opens the profile of a member when its card is clicked', async () => {
    setup();
    fireEvent.click(await card(/^Diana/));

    expect(await screen.findByRole('heading', { name: 'Diana' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Member profile' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/families/f1/members/diana');
    expect(screen.getByRole('button', { name: /^Diana/ })).toHaveAttribute('aria-current', 'true');
  });

  it('opens the profile straight away when the address names a member', async () => {
    setup('/families/f1/members/edward');
    expect(await screen.findByRole('heading', { name: 'Edward' })).toBeInTheDocument();
    expect(await card(/^Edward/)).toHaveAttribute('aria-current', 'true');
  });

  it('closes the profile again', async () => {
    const { user } = setup('/families/f1/members/edward');
    await screen.findByRole('heading', { name: 'Edward' });
    await user.click(screen.getByRole('button', { name: 'Close profile' }));
    expect(screen.queryByRole('complementary', { name: 'Member profile' })).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/families\/f1$/);
  });

  it('shows only the selected generations without moving the cards that stay', async () => {
    const { user } = setup();
    await card(/^Arthur/);
    const before = { arthur: nodeTransform('arthur'), gina: nodeTransform('gina') };

    await user.click(screen.getByRole('button', { name: 'Gen 2' }));
    expect(screen.getByRole('button', { name: 'Gen 2' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getAllByRole('button', { name: /^Add relative to / })).toHaveLength(5);
    expect(screen.queryByRole('button', { name: /^Charles/ })).not.toBeInTheDocument();
    expect(nodeTransform('arthur')).toBe(before.arthur);

    await user.click(screen.getByRole('button', { name: 'Gen 4' }));
    expect(screen.getAllByRole('button', { name: /^Add relative to / })).toHaveLength(10);
    expect(nodeTransform('arthur')).toBe(before.arthur);
    expect(nodeTransform('gina')).toBe(before.gina);
    // Partners of the same generation stay joined, lines to a hidden generation vanish.
    expect(document.querySelectorAll('.react-flow__edge-partner')).toHaveLength(2);
    expect(document.querySelectorAll('.react-flow__edge-lineage')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Gen 3' }));
    expect(document.querySelectorAll('.react-flow__edge-lineage').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getAllByRole('button', { name: /^Add relative to / })).toHaveLength(21);
    expect(nodeTransform('gina')).toBe(before.gina);
  });

  it('keeps the generation filter while moving between members', async () => {
    const { user } = setup();
    await card(/^Arthur/);
    await user.click(screen.getByRole('button', { name: 'Gen 2' }));
    fireEvent.click(screen.getByRole('button', { name: /^Beatrice/ }));

    expect(await screen.findByRole('heading', { name: 'Beatrice' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gen 2' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: /^Charles/ })).not.toBeInTheDocument();
  });

  it('reveals the generation of a search result that is currently hidden', async () => {
    const { user } = setup();
    await card(/^Arthur/);
    await user.click(screen.getByRole('button', { name: 'Gen 4' }));
    expect(screen.queryByRole('button', { name: /^Arthur/ })).not.toBeInTheDocument();

    await user.type(screen.getByRole('combobox'), 'arthur');
    await user.click(await screen.findByRole('option', { name: /Arthur/ }));

    expect(await screen.findByRole('heading', { name: 'Arthur' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gen 2' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Gen 4' })).toHaveAttribute('aria-pressed', 'true');
    expect(await card(/^Arthur/)).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('location')).toHaveTextContent('/families/f1/members/arthur');
  });

  it('adds a relative through the "+" menu of a card', async () => {
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Add relative to Kim' }));
    await user.click(screen.getByRole('menuitem', { name: 'Add parent' }));

    const dialog = await screen.findByRole('dialog', { name: 'Add relative to Kim' });
    expect(within(dialog).getByRole('radio', { name: 'Parent' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('selects the new member after adding it', async () => {
    const added = makeMember({ id: 'zoe', firstName: 'Zoe', generation: 4 });
    const { user, api } = setup('/families/f1', {
      'POST /families/f1/members': created({
        member: added,
        relationships: [],
        placeholderMembers: [],
      }),
    });
    await user.click(await screen.findByRole('button', { name: 'Add relative to Hugo' }));
    await user.click(screen.getByRole('menuitem', { name: 'Add child' }));
    await user.type(await screen.findByLabelText('First name'), 'Zoe');
    await user.click(screen.getByRole('button', { name: 'Add child' }));

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/families/f1/members/zoe'),
    );
    expect(api.callsTo('POST', '/families/f1/members')[0]!.body).toMatchObject({
      firstName: 'Zoe',
      relation: { type: 'child', toMemberId: 'hugo' },
    });
  });

  it('renames the family from the header', async () => {
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Rename family' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('offers to add the first member of an empty family', async () => {
    const empty = makeFamilyDetail(
      { members: [], relationships: [] },
      { id: 'f1', name: 'Nobody' },
    );
    const { user, api } = setup('/families/f1', {
      'GET /families/f1': empty,
      'POST /families/f1/members': created({
        member: makeMember({ id: 'first', firstName: 'Ann', isFounder: true }),
        relationships: [],
        placeholderMembers: [],
      }),
    });
    await user.click(await screen.findByRole('button', { name: 'Add the first member' }));
    await user.type(await screen.findByLabelText('First name'), 'Ann');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Add person' }),
    );

    await waitFor(() => expect(api.callsTo('POST', '/families/f1/members')).toHaveLength(1));
    const body = api.callsTo('POST', '/families/f1/members')[0]!.body as Record<string, unknown>;
    expect(body.firstName).toBe('Ann');
    expect(body).not.toHaveProperty('relation');
  });

  it('says so when the family does not exist', async () => {
    setup('/families/f1', { 'GET /families/f1': apiError(404, 'NOT_FOUND', 'Family not found') });
    expect(await screen.findByText('This family does not exist')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all families' })).toHaveAttribute('href', '/');
  });

  it('offers to retry when the family cannot be loaded', async () => {
    const { user, api } = setup('/families/f1', {
      'GET /families/f1': apiError(500, 'INTERNAL_ERROR', 'Something went wrong'),
    });
    expect(await screen.findByText('Could not load the family')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(api.callsTo('GET', '/families/f1').length).toBeGreaterThan(1));
  });
});
