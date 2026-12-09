export interface MemberSearchParams {
  q: string;
}

export const queryKeys = {
  families: ['families'] as const,
  familyList: ['families', 'list'] as const,
  family: (familyId: string) => ['families', 'detail', familyId] as const,
  memberProfile: (familyId: string, memberId: string) =>
    ['families', 'detail', familyId, 'profile', memberId] as const,
  memberSearch: (familyId: string, params: MemberSearchParams) =>
    ['families', 'detail', familyId, 'search', params] as const,
};
