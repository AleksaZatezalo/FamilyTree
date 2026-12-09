import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateFamilyInput,
  FamilyDetail,
  FamilySummary,
  UpdateFamilyInput,
} from '@familytree/shared';
import { request } from './client';
import { queryKeys } from './queryKeys';

const familyPath = (familyId: string) => `/families/${encodeURIComponent(familyId)}`;

export const familiesApi = {
  list: (signal?: AbortSignal) => request<FamilySummary[]>('/families', { signal }),
  get: (familyId: string, signal?: AbortSignal) =>
    request<FamilyDetail>(familyPath(familyId), { signal }),
  create: (input: CreateFamilyInput) =>
    request<FamilyDetail>('/families', { method: 'POST', body: input }),
  update: (familyId: string, input: UpdateFamilyInput) =>
    request<FamilySummary>(familyPath(familyId), { method: 'PUT', body: input }),
  remove: (familyId: string) => request<void>(familyPath(familyId), { method: 'DELETE' }),
};

/** Refreshes everything that depends on one family: its detail, profiles, searches and the list. */
export function useInvalidateFamily() {
  const queryClient = useQueryClient();
  return (familyId: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.family(familyId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.familyList }),
    ]);
}

export function useFamilies() {
  return useQuery({
    queryKey: queryKeys.familyList,
    queryFn: ({ signal }) => familiesApi.list(signal),
  });
}

export function useFamily(familyId: string) {
  return useQuery({
    queryKey: queryKeys.family(familyId),
    queryFn: ({ signal }) => familiesApi.get(familyId, signal),
    enabled: familyId !== '',
  });
}

export function useCreateFamily() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateFamilyInput) => familiesApi.create(input),
    onSuccess: (family) => {
      queryClient.setQueryData(queryKeys.family(family.id), family);
      return queryClient.invalidateQueries({ queryKey: queryKeys.familyList });
    },
  });
}

export function useUpdateFamily(familyId: string) {
  const invalidate = useInvalidateFamily();
  return useMutation({
    mutationFn: (input: UpdateFamilyInput) => familiesApi.update(familyId, input),
    onSuccess: () => invalidate(familyId),
  });
}

export function useDeleteFamily() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (familyId: string) => familiesApi.remove(familyId),
    onSuccess: (_result, familyId) => {
      queryClient.removeQueries({ queryKey: queryKeys.family(familyId) });
      return queryClient.invalidateQueries({ queryKey: queryKeys.familyList });
    },
  });
}
