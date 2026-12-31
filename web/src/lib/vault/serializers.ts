import { withBase } from '../url';
import type { PersonRecord, SearchItem, VaultData, VaultNote } from './types';

export function buildSearchIndex(
  persons: PersonRecord[],
  fuentes: VaultNote[],
  lugares: VaultNote[],
  pistas: VaultNote[]
): SearchItem[] {
  return [
    ...persons.map((p) => ({
      id: p.id,
      title: p.title,
      kind: 'persona' as const,
      href: withBase(`/persona/${p.slug}/`),
      subtitle: [p.generacion !== null ? `G${p.generacion}` : 'Candidato', p.rama, p.lifespan, p.subtitle]
        .filter(Boolean)
        .join(' · '),
      rama: p.rama,
      generacion: p.generacion,
      tags: p.tags,
    })),
    ...fuentes.map((f) => ({
      id: f.id,
      title: f.title,
      kind: 'fuente' as const,
      href: withBase(`/fuente/${f.slug}/`),
      subtitle: [f.subtipo || 'Fuente', f.fecha, f.fiabilidad ? `${f.fiabilidad}%` : ''].filter(Boolean).join(' · '),
      tags: f.tags,
    })),
    ...lugares.map((l) => ({
      id: l.id,
      title: l.title,
      kind: 'lugar' as const,
      href: withBase(`/lugar/${l.slug}/`),
      subtitle: [l.provincia, 'Lugar'].filter(Boolean).join(' · '),
      tags: l.tags,
    })),
    ...pistas.map((p) => ({
      id: p.id,
      title: p.title,
      kind: 'pista' as const,
      href: withBase(`/pista/${p.slug}/`),
      subtitle: [p.rama ? `Rama ${p.rama}` : 'Pista', p.fiabilidad ? `${p.fiabilidad}%` : ''].filter(Boolean).join(' · '),
      tags: p.tags,
    })),
  ];
}

export function buildTreePersonDTOs(vault: VaultData, includeLinks = true) {
  return vault.persons.map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    shortName: p.shortName,
    generacion: p.generacion,
    rama: p.rama,
    fiabilidadDatos: p.fiabilidadDatos,
    fiabilidadVinculo: p.fiabilidadVinculo,
    estadoEvidencia: p.estadoEvidencia,
    fechaNacimiento: p.fechaNacimiento,
    lugarNacimiento: p.lugarNacimiento,
    fechaDefuncion: p.fechaDefuncion,
    lugarDefuncion: p.lugarDefuncion,
    lifespan: p.lifespan,
    subtitle: p.subtitle,
    isLiving: p.isLiving,
    fotoUrl: p.fotoUrl,
    fotoFuente: p.fotoFuente,
    attachments: p.attachments.map((a) => ({ title: a.title, href: a.href, kind: a.kind, page: a.page })),
    externalLinks: includeLinks ? p.externalLinks.slice(0, 12) : [],
    tags: p.tags,
    parents: includeLinks ? p.parents : [],
    spouses: includeLinks ? p.spouses : [],
    children: includeLinks ? p.children : [],
    siblings: includeLinks ? p.siblings : [],
    linkedFuentes: includeLinks
      ? p.linkedFuentes
          .map((id) => vault.notesById[id])
          .filter(Boolean)
          .map((n) => ({ id: n.id, title: n.title, href: withBase(`/fuente/${n.slug}/`) }))
      : [],
    linkedLugares: includeLinks
      ? p.linkedLugares
          .map((id) => vault.notesById[id])
          .filter(Boolean)
          .map((n) => ({ id: n.id, title: n.title, href: withBase(`/lugar/${n.slug}/`) }))
      : [],
    linkedPistas: includeLinks
      ? p.linkedPistas
          .map((id) => vault.notesById[id])
          .filter(Boolean)
          .map((n) => ({ id: n.id, title: n.title, href: withBase(`/pista/${n.slug}/`) }))
      : [],
  }));
}
