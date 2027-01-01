import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';
import type {
  ContributionChannel,
  ContributionKind,
  ContributionsData,
  ContributionStatus,
  LinkEntry,
  ResearchData,
  TimelineEvent,
} from './types';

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

export function buildLifespan(
  fechaNac: string,
  fechaDef: string
): { lifespan: string; nacText: string; defText: string } {
  const nac = fechaNac.trim();
  const def = fechaDef.trim();

  const yNac = extractYearFromText(nac);
  const yDef = extractYearFromText(def);
  const nacApprox = /^(?:ca\.|hacia\b)/i.test(nac);
  const defApprox = /^(?:ca\.|hacia\b)/i.test(def);
  const yNacLabel = yNac ? (nacApprox ? `ca. ${yNac}` : yNac) : '';
  const yDefLabel = yDef ? (defApprox ? `ca. ${yDef}` : yDef) : '';

  let lifespan = '';
  if (yNacLabel && yDefLabel) lifespan = `${yNacLabel} – ${yDefLabel}`;
  else if (yNacLabel) lifespan = nacApprox ? yNacLabel : `n. ${yNacLabel}`;
  else if (yDefLabel) lifespan = `f. ${yDefLabel}`;

  return { lifespan, nacText: nac, defText: def };
}

export function extractSubtitle(
  lugarNac: string,
  lugarDef: string,
  yamlSubtitle?: string
): string {
  const cleanYaml = (yamlSubtitle || '').trim();
  if (cleanYaml.length > 0) {
    return cleanYaml.length > 72 ? cleanYaml.slice(0, 69) + '…' : cleanYaml;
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

export function renderInlineObsidianMarkdown(text: string, linkMap: Map<string, LinkEntry>): string {
  const withLinks = text.replace(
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
}

export function parseTimeline(
  vaultRoot: string,
  linkMap: Map<string, LinkEntry>,
  validPersonIds: Set<string>
): TimelineEvent[] {
  const yamlFile = path.join(vaultRoot, 'Datos', 'eventos.yaml');
  if (!fs.existsSync(yamlFile)) return [];
  const raw = fs.readFileSync(yamlFile, 'utf8');
  const parsed = matter(`---\n${raw}\n---`).data as { eventos?: unknown[] };
  if (!Array.isArray(parsed.eventos)) return [];

  const events: TimelineEvent[] = [];
  let idx = 0;

  for (const entry of parsed.eventos) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const dateText = String(obj.fecha || '').trim();
    const yearRaw = obj.anio;
    const year =
      typeof yearRaw === 'number' && !Number.isNaN(yearRaw)
        ? yearRaw
        : (() => {
            const m = dateText.match(/\b(1[789]\d{2}|20\d{2})\b/);
            return m ? parseInt(m[1], 10) : null;
          })();
    const sucesoRaw = String(obj.suceso || '').trim();
    const peopleRaw = String(obj.personas || '').trim();
    const placeRaw = String(obj.lugar || '').trim();
    const sourceRaw = String(obj.fuente || '').trim();
    const reliabilityText = String(obj.fiabilidad || '').trim();
    const peopleIds = extractAllWikiLinks(peopleRaw).filter((id) => validPersonIds.has(id));

    events.push({
      id: `evt-${idx++}`,
      dateText,
      year,
      eventHtml: renderInlineObsidianMarkdown(sucesoRaw, linkMap),
      peopleIds,
      peopleHtml: renderInlineObsidianMarkdown(peopleRaw, linkMap),
      placeHtml: renderInlineObsidianMarkdown(placeRaw, linkMap),
      sourceHtml: renderInlineObsidianMarkdown(sourceRaw, linkMap),
      reliabilityText,
    });
  }

  return events;
}

export function parseResearchData(vaultRoot: string, linkMap: Map<string, LinkEntry>): ResearchData {
  const empty: ResearchData = {
    ultimaActualizacion: '',
    activas: [],
    resueltas: [],
    enEspera: [],
    descartadas: [],
    busquedasNegativas: [],
  };
  const yamlFile = path.join(vaultRoot, 'Datos', 'investigacion.yaml');
  if (!fs.existsSync(yamlFile)) return empty;
  const raw = fs.readFileSync(yamlFile, 'utf8');
  const parsed = matter(`---\n${raw}\n---`).data as Record<string, unknown>;

  const toInline = (val: unknown) => renderInlineObsidianMarkdown(String(val ?? '').trim(), linkMap);
  const asArr = (val: unknown): Record<string, unknown>[] =>
    Array.isArray(val) ? val.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object')) : [];

  return {
    ultimaActualizacion: String(parsed.ultima_actualizacion ?? '').trim(),
    activas: asArr(parsed.activas).map((o, i) => ({
      id: String(o.id ?? `act-${i}`),
      titulo: String(o.titulo ?? '').trim(),
      rama: String(o.rama ?? 'materna').trim().toLowerCase(),
      prioridad: String(o.prioridad ?? 'alta').trim().toLowerCase(),
      estado: String(o.estado ?? '').trim(),
      resumenHtml: toInline(o.resumen),
      accionHtml: toInline(o.accion),
      referenciasHtml: Array.isArray(o.referencias) ? o.referencias.map((r) => toInline(r)) : [],
    })),
    resueltas: asArr(parsed.resueltas).map((o, i) => ({
      id: String(o.id ?? `res-${i}`),
      investigacion: String(o.investigacion ?? '').trim(),
      rama: String(o.rama ?? 'materna').trim().toLowerCase(),
      resultadoHtml: toInline(o.resultado),
      evidenciaHtml: toInline(o.evidencia),
      corroboracionHtml: toInline(o.corroboracion),
    })),
    enEspera: asArr(parsed.en_espera).map((o, i) => ({
      id: String(o.id ?? `esp-${i}`),
      investigacion: String(o.investigacion ?? '').trim(),
      rama: String(o.rama ?? 'materna').trim().toLowerCase(),
      condicionHtml: toInline(o.condicion),
      referenciaHtml: toInline(o.referencia),
    })),
    descartadas: asArr(parsed.descartadas).map((o, i) => ({
      id: String(o.id ?? `desc-${i}`),
      pista: String(o.pista ?? '').trim(),
      tipo: String(o.tipo ?? 'documental').trim().toLowerCase(),
      fecha: String(o.fecha ?? '').trim(),
      motivoHtml: toInline(o.motivo),
      fuenteHtml: toInline(o.fuente),
    })),
    busquedasNegativas: asArr(parsed.busquedas_negativas).map((o, i) => ({
      id: String(o.id ?? `neg-${i}`),
      consulta: String(o.consulta ?? '').trim(),
      fecha: String(o.fecha ?? '').trim(),
      coberturaHtml: toInline(o.cobertura),
      notaHtml: toInline(o.nota),
      fuenteHtml: toInline(o.fuente),
    })),
  };
}

const VALID_CONTRIB_KINDS = new Set<ContributionKind>([
  'nuevas_personas',
  'correccion',
  'dato_biografico',
  'documento',
  'foto',
  'historia',
  'pista',
]);

const VALID_CONTRIB_STATUS = new Set<ContributionStatus>([
  'pendiente',
  'incorporada',
  'verificada',
  'descartada',
]);

const VALID_CONTRIB_CHANNELS = new Set<ContributionChannel>([
  'correo',
  'whatsapp',
  'presencial',
  'documento',
  'investigacion',
  'otro',
]);

export function parseContributionsData(
  vaultRoot: string,
  linkMap: Map<string, LinkEntry>
): ContributionsData {
  const empty: ContributionsData = {
    ultimaActualizacion: '',
    aportaciones: [],
  };
  const yamlFile = path.join(vaultRoot, 'Datos', 'aportaciones.yaml');
  if (!fs.existsSync(yamlFile)) return empty;
  const raw = fs.readFileSync(yamlFile, 'utf8');
  const parsed = matter(`---\n${raw}\n---`).data as Record<string, unknown>;

  const toInline = (val: unknown) => renderInlineObsidianMarkdown(String(val ?? '').trim(), linkMap);
  const items = Array.isArray(parsed.aportaciones)
    ? parsed.aportaciones.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    : [];

  return {
    ultimaActualizacion: String(parsed.ultima_actualizacion ?? '').trim(),
    aportaciones: items
      .map((o, i) => {
        const rawTipo = String(o.tipo ?? 'dato_biografico').trim().toLowerCase() as ContributionKind;
        const rawEstado = String(o.estado ?? 'incorporada').trim().toLowerCase() as ContributionStatus;
        const rawCanal = String(o.canal ?? 'otro').trim().toLowerCase() as ContributionChannel;
        const resumenText = String(o.resumen ?? '').trim();
        return {
          id: String(o.id ?? `ap-${i}`),
          fecha: formatDateValue(o.fecha),
          colaboradorId: String(o.colaborador_id ?? '').trim(),
          colaboradorNombre: String(o.colaborador_nombre ?? '').trim(),
          relacion: String(o.relacion ?? '').trim(),
          esTitular: Boolean(o.es_titular),
          canal: VALID_CONTRIB_CHANNELS.has(rawCanal) ? rawCanal : 'otro',
          tipo: VALID_CONTRIB_KINDS.has(rawTipo) ? rawTipo : 'dato_biografico',
          estado: VALID_CONTRIB_STATUS.has(rawEstado) ? rawEstado : 'incorporada',
          rama: String(o.rama ?? 'general').trim().toLowerCase(),
          titulo: String(o.titulo ?? '').trim(),
          resumenText,
          resumenHtml: toInline(resumenText),
          personasNuevas: Number(o.personas_nuevas ?? 0) || 0,
          datosCorregidos: Number(o.datos_corregidos ?? 0) || 0,
          documentosAportados: Number(o.documentos_aportados ?? 0) || 0,
          fotosAportadas: Number(o.fotos_aportadas ?? 0) || 0,
          referenciasHtml: Array.isArray(o.referencias) ? o.referencias.map((r) => toInline(r)) : [],
        };
      })
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id)),
  };
}
