import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GenerationFilter } from './GenerationFilter';

const pressed = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-pressed');

describe('GenerationFilter', () => {
  it('is not shown when there is nothing to filter', () => {
    const { container } = render(
      <GenerationFilter generationCount={1} filter={null} onChange={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('offers All and one chip per generation, with All selected by default', () => {
    render(<GenerationFilter generationCount={3} filter={null} onChange={vi.fn()} />);
    expect(screen.getByRole('group', { name: 'Filter by generation' })).toBeInTheDocument();
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'All',
      'Gen 1',
      'Gen 2',
      'Gen 3',
    ]);
    expect(pressed('All')).toBe('true');
    expect(pressed('Gen 2')).toBe('false');
  });

  it('selects just one generation when starting from All', async () => {
    const onChange = vi.fn();
    render(<GenerationFilter generationCount={3} filter={null} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Gen 2' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(new Set([2]));
  });

  it('adds and removes generations from a selection', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<GenerationFilter generationCount={4} filter={new Set([2])} onChange={onChange} />);

    expect(pressed('All')).toBe('false');
    expect(pressed('Gen 2')).toBe('true');

    await user.click(screen.getByRole('button', { name: 'Gen 3' }));
    expect(onChange).toHaveBeenLastCalledWith(new Set([2, 3]));

    await user.click(screen.getByRole('button', { name: 'Gen 2' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('goes back to All when every generation is selected', async () => {
    const onChange = vi.fn();
    render(<GenerationFilter generationCount={2} filter={new Set([1])} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Gen 2' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('clears the selection with All', async () => {
    const onChange = vi.fn();
    render(<GenerationFilter generationCount={3} filter={new Set([1, 3])} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
  });
});
