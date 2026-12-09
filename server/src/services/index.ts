import type { Db } from '../db';
import { createExportService } from './exportService';
import { createFamilyService } from './familyService';
import { createMemberService } from './memberService';
import { createRelationshipService } from './relationshipService';

export function createServices(db: Db, appVersion: string) {
  return {
    families: createFamilyService(db),
    members: createMemberService(db),
    relationships: createRelationshipService(db),
    exports: createExportService(db, appVersion),
  };
}

export type Services = ReturnType<typeof createServices>;
