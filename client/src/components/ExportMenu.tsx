import { useState } from 'react';
import type { FamilyMember, Relationship } from '@familytree/shared';
import { errorMessage } from '../api/client';
import { fetchFamilyExport } from '../api/exports';
import { saveBlob } from '../lib/download';
import { downloadTreePdf } from '../lib/pdfExport';
import { Button } from './ui/Button';
import { Menu } from './ui/Menu';
import { useToast } from './ui/Toast';
import { ChevronDownIcon, DownloadIcon } from './ui/icons';

type ExportKind = 'json' | 'pdf' | 'gedcom';

interface ExportMenuProps {
  familyId: string;
  familyName: string;
  /** What is currently shown; the PDF contains exactly this. */
  members: readonly FamilyMember[];
  relationships: readonly Relationship[];
}

/** JSON and GEDCOM come from the API; the PDF is drawn in the browser from the visible tree. */
export function ExportMenu({ familyId, familyName, members, relationships }: ExportMenuProps) {
  const toast = useToast();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (kind: ExportKind) => {
    setBusy(true);
    try {
      if (kind === 'pdf') {
        await downloadTreePdf({ familyName, members, relationships });
        toast.success('Your PDF is ready');
      } else {
        const file = await fetchFamilyExport(familyId, kind);
        saveBlob(file.blob, file.filename);
        toast.success(`Downloaded ${file.filename}`);
      }
    } catch (error) {
      toast.error(`Export failed: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        disabled={busy}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      >
        <DownloadIcon className="size-4" />
        {busy ? 'Exporting…' : 'Export'}
        <ChevronDownIcon className="size-4 text-slate-400" />
      </Button>
      {anchor && (
        <Menu
          anchor={anchor}
          label="Export format"
          align="end"
          onClose={() => setAnchor(null)}
          items={[
            {
              id: 'json',
              label: 'JSON',
              description: 'Full data export for backup',
              onSelect: () => void run('json'),
            },
            {
              id: 'pdf',
              label: 'PDF',
              description: 'Printable diagram of the tree as shown',
              disabled: members.length === 0,
              onSelect: () => void run('pdf'),
            },
            {
              id: 'gedcom',
              label: 'GEDCOM',
              description: 'Standard genealogy format for other software',
              onSelect: () => void run('gedcom'),
            },
          ]}
        />
      )}
    </>
  );
}
