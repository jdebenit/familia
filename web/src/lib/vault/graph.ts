import { withBase } from '../url';
import { extractAllWikiLinks } from './markdown';
import type { NoteKind, PersonRecord, VaultNote } from './types';

/**
 * Propagates external source links from linked Fuentes & Pistas onto each Person,
 * excluding generic directory notes.
 */
export function propagateExternalLinks(
  persons: PersonRecord[],
  notesById: Record<string, VaultNote>
): void {
  for (const p of persons) {
    const seenUrls = new Set(p.externalLinks.map((l) => l.url));
    const sourceIds = [...new Set([...p.linkedFuentes, ...p.linkedPistas])].filter(
      (id) => id !== 'Directorio_Archivos_y_Fuentes'
    );
    for (const sid of sourceIds) {
      const note = notesById[sid];
      if (!note) continue;
      for (const link of note.externalLinks) {
        if (seenUrls.has(link.url)) continue;
        seenUrls.add(link.url);
        p.externalLinks.push(link);
      }
    }
  }
}

/**
 * Computes incoming wiki-link backlinks across all Persons, Fuentes, Lugares and Pistas.
 */
export function computeBacklinks(
  persons: PersonRecord[],
  personsById: Record<string, PersonRecord>,
  notes: VaultNote[],
  notesById: Record<string, VaultNote>
): void {
  const allDocs: Array<{ id: string; title: string; kind: NoteKind; href: string; bodyMarkdown: string }> = [
    ...persons.map((p) => ({
      id: p.id,
      title: p.shortName,
      kind: 'persona' as const,
      href: withBase(`/persona/${p.slug}/`),
      bodyMarkdown: p.bodyMarkdown,
    })),
    ...notes.map((n) => ({
      id: n.id,
      title: n.title,
      kind: n.kind,
      href: withBase(`/${n.kind}/${n.slug}/`),
      bodyMarkdown: n.bodyMarkdown,
    })),
  ];

  for (const doc of allDocs) {
    for (const tId of extractAllWikiLinks(doc.bodyMarkdown)) {
      if (tId === doc.id) continue;
      const target = personsById[tId] || notesById[tId];
      if (target && !target.backlinks.some((b) => b.id === doc.id)) {
        target.backlinks.push({ id: doc.id, title: doc.title, kind: doc.kind, href: doc.href });
      }
    }
  }
}
