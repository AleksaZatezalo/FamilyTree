import type { Express } from 'express';
import request from 'supertest';
import type { z } from 'zod';
import type {
  AddMemberResult,
  CreateFamilyInput,
  CreateMemberInput,
  FamilyDetail,
  FamilyMember,
} from '@familytree/shared';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { createPrismaClient } from '../src/db';
import type { Db } from '../src/db';
import { createLogger } from '../src/logger';

interface TestContext {
  db: Db;
  app: Express;
}

let context: TestContext | undefined;

/** One app and database client per test file, bound to the schema created in globalSetup. */
export function testContext(): TestContext {
  if (!context) {
    const config = loadConfig({
      ...process.env,
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      CLIENT_DIST_DIR: '/nonexistent',
    });
    const db = createPrismaClient(config.databaseUrl);
    context = { db, app: createApp({ db, config, logger: createLogger(config) }) };
  }
  return context;
}

export async function resetDatabase() {
  await testContext().db.family.deleteMany();
}

export async function closeDatabase() {
  await context?.db.$disconnect();
  context = undefined;
}

export const api = () => request(testContext().app);

/** Parses a response body with a Zod schema so the tests double as contract checks. */
export const parseWith = <T extends z.ZodType>(schema: T, body: unknown): z.output<T> =>
  schema.parse(body);

export async function createFamily(
  overrides: Partial<CreateFamilyInput> = {},
): Promise<FamilyDetail> {
  const response = await api()
    .post('/api/families')
    .send({
      name: 'The Novaks',
      foundingMember: { firstName: 'Anton', lastName: 'Novak', gender: 'MALE' },
      ...overrides,
    })
    .expect(201);
  return response.body as FamilyDetail;
}

export async function addMember(
  familyId: string,
  body: CreateMemberInput,
  expectedStatus = 201,
): Promise<AddMemberResult> {
  const response = await api()
    .post(`/api/families/${familyId}/members`)
    .send(body)
    .expect(expectedStatus);
  return response.body as AddMemberResult;
}

export async function getFamily(familyId: string): Promise<FamilyDetail> {
  const response = await api().get(`/api/families/${familyId}`).expect(200);
  return response.body as FamilyDetail;
}

export const founderOf = (family: FamilyDetail): FamilyMember =>
  family.members.find((member) => member.isFounder)!;
