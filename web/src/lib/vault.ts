import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { withBase } from './url';
import type {
  LinkEntry,
  NoteKind,
  PersonRecord,
  VaultData,
  VaultNote,
} from './vault/types';
import {
  buildLifespan,
  extractAllWikiLinks,
  extractSubtitle,
  extractTitle,
  formatDateValue,
  makeShortName,
  parseContributionsData,
  parseResearchData,
  parseTimeline,
  renderObsidianMarkdown,
  toSlug,
} from './vault/markdown';
import { extractExternalLinks, parseAttachments, resolveVerifiedPhoto } from './vault/media';
import { resolvePersonRelations, symmetrizeRelations } from './vault/relations';
import { computeBacklinks, propagateExternalLinks } from './vault/graph';
import { buildSearchIndex, buildTreePersonDTOs } from './vault/serializers';

export { buildTreePersonDTOs };
export type {
  AttachmentItem,
  ExternalLinkItem,
  NoteKind,
  PersonRecord,
  RelationLink,
  SearchItem,
  TimelineEvent,
  VaultData,
  VaultNote,
} from './vault/types';

const VAULT_ROOT = path.resolve(process.cwd(), '..');

function walkMarkdownFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkMarkdownFiles(full));
    } else if (entry.name.endsWith('.md')) {
      results.push(full);
    }
  }
  return results;
}

let cachedVault: VaultData | null = null;

export function getVaultData(): VaultData {
  const isDev = Boolean(typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.DEV);
  if (!isDev && cachedVault) return cachedVault;

  const personFiles = walkMarkdownFiles(path.join(VAULT_ROOT, 'Personas'));
  const fuenteFiles = walkMarkdownFiles(path.join(VAULT_ROOT, 'Fuentes'));
  const lugarFiles = walkMarkdownFiles(path.join(VAULT_ROOT, 'Lugares'));
  const pistaFiles = walkMarkdownFiles(path.join(VAULT_ROOT, 'Pistas_e_Hipotesis'));

  const linkMap = new Map<string, LinkEntry>();
  const validPersonIds = new Set<string>();
  const validFuenteIds = new Set<string>();
  const validLugarIds = new Set<string>();
  const validPistaIds = new Set<string>();

  // Pass 1: register all IDs and titles for wikilink resolution
  const rawPersons = personFiles.map((filePath) => {
    const id = path.basename(filePath, '.md');
    const slug = toSlug(id);
    const parsed = matter(fs.readFileSync(filePath, 'utf8'));
    const title = extractTitle(parsed.content, id);
    validPersonIds.add(id);
    linkMap.set(id, { href: withBase(`/persona/${slug}/`), title: makeShortName(title), kind: 'persona' });
    return { id, slug, filePath, data: parsed.data as Record<string, any>, content: parsed.content, title };
  });

  const readOtherCollection = (
    files: string[],
    kind: Exclude<NoteKind, 'persona'>,
    urlPrefix: string,
    idSet: Set<string>
  ) =>
    files.map((filePath) => {
      const id = path.basename(filePath, '.md');
      const slug = toSlug(id);
      const parsed = matter(fs.readFileSync(filePath, 'utf8'));
      const title = extractTitle(parsed.content, id);
      idSet.add(id);
      linkMap.set(id, { href: withBase(`/${urlPrefix}/${slug}/`), title, kind });
      return { id, slug, kind, filePath, data: parsed.data as Record<string, any>, content: parsed.content, title };
    });

  const rawFuentes = readOtherCollection(fuenteFiles, 'fuente', 'fuente', validFuenteIds);
  const rawLugares = readOtherCollection(lugarFiles, 'lugar', 'lugar', validLugarIds);
  const rawPistas = readOtherCollection(pistaFiles, 'pista', 'pista', validPistaIds);

  // Pass 2: build PersonRecord objects
  const personsById: Record<string, PersonRecord> = {};
  const persons: PersonRecord[] = [];

  for (const item of rawPersons) {
    const d = item.data;
    const gen =
      typeof d.generacion === 'number'
        ? d.generacion
        : d.generacion !== undefined && d.generacion !== '' && !Number.isNaN(Number(d.generacion))
          ? Number(d.generacion)
          : null;
    const rama = String(d.rama || (item.filePath.includes('Candidatos') ? 'candidato' : 'colateral')).toLowerCase();
    const fiabDatos = Number(d.fiabilidad_datos ?? 0);
    const fiabVinculo = Number(d.fiabilidad_vinculo ?? 0);
    const estado = String(d.estado_evidencia || 'pendiente');
    const tags: string[] = Array.isArray(d.tags) ? d.tags.map(String) : [];

    const fechaNacRaw = formatDateValue(d.fecha_nacimiento);
    const fechaDefRaw = formatDateValue(d.fecha_defuncion);
    const lugarNac = String(d.lugar_nacimiento || '').trim();
    const lugarDef = String(d.lugar_defuncion || '').trim();
    const lugarNacId = String(d.lugar_nacimiento_id || '').trim();
    const lugarDefId = String(d.lugar_defuncion_id || '').trim();
    const nombre = String(d.nombre || '').trim();
    const apellidos = String(d.apellidos || '').trim();
    const rawSexo = String(d.sexo || 'U').toUpperCase().trim();
    const sexo: 'M' | 'F' | 'U' = rawSexo === 'M' || rawSexo === 'F' ? rawSexo : 'U';

    const { lifespan, nacText, defText } = buildLifespan(fechaNacRaw, fechaDefRaw);
    const isLiving = Boolean(d.vivo);
    const rels = resolvePersonRelations(d.relaciones, validPersonIds, fiabVinculo || 85);
    const yamlSubtitle = typeof d.resumen === 'string' && d.resumen.trim() ? d.resumen : undefined;

    const allLinks = extractAllWikiLinks(item.content);
    const photoInfo = resolveVerifiedPhoto(VAULT_ROOT, item.id, d);
    const ownAttachments = parseAttachments(VAULT_ROOT, d.adjuntos, item.id, item.title).items;
    const ownExternalLinks = extractExternalLinks(item.content, d.url, d.archivo_o_repositorio);

    const record: PersonRecord = {
      id: item.id,
      slug: item.slug,
      kind: 'persona',
      title: item.title,
      shortName: makeShortName(item.title),
      nombre,
      apellidos,
      sexo,
      generacion: gen,
      rama,
      fiabilidadDatos: fiabDatos,
      fiabilidadVinculo: fiabVinculo,
      estadoEvidencia: estado,
      fechaNacimiento: nacText,
      lugarNacimiento: lugarNac,
      lugarNacimientoId: lugarNacId,
      fechaDefuncion: defText,
      lugarDefuncion: lugarDef,
      lugarDefuncionId: lugarDefId,
      lifespan,
      subtitle: extractSubtitle(lugarNac, lugarDef, yamlSubtitle),
      isLiving,
      fotoUrl: photoInfo.fotoUrl,
      fotoFuente: photoInfo.fotoFuente,
      attachments: ownAttachments,
      externalLinks: ownExternalLinks,
      ultimaActualizacion: formatDateValue(d.ultima_actualizacion),
      tags,
      filePath: item.filePath,
      parents: rels.parents.filter((r) => r.targetId !== item.id),
      spouses: rels.spouses.filter((r) => r.targetId !== item.id),
      children: rels.children.filter((r) => r.targetId !== item.id),
      siblings: rels.siblings.filter((r) => r.targetId !== item.id),
      linkedFuentes: allLinks.filter((id) => validFuenteIds.has(id)),
      linkedLugares: allLinks.filter((id) => validLugarIds.has(id)),
      linkedPistas: allLinks.filter((id) => validPistaIds.has(id)),
      backlinks: [],
      bodyMarkdown: item.content,
      bodyHtml: renderObsidianMarkdown(item.content, linkMap),
    };

    personsById[record.id] = record;
    persons.push(record);
  }

  // Pass 3: Symmetrize family relationships across persons
  symmetrizeRelations(persons, personsById);

  // Pass 4: Build VaultNote objects
  const notesById: Record<string, VaultNote> = {};
  const buildNotes = (rawList: typeof rawFuentes): VaultNote[] =>
    rawList.map((item) => {
      const d = item.data;
      const allLinks = extractAllWikiLinks(item.content);
      const parsedAtt = parseAttachments(VAULT_ROOT, d.adjuntos, item.id, item.title);
      for (const { item: attItem, personIds } of parsedAtt.personMap) {
        for (const pid of personIds) {
          const p = personsById[pid];
          if (p && !p.attachments.some((a) => a.href === attItem.href)) {
            p.attachments.push(attItem);
          }
        }
      }
      const note: VaultNote = {
        id: item.id,
        slug: item.slug,
        kind: item.kind,
        title: item.title,
        subtipo: d.subtipo ? String(d.subtipo) : undefined,
        rama: d.rama ? String(d.rama) : undefined,
        provincia: d.provincia ? String(d.provincia) : undefined,
        pais: d.pais ? String(d.pais) : undefined,
        lat: d.lat !== undefined && d.lat !== '' && !Number.isNaN(Number(d.lat)) ? Number(d.lat) : undefined,
        lng: d.lng !== undefined && d.lng !== '' && !Number.isNaN(Number(d.lng)) ? Number(d.lng) : undefined,
        fiabilidad: Number(d.fiabilidad_fuente ?? d.fiabilidad_hecho ?? d.fiabilidad_vinculo_familiar ?? 0),
        fiabilidadVinculo:
          d.fiabilidad_vinculo !== undefined || d.fiabilidad_vinculo_arbol !== undefined
            ? Number(d.fiabilidad_vinculo ?? d.fiabilidad_vinculo_arbol)
            : undefined,
        estadoEvidencia: String(d.estado_evidencia || ''),
        fecha: formatDateValue(d.fecha_documento || d.fecha_registro),
        ultimaActualizacion: formatDateValue(d.ultima_actualizacion),
        tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
        filePath: item.filePath,
        archivo: d.archivo_o_repositorio ? String(d.archivo_o_repositorio) : undefined,
        signatura: d.signatura ? String(d.signatura) : undefined,
        attachments: parsedAtt.items,
        externalLinks: extractExternalLinks(item.content, d.url, d.archivo_o_repositorio, item.title),
        linkedPersonas:
          item.kind === 'lugar' && Array.isArray(d.personas)
            ? d.personas.map(String).filter((id: string) => validPersonIds.has(id))
            : allLinks.filter((id) => validPersonIds.has(id)),
        backlinks: [],
        bodyMarkdown: item.content,
        bodyHtml: renderObsidianMarkdown(item.content, linkMap),
      };
      notesById[note.id] = note;
      return note;
    });

  const fuentes = buildNotes(rawFuentes).sort((a, b) => a.title.localeCompare(b.title, 'es'));
  const lugares = buildNotes(rawLugares).sort((a, b) => a.title.localeCompare(b.title, 'es'));
  const pistas = buildNotes(rawPistas).sort((a, b) => (b.fiabilidad || 0) - (a.fiabilidad || 0));

  // Pass 5: Graph enrichment (external links propagation & backlinks)
  propagateExternalLinks(persons, notesById);
  computeBacklinks(persons, personsById, [...fuentes, ...lugares, ...pistas], notesById);

  persons.sort((a, b) => {
    const ga = a.generacion ?? 99;
    const gb = b.generacion ?? 99;
    if (ga !== gb) return ga - gb;
    if (a.rama !== b.rama) return a.rama.localeCompare(b.rama, 'es');
    return a.shortName.localeCompare(b.shortName, 'es');
  });

  const timeline = parseTimeline(VAULT_ROOT, linkMap, validPersonIds);
  const research = parseResearchData(VAULT_ROOT, linkMap);
  const contributions = parseContributionsData(VAULT_ROOT, linkMap);

  const boardFile = path.join(VAULT_ROOT, '07_Tablero_Tareas_Investigacion.md');
  const researchBoardHtml = fs.existsSync(boardFile)
    ? renderObsidianMarkdown(matter(fs.readFileSync(boardFile, 'utf8')).content, linkMap)
    : '';

  const searchIndex = buildSearchIndex(persons, fuentes, lugares, pistas);
  const generations = [...new Set(persons.map((p) => p.generacion).filter((g): g is number => g !== null))].sort(
    (a, b) => a - b
  );

  const result: VaultData = {
    persons,
    personsById,
    fuentes,
    lugares,
    pistas,
    notesById,
    timeline,
    research,
    contributions,
    researchBoardHtml,
    searchIndex,
    stats: {
      totalPersons: persons.length,
      totalFuentes: fuentes.length,
      totalLugares: lugares.length,
      totalPistas: pistas.length,
      generations,
    },
  };

  if (!isDev) {
    cachedVault = result;
  }

  return result;
}
