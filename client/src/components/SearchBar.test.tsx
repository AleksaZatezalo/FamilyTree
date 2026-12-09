import { screen } from '@testing-library/react';
import type { FamilyMember } from '@familytree/shared';
import { apiError, createApiMock } from '../test/api';
import { makeMember } from '../test/builders';
import { renderWithProviders } from '../test/utils';
import { SearchBar } from './SearchBar';

const anna = makeMember({
  id: 'anna',
  firstName: 'Anna',
  lastName: 'Novak',
  gender: 'FEMALE',
  birthDate: '1950-03-12',
  birthPlace: 'Zagreb',
  generation: 2,
});
const ana = makeMember({
  id: 'ana',
  firstName: 'Ana',
  lastName: 'Horvat',
  maidenName: 'Novak',
  generation: 1,
});

function setup(reply: unknown = [anna, ana]) {
  const api = createApiMock({ 'GET /families/:id/members': reply });
  api.install();
  const onSelectMember = vi.fn<(member: FamilyMember) => void>();
  const view = renderWithProviders(
    <SearchBar familyId="family-1" onSelectMember={onSelectMember} />,
  );
  return {
    api,
    onSelectMember,
    ...view,
    input: screen.getByRole('combobox', { name: 'Search members' }),
  };
}

describe('SearchBar', () => {
  it('stays quiet until something is typed', () => {
    const { api, input } = setup();
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });

  it('searches once after typing stops and lists the matches with their details', async () => {
    const { api, user, input } = setup();
    await user.type(input, 'ana');

    const options = await screen.findAllByRole('option');
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveTextContent('Anna Novak');
    expect(options[0]).toHaveTextContent('b. 1950 · Zagreb');
    expect(options[0]).toHaveTextContent('Gen 2');
    expect(options[1]).toHaveTextContent('Ana Horvat (née Novak)');

    const searches = api.callsTo('GET', /\/members$/);
    expect(searches).toHaveLength(1);
    expect(searches[0]!.query.get('q')).toBe('ana');
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('2 results');
  });

  it('selects with the keyboard and clears itself', async () => {
    const { user, input, onSelectMember } = setup();
    await user.type(input, 'ana');
    await screen.findAllByRole('option');

    await user.keyboard('{ArrowDown}{ArrowDown}');
    const options = screen.getAllByRole('option');
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    expect(input).toHaveAttribute('aria-activedescendant', options[1]!.id);

    await user.keyboard('{ArrowUp}{Enter}');
    expect(onSelectMember).toHaveBeenCalledExactlyOnceWith(anna);
    expect(input).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('selects the first match when Enter is pressed without moving', async () => {
    const { user, input, onSelectMember } = setup();
    await user.type(input, 'ana');
    await screen.findAllByRole('option');
    await user.keyboard('{Enter}');
    expect(onSelectMember).toHaveBeenCalledExactlyOnceWith(anna);
  });

  it('selects with the mouse', async () => {
    const { user, input, onSelectMember } = setup();
    await user.type(input, 'ana');
    await user.click(await screen.findByRole('option', { name: /Ana Horvat/ }));
    expect(onSelectMember).toHaveBeenCalledExactlyOnceWith(ana);
  });

  it('closes the list on Escape and clears the text on the second Escape', async () => {
    const { user, input } = setup();
    await user.type(input, 'ana');
    await screen.findAllByRole('option');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input).toHaveValue('ana');

    await user.keyboard('{Escape}');
    expect(input).toHaveValue('');
  });

  it('can be cleared with the button', async () => {
    const { user, input } = setup();
    await user.type(input, 'ana');
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(input).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
  });

  it('says so when nothing matches', async () => {
    const { user, input } = setup([]);
    await user.type(input, 'zzz');
    expect(await screen.findByText('No members match “zzz”.')).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('shows the server message when the search fails', async () => {
    const { user, input } = setup(apiError(500, 'INTERNAL_ERROR', 'Something went wrong'));
    await user.type(input, 'ana');
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
  });

  it('lists at most eight matches and mentions the rest', async () => {
    const many = Array.from({ length: 11 }, (_, index) =>
      makeMember({ id: `m${index}`, firstName: `Member${index}` }),
    );
    const { user, input } = setup(many);
    await user.type(input, 'member');
    expect(await screen.findAllByRole('option')).toHaveLength(8);
    expect(screen.getByText('3 more. Keep typing to narrow it down.')).toBeInTheDocument();
  });
});
