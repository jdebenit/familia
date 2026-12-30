import type { PersonRecord, RelationLink } from './types';

function extractWikiLinksWithConfidence(
  text: string,
  defaultConfidence: number
): { id: string; confidence: number }[] {
  const results: { id: string; confidence: number }[] = [];
  const regex = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const id = match[1].trim();
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 45);
    const pctMatch = after.match(/(\d{1,3})%/);
    const confidence = pctMatch ? Math.min(100, parseInt(pctMatch[1], 10)) : defaultConfidence;
    results.push({ id, confidence });
  }
  return results;
}

export function detectIsLiving(
  content: string,
  title: string,
  gen: number | null,
  fechaDefRaw: string,
  tags: string[],
  yamlVivo?: unknown
): boolean {
  if (typeof yamlVivo === 'boolean') return yamlVivo;

  const vitalSection = content.split(/##\s+Relaciones familiares/i)[0];
  const hasDefBullet =
    /^-\s+\*\*(?:Defunción|Fallecimiento|Entierro|Sepultura|Registro funerario)[^:]*:\*\*\s*(?!desconocid|pendiente|viva|vivo)/im.test(
      vitalSection
    );
  const hasEstadoFallecido =
    /^-\s+\*\*Estado[^:]*:\*\*.*fallecid/im.test(vitalSection) ||
    /\(f\.\)|fallecid[oa]\b/i.test(title);
  const isDeceased =
    !tags.includes('vivo') &&
    ((gen !== null && gen >= 2) ||
      Boolean(fechaDefRaw) ||
      hasDefBullet ||
      hasEstadoFallecido ||
      tags.includes('fallecido') ||
      tags.includes('fallecida'));

  return !isDeceased;
}

/**
 * Strips explanatory parenthetical notes that mention other relatives/informants
 * (e.g. "(testimonio familiar de [[Ana_de_Benito_Montoya]]; pendiente confirmar con [[...]])"
 * or "(casado con [[...]])") without removing legitimate person links like "(85% / [[Julio_Montoya_Fernandez]] 75%)".
 */
function stripExplanatoryNotes(text: string, category: 'parents' | 'spouses' | 'children' | 'siblings'): string {
  // Remove [[wikilinks]] inside explanatory parentheticals while preserving confidence percentages (e.g. 85%, 35%)
  let cleaned = text.replace(
    /\([^)]*(?:testimonio|confirmar|pendiente|ampliar|informante|aportad|remitid|citad|casad[oa]\s+con|c\.c\.|espos[oa]\s+de|hij[oa]\s+de|prim[oa]s?\s+herman[oa]s?)[^)]*\)/gi,
    (match) => match.replace(/\[\[[^\]]+\]\]/g, '')
  );
  if (category === 'children' || category === 'siblings') {
    cleaned = cleaned.replace(/\b(?:c\.c\.|espos[oa] de|casad[oa] con|hija de|hijo de)\b.*$/i, '');
  }
  return cleaned;
}

export function parseRelationsSection(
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

  const getTargetArr = (cat: 'parents' | 'spouses' | 'children' | 'siblings') =>
    cat === 'parents' ? parents : cat === 'spouses' ? spouses : cat === 'children' ? children : siblings;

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
        const cleanRest = stripExplanatoryNotes(rest, currentCategory);
        for (const link of extractWikiLinksWithConfidence(cleanRest, defaultConfidence)) {
          const isHyp = currentIsHyp || link.confidence < 75;
          pushUnique(getTargetArr(currentCategory), {
            targetId: link.id,
            confidence: link.confidence,
            isHypothesis: isHyp,
          });
        }
      }
    } else if (currentCategory && /^\s+(?:-|\d+\.)\s+/.test(rawLine)) {
      const lineIsHyp = currentIsHyp || /posible|probable|hip[oó]tesis/i.test(rawLine);
      const cleanLine = stripExplanatoryNotes(rawLine, currentCategory);
      for (const link of extractWikiLinksWithConfidence(cleanLine, defaultConfidence)) {
        const isHyp = lineIsHyp || link.confidence < 75;
        pushUnique(getTargetArr(currentCategory), {
          targetId: link.id,
          confidence: link.confidence,
          isHypothesis: isHyp,
        });
      }
    } else if (rawLine.trim() === '') {
      currentCategory = null;
    }
  }

  return { parents, spouses, children, siblings };
}

function normalizeYamlPersonId(raw: string): string {
  const trimmed = raw.trim();
  const wiki = trimmed.match(/^\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]$/);
  return (wiki ? wiki[1] : trimmed).trim();
}

function parseYamlRelationList(
  entries: unknown,
  validPersonIds: Set<string>,
  defaultConfidence: number
): RelationLink[] {
  if (!Array.isArray(entries)) return [];
  const results: RelationLink[] = [];

  for (const entry of entries) {
    let rawId = '';
    let confidence = defaultConfidence;
    let explicitHyp: boolean | undefined;

    if (typeof entry === 'string') {
      rawId = entry;
    } else if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      rawId = String(obj.id ?? obj.persona ?? obj.targetId ?? '');
      const rawConf = obj.fiabilidad ?? obj.confidence;
      if (rawConf !== undefined && rawConf !== '' && !Number.isNaN(Number(rawConf))) {
        confidence = Math.max(0, Math.min(100, Number(rawConf)));
      }
      if (typeof obj.hipotesis === 'boolean') explicitHyp = obj.hipotesis;
      else if (typeof obj.isHypothesis === 'boolean') explicitHyp = obj.isHypothesis;
    }

    const id = normalizeYamlPersonId(rawId);
    if (!id || !validPersonIds.has(id)) continue;

    const isHypothesis = explicitHyp ?? confidence < 75;
    const existing = results.find((x) => x.targetId === id);
    if (!existing) {
      results.push({ targetId: id, confidence, isHypothesis });
    } else if (confidence > existing.confidence) {
      existing.confidence = confidence;
      existing.isHypothesis = existing.isHypothesis && isHypothesis;
    }
  }

  return results;
}

/**
 * Resolves family relations with priority for structured YAML `relaciones:`
 * (padres, conyuges, hijos, hermanos). Falls back to parsing the Markdown
 * `## Relaciones familiares` section when YAML `relaciones` is omitted or empty.
 */
export function resolvePersonRelations(
  rawRelaciones: unknown,
  body: string,
  validPersonIds: Set<string>,
  defaultConfidence: number
): {
  parents: RelationLink[];
  spouses: RelationLink[];
  children: RelationLink[];
  siblings: RelationLink[];
} {
  if (rawRelaciones && typeof rawRelaciones === 'object' && !Array.isArray(rawRelaciones)) {
    const rel = rawRelaciones as Record<string, unknown>;
    const parents = parseYamlRelationList(rel.padres ?? rel.parents, validPersonIds, defaultConfidence);
    const spouses = parseYamlRelationList(
      rel.conyuges ?? rel.cónyuges ?? rel.spouses,
      validPersonIds,
      defaultConfidence
    );
    const children = parseYamlRelationList(rel.hijos ?? rel.children, validPersonIds, defaultConfidence);
    const siblings = parseYamlRelationList(rel.hermanos ?? rel.siblings, validPersonIds, defaultConfidence);

    if (parents.length + spouses.length + children.length + siblings.length > 0) {
      return { parents, spouses, children, siblings };
    }
  }

  return parseRelationsSection(body, validPersonIds, defaultConfidence);
}

export function symmetrizeRelations(
  persons: PersonRecord[],
  personsById: Record<string, PersonRecord>
): void {
  // First, filter out any generation-impossible or role-conflicting links
  for (const p of persons) {
    if (p.generacion !== null) {
      p.parents = p.parents.filter((r) => {
        const t = personsById[r.targetId];
        return t && (t.generacion === null || t.generacion > p.generacion!);
      });
      p.children = p.children.filter((r) => {
        const t = personsById[r.targetId];
        return t && (t.generacion === null || t.generacion < p.generacion!);
      });
      p.siblings = p.siblings.filter((r) => {
        const t = personsById[r.targetId];
        return t && (t.generacion === null || t.generacion === p.generacion!);
      });
      p.spouses = p.spouses.filter((r) => {
        const t = personsById[r.targetId];
        return t && (t.generacion === null || Math.abs(t.generacion - p.generacion!) <= 1);
      });
    }
    const directVertical = new Set([...p.parents.map((r) => r.targetId), ...p.children.map((r) => r.targetId)]);
    p.siblings = p.siblings.filter((r) => !directVertical.has(r.targetId));
  }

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
}
