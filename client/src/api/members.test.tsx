import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createApiMock, noContent } from '../test/api';
import { bakerFamily, makeFamilyDetail } from '../test/builders';
import { createTestQueryClient } from '../test/utils';
import { useFamily } from './families';
import { useDeleteMember, useMemberProfile } from './members';

describe('useDeleteMember', () => {
  it('refreshes the family but never asks for the profile of the member it just deleted', async () => {
    const api = createApiMock({
      'GET /families/:id': makeFamilyDetail(bakerFamily()),
      'GET /families/:id/members/:memberId': { member: { id: 'arthur' }, relatives: {} },
      'DELETE /families/:id/members/:memberId': () => noContent(),
    });
    api.install();
    const client = createTestQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => ({
        family: useFamily('family-1'),
        profile: useMemberProfile('family-1', 'arthur'),
        remove: useDeleteMember('family-1'),
      }),
      { wrapper },
    );
    await waitFor(() => {
      expect(result.current.family.isSuccess).toBe(true);
      expect(result.current.profile.isSuccess).toBe(true);
    });

    await act(() => result.current.remove.mutateAsync('arthur'));

    await waitFor(() => expect(api.callsTo('GET', '/families/family-1')).toHaveLength(2));
    expect(api.callsTo('GET', '/families/family-1/members/arthur')).toHaveLength(1);
    expect(api.callsTo('DELETE', '/families/family-1/members/arthur')).toHaveLength(1);
  });
});
