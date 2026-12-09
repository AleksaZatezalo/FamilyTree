import { screen } from '@testing-library/react';
import { apiError, createApiMock } from '../../test/api';
import { makeFamilySummary } from '../../test/builders';
import { renderWithProviders } from '../../test/utils';
import { RenameFamilyDialog } from './RenameFamilyDialog';

const family = { id: 'family-1', name: 'The Bakers', description: 'From Leeds' };

function setup(reply: unknown = makeFamilySummary({ name: 'The Cooks' })) {
  const api = createApiMock({ 'PUT /families/:id': reply });
  api.install();
  const onClose = vi.fn();
  const view = renderWithProviders(<RenameFamilyDialog family={family} onClose={onClose} />);
  return { api, onClose, ...view };
}

describe('RenameFamilyDialog', () => {
  it('starts with the current name and description', () => {
    setup();
    expect(screen.getByRole('dialog', { name: 'Rename family' })).toBeInTheDocument();
    expect(screen.getByLabelText('Family name')).toHaveValue('The Bakers');
    expect(screen.getByLabelText('Description')).toHaveValue('From Leeds');
    expect(screen.getByLabelText('Family name')).toHaveFocus();
  });

  it('saves the new name and closes', async () => {
    const { user, api, onClose } = setup();
    const name = screen.getByLabelText('Family name');
    await user.clear(name);
    await user.type(name, '  The Cooks  ');
    await user.clear(screen.getByLabelText('Description'));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Family updated')).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledOnce();
    const [call] = api.callsTo('PUT', '/families/family-1');
    expect(call!.body).toEqual({ name: 'The Cooks', description: null });
  });

  it('does not accept an empty name', async () => {
    const { user, api, onClose } = setup();
    await user.clear(screen.getByLabelText('Family name'));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('Family name is required')).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows what the server says and stays open', async () => {
    const { user, onClose } = setup(apiError(404, 'NOT_FOUND', 'Family not found'));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Family not found');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('closes with Cancel and Escape without saving', async () => {
    const { user, api, onClose } = setup();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(api.calls).toHaveLength(0);
  });
});
