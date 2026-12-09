import { Router } from 'express';
import {
  createFamilySchema,
  createMemberSchema,
  createRelationshipSchema,
  exportQuerySchema,
  familyParamsSchema,
  memberParamsSchema,
  memberQuerySchema,
  relationshipParamsSchema,
  updateFamilySchema,
  updateMemberSchema,
  updateRelationshipSchema,
} from '@familytree/shared';
import { badRequest } from '../http/errors';
import type { Services } from '../services';

export function familiesRouter(services: Services): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json(await services.families.list());
  });

  router.post('/', async (req, res) => {
    const input = createFamilySchema.parse(req.body);
    const family = await services.families.create(input);
    res.status(201).location(`/api/families/${family.id}`).json(family);
  });

  router.get('/:id', async (req, res) => {
    const { id } = familyParamsSchema.parse(req.params);
    res.json(await services.families.get(id));
  });

  router.put('/:id', async (req, res) => {
    const { id } = familyParamsSchema.parse(req.params);
    res.json(await services.families.update(id, updateFamilySchema.parse(req.body)));
  });

  router.delete('/:id', async (req, res) => {
    const { id } = familyParamsSchema.parse(req.params);
    await services.families.remove(id);
    res.status(204).end();
  });

  router.get('/:id/members', async (req, res) => {
    const { id } = familyParamsSchema.parse(req.params);
    res.json(await services.members.search(id, memberQuerySchema.parse(req.query)));
  });

  router.post('/:id/members', async (req, res) => {
    const { id } = familyParamsSchema.parse(req.params);
    const result = await services.members.create(id, createMemberSchema.parse(req.body));
    res.status(201).location(`/api/families/${id}/members/${result.member.id}`).json(result);
  });

  router.get('/:id/members/:memberId', async (req, res) => {
    const { id, memberId } = memberParamsSchema.parse(req.params);
    res.json(await services.members.profile(id, memberId));
  });

  router.put('/:id/members/:memberId', async (req, res) => {
    const { id, memberId } = memberParamsSchema.parse(req.params);
    res.json(await services.members.update(id, memberId, updateMemberSchema.parse(req.body)));
  });

  router.delete('/:id/members/:memberId', async (req, res) => {
    const { id, memberId } = memberParamsSchema.parse(req.params);
    await services.members.remove(id, memberId);
    res.status(204).end();
  });

  router.post('/:id/relationships', async (req, res) => {
    const { id } = familyParamsSchema.parse(req.params);
    const relationship = await services.relationships.create(
      id,
      createRelationshipSchema.parse(req.body),
    );
    res.status(201).json(relationship);
  });

  router.put('/:id/relationships/:relationshipId', async (req, res) => {
    const { id, relationshipId } = relationshipParamsSchema.parse(req.params);
    res.json(
      await services.relationships.update(
        id,
        relationshipId,
        updateRelationshipSchema.parse(req.body),
      ),
    );
  });

  router.delete('/:id/relationships/:relationshipId', async (req, res) => {
    const { id, relationshipId } = relationshipParamsSchema.parse(req.params);
    await services.relationships.remove(id, relationshipId);
    res.status(204).end();
  });

  router.get('/:id/export', async (req, res) => {
    const { id } = familyParamsSchema.parse(req.params);
    const { format } = exportQuerySchema.parse(req.query);
    if (format === 'pdf') {
      throw badRequest(
        'PDF export is rendered in the browser from the diagram; the API serves format=json and format=gedcom',
      );
    }

    const file =
      format === 'gedcom' ? await services.exports.gedcom(id) : await services.exports.json(id);
    res.set({
      'Content-Type':
        format === 'gedcom'
          ? 'application/x-gedcom; charset=utf-8'
          : 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${file.filename}"`,
      'Cache-Control': 'no-store',
    });
    res.send(typeof file.body === 'string' ? file.body : JSON.stringify(file.body, null, 2));
  });

  return router;
}
