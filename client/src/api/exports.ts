import type { ExportFormat } from '@familytree/shared';
import { rawRequest } from './client';

export interface DownloadedFile {
  blob: Blob;
  filename: string;
}

/** Reads the file name from a Content-Disposition header (RFC 6266 / RFC 5987). */
export function filenameFromContentDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback;

  const encoded = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header);
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1].trim());
    } catch {
      // fall through to the plain filename
    }
  }

  const quoted = /filename\s*=\s*"((?:[^"\\]|\\.)*)"/.exec(header);
  if (quoted?.[1]) return quoted[1].replace(/\\(.)/g, '$1');

  const plain = /filename\s*=\s*([^;]+)/.exec(header);
  if (plain?.[1]) return plain[1].trim();

  return fallback;
}

export async function fetchFamilyExport(
  familyId: string,
  format: Exclude<ExportFormat, 'pdf'>,
): Promise<DownloadedFile> {
  const response = await rawRequest(`/families/${encodeURIComponent(familyId)}/export`, {
    query: { format },
  });
  const extension = format === 'gedcom' ? 'ged' : 'json';
  return {
    blob: await response.blob(),
    filename: filenameFromContentDisposition(
      response.headers.get('Content-Disposition'),
      `family-tree.${extension}`,
    ),
  };
}
