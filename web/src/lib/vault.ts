import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';
import { withBase } from './url';

export type NoteKind = 'persona' | 'fuente' | 'lugar' | 'pista';

export interface RelationLink {
  targetId: string;
  confidence: number;
  isHypothesis: boolean;
  label?: string;
}

export interface ExternalLinkItem {
  label: string;
  url: string;
  host: string;
  sourceTitle?: string;
}

export interface AttachmentItem {
  title: string;
  href: string;
  fileName: string;
  kind: 'pdf' | 'image' | 'file';
  page?: number;
  sourceId?: string;
  sourceTitle?: string;
}

export interface PersonRecord {
  id: string;
  slug: string;
  kind: 'persona';
  title: string;
  shortName: string;
  generacion: number | null;
  rama: string;
  fiabilidadDatos: number;
  fiabilidadVinculo: number;
  estadoEvidencia: string;
  fechaNacimiento: string;
  lugarNacimiento: string;
  fechaDefuncion: string;
  lugarDefuncion: string;
  lifespan: string;
  subtitle: string;
  isLiving: boolean;
  fotoUrl?: string;
  fotoFuente?: string;
  attachments: AttachmentItem[];
  externalLinks: ExternalLinkItem[];
  ultimaActualizacion: string;
  tags: string[];
  filePath: string;
  parents: RelationLink[];
  spouses: RelationLink[];
  children: RelationLink[];
  siblings: RelationLink[];
  linkedFuentes: string[];
  linkedLugares: string[];
  linkedPistas: string[];
  backlinks: { id: string; title: string; kind: NoteKind; href: string }[];
  bodyMarkdown: string;
  bodyHtml: string;
}

export interface VaultNote {
  id: string;
  slug: string;
  kind: Exclude<NoteKind, 'persona'>;
  title: string;
  subtipo?: string;
  rama?: string;
  provincia?: string;
  fiabilidad: number;
  fiabilidadVinculo?: number;
  estadoEvidencia: string;
  fecha?: string;
  ultimaActualizacion: string;
  tags: string[];
  filePath: string;
  archivo?: string;
  signatura?: string;
  attachments: AttachmentItem[];
  externalLinks: ExternalLinkItem[];
  linkedPersonas: string[];
  backlinks: { id: string; title: string; kind: NoteKind; href: string }[];
  bodyMarkdown: string;
  bodyHtml: string;
}

export interface TimelineEvent {
  id: string;
  dateText: string;
  year: number | null;
  eventHtml: string;
  peopleIds: string[];
  peopleHtml: string;
  placeHtml: string;
  sourceHtml: string;
  reliabilityText: string;
}

export interface SearchItem {
  id: string;
  title: string;
  kind: NoteKind;
  href: string;
  subtitle: string;
  rama?: string;
  generacion?: number | null;
  tags: string[];
}

export interface VaultData {
  persons: PersonRecord[];
  personsById: Record<string, PersonRecord>;
  fuentes: VaultNote[];
  lugares: VaultNote[];
  pistas: VaultNote[];
  notesById: Record<string, VaultNote>;
  timeline: TimelineEvent[];
  searchIndex: SearchItem[];
  stats: {
    totalPersons: number;
    totalFuentes: number;
    totalLugares: number;
    totalPistas: number;
    generations: number[];
  };
}

const VAULT_ROOT = path.resolve(process.cwd(), '..');

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
});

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

function toSlug(id: string): string {
  return id
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatDateValue(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  return String(val).trim();
}

function extractTitle(body: string, fallbackId: string): string {
  const m = body.match(/^#\s+(.+)$/m);
  if (m) {
    return m[1]
      .replace(/^(?:Fuente|Pista|Hipótesis):\s*/i, '')
      .replace(/\*\*/g, '')
      .replace(/\*/g, '')
      .trim();
  }
  return fallbackId.replace(/_/g, ' ');
}

function makeShortName(title: string): string {
  let s = title.split(' / ')[0].trim();
  s = s
    .replace(/\s*\(«[^»]+»\)/g, '')
    .replace(/\s*«[^»]+»/g, '')
    .replace(/\s*\([^)]*(?:candidat|madre de|padre de|posibles?|esposa de|esposo de)[^)]*\)/gi, '')
    .trim();
  return s;
}

function extractYearFromText(text: string): string {
  if (!text) return '';
  const iso = text.match(/\b(1[789]\d{2}|20\d{2})\b/);
  if (iso) return iso[1];
  return '';
}

function extractBodyField(body: string, fieldRegex: RegExp): string {
  const m = body.match(fieldRegex);
  if (!m) return '';
  return m[1]
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, (_, p) => p.replace(/_/g, ' '))
    .replace(/\*\*|\*|`/g, '')
    .trim();
}

function buildLifespan(
  fechaNac: string,
  fechaDef: string,
  body: string
): { lifespan: string; nacText: string; defText: string } {
  let nac = fechaNac;
  let def = fechaDef;

  if (!nac) {
    const bodyNac = extractBodyField(body, /^-\s+\*\*(?:Nacimiento|Bautismo)[^:]*:\*\*\s*(.+)$/im);
    if (bodyNac && !/desconocid|pendiente/i.test(bodyNac)) {
      nac = bodyNac.split('*(')[0].split('(')[0].trim();
    }
  }
  if (!def) {
    const bodyDef = extractBodyField(body, /^-\s+\*\*(?:Defunción|Fallecimiento)[^:]*:\*\*\s*(.+)$/im);
    if (bodyDef && !/desconocid|pendiente|viva|vivo/i.test(bodyDef)) {
      def = bodyDef.split('*(')[0].split('(')[0].trim();
    }
  }

  const yNac = extractYearFromText(nac);
  const yDef = extractYearFromText(def);

  let lifespan = '';
  if (yNac && yDef) lifespan = `${yNac} – ${yDef}`;
  else if (yNac) lifespan = `n. ${yNac}`;
  else if (yDef) lifespan = `f. ${yDef}`;
  else {
    // Check if body mentions ca. or baut.
    const caMatch = body.match(/(?:ca\.|hacia|baut\.)\s*(1[789]\d{2}(?:[–\/]\d{2,4})?)/i);
    if (caMatch) lifespan = caMatch[0];
  }

  return { lifespan, nacText: nac, defText: def };
}

function extractSubtitle(body: string, lugarNac: string, lugarDef: string): string {
  const prof = extractBodyField(body, /^-\s+\*\*(?:Profesión|Oficio|Trayectoria|Cargo)[^:]*:\*\*\s*(.+)$/im);
  if (prof && prof.length > 2) {
    return prof.length > 72 ? prof.slice(0, 69) + '…' : prof;
  }
  const orig = extractBodyField(body, /^-\s+\*\*(?:Origen|Domicilio|Residencia)[^:]*:\*\*\s*(.+)$/im);
  if (orig && orig.length > 2) {
    return orig.length > 72 ? orig.slice(0, 69) + '…' : orig;
  }
  const place = lugarNac || lugarDef;
  if (place) return place;
  return '';
}

function extractAllWikiLinks(text: string): string[] {
  const matches = [...text.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g)];
  return [...new Set(matches.map((m) => m[1].trim()))];
}

function extractWikiLinksWithConfidence(text: string, defaultConfidence: number): { id: string; confidence: number }[] {
  const results: { id: string; confidence: number }[] = [];
  const regex = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const id = match[1].trim();
    // Look ahead up to 40 chars for a percentage like (`95%`) or (85%) or 70%
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 45);
    const pctMatch = after.match(/(\d{1,3})%/);
    const confidence = pctMatch ? Math.min(100, parseInt(pctMatch[1], 10)) : defaultConfidence;
    results.push({ id, confidence });
  }
  return results;
}

function parseRelationsSection(
  body: string,
  validPersonIds: Set<string>,
  defaultConfidence: number
): {
  parents: RelationLink[];
  spouses: RelationLink[];
  children: RelationLink[];
  siblings: RelationLink[];
} {
  const parents: RelationLink[] = [];
  const spouses: RelationLink[] = [];
  const children: RelationLink[] = [];
  const siblings: RelationLink[] = [];

  const sectionMatch = body.match(/##\s+Relaciones familiares([\s\S]*?)(?=\n##\s+|\n*$)/i);
  if (!sectionMatch) return { parents, spouses, children, siblings };

  const lines = sectionMatch[1].split('\n');
  let currentCategory: 'parents' | 'spouses' | 'children' | 'siblings' | null = null;
  let currentIsHyp = false;

  const pushUnique = (arr: RelationLink[], item: RelationLink) => {
    if (!validPersonIds.has(item.targetId)) return;
    const existing = arr.find((x) => x.targetId === item.targetId);
    if (!existing) {
      arr.push(item);
    } else if (item.confidence > existing.confidence) {
      existing.confidence = item.confidence;
      existing.isHypothesis = existing.isHypothesis && item.isHypothesis;
    }
  };

  for (const rawLine of lines) {
    const topMatch = rawLine.match(/^-\s+\*\*([^*]+):\*\*(.*)$/);
    if (topMatch) {
      const key = topMatch[1].trim().toLowerCase();
      const rest = topMatch[2] || '';
      currentIsHyp = /posible|probable|provisional|hip[oó]tesis/i.test(key);

      if (/^(?:padre|madre|padres)\b/.test(key)) {
        currentCategory = 'parents';
      } else if (/^(?:c[oó]nyuge|esposa|esposo|posible esposa|posible esposo)\b/.test(key)) {
        currentCategory = 'spouses';
      } else if (/^(?:hijos?|hijas?|posible hijo|posibles? otras? hijas?)\b/.test(key) && !/pol[ií]tic/.test(key)) {
        currentCategory = 'children';
      } else if (/^(?:hermanos?|hermanas?|posible hermano|posibles hermanos|otras posibles hermanas)\b/.test(key) && !/pol[ií]tic/.test(key)) {
        currentCategory = 'siblings';
      } else {
        currentCategory = null;
      }

      if (currentCategory && rest.trim()) {
        // Ignore text inside parenthetical "c.c. [[Spouse]]" when listing children or siblings
        const cleanRest =
          currentCategory === 'children' || currentCategory === 'siblings'
            ? rest.replace(/\b(?:c\.c\.|espos[oa] de|casad[oa] con)\b.*$/i, '')
            : rest;
        for (const link of extractWikiLinksWithConfidence(cleanRest, defaultConfidence)) {
          const isHyp = currentIsHyp || link.confidence < 75;
          const targetArr =
            currentCategory === 'parents'
              ? parents
              : currentCategory === 'spouses'
                ? spouses
                : currentCategory === 'children'
                  ? children
                  : siblings;
          pushUnique(targetArr, { targetId: link.id, confidence: link.confidence, isHypothesis: isHyp });
        }
      }
    } else if (currentCategory && /^\s+(?:-|\d+\.)\s+/.test(rawLine)) {
      const lineIsHyp = currentIsHyp || /posible|probable|hip[oó]tesis/i.test(rawLine);
      const cleanLine =
        currentCategory === 'children' || currentCategory === 'siblings'
          ? rawLine.replace(/\b(?:c\.c\.|espos[oa] de|casad[oa] con|hija de|hijo de)\b.*$/i, '')
          : rawLine;
      for (const link of extractWikiLinksWithConfidence(cleanLine, defaultConfidence)) {
        const isHyp = lineIsHyp || link.confidence < 75;
        const targetArr =
          currentCategory === 'parents'
            ? parents
            : currentCategory === 'spouses'
              ? spouses
              : currentCategory === 'children'
                ? children
                : siblings;
        pushUnique(targetArr, { targetId: link.id, confidence: link.confidence, isHypothesis: isHyp });
      }
    } else if (rawLine.trim() === '') {
      // keep category across single blank lines only if needed; safer to reset on blank line
      currentCategory = null;
    }
  }

  return { parents, spouses, children, siblings };
}

function renderObsidianMarkdown(
  markdown: string,
  linkMap: Map<string, { href: string; title: string; kind: NoteKind }>
): string {
  // Remove leading H1 since page templates render the title hero
  const withoutH1 = markdown.trimStart().replace(/^#\s+.+\r?\n+/, '');

  // Transform Obsidian wikilinks [[Target|Label]] or [[Target]]
  const withLinks = withoutH1.replace(
    /\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g,
    (_, rawTarget: string, _anchor: string, rawLabel: string) => {
      const target = rawTarget.trim();
      const entry = linkMap.get(target);
      const label = (rawLabel ? rawLabel.trim() : entry?.title || target.replace(/_/g, ' '));
      if (entry) {
        return `<a href="${entry.href}" class="wiki-link wiki-link--${entry.kind}">${label}</a>`;
      }
      return `<span class="wiki-link-unresolved">${label}</span>`;
    }
  );

  // Render markdown
  let html = md.render(withLinks);

  // Transform Obsidian callouts > [!TYPE] Title
  html = html.replace(
    /<blockquote>\s*<p>\[!(NOTE|IMPORTANT|WARNING|CAUTION|TIP)\]\s*([^\n<]*)(?:<br\s*\/?>|\n)?([\s\S]*?)<\/p>([\s\S]*?)<\/blockquote>/gi,
    (_, type: string, title: string, firstBody: string, restBody: string) => {
      const t = type.toLowerCase();
      const heading = title.trim() || type.toUpperCase();
      return `<div class="callout callout--${t}"><div class="callout__title">${heading}</div><div class="callout__body"><p>${firstBody}</p>${restBody}</div></div>`;
    }
  );

  return html;
}

function parseTimeline(
  linkMap: Map<string, { href: string; title: string; kind: NoteKind }>,
  validPersonIds: Set<string>
): TimelineEvent[] {
  const file = path.join(VAULT_ROOT, '02_Cronologia_Consolidada.md');
  if (!fs.existsSync(file)) return [];
  const raw = fs.readFileSync(file, 'utf8');
  const { content } = matter(raw);

  const events: TimelineEvent[] = [];
  const lines = content.split(/\r?\n/);
  let idx = 0;

  for (const line of lines) {
    if (!line.startsWith('|')) continue;
    // Skip header & separator
    if (/^\|\s*(?:Fecha|:---)/i.test(line)) continue;
    const cols = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cols.length < 6) continue;

    const [dateRaw, eventRaw, peopleRaw, placeRaw, sourceRaw, relRaw] = cols;
    const dateText = dateRaw.replace(/\*\*/g, '').trim();
    const yearMatch = dateText.match(/\b(1[789]\d{2}|20\d{2})\b/);
    const year = yearMatch ? parseInt(yearMatch[1], 10) : null;

    const peopleIds = extractAllWikiLinks(peopleRaw).filter((id) => validPersonIds.has(id));

    const renderInline = (cell: string) => {
      const withLinks = cell.replace(
        /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g,
        (_, rawTarget: string, rawLabel: string) => {
          const target = rawTarget.trim();
          const entry = linkMap.get(target);
          const label = rawLabel ? rawLabel.trim() : entry?.title || target.replace(/_/g, ' ');
          if (entry) {
            return `<a href="${entry.href}" class="wiki-link wiki-link--${entry.kind}">${label}</a>`;
          }
          return `<span class="wiki-link-unresolved">${label}</span>`;
        }
      );
      return md.renderInline(withLinks);
    };

    events.push({
      id: `evt-${idx++}`,
      dateText,
      year,
      eventHtml: renderInline(eventRaw),
      peopleIds,
      peopleHtml: renderInline(peopleRaw),
      placeHtml: renderInline(placeRaw),
      sourceHtml: renderInline(sourceRaw),
      reliabilityText: relRaw.replace(/\*\*/g, '').trim(),
    });
  }

  return events;
}

function getFriendlyHost(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    return u.hostname.replace(/^www\./i, '');
  } catch {
    return 'web';
  }
}

function extractExternalLinks(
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
    const repoLabel = typeof frontmatterRepo === 'string' && frontmatterRepo.trim() ? frontmatterRepo.trim() : sourceTitle;
    pushLink(frontmatterUrl, repoLabel);
  }

  // Markdown links [Label](https://...)
  for (const m of markdown.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
    pushLink(m[2], m[1]);
  }

  // Bare URLs not already captured
  for (const m of markdown.matchAll(/(?<!\()https?:\/\/[^\s)\]<>"]+/g)) {
    pushLink(m[0]);
  }

  return links;
}

function toAdjuntoPublicHref(relPath: string, page?: number): string {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const withoutPrefix = normalized.replace(/^Adjuntos\//i, '');
  const encoded = withoutPrefix
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const baseHref = withBase(`/adjuntos/${encoded}`);
  return page ? `${baseHref}#page=${page}` : baseHref;
}

function resolveVerifiedPhoto(personId: string, frontmatter: Record<string, any>): { fotoUrl?: string; fotoFuente?: string } {
  const explicit = typeof frontmatter.foto === 'string' ? frontmatter.foto.trim() : '';
  const verifiedFlag = frontmatter.foto_verificada;

  if (explicit && verifiedFlag !== false) {
    const abs = path.resolve(VAULT_ROOT, explicit);
    if (fs.existsSync(abs)) {
      return {
        fotoUrl: toAdjuntoPublicHref(explicit),
        fotoFuente: frontmatter.foto_fuente ? String(frontmatter.foto_fuente) : undefined,
      };
    }
  }

  // Auto-detect verified photo dropped in Adjuntos/Fotos/<Person_ID>.(jpg|jpeg|png|webp|avif) (case-insensitive)
  const fotosDir = path.join(VAULT_ROOT, 'Adjuntos', 'Fotos');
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

function parseAttachments(rawAdjuntos: unknown, sourceId?: string, sourceTitle?: string): { items: AttachmentItem[]; personMap: { item: AttachmentItem; personIds: string[] }[] } {
  const items: AttachmentItem[] = [];
  const personMap: { item: AttachmentItem; personIds: string[] }[] = [];
  if (!Array.isArray(rawAdjuntos)) return { items, personMap };

  for (const entry of rawAdjuntos) {
    if (!entry || typeof entry !== 'object') continue;
    const archivo = typeof (entry as any).archivo === 'string' ? (entry as any).archivo.trim() : '';
    if (!archivo) continue;
    const abs = path.resolve(VAULT_ROOT, archivo);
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

let cachedVault: VaultData | null = null;

export function getVaultData(): VaultData {
  if (cachedVault) return cachedVault;

  const personFiles = walkMarkdownFiles(path.join(VAULT_ROOT, 'Personas'));
  const fuenteFiles = walkMarkdownFiles(path.join(VAULT_ROOT, 'Fuentes'));
  const lugarFiles = walkMarkdownFiles(path.join(VAULT_ROOT, 'Lugares'));
  const pistaFiles = walkMarkdownFiles(path.join(VAULT_ROOT, 'Pistas_e_Hipotesis'));

  const linkMap = new Map<string, { href: string; title: string; kind: NoteKind }>();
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

  const readOtherCollection = (files: string[], kind: Exclude<NoteKind, 'persona'>, urlPrefix: string, idSet: Set<string>) =>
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
    const gen = typeof d.generacion === 'number' ? d.generacion : (
      d.generacion !== undefined && d.generacion !== '' && !Number.isNaN(Number(d.generacion))
        ? Number(d.generacion)
        : null
    );
    const rama = String(d.rama || (item.filePath.includes('Candidatos') ? 'candidato' : 'colateral')).toLowerCase();
    const fiabDatos = Number(d.fiabilidad_datos ?? 0);
    const fiabVinculo = Number(d.fiabilidad_vinculo ?? 0);
    const estado = String(d.estado_evidencia || 'pendiente');
    const tags: string[] = Array.isArray(d.tags) ? d.tags.map(String) : [];

    const fechaNacRaw = formatDateValue(d.fecha_nacimiento);
    const fechaDefRaw = formatDateValue(d.fecha_defuncion);
    const lugarNac = String(d.lugar_nacimiento || '').trim();
    const lugarDef = String(d.lugar_defuncion || '').trim();

    const { lifespan, nacText, defText } = buildLifespan(fechaNacRaw, fechaDefRaw, item.content);

  const vitalSection = item.content.split(/##\s+Relaciones familiares/i)[0];
    const hasDefBullet = /^-\s+\*\*(?:Defunción|Fallecimiento|Entierro|Sepultura|Registro funerario)[^:]*:\*\*\s*(?!desconocid|pendiente|viva|vivo)/im.test(
      vitalSection
    );
    const hasEstadoFallecido =
      /^-\s+\*\*Estado[^:]*:\*\*.*fallecid/im.test(vitalSection) || /\(f\.\)|fallecid[oa]\b/i.test(item.title);
    const isDeceased =
      !tags.includes('vivo') &&
      ((gen !== null && gen >= 2) ||
        Boolean(fechaDefRaw) ||
        hasDefBullet ||
        hasEstadoFallecido ||
        tags.includes('fallecido') ||
        tags.includes('fallecida'));

    const isLiving = !isDeceased;

    const defaultRelConf = fiabVinculo || 85;
    const rels = parseRelationsSection(item.content, validPersonIds, defaultRelConf);

    const allLinks = extractAllWikiLinks(item.content);
    const linkedFuentes = allLinks.filter((id) => validFuenteIds.has(id));
    const linkedLugares = allLinks.filter((id) => validLugarIds.has(id));
    const linkedPistas = allLinks.filter((id) => validPistaIds.has(id));

    const photoInfo = resolveVerifiedPhoto(item.id, d);
    const ownAttachments = parseAttachments(d.adjuntos, item.id, item.title).items;
    const ownExternalLinks = extractExternalLinks(item.content, d.url, d.archivo_o_repositorio);

    const record: PersonRecord = {
      id: item.id,
      slug: item.slug,
      kind: 'persona',
      title: item.title,
      shortName: makeShortName(item.title),
      generacion: gen,
      rama,
      fiabilidadDatos: fiabDatos,
      fiabilidadVinculo: fiabVinculo,
      estadoEvidencia: estado,
      fechaNacimiento: nacText,
      lugarNacimiento: lugarNac,
      fechaDefuncion: defText,
      lugarDefuncion: lugarDef,
      lifespan,
      subtitle: extractSubtitle(item.content, lugarNac, lugarDef),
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
      linkedFuentes,
      linkedLugares,
      linkedPistas,
      backlinks: [],
      bodyMarkdown: item.content,
      bodyHtml: renderObsidianMarkdown(item.content, linkMap),
    };

    personsById[record.id] = record;
    persons.push(record);
  }

  // Pass 3: Symmetrize family relationships across persons
  const ensureLink = (arr: RelationLink[], link: RelationLink) => {
    const existing = arr.find((x) => x.targetId === link.targetId);
    if (!existing) {
      arr.push({ ...link });
    } else if (link.confidence > existing.confidence) {
      existing.confidence = link.confidence;
      existing.isHypothesis = existing.isHypothesis && link.isHypothesis;
    }
  };

  for (const p of persons) {
    for (const parent of p.parents) {
      const target = personsById[parent.targetId];
      if (target) {
        ensureLink(target.children, {
          targetId: p.id,
          confidence: parent.confidence,
          isHypothesis: parent.isHypothesis,
        });
      }
    }
    for (const child of p.children) {
      const target = personsById[child.targetId];
      if (target) {
        ensureLink(target.parents, {
          targetId: p.id,
          confidence: child.confidence,
          isHypothesis: child.isHypothesis,
        });
      }
    }
    for (const spouse of p.spouses) {
      const target = personsById[spouse.targetId];
      if (target) {
        ensureLink(target.spouses, {
          targetId: p.id,
          confidence: spouse.confidence,
          isHypothesis: spouse.isHypothesis,
        });
      }
    }
    for (const sib of p.siblings) {
      const target = personsById[sib.targetId];
      if (target) {
        ensureLink(target.siblings, {
          targetId: p.id,
          confidence: sib.confidence,
          isHypothesis: sib.isHypothesis,
        });
      }
    }
  }

  // Pass 4: Build VaultNote objects
  const notesById: Record<string, VaultNote> = {};
  const buildNotes = (rawList: typeof rawFuentes): VaultNote[] =>
    rawList.map((item) => {
      const d = item.data;
      const allLinks = extractAllWikiLinks(item.content);
      const parsedAtt = parseAttachments(d.adjuntos, item.id, item.title);
      for (const { item: attItem, personIds } of parsedAtt.personMap) {
        for (const pid of personIds) {
          const p = personsById[pid];
          if (p && !p.attachments.some((a) => a.href === attItem.href)) {
            p.attachments.push(attItem);
          }
        }
      }
      const noteExternalLinks = extractExternalLinks(
        item.content,
        d.url,
        d.archivo_o_repositorio,
        item.title
      );
      const note: VaultNote = {
        id: item.id,
        slug: item.slug,
        kind: item.kind,
        title: item.title,
        subtipo: d.subtipo ? String(d.subtipo) : undefined,
        rama: d.rama ? String(d.rama) : undefined,
        provincia: d.provincia ? String(d.provincia) : undefined,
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
        externalLinks: noteExternalLinks,
        linkedPersonas: allLinks.filter((id) => validPersonIds.has(id)),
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

  // Propagate external source links from linked Fuentes & Pistas onto each Person (excluding generic directory)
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

  // Pass 5: Compute backlinks
  const allDocs: Array<{ id: string; title: string; kind: NoteKind; href: string; bodyMarkdown: string }> = [
    ...persons.map((p) => ({
      id: p.id,
      title: p.shortName,
      kind: 'persona' as const,
      href: withBase(`/persona/${p.slug}/`),
      bodyMarkdown: p.bodyMarkdown,
    })),
    ...[...fuentes, ...lugares, ...pistas].map((n) => ({
      id: n.id,
      title: n.title,
      kind: n.kind,
      href: withBase(`/${n.kind}/${n.slug}/`),
      bodyMarkdown: n.bodyMarkdown,
    })),
  ];

  for (const doc of allDocs) {
    const targets = extractAllWikiLinks(doc.bodyMarkdown);
    for (const tId of targets) {
      if (tId === doc.id) continue;
      if (personsById[tId]) {
        if (!personsById[tId].backlinks.some((b) => b.id === doc.id)) {
          personsById[tId].backlinks.push({ id: doc.id, title: doc.title, kind: doc.kind, href: doc.href });
        }
      } else if (notesById[tId]) {
        if (!notesById[tId].backlinks.some((b) => b.id === doc.id)) {
          notesById[tId].backlinks.push({ id: doc.id, title: doc.title, kind: doc.kind, href: doc.href });
        }
      }
    }
  }

  // Sort persons by generation ascending, then rama, then name
  persons.sort((a, b) => {
    const ga = a.generacion ?? 99;
    const gb = b.generacion ?? 99;
    if (ga !== gb) return ga - gb;
    if (a.rama !== b.rama) return a.rama.localeCompare(b.rama, 'es');
    return a.shortName.localeCompare(b.shortName, 'es');
  });

  const timeline = parseTimeline(linkMap, validPersonIds);

  const searchIndex: SearchItem[] = [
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

  const generations = [...new Set(persons.map((p) => p.generacion).filter((g): g is number => g !== null))].sort(
    (a, b) => a - b
  );

  cachedVault = {
    persons,
    personsById,
    fuentes,
    lugares,
    pistas,
    notesById,
    timeline,
    searchIndex,
    stats: {
      totalPersons: persons.length,
      totalFuentes: fuentes.length,
      totalLugares: lugares.length,
      totalPistas: pistas.length,
      generations,
    },
  };

  return cachedVault;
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
