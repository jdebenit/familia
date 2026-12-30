import { normalizeRama } from './personMeta';

export interface TreePersonDTO {
  id: string;
  slug: string;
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
  attachments: { title: string; href: string; kind: 'pdf' | 'image' | 'file'; page?: number }[];
  externalLinks: { label: string; url: string; host: string; sourceTitle?: string }[];
  tags: string[];
  parents: { targetId: string; confidence: number; isHypothesis: boolean }[];
  spouses: { targetId: string; confidence: number; isHypothesis: boolean }[];
  children: { targetId: string; confidence: number; isHypothesis: boolean }[];
  siblings: { targetId: string; confidence: number; isHypothesis: boolean }[];
  linkedFuentes: { id: string; title: string; href: string }[];
  linkedLugares: { id: string; title: string; href: string }[];
  linkedPistas: { id: string; title: string; href: string }[];
}

export interface PositionedNode {
  person: TreePersonDTO;
  x: number;
  y: number;
  width: number;
  height: number;
  row: number;
}

export interface MarriageEdge {
  id: string;
  sourceId: string;
  targetId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  midX: number;
  midY: number;
  isHypothesis: boolean;
}

export interface ParentChildEdge {
  id: string;
  parentIds: string[];
  childId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  isHypothesis: boolean;
  confidence: number;
}

export interface GenerationBand {
  generacion: number;
  label: string;
  y: number;
  height: number;
}

export interface TreeLayoutResult {
  nodes: PositionedNode[];
  nodesById: Record<string, PositionedNode>;
  marriages: MarriageEdge[];
  parentChildEdges: ParentChildEdge[];
  bands: GenerationBand[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
}

export const CARD_WIDTH = 224;
export const CARD_HEIGHT = 98;
const SPOUSE_GAP = 32;
const UNIT_GAP = 48;
const ROW_GAP = 168;

export function getGenerationLabel(gen: number): string {
  switch (gen) {
    case -1:
      return 'G-1 · Sobrinos / Descendencia';
    case 0:
      return 'G0 · Titular, hermana y primos';
    case 1:
      return 'G1 · Padres y tíos';
    case 2:
      return 'G2 · Abuelos y tíos abuelos';
    case 3:
      return 'G3 · Bisabuelos';
    case 4:
      return 'G4 · Tatarabuelos';
    case 5:
      return 'G5 · Trastatarabuelos';
    default:
      return `G${gen}`;
  }
}

function getBranchSortOrder(rama: string): number {
  switch (normalizeRama(rama)) {
    case 'paterna':
      return 0;
    case 'titular':
      return 1;
    case 'colateral':
      return 2;
    case 'materna':
      return 3;
    case 'politica':
      return 4;
    default:
      return 5;
  }
}

interface CoupleUnit {
  members: TreePersonDTO[];
  branchOrder: number;
  sortHint: number;
  x: number;
  width: number;
}

export function collectFocusedSubset(
  allPersons: TreePersonDTO[],
  focusId: string
): Set<string> {
  const byId = new Map(allPersons.map((p) => [p.id, p]));
  const included = new Set<string>();
  const start = byId.get(focusId);
  if (!start) return included;

  included.add(start.id);
  for (const s of start.spouses) included.add(s.targetId);
  for (const sib of start.siblings) included.add(sib.targetId);

  // Walk ancestors upwards
  const upQueue: string[] = [start.id, ...start.spouses.map((s) => s.targetId)];
  const visitedUp = new Set<string>(upQueue);
  while (upQueue.length > 0) {
    const currId = upQueue.shift()!;
    const curr = byId.get(currId);
    if (!curr) continue;
    for (const parent of curr.parents) {
      included.add(parent.targetId);
      if (!visitedUp.has(parent.targetId)) {
        visitedUp.add(parent.targetId);
        upQueue.push(parent.targetId);
      }
      // Also include parent's spouses so couples stay intact
      const pObj = byId.get(parent.targetId);
      if (pObj) {
        for (const sp of pObj.spouses) {
          included.add(sp.targetId);
        }
      }
    }
  }

  // Walk descendants downwards
  const downQueue: string[] = [start.id, ...start.siblings.map((s) => s.targetId)];
  const visitedDown = new Set<string>(downQueue);
  while (downQueue.length > 0) {
    const currId = downQueue.shift()!;
    const curr = byId.get(currId);
    if (!curr) continue;
    for (const sp of curr.spouses) included.add(sp.targetId);
    for (const child of curr.children) {
      included.add(child.targetId);
      if (!visitedDown.has(child.targetId)) {
        visitedDown.add(child.targetId);
        downQueue.push(child.targetId);
      }
    }
  }

  return included;
}

export function computeTreeLayout(
  persons: TreePersonDTO[],
  options: {
    mode: 'full' | 'focus';
    focusId: string;
    ramaFilter: string;
    includeHypotheses: boolean;
    includeCandidates: boolean;
    ancestorsOnTop: boolean;
  }
): TreeLayoutResult {
  const byId = new Map(persons.map((p) => [p.id, p]));

  let visible = persons.filter((p) => {
    if (p.generacion === null && !options.includeCandidates) return false;
    if (!options.includeHypotheses && p.fiabilidadVinculo > 0 && p.fiabilidadVinculo < 75) return false;
    return true;
  });

  if (options.mode === 'focus' && byId.has(options.focusId)) {
    const subset = collectFocusedSubset(visible, options.focusId);
    visible = visible.filter((p) => subset.has(p.id));
  } else if (options.ramaFilter !== 'todas') {
    visible = visible.filter((p) => {
      const base = normalizeRama(p.rama);
      if (base === options.ramaFilter) return true;
      if (base === 'titular') return true;
      // Keep spouses of matching branch
      return p.spouses.some((s) => {
        const sp = byId.get(s.targetId);
        return sp ? normalizeRama(sp.rama) === options.ramaFilter : false;
      });
    });
  }

  const visibleIds = new Set(visible.map((p) => p.id));

  // Group by generation (fallback to 99 for candidates)
  const genGroups = new Map<number, TreePersonDTO[]>();
  for (const p of visible) {
    const g = p.generacion ?? 6;
    if (!genGroups.has(g)) genGroups.set(g, []);
    genGroups.get(g)!.push(p);
  }

  const sortedGens = [...genGroups.keys()].sort((a, b) =>
    options.ancestorsOnTop ? b - a : a - b
  );

  // Build couple units per generation
  const unitsByGen = new Map<number, CoupleUnit[]>();

  for (const gen of sortedGens) {
    const members = genGroups.get(gen) || [];
    const memberIds = new Set(members.map((m) => m.id));
    const placed = new Set<string>();
    const units: CoupleUnit[] = [];

    // Sort deterministically first
    members.sort((a, b) => {
      const ba = getBranchSortOrder(a.rama);
      const bb = getBranchSortOrder(b.rama);
      if (ba !== bb) return ba - bb;
      return a.shortName.localeCompare(b.shortName, 'es');
    });

    for (const p of members) {
      if (placed.has(p.id)) continue;
      const group: TreePersonDTO[] = [p];
      placed.add(p.id);

      // Pair with spouses in the same generation
      for (const sp of p.spouses) {
        if (memberIds.has(sp.targetId) && !placed.has(sp.targetId)) {
          const spObj = byId.get(sp.targetId);
          if (spObj) {
            group.push(spObj);
            placed.add(spObj.id);
          }
        }
      }

      const branchOrder = Math.min(...group.map((m) => getBranchSortOrder(m.rama)));
      const width = group.length * CARD_WIDTH + Math.max(0, group.length - 1) * SPOUSE_GAP;
      units.push({
        members: group,
        branchOrder,
        sortHint: branchOrder * 1000,
        x: 0,
        width,
      });
    }

    unitsByGen.set(gen, units);
  }

  // Initial X assignment per row (centered at 0)
  const personCenterX = new Map<string, number>();

  const layoutRow = (gen: number) => {
    const units = unitsByGen.get(gen) || [];
    units.sort((a, b) => {
      if (a.sortHint !== b.sortHint) return a.sortHint - b.sortHint;
      return a.members[0].shortName.localeCompare(b.members[0].shortName, 'es');
    });
    const totalWidth =
      units.reduce((acc, u) => acc + u.width, 0) + Math.max(0, units.length - 1) * UNIT_GAP;
    let cursorX = -totalWidth / 2;
    for (const u of units) {
      u.x = cursorX;
      u.members.forEach((m, idx) => {
        const cx = u.x + idx * (CARD_WIDTH + SPOUSE_GAP) + CARD_WIDTH / 2;
        personCenterX.set(m.id, cx);
      });
      cursorX += u.width + UNIT_GAP;
    }
  };

  for (const gen of sortedGens) layoutRow(gen);

  // Barycenter passes (2 iterations) to align parents above children and reduce crossings
  for (let pass = 0; pass < 2; pass++) {
    // Bottom-up (from lower gen to higher gen: G-1 -> G5)
    const ascendingGens = [...genGroups.keys()].sort((a, b) => a - b);
    for (const gen of ascendingGens) {
      const units = unitsByGen.get(gen) || [];
      for (const u of units) {
        const childXs: number[] = [];
        for (const m of u.members) {
          for (const c of m.children) {
            const cx = personCenterX.get(c.targetId);
            if (cx !== undefined) childXs.push(cx);
          }
        }
        if (childXs.length > 0) {
          const avg = childXs.reduce((a, b) => a + b, 0) / childXs.length;
          u.sortHint = avg;
        } else {
          u.sortHint = u.branchOrder * 10000;
        }
      }
      layoutRow(gen);
    }

    // Top-down (from higher gen to lower gen: G5 -> G-1)
    const descendingGens = [...genGroups.keys()].sort((a, b) => b - a);
    for (const gen of descendingGens) {
      const units = unitsByGen.get(gen) || [];
      for (const u of units) {
        const parentXs: number[] = [];
        for (const m of u.members) {
          for (const p of m.parents) {
            const px = personCenterX.get(p.targetId);
            if (px !== undefined) parentXs.push(px);
          }
        }
        if (parentXs.length > 0) {
          const avg = parentXs.reduce((a, b) => a + b, 0) / parentXs.length;
          u.sortHint = avg;
        }
      }
      layoutRow(gen);
    }
  }

  // Materialize positioned nodes & bands
  const nodes: PositionedNode[] = [];
  const nodesById: Record<string, PositionedNode> = {};
  const bands: GenerationBand[] = [];

  sortedGens.forEach((gen, rowIdx) => {
    const y = rowIdx * (CARD_HEIGHT + ROW_GAP);
    bands.push({
      generacion: gen,
      label: gen === 6 ? 'Candidatos / Sin generación' : getGenerationLabel(gen),
      y: y - 38,
      height: CARD_HEIGHT + 58,
    });
    const units = unitsByGen.get(gen) || [];
    for (const u of units) {
      u.members.forEach((m, idx) => {
        const x = u.x + idx * (CARD_WIDTH + SPOUSE_GAP);
        const node: PositionedNode = {
          person: m,
          x,
          y,
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          row: rowIdx,
        };
        nodes.push(node);
        nodesById[m.id] = node;
      });
    }
  });

  // Build marriage edges
  const marriages: MarriageEdge[] = [];
  const marriageKeySet = new Set<string>();
  const coupleMidpointByPair = new Map<string, { x: number; y: number }>();

  for (const node of nodes) {
    for (const sp of node.person.spouses) {
      if (!visibleIds.has(sp.targetId)) continue;
      const other = nodesById[sp.targetId];
      if (!other) continue;
      const pairKey = [node.person.id, other.person.id].sort().join('::');
      if (marriageKeySet.has(pairKey)) continue;
      marriageKeySet.add(pairKey);

      const left = node.x <= other.x ? node : other;
      const right = node.x <= other.x ? other : node;
      const x1 = left.x + left.width;
      const y1 = left.y + left.height / 2;
      const x2 = right.x;
      const y2 = right.y + right.height / 2;
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;

      coupleMidpointByPair.set(pairKey, { x: midX, y: midY });
      marriages.push({
        id: `m-${pairKey}`,
        sourceId: left.person.id,
        targetId: right.person.id,
        x1,
        y1,
        x2,
        y2,
        midX,
        midY,
        isHypothesis: sp.isHypothesis,
      });
    }
  }

  // Build parent -> child edges (merging shared parents into a single stem from marriage midpoint!)
  const parentChildEdges: ParentChildEdge[] = [];

  for (const childNode of nodes) {
    const visibleParents = childNode.person.parents.filter((p) => visibleIds.has(p.targetId));
    if (visibleParents.length === 0) continue;

    // Try to group parents into married pairs
    const usedParentIds = new Set<string>();

    for (let i = 0; i < visibleParents.length; i++) {
      const p1 = visibleParents[i];
      if (usedParentIds.has(p1.targetId)) continue;
      const n1 = nodesById[p1.targetId];
      if (!n1) continue;

      // Check if another parent in visibleParents is married to p1
      let pairedP2: typeof p1 | null = null;
      for (let j = i + 1; j < visibleParents.length; j++) {
        const cand = visibleParents[j];
        if (usedParentIds.has(cand.targetId)) continue;
        const pairKey = [p1.targetId, cand.targetId].sort().join('::');
        if (coupleMidpointByPair.has(pairKey)) {
          pairedP2 = cand;
          break;
        }
      }

      if (pairedP2) {
        usedParentIds.add(p1.targetId);
        usedParentIds.add(pairedP2.targetId);
        const pairKey = [p1.targetId, pairedP2.targetId].sort().join('::');
        const mid = coupleMidpointByPair.get(pairKey)!;
        const isAncAbove = mid.y < childNode.y;
        parentChildEdges.push({
          id: `pc-${pairKey}->${childNode.person.id}`,
          parentIds: [p1.targetId, pairedP2.targetId],
          childId: childNode.person.id,
          fromX: mid.x,
          fromY: mid.y,
          toX: childNode.x + childNode.width / 2,
          toY: isAncAbove ? childNode.y : childNode.y + childNode.height,
          isHypothesis: p1.isHypothesis || pairedP2.isHypothesis,
          confidence: Math.min(p1.confidence, pairedP2.confidence),
        });
      } else {
        usedParentIds.add(p1.targetId);
        const isAncAbove = n1.y < childNode.y;
        parentChildEdges.push({
          id: `pc-${p1.targetId}->${childNode.person.id}`,
          parentIds: [p1.targetId],
          childId: childNode.person.id,
          fromX: n1.x + n1.width / 2,
          fromY: isAncAbove ? n1.y + n1.height : n1.y,
          toX: childNode.x + childNode.width / 2,
          toY: isAncAbove ? childNode.y : childNode.y + childNode.height,
          isHypothesis: p1.isHypothesis,
          confidence: p1.confidence,
        });
      }
    }
  }

  // Compute bounding box
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    if (n.x < minX) minX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.x + n.width > maxX) maxX = n.x + n.width;
    if (n.y + n.height > maxY) maxY = n.y + n.height;
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 800;
    maxY = 600;
  }

  const pad = 120;
  return {
    nodes,
    nodesById,
    marriages,
    parentChildEdges,
    bands,
    bounds: {
      minX: minX - pad,
      minY: minY - pad,
      maxX: maxX + pad,
      maxY: maxY + pad,
      width: maxX - minX + pad * 2,
      height: maxY - minY + pad * 2,
    },
  };
}
