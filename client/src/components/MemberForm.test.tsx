import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeMember } from '../test/builders';
import { MemberForm } from './MemberForm';

describe('MemberForm', () => {
  it('requires a first name', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<MemberForm onSubmit={onSubmit} />);

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).not.toHaveBeenCalled();
    const firstName = screen.getByLabelText('First name');
    expect(firstName).toBeInvalid();
    expect(firstName).toHaveFocus();
    expect(screen.getByText('First name is required')).toBeInTheDocument();

    await user.type(firstName, 'Ann');
    expect(screen.queryByText('First name is required')).not.toBeInTheDocument();
  });

  it('reveals the death details only for people who are not living', async () => {
    const user = userEvent.setup();
    render(<MemberForm onSubmit={vi.fn()} />);

    const living = screen.getByLabelText('Living');
    expect(living).toBeChecked();
    expect(screen.queryByLabelText('Death date')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Death place')).not.toBeInTheDocument();

    await user.click(living);
    expect(screen.getByLabelText('Death date')).toBeInTheDocument();
    expect(screen.getByLabelText('Death place')).toBeInTheDocument();

    await user.click(living);
    expect(screen.queryByLabelText('Death date')).not.toBeInTheDocument();
  });

  it('sends empty fields as null and trims text', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<MemberForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('First name'), '  Ann  ');
    await user.type(screen.getByLabelText('Birth date'), '1950-03-12');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
      firstName: 'Ann',
      lastName: null,
      maidenName: null,
      gender: 'UNKNOWN',
      birthDate: '1950-03-12',
      birthPlace: null,
      isLiving: true,
      deathDate: null,
      deathPlace: null,
      notes: null,
    });
  });

  it('keeps the death details of a deceased person and drops them for a living one', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<MemberForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('First name'), 'Bob');
    await user.click(screen.getByLabelText('Living'));
    await user.type(screen.getByLabelText('Death date'), '2020-05-01');
    await user.type(screen.getByLabelText('Death place'), 'Vienna');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.lastCall?.[0]).toMatchObject({
      isLiving: false,
      deathDate: '2020-05-01',
      deathPlace: 'Vienna',
    });

    await user.click(screen.getByLabelText('Living'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.lastCall?.[0]).toMatchObject({
      isLiving: true,
      deathDate: null,
      deathPlace: null,
    });
  });

  it('rejects a death date before the birth date', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<MemberForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('First name'), 'Cy');
    await user.type(screen.getByLabelText('Birth date'), '1990-01-01');
    await user.click(screen.getByLabelText('Living'));
    await user.type(screen.getByLabelText('Death date'), '1980-01-01');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Death date cannot be before birth date')).toBeInTheDocument();
    expect(screen.getByLabelText('Death date')).toHaveFocus();
  });

  it('is prefilled when editing and shows what the server said', () => {
    const member = makeMember({
      id: 'm1',
      firstName: 'Eva',
      lastName: 'Stone',
      birthDate: '1970-02-03',
      gender: 'FEMALE',
      isLiving: false,
      deathDate: '2021-01-02',
    });
    render(
      <MemberForm
        initial={member}
        onSubmit={vi.fn()}
        error={new Error('Death date cannot be before birth date')}
      />,
    );
    expect(screen.getByLabelText('First name')).toHaveValue('Eva');
    expect(screen.getByLabelText('Last name')).toHaveValue('Stone');
    expect(screen.getByLabelText('Gender')).toHaveValue('FEMALE');
    expect(screen.getByLabelText('Living')).not.toBeChecked();
    expect(screen.getByLabelText('Death date')).toHaveValue('2021-01-02');
    expect(screen.getByRole('alert')).toHaveTextContent('Death date cannot be before birth date');
  });

  it('disables the form while saving', () => {
    render(<MemberForm onSubmit={vi.fn()} pending />);
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(screen.getByLabelText('First name')).toBeDisabled();
  });
});
