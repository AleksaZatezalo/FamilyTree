import { screen, within } from '@testing-library/react';
import type { AddRelationType, FamilyMember, Relationship } from '@familytree/shared';
import { apiError, createApiMock, created } from '../test/api';
import { makeFixture, makeMember, parentChild, partnership } from '../test/builders';
import { renderWithProviders } from '../test/utils';
import { AddRelativeDialog } from './AddRelativeDialog';

// Rendering and laying out a whole family can be slow on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

const family = makeFixture(
  [
    ['john', { firstName: 'John', birthDate: '1960-01-01', isFounder: true }],
    ['mary', { firstName: 'Mary', birthDate: '1962-01-01' }],
    ['pat', { firstName: 'Pat', birthDate: '1930-01-01' }],
    ['sam', { firstName: 'Sam', birthDate: '1990-01-01' }],
    ['lone', { firstName: 'Lone' }],
  ],
  [partnership('john', 'mary'), parentChild('pat', 'john'), parentChild('john', 'sam')],
);

function renderDialog(
  type: AddRelationType,
  memberId = 'john',
  overrides: { members?: FamilyMember[]; relationships?: Relationship[] } = {},
) {
  const members = overrides.members ?? family.members;
  const onClose = vi.fn();
  const onAdded = vi.fn();
  const api = createApiMock({
    'POST /families/f1/members': created({
      member: makeMember({ id: 'new', firstName: 'Zoe' }),
      relationships: [],
      placeholderMembers: [],
    }),
    'POST /families/f1/relationships': created({ id: 'rel-new' }),
  });
  api.install();
  const view = renderWithProviders(
    <AddRelativeDialog
      familyId="f1"
      member={members.find((member) => member.id === memberId)!}
      initialType={type}
      members={members}
      relationships={overrides.relationships ?? family.relationships}
      onClose={onClose}
      onAdded={onAdded}
    />,
  );
  return { ...view, api, onClose, onAdded };
}

describe('AddRelativeDialog', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is a labelled modal dialog with the relationship preselected', () => {
    renderDialog('child');
    const dialog = screen.getByRole('dialog', { name: 'Add relative to John' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByRole('radio', { name: 'Child' })).toBeChecked();
    expect(within(dialog).getByRole('radio', { name: 'Parent' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Add child' })).toBeInTheDocument();
  });

  it('defaults the other parent of a child to the only partner', () => {
    renderDialog('child');
    const select = screen.getByLabelText('Other parent');
    expect(select).toHaveValue('mary');
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Mary', 'None / unknown']);
  });

  it('defaults to "None / unknown" when there are several partners or none', () => {
    const second = partnership('john', 'lone', 'DIVORCED');
    renderDialog('child', 'john', { relationships: [...family.relationships, second] });
    expect(screen.getByLabelText('Other parent')).toHaveValue('');
  });

  it('sends a new child with the chosen other parent', async () => {
    const { user, api, onAdded, onClose } = renderDialog('child');

    await user.type(screen.getByLabelText('First name'), 'Zoe');
    await user.click(screen.getByRole('button', { name: 'Add child' }));

    const [call] = api.callsTo('POST', '/families/f1/members');
    expect(call!.body).toMatchObject({
      firstName: 'Zoe',
      relation: {
        type: 'child',
        toMemberId: 'john',
        otherParentId: 'mary',
        parentalType: 'BIOLOGICAL',
      },
    });
    await vi.waitFor(() => expect(onAdded).toHaveBeenCalledWith('new'));
    expect(onClose).toHaveBeenCalled();
    expect(await screen.findByText('Added Zoe as child of John')).toBeInTheDocument();
  });

  it('omits the other parent when "None / unknown" is chosen', async () => {
    const { user, api } = renderDialog('child');
    await user.selectOptions(screen.getByLabelText('Other parent'), 'None / unknown');
    await user.type(screen.getByLabelText('First name'), 'Zoe');
    await user.click(screen.getByRole('button', { name: 'Add child' }));

    const [call] = api.callsTo('POST', '/families/f1/members');
    const relation = (call!.body as { relation: Record<string, unknown> }).relation;
    expect(relation).not.toHaveProperty('otherParentId');
  });

  it('offers to make a new parent the partner of the existing parent, checked by default', async () => {
    const { user, api } = renderDialog('parent');
    const checkbox = screen.getByLabelText('Partner of Pat');
    expect(checkbox).toBeChecked();

    await user.type(screen.getByLabelText('First name'), 'Zoe');
    await user.click(screen.getByRole('button', { name: 'Add parent' }));
    expect(api.callsTo('POST', '/families/f1/members')[0]!.body).toMatchObject({
      relation: { type: 'parent', toMemberId: 'john', partnerWithOtherParent: true },
    });
  });

  it('sends partnerWithOtherParent: false when the box is unchecked', async () => {
    const { user, api } = renderDialog('parent');
    await user.click(screen.getByLabelText('Partner of Pat'));
    await user.type(screen.getByLabelText('First name'), 'Zoe');
    await user.click(screen.getByRole('button', { name: 'Add parent' }));
    expect(api.callsTo('POST', '/families/f1/members')[0]!.body).toMatchObject({
      relation: { partnerWithOtherParent: false },
    });
  });

  it('does not show that option for members with no parent or two parents', async () => {
    const { unmount } = renderDialog('parent', 'pat');
    expect(screen.queryByLabelText(/Partner of/)).not.toBeInTheDocument();
    unmount();

    const twoParents = [...family.relationships, parentChild('lone', 'john')];
    renderDialog('parent', 'john', { relationships: twoParents });
    expect(screen.queryByLabelText(/Partner of/)).not.toBeInTheDocument();
  });

  it('shows the message of the server inline and keeps the dialog open', async () => {
    const { user, onClose, api } = renderDialog('parent');
    api.fetch.mockImplementationOnce(async () =>
      Response.json(
        apiError(409, 'CONFLICT', 'A child can have at most 2 biological parents').body,
        { status: 409 },
      ),
    );
    await user.type(screen.getByLabelText('First name'), 'Zoe');
    await user.click(screen.getByRole('button', { name: 'Add parent' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A child can have at most 2 biological parents',
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Add parent' })).toBeEnabled();
  });

  it('disables the submit button while the request is running', async () => {
    const { user, api } = renderDialog('child');
    api.fetch.mockImplementationOnce(() => new Promise<Response>(() => {}));
    await user.type(screen.getByLabelText('First name'), 'Zoe');
    await user.click(screen.getByRole('button', { name: 'Add child' }));

    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(screen.getByLabelText('First name')).toBeDisabled();
  });

  it('links an existing person instead of creating one', async () => {
    const { user, api, onAdded } = renderDialog('child');
    await user.click(screen.getByRole('tab', { name: 'Existing person' }));

    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Other parent')).not.toBeInTheDocument();
    const list = screen.getByLabelText('Person');
    const names = within(list)
      .getAllByRole('option')
      .map((option) => option.textContent ?? '');
    expect(names.some((name) => name.startsWith('Sam'))).toBe(false);
    expect(names.some((name) => name.startsWith('Pat'))).toBe(false);
    expect(names.some((name) => name.startsWith('John'))).toBe(false);

    await user.type(screen.getByLabelText('Find a person'), 'lon');
    await user.selectOptions(list, within(list).getByRole('option', { name: /^Lone/ }));
    await user.click(screen.getByRole('button', { name: 'Add child' }));

    expect(api.callsTo('POST', '/families/f1/relationships')[0]!.body).toEqual({
      type: 'PARENT_CHILD',
      parentId: 'john',
      childId: 'lone',
      parentalType: 'BIOLOGICAL',
    });
    expect(api.callsTo('POST', '/families/f1/members')).toHaveLength(0);
    await vi.waitFor(() => expect(onAdded).toHaveBeenCalledWith(undefined));
  });

  it('asks for a person when none is chosen', async () => {
    const { user, api } = renderDialog('spouse');
    await user.click(screen.getByRole('tab', { name: 'Existing person' }));
    await user.click(screen.getByRole('button', { name: 'Add partner' }));
    expect(await screen.findByText('Choose a person from the list')).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });

  it('records a partnership with status and dates', async () => {
    const { user, api } = renderDialog('spouse');
    expect(screen.getByLabelText('Status')).toHaveValue('MARRIED');
    expect(screen.queryByLabelText('End date')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('First name'), 'Zoe');
    await user.selectOptions(screen.getByLabelText('Status'), 'Divorced');
    await user.type(screen.getByLabelText('Start date'), '2001-05-06');
    await user.type(screen.getByLabelText('End date'), '2010-01-02');
    await user.click(screen.getByRole('button', { name: 'Add partner' }));

    expect(api.callsTo('POST', '/families/f1/members')[0]!.body).toMatchObject({
      relation: {
        type: 'spouse',
        toMemberId: 'john',
        partnerStatus: 'DIVORCED',
        startDate: '2001-05-06',
        endDate: '2010-01-02',
      },
    });
  });

  it('only offers new people as siblings', async () => {
    const { user, api } = renderDialog('sibling');
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('First name'), 'Zoe');
    await user.click(screen.getByRole('button', { name: 'Add sibling' }));
    expect(api.callsTo('POST', '/families/f1/members')[0]!.body).toMatchObject({
      relation: { type: 'sibling', toMemberId: 'john' },
    });
  });

  it('lets the relationship be changed', async () => {
    const { user } = renderDialog('child');
    await user.click(screen.getByRole('radio', { name: 'Partner' }));
    expect(screen.getByLabelText('Status')).toBeInTheDocument();
    expect(screen.queryByLabelText('Other parent')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add partner' })).toBeInTheDocument();
  });

  it('validates the new person before sending anything', async () => {
    const { user, api } = renderDialog('child');
    await user.click(screen.getByRole('button', { name: 'Add child' }));
    expect(screen.getByText('First name is required')).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });
});
