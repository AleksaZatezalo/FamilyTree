import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AddMemberResult,
  CreateMemberInput,
  FamilyMember,
  Member,
  MemberProfile,
  UpdateMemberInput,
} from '@familytree/shared';
import { request } from './client';
import { useInvalidateFamily } from './families';
import { queryKeys, type MemberSearchParams } from './queryKeys';

const membersPath = (familyId: string) => `/families/${encodeURIComponent(familyId)}/members`;
const memberPath = (familyId: string, memberId: string) =>
  `${membersPath(familyId)}/${encodeURIComponent(memberId)}`;

export const membersApi = {
  search: (familyId: string, params: MemberSearchParams, signal?: AbortSignal) =>
    request<FamilyMember[]>(membersPath(familyId), { query: { q: params.q }, signal }),
  profile: (familyId: string, memberId: string, signal?: AbortSignal) =>
    request<MemberProfile>(memberPath(familyId, memberId), { signal }),
  create: (familyId: string, input: CreateMemberInput) =>
    request<AddMemberResult>(membersPath(familyId), { method: 'POST', body: input }),
  update: (familyId: string, memberId: string, input: UpdateMemberInput) =>
    request<Member>(memberPath(familyId, memberId), { method: 'PUT', body: input }),
  remove: (familyId: string, memberId: string) =>
    request<void>(memberPath(familyId, memberId), { method: 'DELETE' }),
};

export function useMemberSearch(familyId: string, params: MemberSearchParams, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.memberSearch(familyId, params),
    queryFn: ({ signal }) => membersApi.search(familyId, params, signal),
    enabled: enabled && params.q.trim() !== '',
    staleTime: 30_000,
  });
}

export function useMemberProfile(familyId: string, memberId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.memberProfile(familyId, memberId ?? ''),
    queryFn: ({ signal }) => membersApi.profile(familyId, memberId ?? '', signal),
    enabled: memberId !== undefined && memberId !== '',
  });
}

export function useAddMember(familyId: string) {
  const invalidate = useInvalidateFamily();
  return useMutation({
    mutationFn: (input: CreateMemberInput) => membersApi.create(familyId, input),
    onSuccess: () => invalidate(familyId),
  });
}

export function useUpdateMember(familyId: string) {
  const invalidate = useInvalidateFamily();
  return useMutation({
    mutationFn: ({ memberId, input }: { memberId: string; input: UpdateMemberInput }) =>
      membersApi.update(familyId, memberId, input),
    onSuccess: () => invalidate(familyId),
  });
}

export function useDeleteMember(familyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => membersApi.remove(familyId, memberId),
    onSuccess: (_result, memberId) => {
      // Asking for the profile of a member who is gone would only produce a 404.
      const gone = queryKeys.memberProfile(familyId, memberId);
      const isGone = (key: readonly unknown[]) =>
        key.length === gone.length && key.every((part, index) => part === gone[index]);
      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.family(familyId),
          predicate: (query) => !isGone(query.queryKey),
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.familyList }),
      ]);
    },
  });
}
