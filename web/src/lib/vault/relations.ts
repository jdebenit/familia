import type { PersonRecord, RelationLink } from './types';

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
 * Resolves family relations from structured YAML `relaciones:`
 * (padres, conyuges, hijos, hermanos).
 */
export function resolvePersonRelations(
  rawRelaciones: unknown,
  validPersonIds: Set<string>,
  defaultConfidence: number
): {
  parents: RelationLink[];
  spouses: RelationLink[];
  children: RelationLink[];
  siblings: RelationLink[];
} {
  if (!rawRelaciones || typeof rawRelaciones !== 'object' || Array.isArray(rawRelaciones)) {
    return { parents: [], spouses: [], children: [], siblings: [] };
  }

  const rel = rawRelaciones as Record<string, unknown>;
  return {
    parents: parseYamlRelationList(rel.padres ?? rel.parents, validPersonIds, defaultConfidence),
    spouses: parseYamlRelationList(
      rel.conyuges ?? rel.cónyuges ?? rel.spouses,
      validPersonIds,
      defaultConfidence
    ),
    children: parseYamlRelationList(rel.hijos ?? rel.children, validPersonIds, defaultConfidence),
    siblings: parseYamlRelationList(rel.hermanos ?? rel.siblings, validPersonIds, defaultConfidence),
  };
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
