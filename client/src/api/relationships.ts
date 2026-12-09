import { useMutation } from '@tanstack/react-query';
import type {
  CreateRelationshipInput,
  Relationship,
  UpdateRelationshipInput,
} from '@familytree/shared';
import { request } from './client';
import { useInvalidateFamily } from './families';

const relationshipsPath = (familyId: string) =>
  `/families/${encodeURIComponent(familyId)}/relationships`;
const relationshipPath = (familyId: string, relationshipId: string) =>
  `${relationshipsPath(familyId)}/${encodeURIComponent(relationshipId)}`;

export const relationshipsApi = {
  create: (familyId: string, input: CreateRelationshipInput) =>
    request<Relationship>(relationshipsPath(familyId), { method: 'POST', body: input }),
  update: (familyId: string, relationshipId: string, input: UpdateRelationshipInput) =>
    request<Relationship>(relationshipPath(familyId, relationshipId), {
      method: 'PUT',
      body: input,
    }),
  remove: (familyId: string, relationshipId: string) =>
    request<void>(relationshipPath(familyId, relationshipId), { method: 'DELETE' }),
};

export function useCreateRelationship(familyId: string) {
  const invalidate = useInvalidateFamily();
  return useMutation({
    mutationFn: (input: CreateRelationshipInput) => relationshipsApi.create(familyId, input),
    onSuccess: () => invalidate(familyId),
  });
}

export function useUpdateRelationship(familyId: string) {
  const invalidate = useInvalidateFamily();
  return useMutation({
    mutationFn: ({
      relationshipId,
      input,
    }: {
      relationshipId: string;
      input: UpdateRelationshipInput;
    }) => relationshipsApi.update(familyId, relationshipId, input),
    onSuccess: () => invalidate(familyId),
  });
}

export function useDeleteRelationship(familyId: string) {
  const invalidate = useInvalidateFamily();
  return useMutation({
    mutationFn: (relationshipId: string) => relationshipsApi.remove(familyId, relationshipId),
    onSuccess: () => invalidate(familyId),
  });
}
