import { bakerFamily } from '../../test/builders';
import { layoutTree } from '../../lib/layout';
import { buildFlow } from './treeFlow';

describe('buildFlow', () => {
  const { members, relationships } = bakerFamily();
  const layout = layoutTree(members, relationships);
  const byId = new Map(members.map((member) => [member.id, member]));

  it('creates one fixed node per card at the position of the layout', () => {
    const flow = buildFlow(layout, byId, null);
    expect(flow.nodes).toHaveLength(members.length);
    for (const card of layout.cards) {
      const node = flow.nodes.find((candidate) => candidate.id === card.memberId)!;
      expect(node.position).toEqual({ x: card.x, y: card.y });
      expect(node.width).toBe(card.width);
      expect(node.height).toBe(card.height);
      expect(node).toMatchObject({ draggable: false, connectable: false, selectable: false });
    }
  });

  it('creates an edge for every link and carries the drawn polyline', () => {
    const flow = buildFlow(layout, byId, null);
    expect(flow.edges.filter((edge) => edge.type === 'partner')).toHaveLength(
      layout.partnerLinks.length,
    );
    expect(flow.edges.filter((edge) => edge.type === 'lineage')).toHaveLength(
      layout.parentLinks.length,
    );
    const ivy = flow.edges.find((edge) => edge.type === 'lineage' && edge.target === 'ivy')!;
    expect(ivy.target).toBe('ivy');
    expect(ivy.data!.points).toEqual(
      layout.parentLinks.find((link) => link.childId === 'ivy')!.points,
    );
  });

  it('marks the selected card and the lines that touch it', () => {
    const flow = buildFlow(layout, byId, 'diana');
    expect(flow.nodes.filter((node) => node.selected).map((node) => node.id)).toEqual(['diana']);
    const active = flow.edges.filter((edge) => edge.data!.active);
    expect(active.length).toBeGreaterThanOrEqual(4);
    expect(
      active.every((edge) =>
        edge.type === 'partner'
          ? edge.id.includes('diana')
          : edge.id.includes('diana') || edge.target === 'diana',
      ),
    ).toBe(true);
    expect(buildFlow(layout, byId, null).edges.some((edge) => edge.data!.active)).toBe(false);
  });

  it('leaves out cards whose member is unknown', () => {
    const flow = buildFlow(layout, new Map([...byId].filter(([id]) => id !== 'arthur')), null);
    expect(flow.nodes.map((node) => node.id)).not.toContain('arthur');
    expect(flow.edges.every((edge) => edge.source !== 'arthur' && edge.target !== 'arthur')).toBe(
      true,
    );
  });
});
