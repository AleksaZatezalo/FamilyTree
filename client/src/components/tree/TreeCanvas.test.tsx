import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { bakerFamily, makeFixture } from '../../test/builders';
import { layoutTree } from '../../lib/layout';
import { TreeCanvas, type TreeCanvasProps } from './TreeCanvas';

// Rendering and laying out a whole family can be slow on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

function renderCanvas(overrides: Partial<TreeCanvasProps> = {}) {
  const { members, relationships } = bakerFamily();
  const props: TreeCanvasProps = {
    layout: layoutTree(members, relationships),
    members: new Map(members.map((member) => [member.id, member])),
    selectedId: null,
    focusRequest: null,
    onFocusHandled: vi.fn(),
    fitKey: 'family-1|all',
    onSelect: vi.fn(),
    onAddRelative: vi.fn(),
    onAddFirstMember: vi.fn(),
    ...overrides,
  };
  const user = userEvent.setup();
  const view = render(
    <div style={{ width: 1200, height: 800 }}>
      <TreeCanvas {...props} />
    </div>,
  );
  return { user, props, ...view };
}

describe('TreeCanvas', () => {
  it('shows a card with name, life span and generation for every member', async () => {
    renderCanvas();
    const arthur = await screen.findByRole('button', { name: /^Arthur b\. 1920/ });
    expect(arthur).toHaveAccessibleName(/Generation 2/);
    expect(screen.getAllByRole('button', { name: /^Add relative to / })).toHaveLength(21);
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(screen.getByText('?')).toBeInTheDocument();
  });

  it('shows the years on the card when no full dates are known', async () => {
    const { members, relationships } = makeFixture(
      [
        ['ada', { firstName: 'Ada', birthYear: 1850, isLiving: false, deathYear: 1920 }],
        ['ben', { firstName: 'Ben', birthYear: 1990 }],
        ['cyd', { firstName: 'Cyd', isLiving: false, deathYear: 1980 }],
      ],
      [],
    );
    renderCanvas({
      layout: layoutTree(members, relationships),
      members: new Map(members.map((member) => [member.id, member])),
    });
    expect(await screen.findByRole('button', { name: /^Ada 1850 – 1920/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Ben b\. 1990/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Cyd d\. 1980/ })).toBeInTheDocument();
  });

  it('selects a member when its card is clicked or activated with the keyboard', async () => {
    const { user, props } = renderCanvas();
    // user-event's mousedown would reach d3-zoom without the `view` it expects in a real browser.
    fireEvent.click(await screen.findByRole('button', { name: /^Beatrice/ }));
    expect(props.onSelect).toHaveBeenCalledWith('beatrice');

    screen.getByRole('button', { name: /^Charles/ }).focus();
    await user.keyboard('{Enter}');
    expect(props.onSelect).toHaveBeenLastCalledWith('charles');
  });

  it('marks the selected card', async () => {
    renderCanvas({ selectedId: 'diana' });
    expect(await screen.findByRole('button', { name: /^Diana/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByRole('button', { name: /^Edward/ })).not.toHaveAttribute('aria-current');
  });

  it('opens a menu with the four relatives behind the "+" button of a card', async () => {
    const { user, props } = renderCanvas();
    const plus = await screen.findByRole('button', { name: 'Add relative to Gina' });
    expect(plus).toHaveAttribute('aria-haspopup', 'menu');

    await user.click(plus);
    const menu = screen.getByRole('menu', { name: 'Add relative to Gina' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Add parent', 'Add partner', 'Add child', 'Add sibling']);
    expect(within(menu).getAllByRole('menuitem')[0]).toHaveFocus();

    await user.click(within(menu).getByRole('menuitem', { name: 'Add child' }));
    expect(props.onAddRelative).toHaveBeenCalledWith('gina', 'child');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(plus).toHaveFocus();
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it('closes the menu with Escape and with a click elsewhere', async () => {
    const { user } = renderCanvas();
    const plus = await screen.findByRole('button', { name: 'Add relative to Hugo' });

    await user.click(plus);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Add child' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(plus).toHaveFocus();

    await user.click(plus);
    await user.click(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('offers to add the first member to an empty tree', async () => {
    const { user, props } = renderCanvas({
      layout: layoutTree([], []),
      members: new Map(),
    });
    await user.click(screen.getByRole('button', { name: 'Add the first member' }));
    expect(props.onAddFirstMember).toHaveBeenCalled();
    expect(screen.queryByLabelText('Family tree')).not.toBeInTheDocument();
  });

  it('centres the view on the member of a focus request, also after the selection changed', async () => {
    const onFocusHandled = vi.fn();
    const { props, rerender } = renderCanvas({ onFocusHandled });
    await screen.findByRole('button', { name: /^Arthur/ });

    // Selecting a card hands React Flow new node objects; that must not stop the view from moving.
    const request = { memberId: 'arthur', nonce: 7 };
    rerender(
      <div style={{ width: 1200, height: 800 }}>
        <TreeCanvas {...props} selectedId="arthur" focusRequest={request} />
      </div>,
    );

    await waitFor(() => expect(onFocusHandled).toHaveBeenCalledWith(request));
    const transform = document.querySelector<HTMLElement>('.react-flow__viewport')!.style.transform;
    const [x, y, zoom] = /translate\(([-\d.e]+)px, ([-\d.e]+)px\) scale\(([-\d.e]+)\)/
      .exec(transform)!
      .slice(1)
      .map(Number);

    // Without layout React Flow assumes a pane of 100×100, so the card's middle must land on (50, 50).
    const arthur = props.layout.cards.find((card) => card.memberId === 'arthur')!;
    expect((arthur.x + arthur.width / 2) * zoom! + x!).toBeCloseTo(50, 1);
    expect((arthur.y + arthur.height / 2) * zoom! + y!).toBeCloseTo(50, 1);
  });
});
