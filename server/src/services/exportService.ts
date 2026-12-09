import type { FamilyExportJson } from '@familytree/shared';
import { toGedcom } from '../domain/gedcom';
import type { Db } from '../db';
import { loadFamilyData } from './familyData';

/** Safe for Content-Disposition: lower-case ASCII letters, digits and dashes only. */
export function slugify(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug || 'family';
}

export function createExportService(
  db: Db,
  appVersion: string,
  now: () => Date = () => new Date(),
) {
  const filename = (familyName: string, at: Date, extension: string) =>
    `${slugify(familyName)}-${at.toISOString().slice(0, 10)}.${extension}`;

  return {
    async json(familyId: string): Promise<{ filename: string; body: FamilyExportJson }> {
      const data = await loadFamilyData(db, familyId);
      const exportedAt = now();
      return {
        filename: filename(data.family.name, exportedAt, 'json'),
        body: {
          format: 'familytree-export',
          version: 1,
          exportedAt: exportedAt.toISOString(),
          family: {
            id: data.family.id,
            name: data.family.name,
            description: data.family.description,
            createdAt: data.family.createdAt.toISOString(),
            updatedAt: data.family.updatedAt.toISOString(),
          },
          members: data.members,
          relationships: data.relationships,
        },
      };
    },

    async gedcom(familyId: string): Promise<{ filename: string; body: string }> {
      const data = await loadFamilyData(db, familyId);
      const exportedAt = now();
      return {
        filename: filename(data.family.name, exportedAt, 'ged'),
        body: toGedcom({
          familyName: data.family.name,
          members: data.members,
          relationships: data.relationships,
          exportedAt,
          appVersion,
        }),
      };
    },
  };
}
