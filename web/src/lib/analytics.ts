import { TITULAR_ID } from './config';
import type { PersonRecord, VaultData } from './vault/types';

export interface GenerationStat {
  gen: number;
  label: string;
  expected: number;
  found: number;
  confirmed: number;
  hypothesis: number;
  missing: number;
  pctConfirmed: number;
  pctTotal: number;
}

export interface ResearchAnalytics {
  genStats: GenerationStat[];
  totalWithBirth: number;
  totalWithPhoto: number;
  totalWithPdf: number;
  openHypotheses: PersonRecord[];
  directMissingBirth: { person: PersonRecord; isHyp: boolean; gen: number }[];
}

const GEN_LABELS: Record<number, string> = {
  1: 'G1 · Padres',
  2: 'G2 · Abuelos',
  3: 'G3 · Bisabuelos',
  4: 'G4 · Tatarabuelos',
  5: 'G5 · Trastatarabuelos',
};

export function computeResearchAnalytics(
  vault: VaultData,
  titularId: string = TITULAR_ID
): ResearchAnalytics {
  const directAncestorsByGen: Record<number, { person: PersonRecord; isHyp: boolean }[]> = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
  };
  const seenAncestors = new Set<string>();

  function walkAncestors(personId: string, depth: number, pathIsHyp: boolean) {
    if (depth > 5) return;
    const p = vault.personsById[personId];
    if (!p) return;
    for (const parentRel of p.parents) {
      const parent = vault.personsById[parentRel.targetId];
      if (!parent) continue;
      const isHyp = pathIsHyp || parentRel.isHypothesis || parent.fiabilidadVinculo < 75;
      if (!seenAncestors.has(parent.id)) {
        seenAncestors.add(parent.id);
        if (directAncestorsByGen[depth]) {
          directAncestorsByGen[depth].push({ person: parent, isHyp });
        }
        walkAncestors(parent.id, depth + 1, isHyp);
      }
    }
  }

  walkAncestors(titularId, 1, false);

  const genStats: GenerationStat[] = [1, 2, 3, 4, 5].map((gen) => {
    const expected = Math.pow(2, gen);
    const found = directAncestorsByGen[gen];
    const confirmed = found.filter((x) => !x.isHyp).length;
    const hypothesis = found.filter((x) => x.isHyp).length;
    const missing = Math.max(0, expected - found.length);
    const pctConfirmed = Math.round((confirmed / expected) * 100);
    const pctTotal = Math.round((found.length / expected) * 100);
    return {
      gen,
      label: GEN_LABELS[gen],
      expected,
      found: found.length,
      confirmed,
      hypothesis,
      missing,
      pctConfirmed,
      pctTotal,
    };
  });

  const totalWithBirth = vault.persons.filter((p) => Boolean(p.fechaNacimiento)).length;
  const totalWithPhoto = vault.persons.filter((p) => Boolean(p.fotoUrl)).length;
  const totalWithPdf = vault.persons.filter((p) => p.attachments.length > 0).length;

  const openHypotheses = vault.persons
    .filter((p) => p.fiabilidadVinculo < 75 || /hipotesis|candidato/i.test(p.estadoEvidencia))
    .sort((a, b) => (a.generacion ?? 99) - (b.generacion ?? 99) || b.fiabilidadVinculo - a.fiabilidadVinculo);

  const directMissingBirth = [1, 2, 3, 4, 5]
    .flatMap((g) => directAncestorsByGen[g].map((x) => ({ ...x, gen: g })))
    .filter((x) => !x.person.fechaNacimiento || !x.person.lugarNacimiento);

  return {
    genStats,
    totalWithBirth,
    totalWithPhoto,
    totalWithPdf,
    openHypotheses,
    directMissingBirth,
  };
}
