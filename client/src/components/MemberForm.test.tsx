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
      birthYear: null,
      birthPlace: null,
      isLiving: true,
      deathDate: null,
      deathYear: null,
      deathPlace: null,
      notes: null,
    });
  });

  it('asks for a date and swaps it for a year while "Birth year only" is ticked', async () => {
    const user = userEvent.setup();
    render(<MemberForm onSubmit={vi.fn()} />);

    expect(screen.getByLabelText('Birth date')).toHaveAttribute('type', 'date');
    expect(screen.queryByLabelText('Birth year')).not.toBeInTheDocument();
    const yearOnly = screen.getByLabelText('Birth year only');
    expect(yearOnly).not.toBeChecked();

    await user.click(yearOnly);
    expect(yearOnly).toBeChecked();
    expect(screen.getByLabelText('Birth year')).toHaveAttribute('placeholder', 'YYYY');
    expect(screen.queryByLabelText('Birth date')).not.toBeInTheDocument();

    await user.click(yearOnly);
    expect(screen.getByLabelText('Birth date')).toBeInTheDocument();
    expect(screen.queryByLabelText('Birth year')).not.toBeInTheDocument();
  });

  it('sends only the year when the birth year is all that is known', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<MemberForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('First name'), 'Ann');
    await user.click(screen.getByLabelText('Birth year only'));
    await user.type(screen.getByLabelText('Birth year'), '1950');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit.mock.lastCall?.[0]).toMatchObject({ birthDate: null, birthYear: 1950 });
  });

  it('keeps the year of a typed date and what was typed when switching back and forth', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<MemberForm onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('First name'), 'Ann');
    await user.type(screen.getByLabelText('Birth date'), '1950-03-12');

    await user.click(screen.getByLabelText('Birth year only'));
    expect(screen.getByLabelText('Birth year')).toHaveValue('1950');
    await user.clear(screen.getByLabelText('Birth year'));
    await user.type(screen.getByLabelText('Birth year'), '1949');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.lastCall?.[0]).toMatchObject({ birthDate: null, birthYear: 1949 });

    await user.click(screen.getByLabelText('Birth year only'));
    expect(screen.getByLabelText('Birth date')).toHaveValue('1950-03-12');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.lastCall?.[0]).toMatchObject({ birthDate: '1950-03-12', birthYear: null });
  });

  it('records only the death year of a deceased person and drops it for a living one', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<MemberForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('First name'), 'Bob');
    await user.click(screen.getByLabelText('Living'));
    await user.click(screen.getByLabelText('Death year only'));
    await user.type(screen.getByLabelText('Death year'), '1980');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.lastCall?.[0]).toMatchObject({
      isLiving: false,
      deathDate: null,
      deathYear: 1980,
    });

    await user.click(screen.getByLabelText('Living'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.lastCall?.[0]).toMatchObject({
      isLiving: true,
      deathDate: null,
      deathYear: null,
    });
  });

  it('rejects a death year before the birth year', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<MemberForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('First name'), 'Cy');
    await user.click(screen.getByLabelText('Birth year only'));
    await user.type(screen.getByLabelText('Birth year'), '1990');
    await user.click(screen.getByLabelText('Living'));
    await user.click(screen.getByLabelText('Death year only'));
    await user.type(screen.getByLabelText('Death year'), '1980');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Death year cannot be before birth year')).toBeInTheDocument();
    expect(screen.getByLabelText('Death year')).toHaveFocus();
  });

  it('rejects a year that is not four digits instead of ignoring it', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<MemberForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText('First name'), 'Di');
    await user.click(screen.getByLabelText('Birth year only'));
    await user.type(screen.getByLabelText('Birth year'), '19a5');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a year between 1000 and 9999')).toBeInTheDocument();
    expect(screen.getByLabelText('Birth year')).toHaveFocus();
  });

  it('opens a member known by years only with the years shown', () => {
    const member = makeMember({
      id: 'm1',
      firstName: 'Eva',
      birthYear: 1923,
      isLiving: false,
      deathYear: 1999,
    });
    render(<MemberForm initial={member} onSubmit={vi.fn()} />);
    expect(screen.getByLabelText('Birth year only')).toBeChecked();
    expect(screen.getByLabelText('Birth year')).toHaveValue('1923');
    expect(screen.getByLabelText('Death year only')).toBeChecked();
    expect(screen.getByLabelText('Death year')).toHaveValue('1999');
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
