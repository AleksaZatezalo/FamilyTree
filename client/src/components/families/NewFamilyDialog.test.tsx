import { screen } from '@testing-library/react';
import { apiError, createApiMock, created } from '../../test/api';
import { makeFamilyDetail, makeFixture } from '../../test/builders';
import { renderWithProviders } from '../../test/utils';
import { NewFamilyDialog } from './NewFamilyDialog';

const newFamily = makeFamilyDetail(makeFixture(['ann'], []), {
  id: 'new-family',
  name: 'The Bakers',
});

function setup(reply: unknown = created(newFamily)) {
  const api = createApiMock({ 'POST /families': reply });
  api.install();
  const onClose = vi.fn();
  const onCreated = vi.fn();
  const view = renderWithProviders(<NewFamilyDialog onClose={onClose} onCreated={onCreated} />);
  return { api, onClose, onCreated, ...view };
}

describe('NewFamilyDialog', () => {
  it('asks for the family name and the founding member', () => {
    setup();
    expect(screen.getByRole('dialog', { name: 'New family' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Founding member' })).toBeInTheDocument();
    expect(screen.getByLabelText('Family name')).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled();
  });

  it('points out what is missing instead of sending anything', async () => {
    const { user, api, onCreated } = setup();
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(screen.getByText('Family name is required')).toBeInTheDocument();
    expect(screen.getByText('First name is required')).toBeInTheDocument();
    expect(screen.getByLabelText('Family name')).toBeInvalid();
    expect(screen.getByLabelText('Family name')).toHaveFocus();
    expect(api.calls).toHaveLength(0);
    expect(onCreated).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Family name'), 'The Bakers');
    expect(screen.queryByText('Family name is required')).not.toBeInTheDocument();
  });

  it('creates the family and hands it over', async () => {
    const { user, api, onCreated } = setup();
    await user.type(screen.getByLabelText('Family name'), '  The Bakers ');
    await user.type(screen.getByLabelText('First name'), 'Ann');
    await user.type(screen.getByLabelText('Last name'), 'Baker');
    await user.selectOptions(screen.getByLabelText('Gender'), 'Female');
    await user.type(screen.getByLabelText('Birth date'), '1950-03-12');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(await screen.findByText('Created The Bakers')).toBeInTheDocument();
    expect(onCreated).toHaveBeenCalledExactlyOnceWith(newFamily);
    const [call] = api.callsTo('POST', '/families');
    expect(call!.body).toEqual({
      name: 'The Bakers',
      description: null,
      foundingMember: {
        firstName: 'Ann',
        lastName: 'Baker',
        maidenName: null,
        gender: 'FEMALE',
        birthDate: '1950-03-12',
        birthYear: null,
        birthPlace: null,
        isLiving: true,
        deathDate: null,
        deathYear: null,
        deathPlace: null,
        notes: null,
      },
    });
  });

  it('sends a founder whose birth and death are only known as years', async () => {
    const { user, api } = setup();
    await user.type(screen.getByLabelText('Family name'), 'Old roots');
    await user.type(screen.getByLabelText('First name'), 'Henry');
    await user.click(screen.getByLabelText('Birth year only'));
    await user.type(screen.getByLabelText('Birth year'), '1901');
    await user.click(screen.getByLabelText('Living'));
    await user.click(screen.getByLabelText('Death year only'));
    await user.type(screen.getByLabelText('Death year'), '1977');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await screen.findByText('Created The Bakers');
    const body = api.callsTo('POST', '/families')[0]!.body as {
      foundingMember: Record<string, unknown>;
    };
    expect(body.foundingMember).toMatchObject({
      birthDate: null,
      birthYear: 1901,
      isLiving: false,
      deathDate: null,
      deathYear: 1977,
    });
  });

  it('sends the description and the death details of a founder who has passed away', async () => {
    const { user, api } = setup();
    await user.type(screen.getByLabelText('Family name'), 'Old roots');
    await user.type(screen.getByLabelText('Description'), 'Back to 1900');
    await user.type(screen.getByLabelText('First name'), 'Henry');
    await user.click(screen.getByLabelText('Living'));
    await user.type(screen.getByLabelText('Death date'), '1980-01-02');
    await user.type(screen.getByLabelText('Death place'), 'Leeds');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await screen.findByText('Created The Bakers');
    const body = api.callsTo('POST', '/families')[0]!.body as {
      description: string;
      foundingMember: Record<string, unknown>;
    };
    expect(body.description).toBe('Back to 1900');
    expect(body.foundingMember).toMatchObject({
      isLiving: false,
      deathDate: '1980-01-02',
      deathPlace: 'Leeds',
    });
  });

  it('rejects a death date before the birth date', async () => {
    const { user, api } = setup();
    await user.type(screen.getByLabelText('Family name'), 'X');
    await user.type(screen.getByLabelText('First name'), 'Henry');
    await user.type(screen.getByLabelText('Birth date'), '1980-01-01');
    await user.click(screen.getByLabelText('Living'));
    await user.type(screen.getByLabelText('Death date'), '1970-01-01');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(screen.getByText('Death date cannot be before birth date')).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });

  it('shows the answer of the server and stays open when it refuses', async () => {
    const { user, onCreated, onClose } = setup(
      apiError(400, 'VALIDATION_ERROR', 'The request is invalid', [
        { path: 'name', message: 'Name is taken' },
      ]),
    );
    await user.type(screen.getByLabelText('Family name'), 'The Bakers');
    await user.type(screen.getByLabelText('First name'), 'Ann');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The request is invalid');
    expect(alert).toHaveTextContent('Name is taken');
    expect(onCreated).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled();
  });

  it('can be cancelled', async () => {
    const { user, api, onClose } = setup();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(api.calls).toHaveLength(0);
  });
});
