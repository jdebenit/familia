import type { PersonRecord, VaultData } from './vault/types';
import { APP_VERSION } from './appVersion';

const GEDCOM_MONTHS = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
];

const FEMALE_GIVEN_NAMES = new Set([
  'agustina', 'ana', 'anastasia', 'anna', 'belen', 'cesarea', 'clemencia',
  'concepcion', 'cristina', 'elisa', 'estela', 'eva', 'francisca', 'gregoria',
  'ines', 'irene', 'isabel', 'isidra', 'jacinta', 'josefa', 'julia', 'juliana',
  'justina', 'laura', 'marcelina', 'marciana', 'margarita', 'maria', 'marina',
  'marta', 'natalia', 'obdulia', 'olga', 'patricia', 'pilar', 'prudencia', 'teresa',
]);

const MALE_GIVEN_NAMES = new Set([
  'alfonso', 'andrei', 'andres', 'aquilino', 'benito', 'blas', 'casimiro',
  'eugenio', 'felix', 'fernando', 'francisco', 'isidro', 'javier', 'jorge',
  'jose', 'julian', 'julio', 'leopoldo', 'luis', 'mariano', 'mario', 'mateo',
  'maximino', 'miguel', 'nicolas', 'nikos', 'oscar', 'pedro', 'petronilo',
  'phil', 'sabas', 'sebastian', 'severiano', 'tiburcio', 'vadim', 'vicente',
]);

function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function inferSex(person: PersonRecord): 'M' | 'F' | 'U' {
  const tokens = stripAccents(person.shortName).split(/\s+/).filter(Boolean);
  for (const tok of tokens.slice(0, 2)) {
    if (tok === 'mª' || tok === 'ma') return 'F';
    if (FEMALE_GIVEN_NAMES.has(tok)) return 'F';
    if (MALE_GIVEN_NAMES.has(tok)) return 'M';
  }
  if (person.tags.some((t) => /^(prima|madre|abuela|tia|hermana|suegra|fallecida)$/i.test(t))) return 'F';
  if (person.tags.some((t) => /^(primo|padre|abuelo|tio|hermano|suegro|fallecido)$/i.test(t))) return 'M';
  return 'U';
}

/**
 * Formats a full name into GEDCOM `Given /Surname/` syntax,
 * respecting Spanish compound surnames and particles (de, del, de la).
 */
function formatGedcomName(shortName: string): string {
  const cleaned = shortName.replace(/\s+/g, ' ').trim();
  const parts = cleaned.split(' ');
  if (parts.length <= 1) return cleaned;

  // Common compound first names in Spanish
  const compoundFirstPrefixes = new Set([
    'maria', 'mª', 'jose', 'juan', 'luis', 'jorge', 'julio', 'miguel', 'ana', 'pedro',
  ]);
  const lower = parts.map(stripAccents);

  let givenEnd = 1;
  if (parts.length >= 3 && compoundFirstPrefixes.has(lower[0])) {
    if (lower[1] === 'del' && parts.length >= 4) {
      givenEnd = 3; // e.g. María del Carmen / María del Pilar
    } else if (lower[1] === 'de' && lower[2] === 'la' && parts.length >= 5) {
      givenEnd = 4; // e.g. María de la Concepción
    } else if (
      parts.length >= 4 &&
      !['de', 'del', 'la', 'los', 'las', 'y'].includes(lower[1]) &&
      (FEMALE_GIVEN_NAMES.has(lower[1]) || MALE_GIVEN_NAMES.has(lower[1]))
    ) {
      givenEnd = 2; // e.g. Jorge Francisco, Julio Francisco, Ana María, José Ángel
    }
  }

  const given = parts.slice(0, givenEnd).join(' ');
  const surname = parts.slice(givenEnd).join(' ');
  return surname ? `${given} /${surname}/` : given;
}

/**
 * Converts ISO dates (`1923-09-07`, `1923-09`, `1923`) or approximate strings
 * (`ca. 1890`, `hacia 1910`) into GEDCOM 5.5.1 date format (`7 SEP 1923`, `ABT 1890`).
 */
function formatGedcomDate(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '';

  const isoFull = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoFull) {
    const [, y, m, d] = isoFull;
    const month = GEDCOM_MONTHS[parseInt(m, 10) - 1];
    if (month) return `${parseInt(d, 10)} ${month} ${y}`;
  }

  const isoMonth = s.match(/^(\d{4})-(\d{2})$/);
  if (isoMonth) {
    const [, y, m] = isoMonth;
    const month = GEDCOM_MONTHS[parseInt(m, 10) - 1];
    if (month) return `${month} ${y}`;
  }

  const isApprox = /^(?:ca\.|hacia|aprox)/i.test(s);
  const yearMatch = s.match(/\b(1[789]\d{2}|20\d{2})\b/);
  if (yearMatch) {
    return isApprox ? `ABT ${yearMatch[1]}` : yearMatch[1];
  }

  return '';
}

function sanitizeLine(str: string): string {
  return str.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function pushWrappedTag(lines: string[], level: number, tag: string, value: string, maxLen = 200): void {
  const clean = sanitizeLine(value);
  if (!clean) return;
  if (clean.length <= maxLen) {
    lines.push(`${level} ${tag} ${clean}`);
    return;
  }
  lines.push(`${level} ${tag} ${clean.slice(0, maxLen)}`);
  let offset = maxLen;
  while (offset < clean.length) {
    lines.push(`${level + 1} CONC ${clean.slice(offset, offset + maxLen)}`);
    offset += maxLen;
  }
}

interface GedcomFamily {
  famId: string;
  key: string;
  husbId?: string;
  wifeId?: string;
  childIds: string[];
  isHypothesis: boolean;
}

export function generateGedcom(vault: VaultData): string {
  const lines: string[] = [];

  const now = new Date();
  const headerDate = `${now.getDate()} ${GEDCOM_MONTHS[now.getMonth()]} ${now.getFullYear()}`;

  // Header
  lines.push('0 HEAD');
  lines.push('1 SOUR FAMILIA_OBSIDIAN_WEB');
  lines.push('2 NAME Archivo Genealogico De Benito Montoya');
  lines.push(`2 VERS ${APP_VERSION.replace(/^v/, '')}`);
  lines.push('1 DEST ANY');
  lines.push(`1 DATE ${headerDate}`);
  lines.push('1 SUBM @SUBM1@');
  lines.push('1 GEDC');
  lines.push('2 VERS 5.5.1');
  lines.push('2 FORM LINEAGE-LINKED');
  lines.push('1 CHAR UTF-8');
  lines.push('0 @SUBM1@ SUBM');
  lines.push('1 NAME Jorge Francisco de Benito Montoya');

  // Assign deterministic @I<n>@ IDs
  const indiIdByPersonId = new Map<string, string>();
  const sexByPersonId = new Map<string, 'M' | 'F' | 'U'>();
  vault.persons.forEach((p, idx) => {
    indiIdByPersonId.set(p.id, `@I${idx + 1}@`);
    sexByPersonId.set(p.id, inferSex(p));
  });

  // Build FAM records from spouses and parent pairs
  const familiesByKey = new Map<string, GedcomFamily>();
  const families: GedcomFamily[] = [];

  const getOrCreateFamily = (parentIds: string[], isHypothesis: boolean): GedcomFamily => {
    const uniqueParents = [...new Set(parentIds.filter((id) => indiIdByPersonId.has(id)))].sort();
    const key = uniqueParents.join('+');
    let fam = familiesByKey.get(key);
    if (!fam) {
      let husbId: string | undefined;
      let wifeId: string | undefined;
      if (uniqueParents.length === 2) {
        const [a, b] = uniqueParents;
        const sexA = sexByPersonId.get(a);
        const sexB = sexByPersonId.get(b);
        if (sexA === 'F' && sexB !== 'F') {
          wifeId = a;
          husbId = b;
        } else if (sexB === 'F' && sexA !== 'F') {
          husbId = a;
          wifeId = b;
        } else {
          husbId = a;
          wifeId = b;
        }
      } else if (uniqueParents.length === 1) {
        const [a] = uniqueParents;
        if (sexByPersonId.get(a) === 'F') wifeId = a;
        else husbId = a;
      }

      fam = {
        famId: `@F${families.length + 1}@`,
        key,
        husbId,
        wifeId,
        childIds: [],
        isHypothesis,
      };
      familiesByKey.set(key, fam);
      families.push(fam);
    } else if (!isHypothesis) {
      fam.isHypothesis = false;
    }
    return fam;
  };

  // 1. Register all spouse pairs as FAM records
  for (const p of vault.persons) {
    for (const sp of p.spouses) {
      if (!indiIdByPersonId.has(sp.targetId)) continue;
      getOrCreateFamily([p.id, sp.targetId], sp.isHypothesis);
    }
  }

  // 2. Attach children to their parents' FAM record
  const childFamMap = new Map<string, { famId: string; isHypothesis: boolean; minConfidence: number }>();
  for (const p of vault.persons) {
    const validParents = p.parents.filter((r) => indiIdByPersonId.has(r.targetId));
    if (validParents.length === 0) continue;
    const parentIds = validParents.map((r) => r.targetId);
    const anyHyp = validParents.some((r) => r.isHypothesis);
    const minConf = Math.min(...validParents.map((r) => r.confidence));
    const fam = getOrCreateFamily(parentIds, anyHyp);
    if (!fam.childIds.includes(p.id)) {
      fam.childIds.push(p.id);
    }
    childFamMap.set(p.id, { famId: fam.famId, isHypothesis: anyHyp, minConfidence: minConf });
  }

  // Map spouse -> list of FAMS IDs
  const famsByPersonId = new Map<string, string[]>();
  for (const fam of families) {
    for (const pid of [fam.husbId, fam.wifeId]) {
      if (!pid) continue;
      const list = famsByPersonId.get(pid) || [];
      if (!list.includes(fam.famId)) list.push(fam.famId);
      famsByPersonId.set(pid, list);
    }
  }

  // Emit INDI records
  for (const p of vault.persons) {
    const indiId = indiIdByPersonId.get(p.id)!;
    const sex = sexByPersonId.get(p.id)!;

    lines.push(`0 ${indiId} INDI`);
    lines.push(`1 NAME ${formatGedcomName(p.shortName)}`);
    if (sex !== 'U') {
      lines.push(`1 SEX ${sex}`);
    }

    const birthDate = formatGedcomDate(p.fechaNacimiento);
    const birthPlace = sanitizeLine(p.lugarNacimiento);
    if (birthDate || birthPlace) {
      lines.push('1 BIRT');
      if (birthDate) lines.push(`2 DATE ${birthDate}`);
      if (birthPlace) pushWrappedTag(lines, 2, 'PLAC', birthPlace);
    }

    const deathDate = formatGedcomDate(p.fechaDefuncion);
    const deathPlace = sanitizeLine(p.lugarDefuncion);
    if (deathDate || deathPlace) {
      lines.push('1 DEAT');
      if (deathDate) lines.push(`2 DATE ${deathDate}`);
      if (deathPlace) pushWrappedTag(lines, 2, 'PLAC', deathPlace);
    } else if (!p.isLiving) {
      lines.push('1 DEAT Y');
    }

    if (p.subtitle) {
      pushWrappedTag(lines, 1, 'OCCU', p.subtitle);
    }

    const famc = childFamMap.get(p.id);
    if (famc) {
      lines.push(`1 FAMC ${famc.famId}`);
      lines.push('2 PEDI birth');
      if (famc.isHypothesis) {
        lines.push(`2 NOTE Filiacion en hipotesis (fiabilidad ${famc.minConfidence}%)`);
      }
    }

    const fams = famsByPersonId.get(p.id) || [];
    for (const famId of fams) {
      lines.push(`1 FAMS ${famId}`);
    }

    const noteParts = [
      `Ficha Obsidian: ${p.id}`,
      p.generacion !== null ? `Generacion: G${p.generacion}` : 'Generacion: Candidato',
      `Rama: ${p.rama}`,
      `Fiabilidad datos: ${p.fiabilidadDatos}%`,
      `Fiabilidad vinculo: ${p.fiabilidadVinculo}%`,
      `Estado: ${p.estadoEvidencia}`,
    ];
    pushWrappedTag(lines, 1, 'NOTE', noteParts.join(' | '));
  }

  // Emit FAM records
  for (const fam of families) {
    lines.push(`0 ${fam.famId} FAM`);
    if (fam.husbId) lines.push(`1 HUSB ${indiIdByPersonId.get(fam.husbId)}`);
    if (fam.wifeId) lines.push(`1 WIFE ${indiIdByPersonId.get(fam.wifeId)}`);
    for (const childId of fam.childIds) {
      lines.push(`1 CHIL ${indiIdByPersonId.get(childId)}`);
    }
    if (fam.isHypothesis) {
      lines.push('1 NOTE Union o filiacion en hipotesis en el archivo familiar.');
    }
  }

  lines.push('0 TRLR');
  return lines.join('\r\n') + '\r\n';
}
