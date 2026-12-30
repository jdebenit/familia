import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';
import type { LinkEntry, TimelineEvent } from './types';

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
});

export function toSlug(id: string): string {
  return id
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function formatDateValue(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  return String(val).trim();
}

export function extractTitle(body: string, fallbackId: string): string {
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

export function makeShortName(title: string): string {
  let s = title
    .replace(/\s*\(«[^»]+»\)/g, '')
    .replace(/\s*«[^»]+»/g, '')
    .replace(
      /\s*\([^)]*(?:candidat|madre de|padre de|abuel[oa]|posibles?|esposa de|esposo de|pareja de|hij[oa] de)[^)]*\)/gi,
      ''
    )
    .trim();
  s = s.split(' / ')[0].trim();
  return s;
}

export function extractYearFromText(text: string): string {
  if (!text) return '';
  const iso = text.match(/\b(1[789]\d{2}|20\d{2})\b/);
  return iso ? iso[1] : '';
}

export function extractBodyField(body: string, fieldRegex: RegExp): string {
  const m = body.match(fieldRegex);
  if (!m) return '';
  return m[1]
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, (_, p) => p.replace(/_/g, ' '))
    .replace(/\*\*|\*|`/g, '')
    .trim();
}

export function buildLifespan(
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
  const nacApprox = /^(?:ca\.|hacia\b)/i.test(nac);
  const defApprox = /^(?:ca\.|hacia\b)/i.test(def);
  const yNacLabel = yNac ? (nacApprox ? `ca. ${yNac}` : yNac) : '';
  const yDefLabel = yDef ? (defApprox ? `ca. ${yDef}` : yDef) : '';

  let lifespan = '';
  if (yNacLabel && yDefLabel) lifespan = `${yNacLabel} – ${yDefLabel}`;
  else if (yNacLabel) lifespan = nacApprox ? yNacLabel : `n. ${yNacLabel}`;
  else if (yDefLabel) lifespan = defApprox ? `f. ${yDefLabel}` : `f. ${yDefLabel}`;
  else {
    const caMatch = body.match(/(?:ca\.|hacia|baut\.)\s*(1[789]\d{2}(?:[–\/]\d{2,4})?)/i);
    if (caMatch) lifespan = caMatch[0];
  }

  return { lifespan, nacText: nac, defText: def };
}

export function extractSubtitle(
  body: string,
  lugarNac: string,
  lugarDef: string,
  yamlSubtitle?: string
): string {
  const cleanYaml = (yamlSubtitle || '').trim();
  if (cleanYaml.length > 0) {
    return cleanYaml.length > 72 ? cleanYaml.slice(0, 69) + '…' : cleanYaml;
  }
  const prof = extractBodyField(body, /^-\s+\*\*(?:Profesión|Oficio|Trayectoria|Cargo)[^:]*:\*\*\s*(.+)$/im);
  if (prof && prof.length > 2) {
    return prof.length > 72 ? prof.slice(0, 69) + '…' : prof;
  }
  const orig = extractBodyField(body, /^-\s+\*\*(?:Origen|Domicilio|Residencia)[^:]*:\*\*\s*(.+)$/im);
  if (orig && orig.length > 2) {
    return orig.length > 72 ? orig.slice(0, 69) + '…' : orig;
  }
  return lugarNac || lugarDef || '';
}

export function extractAllWikiLinks(text: string): string[] {
  const matches = [...text.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g)];
  return [...new Set(matches.map((m) => m[1].replace(/\\+$/, '').trim()))];
}

export function renderObsidianMarkdown(markdown: string, linkMap: Map<string, LinkEntry>): string {
  const withoutH1 = markdown.trimStart().replace(/^#\s+.+\r?\n+/, '');

  const withLinks = withoutH1.replace(
    /\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g,
    (_, rawTarget: string, _anchor: string, rawLabel: string) => {
      const target = rawTarget.replace(/\\+$/, '').trim();
      const entry = linkMap.get(target);
      const label = rawLabel ? rawLabel.trim() : entry?.title || target.replace(/_/g, ' ');
      if (entry) {
        return `<a href="${entry.href}" class="wiki-link wiki-link--${entry.kind}">${label}</a>`;
      }
      return `<span class="wiki-link-unresolved">${label}</span>`;
    }
  );

  let html = md.render(withLinks);

  html = html.replace(
    /<blockquote>\s*<p>\[!(NOTE|IMPORTANT|WARNING|CAUTION|TIP)\]\s*([^\n<]*)(?:<br\s*\/?>|\n)?([\s\S]*?)<\/p>([\s\S]*?)<\/blockquote>/gi,
    (_, type: string, title: string, firstBody: string, restBody: string) => {
      const t = type.toLowerCase();
      const heading = title.trim() || type.toUpperCase();
      return `<div class="callout callout--${t}"><div class="callout__title">${heading}</div><div class="callout__body"><p>${firstBody}</p>${restBody}</div></div>`;
    }
  );

  // Convert Markdown task checkboxes `[ ]` and `[x]` in lists and table cells into clean visual glyphs
  html = html.replace(
    /(<(?:li|td)[^>]*>\s*)\[\s\]\s+/gi,
    '$1<span class="task-check" aria-label="Pendiente">☐</span> '
  );
  html = html.replace(
    /(<(?:li|td)[^>]*>\s*)\[[xX]\]\s+/gi,
    '$1<span class="task-check task-check--done" aria-label="Completado">☑</span> '
  );

  return html;
}

export function parseTimeline(
  vaultRoot: string,
  linkMap: Map<string, LinkEntry>,
  validPersonIds: Set<string>
): TimelineEvent[] {
  const file = path.join(vaultRoot, '02_Cronologia_Consolidada.md');
  if (!fs.existsSync(file)) return [];
  const raw = fs.readFileSync(file, 'utf8');
  const { content } = matter(raw);

  const events: TimelineEvent[] = [];
  const lines = content.split(/\r?\n/);
  let idx = 0;

  const renderInline = (cell: string) => {
    const withLinks = cell.replace(
      /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g,
      (_, rawTarget: string, rawLabel: string) => {
        const target = rawTarget.replace(/\\+$/, '').trim();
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

  const splitTableRow = (line: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inWiki = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const next = line[i + 1];
      if (ch === '[' && next === '[') {
        inWiki = true;
        current += '[[';
        i++;
        continue;
      }
      if (ch === ']' && next === ']') {
        inWiki = false;
        current += ']]';
        i++;
        continue;
      }
      if (ch === '\\' && next === '|') {
        current += '\\|';
        i++;
        continue;
      }
      if (ch === '|' && !inWiki) {
        cells.push(current.trim());
        current = '';
        continue;
      }
      current += ch;
    }
    cells.push(current.trim());
    return cells.slice(1, -1);
  };

  for (const line of lines) {
    if (!line.startsWith('|')) continue;
    if (/^\|\s*(?:Fecha|:---)/i.test(line)) continue;
    const cols = splitTableRow(line);
    if (cols.length < 6) continue;

    const [dateRaw, eventRaw, peopleRaw, placeRaw, sourceRaw, relRaw] = cols;
    const dateText = dateRaw.replace(/\*\*/g, '').trim();
    const yearMatch = dateText.match(/\b(1[789]\d{2}|20\d{2})\b/);
    const year = yearMatch ? parseInt(yearMatch[1], 10) : null;
    const peopleIds = extractAllWikiLinks(peopleRaw).filter((id) => validPersonIds.has(id));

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
