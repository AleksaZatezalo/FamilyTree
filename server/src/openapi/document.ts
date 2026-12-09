import { z } from 'zod';
import {
  createFamilySchema,
  createMemberSchema,
  createRelationshipSchema,
  updateFamilySchema,
  updateMemberSchema,
  updateRelationshipSchema,
} from '@familytree/shared';
import './responseSchemas';

// Request bodies are registered under their own names so they show up as components.
const requestSchemas = {
  CreateFamily: createFamilySchema,
  UpdateFamily: updateFamilySchema,
  CreateMember: createMemberSchema,
  UpdateMember: updateMemberSchema,
  CreateRelationship: createRelationshipSchema,
  UpdateRelationship: updateRelationshipSchema,
};
for (const [id, schema] of Object.entries(requestSchemas)) schema.meta({ id });

type Json = Record<string, unknown>;

const ref = (name: string): Json => ({ $ref: `#/components/schemas/${name}` });
const jsonContent = (schema: Json) => ({ 'application/json': { schema } });
const requestBody = (name: string) => ({ required: true, content: jsonContent(ref(name)) });

const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: 'The request is invalid (validation error, malformed JSON or a rule was broken)',
  404: 'The family, member or relationship does not exist',
  409: 'The change conflicts with existing data (duplicate, cycle, too many biological parents)',
  413: 'The request body is too large',
  421: 'The Host header is not in ALLOWED_HOSTS',
};
const errors = (...statuses: number[]): Json =>
  Object.fromEntries(
    statuses.map((status) => [
      String(status),
      { description: ERROR_DESCRIPTIONS[status], content: jsonContent(ref('ApiError')) },
    ]),
  );

const success = (status: string, description: string, schema?: Json): Json => ({
  [status]: schema ? { description, content: jsonContent(schema) } : { description },
});

const idParam = {
  name: 'id',
  in: 'path',
  required: true,
  description: 'Family id',
  schema: { type: 'string', format: 'uuid' },
};
const memberIdParam = { ...idParam, name: 'memberId', description: 'Member id' };
const relationshipIdParam = { ...idParam, name: 'relationshipId', description: 'Relationship id' };

const arrayOf = (name: string): Json => ({ type: 'array', items: ref(name) });

export function buildOpenApiDocument(version: string): Json {
  const generated = z.toJSONSchema(z.globalRegistry, {
    io: 'input',
    uri: (id) => `#/components/schemas/${id}`,
  }) as { schemas: Record<string, Json> };

  const schemas = Object.fromEntries(
    Object.entries(generated.schemas).map(([name, schema]) => {
      const { $schema: _ignored, ...rest } = schema;
      return [name, rest];
    }),
  );

  return {
    openapi: '3.1.0',
    info: {
      title: 'FamilyTree API',
      version,
      description:
        'REST API for creating, managing and exporting family trees. Relationships are stored as ' +
        'parent→child links and partnerships; siblings, grandparents, aunts, uncles and cousins ' +
        'are derived. The API has no authentication: it is meant to run on localhost, and rejects ' +
        'unknown Host and Origin headers.',
    },
    servers: [{ url: '/api' }],
    tags: [
      { name: 'System' },
      { name: 'Families' },
      { name: 'Members' },
      { name: 'Relationships' },
      { name: 'Export' },
    ],
    paths: {
      '/health': {
        get: {
          tags: ['System'],
          summary: 'Health check',
          responses: {
            ...success('200', 'The service and its database are up', ref('HealthStatus')),
            '503': {
              description: 'The database is unreachable',
              content: jsonContent(ref('HealthStatus')),
            },
          },
        },
      },
      '/families': {
        get: {
          tags: ['Families'],
          summary: 'List all families',
          responses: success('200', 'Families, newest first', arrayOf('FamilySummary')),
        },
        post: {
          tags: ['Families'],
          summary: 'Create a family together with its founding member',
          requestBody: requestBody('CreateFamily'),
          responses: {
            ...success('201', 'The new family', ref('FamilyDetail')),
            ...errors(400, 413),
          },
        },
      },
      '/families/{id}': {
        parameters: [idParam],
        get: {
          tags: ['Families'],
          summary: 'Get a family with all members, relationships and generations',
          responses: { ...success('200', 'The family', ref('FamilyDetail')), ...errors(400, 404) },
        },
        put: {
          tags: ['Families'],
          summary: 'Rename a family or change its description',
          requestBody: requestBody('UpdateFamily'),
          responses: {
            ...success('200', 'The updated family', ref('FamilySummary')),
            ...errors(400, 404),
          },
        },
        delete: {
          tags: ['Families'],
          summary: 'Delete a family and everything in it',
          responses: { ...success('204', 'Deleted'), ...errors(400, 404) },
        },
      },
      '/families/{id}/members': {
        parameters: [idParam],
        get: {
          tags: ['Members'],
          summary: 'Search and filter members',
          description:
            'Free text matches names first, then places, notes and years (case and accent insensitive; every word must match).',
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string', maxLength: 200 } },
            {
              name: 'generation',
              in: 'query',
              description: 'Comma-separated or repeated generation numbers',
              schema: { type: 'string', example: '1,2' },
            },
            {
              name: 'gender',
              in: 'query',
              schema: { type: 'string', enum: ['MALE', 'FEMALE', 'OTHER', 'UNKNOWN'] },
            },
            { name: 'living', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
          ],
          responses: {
            ...success('200', 'Matching members', arrayOf('FamilyMember')),
            ...errors(400, 404),
          },
        },
        post: {
          tags: ['Members'],
          summary: 'Add a member, optionally related to an existing member',
          description:
            'The optional `relation` links the new member to `toMemberId` as a parent, child, spouse or ' +
            'sibling. A sibling shares the parents of `toMemberId`; if there are none, a placeholder ' +
            '"Unknown" parent is created. Editing a placeholder turns it into a regular member.',
          requestBody: requestBody('CreateMember'),
          responses: {
            ...success(
              '201',
              'The new member and the relationships created with it',
              ref('AddMemberResult'),
            ),
            ...errors(400, 404, 409, 413),
          },
        },
      },
      '/families/{id}/members/{memberId}': {
        parameters: [idParam, memberIdParam],
        get: {
          tags: ['Members'],
          summary: 'Get a member with their relatives',
          responses: {
            ...success('200', 'The member profile', ref('MemberProfile')),
            ...errors(400, 404),
          },
        },
        put: {
          tags: ['Members'],
          summary: 'Update a member (only the fields sent change; null clears a field)',
          requestBody: requestBody('UpdateMember'),
          responses: {
            ...success('200', 'The updated member', ref('Member')),
            ...errors(400, 404),
          },
        },
        delete: {
          tags: ['Members'],
          summary: 'Delete a member and their relationships',
          responses: { ...success('204', 'Deleted'), ...errors(400, 404) },
        },
      },
      '/families/{id}/relationships': {
        parameters: [idParam],
        post: {
          tags: ['Relationships'],
          summary: 'Link two existing members as parent and child, or as partners',
          responses: {
            ...success('201', 'The new relationship', ref('Relationship')),
            ...errors(400, 404, 409),
          },
          requestBody: requestBody('CreateRelationship'),
        },
      },
      '/families/{id}/relationships/{relationshipId}': {
        parameters: [idParam, relationshipIdParam],
        put: {
          tags: ['Relationships'],
          summary: 'Change the details of a relationship',
          requestBody: requestBody('UpdateRelationship'),
          responses: {
            ...success('200', 'The updated relationship', ref('Relationship')),
            ...errors(400, 404, 409),
          },
        },
        delete: {
          tags: ['Relationships'],
          summary: 'Remove a relationship',
          responses: { ...success('204', 'Removed'), ...errors(400, 404) },
        },
      },
      '/families/{id}/export': {
        parameters: [idParam],
        get: {
          tags: ['Export'],
          summary: 'Download a family as JSON (full backup) or GEDCOM 5.5.1',
          description:
            'PDF diagrams are rendered in the browser; requesting format=pdf returns 400. ' +
            'Step-parent links have no GEDCOM equivalent and are omitted from GEDCOM files.',
          parameters: [
            {
              name: 'format',
              in: 'query',
              schema: { type: 'string', enum: ['json', 'gedcom'], default: 'json' },
            },
          ],
          responses: {
            '200': {
              description: 'An attachment',
              content: {
                'application/json': { schema: ref('FamilyExport') },
                'application/x-gedcom': { schema: { type: 'string' } },
              },
            },
            ...errors(400, 404),
          },
        },
      },
    },
    components: { schemas },
  };
}
