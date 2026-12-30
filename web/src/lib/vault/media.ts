import fs from 'node:fs';
import path from 'node:path';
import { withBase } from '../url';
import type { AttachmentItem, ExternalLinkItem } from './types';

function getFriendlyHost(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    return u.hostname.replace(/^www\./i, '');
  } catch {
    return 'web';
  }
}

export function extractExternalLinks(
  markdown: string,
  frontmatterUrl?: unknown,
  frontmatterRepo?: unknown,
  sourceTitle?: string
): ExternalLinkItem[] {
  const seen = new Set<string>();
  const links: ExternalLinkItem[] = [];

  const pushLink = (url: string, label?: string) => {
    const cleanUrl = url.trim().replace(/[.,;]+$/, '');
    if (!/^https?:\/\//i.test(cleanUrl)) return;
    if (seen.has(cleanUrl)) return;
    seen.add(cleanUrl);
    const host = getFriendlyHost(cleanUrl);
    const cleanLabel = (label || '').replace(/\*\*|\*|`/g, '').trim() || host;
    links.push({ label: cleanLabel, url: cleanUrl, host, sourceTitle });
  };

  if (typeof frontmatterUrl === 'string' && frontmatterUrl.trim()) {
    const repoLabel =
      typeof frontmatterRepo === 'string' && frontmatterRepo.trim()
        ? frontmatterRepo.trim()
        : sourceTitle;
    pushLink(frontmatterUrl, repoLabel);
  }

  for (const m of markdown.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
    pushLink(m[2], m[1]);
  }

  for (const m of markdown.matchAll(/(?<!\()https?:\/\/[^\s)\]<>"]+/g)) {
    pushLink(m[0]);
  }

  return links;
}

export function toAdjuntoPublicHref(relPath: string, page?: number): string {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const withoutPrefix = normalized.replace(/^Adjuntos\//i, '');
  const encoded = withoutPrefix
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const baseHref = withBase(`/adjuntos/${encoded}`);
  return page ? `${baseHref}#page=${page}` : baseHref;
}

export function resolveVerifiedPhoto(
  vaultRoot: string,
  personId: string,
  frontmatter: Record<string, any>
): { fotoUrl?: string; fotoFuente?: string } {
  const explicit = typeof frontmatter.foto === 'string' ? frontmatter.foto.trim() : '';
  const verifiedFlag = frontmatter.foto_verificada;

  if (explicit && verifiedFlag !== false) {
    const abs = path.resolve(vaultRoot, explicit);
    if (fs.existsSync(abs)) {
      return {
        fotoUrl: toAdjuntoPublicHref(explicit),
        fotoFuente: frontmatter.foto_fuente ? String(frontmatter.foto_fuente) : undefined,
      };
    }
  }

  const fotosDir = path.join(vaultRoot, 'Adjuntos', 'Fotos');
  if (fs.existsSync(fotosDir)) {
    const targetLower = personId.toLowerCase();
    const allowedExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);
    for (const fileName of fs.readdirSync(fotosDir)) {
      const ext = path.extname(fileName).toLowerCase();
      if (!allowedExts.has(ext)) continue;
      const baseName = path.basename(fileName, path.extname(fileName)).toLowerCase();
      if (baseName === targetLower) {
        return {
          fotoUrl: toAdjuntoPublicHref(`Adjuntos/Fotos/${fileName}`),
          fotoFuente: frontmatter.foto_fuente ? String(frontmatter.foto_fuente) : 'Archivo familiar',
        };
      }
    }
  }

  return {};
}

export function parseAttachments(
  vaultRoot: string,
  rawAdjuntos: unknown,
  sourceId?: string,
  sourceTitle?: string
): { items: AttachmentItem[]; personMap: { item: AttachmentItem; personIds: string[] }[] } {
  const items: AttachmentItem[] = [];
  const personMap: { item: AttachmentItem; personIds: string[] }[] = [];
  if (!Array.isArray(rawAdjuntos)) return { items, personMap };

  for (const entry of rawAdjuntos) {
    if (!entry || typeof entry !== 'object') continue;
    const archivo = typeof (entry as any).archivo === 'string' ? (entry as any).archivo.trim() : '';
    if (!archivo) continue;
    const abs = path.resolve(vaultRoot, archivo);
    if (!fs.existsSync(abs)) continue;

    const ext = path.extname(archivo).toLowerCase();
    const kind: AttachmentItem['kind'] =
      ext === '.pdf' ? 'pdf' : ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? 'image' : 'file';
    const page = typeof (entry as any).pagina === 'number' ? (entry as any).pagina : undefined;
    const item: AttachmentItem = {
      title: String((entry as any).titulo || path.basename(archivo)),
      href: toAdjuntoPublicHref(archivo, page),
      fileName: path.basename(archivo),
      kind,
      page,
      sourceId,
      sourceTitle,
    };
    items.push(item);
    const personIds = Array.isArray((entry as any).personas) ? (entry as any).personas.map(String) : [];
    if (personIds.length > 0) {
      personMap.push({ item, personIds });
    }
  }
  return { items, personMap };
}
