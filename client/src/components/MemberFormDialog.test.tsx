import { screen, waitFor, within } from '@testing-library/react';
import { apiError, createApiMock, created } from '../test/api';
import { makeMember } from '../test/builders';
import { renderWithProviders } from '../test/utils';
import { MemberFormDialog } from './MemberFormDialog';

describe('MemberFormDialog', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('adds a member without a relation and reports it', async () => {
    const added = makeMember({ id: 'new', firstName: 'Ann', lastName: 'Lee' });
    const api = createApiMock({
      'POST /families/f1/members': created({
        member: added,
        relationships: [],
        placeholderMembers: [],
      }),
    });
    api.install();
    const onSaved = vi.fn();
    const onClose = vi.fn();
    const { user } = renderWithProviders(
      <MemberFormDialog mode="create" familyId="f1" onClose={onClose} onSaved={onSaved} />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Add a person' });
    expect(within(dialog).getByLabelText('First name')).toHaveFocus();
    await user.type(within(dialog).getByLabelText('First name'), 'Ann');
    await user.type(within(dialog).getByLabelText('Last name'), 'Lee');
    await user.click(within(dialog).getByRole('button', { name: 'Add person' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(added));
    const body = api.callsTo('POST', '/families/f1/members')[0]!.body as Record<string, unknown>;
    expect(body).toMatchObject({ firstName: 'Ann', lastName: 'Lee', isLiving: true });
    expect(body).not.toHaveProperty('relation');
    expect(await screen.findByText('Added Ann Lee')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not send an invalid form', async () => {
    const api = createApiMock({});
    api.install();
    const { user } = renderWithProviders(
      <MemberFormDialog mode="create" familyId="f1" onClose={vi.fn()} onSaved={vi.fn()} />,
    );
    await user.click(screen.getByRole('button', { name: 'Add person' }));
    expect(screen.getByText('First name is required')).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });

  it('shows what the server says and lets the user try again', async () => {
    const api = createApiMock({
      'POST /families/f1/members': apiError(500, 'INTERNAL_ERROR', 'Something went wrong'),
    });
    api.install();
    const onSaved = vi.fn();
    const { user } = renderWithProviders(
      <MemberFormDialog mode="create" familyId="f1" onClose={vi.fn()} onSaved={onSaved} />,
    );
    await user.type(screen.getByLabelText('First name'), 'Ann');
    await user.click(screen.getByRole('button', { name: 'Add person' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Add person' })).toBeEnabled();
  });

  it('edits a member and sends only the fields of the API', async () => {
    const member = makeMember({
      id: 'm1',
      firstName: 'Eva',
      lastName: 'Stone',
      birthDate: '1970-02-03',
    });
    const api = createApiMock({
      'PUT /families/f1/members/m1': { ...member, firstName: 'Eve' },
    });
    api.install();
    const onSaved = vi.fn();
    const { user } = renderWithProviders(
      <MemberFormDialog
        mode="edit"
        familyId="f1"
        member={member}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Edit Eva Stone' })).toBeInTheDocument();
    expect(screen.getByLabelText('Birth date')).toHaveValue('1970-02-03');
    expect(screen.queryByText(/placeholder/i)).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText('First name'));
    await user.type(screen.getByLabelText('First name'), 'Eve');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const body = api.callsTo('PUT', '/families/f1/members/m1')[0]!.body as Record<string, unknown>;
    expect(body).toMatchObject({ firstName: 'Eve', lastName: 'Stone', birthDate: '1970-02-03' });
    expect(body).not.toHaveProperty('id');
    expect(body).not.toHaveProperty('familyId');
    expect(body).not.toHaveProperty('generation');
  });

  it('explains that saving a placeholder makes it a regular member', () => {
    const placeholder = makeMember({ id: 'p', firstName: 'Unknown', isPlaceholder: true });
    createApiMock({}).install();
    renderWithProviders(
      <MemberFormDialog
        mode="edit"
        familyId="f1"
        member={placeholder}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(screen.getByText(/placeholder for an unknown parent/i)).toBeInTheDocument();
  });

  it('closes with Cancel', async () => {
    createApiMock({}).install();
    const onClose = vi.fn();
    const { user } = renderWithProviders(
      <MemberFormDialog mode="create" familyId="f1" onClose={onClose} onSaved={vi.fn()} />,
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });
});
