import { screen, waitFor, within } from '@testing-library/react';
import type { MemberProfile } from '@familytree/shared';
import { apiError, createApiMock, noContent } from '../../test/api';
import { makeMember, parentChild, partnership } from '../../test/builders';
import { renderWithProviders } from '../../test/utils';
import { ProfilePanel } from './ProfilePanel';

// Rendering and laying out a whole family can be slow on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

const john = makeMember({
  id: 'john',
  firstName: 'John',
  lastName: 'Doe',
  gender: 'MALE',
  birthDate: '1950-03-12',
  birthPlace: 'Vienna',
  isLiving: false,
  deathDate: '2020-05-01',
  deathPlace: 'Graz',
  notes: 'Loved gardening.',
  generation: 2,
  isFounder: true,
});
const pat = makeMember({
  id: 'pat',
  firstName: 'Pat',
  lastName: 'Doe',
  generation: 1,
  birthDate: '1920-01-01',
});
const mary = makeMember({
  id: 'mary',
  firstName: 'Mary',
  gender: 'FEMALE',
  generation: 2,
  birthDate: '1952-02-02',
});
const sam = makeMember({ id: 'sam', firstName: 'Sam', generation: 3, birthDate: '1980-01-01' });
const sue = makeMember({ id: 'sue', firstName: 'Sue', generation: 2, birthDate: '1955-01-01' });
const gran = makeMember({ id: 'gran', firstName: 'Gran', generation: 1 });

const parentLink = parentChild('pat', 'john', 'ADOPTIVE');
const partnerLink = partnership('john', 'mary', 'MARRIED', {
  startDate: '1975-06-01',
  endDate: '2001-01-01',
});
const childLink = parentChild('john', 'sam');

const profile: MemberProfile = {
  member: john,
  relatives: {
    parents: [{ member: pat, relationship: parentLink }],
    partners: [{ member: mary, relationship: partnerLink }],
    children: [{ member: sam, relationship: childLink }],
    siblings: [{ member: sue, half: true }],
    grandparents: [gran],
    grandchildren: [],
    auntsUncles: [],
    niecesNephews: [],
    cousins: [],
  },
};

function setup(handlers: Record<string, unknown> = {}) {
  const api = createApiMock({ 'GET /families/f1/members/john': profile, ...handlers });
  api.install();
  const onClose = vi.fn();
  const onNavigate = vi.fn();
  const onDeleted = vi.fn();
  const view = renderWithProviders(
    <ProfilePanel
      familyId="f1"
      memberId="john"
      onClose={onClose}
      onNavigate={onNavigate}
      onDeleted={onDeleted}
    />,
  );
  return { ...view, api, onClose, onNavigate, onDeleted };
}

describe('ProfilePanel', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the details of the member', async () => {
    setup();
    expect(await screen.findByRole('heading', { name: 'John Doe' })).toBeInTheDocument();
    expect(screen.getByText('1950 – 2020')).toBeInTheDocument();
    expect(screen.getByText('Generation 2')).toBeInTheDocument();
    expect(screen.getByText('Founder')).toBeInTheDocument();
    expect(screen.getByText('12 Mar 1950 · Vienna')).toBeInTheDocument();
    expect(screen.getByText('Deceased · 1 May 2020 · Graz')).toBeInTheDocument();
    expect(screen.getByText('Loved gardening.')).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Member profile' })).toBeInTheDocument();
  });

  it('shows a birth year and a death year when no full dates are known', async () => {
    const yearsOnly = {
      ...john,
      birthDate: null,
      birthYear: 1950,
      deathDate: null,
      deathYear: 2020,
    };
    setup({ 'GET /families/f1/members/john': { ...profile, member: yearsOnly } });
    expect(await screen.findByRole('heading', { name: 'John Doe' })).toBeInTheDocument();
    expect(screen.getByText('1950 – 2020')).toBeInTheDocument();
    expect(screen.getByText('1950 · Vienna')).toBeInTheDocument();
    expect(screen.getByText('Deceased · 2020 · Graz')).toBeInTheDocument();
  });

  it('groups the relatives with their relationship details', async () => {
    setup();
    await screen.findByRole('heading', { name: 'John Doe' });

    const parents = screen.getByRole('region', { name: /Parents/ });
    expect(within(parents).getByText('Pat Doe')).toBeInTheDocument();
    expect(within(parents).getByText('Adoptive')).toBeInTheDocument();

    const partners = screen.getByRole('region', { name: /Partners/ });
    expect(within(partners).getByText('Mary')).toBeInTheDocument();
    expect(within(partners).getByText('Married')).toBeInTheDocument();
    expect(within(partners).getByText(/1975 – 2001/)).toBeInTheDocument();

    expect(
      within(screen.getByRole('region', { name: /Children/ })).getByText('Biological'),
    ).toBeInTheDocument();
    const siblings = screen.getByRole('region', { name: /Siblings/ });
    expect(within(siblings).getByText('Half')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: /Grandparents/ })).getByText('Gran'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Cousins/ })).not.toBeInTheDocument();
  });

  it('navigates to a relative when its entry is clicked', async () => {
    const { user, onNavigate } = setup();
    await user.click(await screen.findByRole('button', { name: /^Sam/ }));
    expect(onNavigate).toHaveBeenCalledWith('sam');
  });

  it('closes with the button and with Escape', async () => {
    const { user, onClose } = setup();
    await screen.findByRole('heading', { name: 'John Doe' });
    await user.click(screen.getByRole('button', { name: 'Close profile' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    screen.getByRole('button', { name: /^Sam/ }).focus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('edits the member in a dialog', async () => {
    const { user, api } = setup({
      'PUT /families/f1/members/john': { ...john, firstName: 'Johnny' },
    });
    await user.click(await screen.findByRole('button', { name: 'Edit' }));

    const dialog = screen.getByRole('dialog', { name: 'Edit John Doe' });
    const firstName = within(dialog).getByLabelText('First name');
    expect(firstName).toHaveValue('John');
    expect(within(dialog).getByLabelText('Death place')).toHaveValue('Graz');

    await user.clear(firstName);
    await user.type(firstName, 'Johnny');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const [call] = api.callsTo('PUT', '/families/f1/members/john');
    expect(call!.body).toMatchObject({ firstName: 'Johnny', lastName: 'Doe', isLiving: false });
    expect(Object.keys(call!.body as object).sort()).toEqual([
      'birthDate',
      'birthPlace',
      'birthYear',
      'deathDate',
      'deathPlace',
      'deathYear',
      'firstName',
      'gender',
      'isLiving',
      'lastName',
      'maidenName',
      'notes',
    ]);
    expect(await screen.findByText('Saved Johnny Doe')).toBeInTheDocument();
  });

  it('asks before deleting and explains that the relationships go too', async () => {
    const { user, api, onDeleted } = setup({ 'DELETE /families/f1/members/john': noContent() });
    const trigger = await screen.findByRole('button', { name: 'Delete' });
    await user.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Delete John Doe?' });
    expect(dialog).toHaveTextContent(/removes every relationship/);
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(api.callsTo('DELETE', '/families/f1/members/john')).toHaveLength(0);
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Delete member' }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(api.callsTo('DELETE', '/families/f1/members/john')).toHaveLength(1);
  });

  it('keeps the dialog open and shows the server message when deleting fails', async () => {
    const { user, onDeleted } = setup({
      'DELETE /families/f1/members/john': apiError(
        409,
        'CONFLICT',
        'The founder cannot be deleted',
      ),
    });
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Delete member' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The founder cannot be deleted');
    expect(onDeleted).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Delete member' })).toBeEnabled();
  });

  it('removes a relationship after confirmation', async () => {
    const { user, api } = setup({
      [`DELETE /families/f1/relationships/:id`]: noContent(),
    });
    await user.click(
      await screen.findByRole('button', { name: 'Remove relationship with Pat Doe' }),
    );

    const dialog = screen.getByRole('dialog', { name: 'Remove this relationship?' });
    expect(dialog).toHaveTextContent('Remove Pat Doe as a parent of John Doe?');
    await user.click(within(dialog).getByRole('button', { name: 'Remove relationship' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      api.callsTo('DELETE', `/families/f1/relationships/${encodeURIComponent(parentLink.id)}`),
    ).toHaveLength(1);
    expect(await screen.findByText('Relationship removed')).toBeInTheDocument();
  });

  it('edits the details of a partnership', async () => {
    const { user, api } = setup({ 'PUT /families/f1/relationships/:id': partnerLink });
    await user.click(await screen.findByRole('button', { name: 'Edit relationship with Mary' }));

    const dialog = screen.getByRole('dialog', { name: 'Edit partnership' });
    expect(dialog).toHaveTextContent('John Doe and Mary');
    expect(within(dialog).getByLabelText('Status')).toHaveValue('MARRIED');
    expect(within(dialog).getByLabelText('Start date')).toHaveValue('1975-06-01');

    await user.selectOptions(within(dialog).getByLabelText('Status'), 'Divorced');
    await user.clear(within(dialog).getByLabelText('End date'));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      api.callsTo('PUT', `/families/f1/relationships/${encodeURIComponent(partnerLink.id)}`)[0]!
        .body,
    ).toEqual({
      partnerStatus: 'DIVORCED',
      startDate: '1975-06-01',
      endDate: null,
    });
  });

  it('rejects an end date before the start date', async () => {
    const { user, api } = setup();
    await user.click(await screen.findByRole('button', { name: 'Edit relationship with Mary' }));
    const end = screen.getByLabelText('End date');
    await user.clear(end);
    await user.type(end, '1970-01-01');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('The end date cannot be before the start date')).toBeInTheDocument();
    expect(api.callsTo('PUT', /relationships/)).toHaveLength(0);
  });

  it('changes the kind of parent of a parent link', async () => {
    const { user, api } = setup({ 'PUT /families/f1/relationships/:id': parentLink });
    await user.click(await screen.findByRole('button', { name: 'Edit relationship with Pat Doe' }));
    await user.selectOptions(screen.getByLabelText('Kind of parent'), 'Step');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(
        api.callsTo('PUT', `/families/f1/relationships/${encodeURIComponent(parentLink.id)}`)[0]!
          .body,
      ).toEqual({
        parentalType: 'STEP',
      }),
    );
  });

  it('says so when the member does not exist any more', async () => {
    const { onClose, user } = setup({
      'GET /families/f1/members/john': apiError(404, 'NOT_FOUND', 'Member not found'),
    });
    expect(await screen.findByText('This person is not in the tree any more')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('offers to retry when the profile cannot be loaded', async () => {
    const { user, api } = setup({
      'GET /families/f1/members/john': apiError(500, 'INTERNAL_ERROR', 'Something went wrong'),
    });
    expect(await screen.findByText('Could not load the profile')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(api.callsTo('GET', '/families/f1/members/john')).toHaveLength(2));
  });
});
