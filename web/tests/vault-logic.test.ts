import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePersonRelations, symmetrizeRelations } from '../src/lib/vault/relations.ts';
import {
  buildLifespan,
  extractAllWikiLinks,
  extractSubtitle,
  makeShortName,
  parseContributionsData,
  parseResearchData,
  parseTimeline,
  toSlug,
} from '../src/lib/vault/markdown.ts';
import {
  calculateContributionPoints,
  computeContributorRanking,
} from '../src/lib/contributions.ts';
import { loadFamilyRoutes } from '../src/lib/placeCoords.ts';
import { generateGedcom } from '../src/lib/gedcom.ts';
import { classifyCertainty, stripHtml } from '../src/lib/timeline.ts';
import { computeResearchAnalytics } from '../src/lib/analytics.ts';
import { computeTreeLayout, type TreePersonDTO } from '../src/lib/treeLayout.ts';
import type { PersonRecord, VaultData } from '../src/lib/vault/types.ts';

function makePerson(overrides: Partial<PersonRecord> & { id: string }): PersonRecord {
  return {
    id: overrides.id,
    slug: toSlug(overrides.id),
    kind: 'persona',
    title: overrides.title ?? overrides.id.replace(/_/g, ' '),
    shortName: overrides.shortName ?? overrides.id.replace(/_/g, ' '),
    nombre: overrides.nombre ?? 'Test',
    apellidos: overrides.apellidos ?? 'Apellido',
    sexo: overrides.sexo ?? 'M',
    generacion: overrides.generacion ?? 0,
    rama: overrides.rama ?? 'paterna',
    fiabilidadDatos: overrides.fiabilidadDatos ?? 100,
    fiabilidadVinculo: overrides.fiabilidadVinculo ?? 100,
    estadoEvidencia: overrides.estadoEvidencia ?? 'confirmado',
    fechaNacimiento: overrides.fechaNacimiento ?? '',
    lugarNacimiento: overrides.lugarNacimiento ?? '',
    lugarNacimientoId: overrides.lugarNacimientoId ?? '',
    fechaDefuncion: overrides.fechaDefuncion ?? '',
    lugarDefuncion: overrides.lugarDefuncion ?? '',
    lugarDefuncionId: overrides.lugarDefuncionId ?? '',
    lifespan: overrides.lifespan ?? '',
    subtitle: overrides.subtitle ?? '',
    isLiving: overrides.isLiving ?? false,
    attachments: [],
    externalLinks: [],
    ultimaActualizacion: '2026-12-31',
    tags: [],
    filePath: '',
    parents: overrides.parents ?? [],
    spouses: overrides.spouses ?? [],
    children: overrides.children ?? [],
    siblings: overrides.siblings ?? [],
    linkedFuentes: [],
    linkedLugares: [],
    linkedPistas: [],
    backlinks: [],
    bodyMarkdown: '',
    bodyHtml: '',
  };
}

function makeVault(persons: PersonRecord[]): VaultData {
  return {
    persons,
    personsById: Object.fromEntries(persons.map((p) => [p.id, p])),
    fuentes: [],
    lugares: [],
    pistas: [],
    notesById: {},
    timeline: [],
    research: {
      ultimaActualizacion: '',
      activas: [],
      resueltas: [],
      enEspera: [],
      descartadas: [],
      busquedasNegativas: [],
    },
    contributions: {
      ultimaActualizacion: '',
      aportaciones: [],
    },
    researchBoardHtml: '',
    searchIndex: [],
    stats: {
      totalPersons: persons.length,
      totalFuentes: 0,
      totalLugares: 0,
      totalPistas: 0,
      generations: [0, 1],
    },
  };
}

test('resolvePersonRelations parses string IDs, wikilinks and objects', () => {
  const validIds = new Set(['Padre_A', 'Madre_B', 'Hijo_C', 'Hermano_D']);
  const res = resolvePersonRelations(
    {
      padres: ['Padre_A', { id: '[[Madre_B|Madre]]', fiabilidad: 70 }],
      hijos: ['Hijo_C', 'Inexistente_X'],
      hermanos: [{ id: 'Hermano_D', fiabilidad: 90, hipotesis: true }],
    },
    validIds,
    95
  );

  assert.equal(res.parents.length, 2);
  assert.deepEqual(res.parents[0], { targetId: 'Padre_A', confidence: 95, isHypothesis: false });
  assert.deepEqual(res.parents[1], { targetId: 'Madre_B', confidence: 70, isHypothesis: true });
  assert.equal(res.children.length, 1);
  assert.equal(res.siblings[0].isHypothesis, true);
});

test('symmetrizeRelations mirrors parent-child and filters impossible generations', () => {
  const hijo = makePerson({
    id: 'Hijo',
    generacion: 0,
    parents: [
      { targetId: 'Padre', confidence: 95, isHypothesis: false },
      { targetId: 'Imposible', confidence: 95, isHypothesis: false },
    ],
  });
  const padre = makePerson({ id: 'Padre', generacion: 1 });
  const imposible = makePerson({ id: 'Imposible', generacion: -1 });

  const persons = [hijo, padre, imposible];
  const byId = Object.fromEntries(persons.map((p) => [p.id, p]));
  symmetrizeRelations(persons, byId);

  assert.deepEqual(
    hijo.parents.map((r) => r.targetId),
    ['Padre']
  );
  assert.deepEqual(
    padre.children.map((r) => r.targetId),
    ['Hijo']
  );
});

test('markdown helpers buildLifespan, extractSubtitle, toSlug and extractAllWikiLinks', () => {
  assert.equal(buildLifespan('1923-09-07', '2008-10-09').lifespan, '1923 – 2008');
  assert.equal(buildLifespan('ca. 1886', '').lifespan, 'ca. 1886');
  assert.equal(buildLifespan('', '1965').lifespan, 'f. 1965');
  assert.equal(extractSubtitle('Valladolid', '', 'Médica'), 'Médica');
  assert.equal(extractSubtitle('Valladolid', '', ''), 'Valladolid');
  assert.equal(toSlug('María_Teresa_Gutiérrez'), 'maria-teresa-gutierrez');
  assert.equal(makeShortName('Francisco Montoya («Paco»)'), 'Francisco Montoya');
  assert.deepEqual(
    extractAllWikiLinks('Ver [[Persona_A|Alias]] y [[Fuente_B#sec]] y [[Persona_A]]'),
    ['Persona_A', 'Fuente_B']
  );
});

test('generateGedcom emits structured NAME, SEX, dates and FAM records', () => {
  const padre = makePerson({
    id: 'Padre',
    nombre: 'Julio Francisco',
    apellidos: 'de Benito Gutiérrez',
    sexo: 'M',
    generacion: 1,
    fechaNacimiento: '1952-10-31',
    lugarNacimiento: 'Valladolid',
    isLiving: true,
    spouses: [{ targetId: 'Madre', confidence: 100, isHypothesis: false }],
    children: [{ targetId: 'Hijo', confidence: 100, isHypothesis: false }],
  });
  const madre = makePerson({
    id: 'Madre',
    nombre: 'Ana María',
    apellidos: 'Montoya Sánchez',
    sexo: 'F',
    generacion: 1,
    fechaNacimiento: 'ca. 1955',
    isLiving: true,
    spouses: [{ targetId: 'Padre', confidence: 100, isHypothesis: false }],
    children: [{ targetId: 'Hijo', confidence: 100, isHypothesis: false }],
  });
  const hijo = makePerson({
    id: 'Hijo',
    nombre: 'Jorge',
    apellidos: 'de Benito Montoya',
    sexo: 'M',
    generacion: 0,
    isLiving: true,
    parents: [
      { targetId: 'Padre', confidence: 100, isHypothesis: false },
      { targetId: 'Madre', confidence: 100, isHypothesis: false },
    ],
  });

  const ged = generateGedcom(makeVault([hijo, padre, madre]));
  assert.match(ged, /1 NAME Julio Francisco \/de Benito Gutiérrez\//);
  assert.match(ged, /1 NAME Ana María \/Montoya Sánchez\//);
  assert.match(ged, /2 DATE 31 OCT 1952/);
  assert.match(ged, /2 DATE ABT 1955/);
  assert.match(ged, /0 @F1@ FAM/);
  assert.match(ged, /1 HUSB @I/);
  assert.match(ged, /1 WIFE @I/);
  assert.match(ged, /1 CHIL @I/);
});

test('timeline helpers classifyCertainty and stripHtml', () => {
  assert.equal(classifyCertainty('98% / 100%'), 'alta');
  assert.equal(classifyCertainty('85% / 85%'), 'media');
  assert.equal(classifyCertainty('95% / 50%'), 'hipotesis');
  assert.equal(classifyCertainty('Hipótesis en estudio'), 'hipotesis');
  assert.equal(stripHtml('<a href="#">Hola</a> <b>mundo</b>'), 'Hola mundo');
});

test('computeResearchAnalytics computes ancestor completeness and inherited hypotheses', () => {
  const titular = makePerson({
    id: 'Titular',
    generacion: 0,
    rama: 'titular',
    parents: [
      { targetId: 'Padre', confidence: 100, isHypothesis: false },
      { targetId: 'Madre', confidence: 100, isHypothesis: false },
    ],
  });
  const padre = makePerson({
    id: 'Padre',
    generacion: 1,
    fechaNacimiento: '1952-10-31',
    lugarNacimiento: 'Valladolid',
    parents: [{ targetId: 'Abuelo', confidence: 70, isHypothesis: true }],
  });
  const madre = makePerson({
    id: 'Madre',
    generacion: 1,
    fechaNacimiento: '',
    lugarNacimiento: 'Valladolid',
  });
  const abuelo = makePerson({
    id: 'Abuelo',
    generacion: 2,
    fiabilidadVinculo: 70,
    estadoEvidencia: 'hipotesis',
  });

  const stats = computeResearchAnalytics(makeVault([titular, padre, madre, abuelo]), 'Titular');
  assert.equal(stats.genStats[0].confirmed, 2);
  assert.equal(stats.genStats[0].pctConfirmed, 100);
  assert.equal(stats.genStats[1].hypothesis, 1);
  assert.equal(stats.genStats[1].missing, 3);
  assert.equal(stats.openHypotheses.length, 1);
  assert.equal(stats.directMissingBirth.length, 2); // Madre (no birth date) + Abuelo (no date/place)
});

test('computeTreeLayout positions nodes and connects parent-child edges', () => {
  const dto = (id: string, generacion: number, extra: Partial<TreePersonDTO> = {}): TreePersonDTO => ({
    id,
    slug: toSlug(id),
    title: id,
    shortName: id,
    generacion,
    rama: 'paterna',
    fiabilidadDatos: 100,
    fiabilidadVinculo: 100,
    estadoEvidencia: 'confirmado',
    fechaNacimiento: '',
    lugarNacimiento: '',
    fechaDefuncion: '',
    lugarDefuncion: '',
    lifespan: '',
    subtitle: '',
    isLiving: true,
    attachments: [],
    externalLinks: [],
    tags: [],
    parents: [],
    spouses: [],
    children: [],
    siblings: [],
    linkedFuentes: [],
    linkedLugares: [],
    linkedPistas: [],
    ...extra,
  });

  const p = dto('Padre', 1, {
    spouses: [{ targetId: 'Madre', confidence: 100, isHypothesis: false }],
    children: [{ targetId: 'Hijo', confidence: 100, isHypothesis: false }],
  });
  const m = dto('Madre', 1, {
    rama: 'materna',
    spouses: [{ targetId: 'Padre', confidence: 100, isHypothesis: false }],
    children: [{ targetId: 'Hijo', confidence: 100, isHypothesis: false }],
  });
  const h = dto('Hijo', 0, {
    rama: 'titular',
    parents: [
      { targetId: 'Padre', confidence: 100, isHypothesis: false },
      { targetId: 'Madre', confidence: 100, isHypothesis: false },
    ],
  });

  const layout = computeTreeLayout([h, p, m], {
    mode: 'full',
    focusId: 'Hijo',
    ramaFilter: 'todas',
    includeHypotheses: true,
    includeCandidates: false,
    ancestorsOnTop: true,
  });

  assert.equal(layout.nodes.length, 3);
  assert.equal(layout.marriages.length, 1);
  assert.equal(layout.parentChildEdges.length, 1);
  assert.ok(layout.nodesById['Padre'].y < layout.nodesById['Hijo'].y);
});

test('Datos/rutas_mapa.yaml, Datos/eventos.yaml and Datos/investigacion.yaml load cleanly from vault', () => {
  const routes = loadFamilyRoutes();
  assert.ok(routes.length >= 16);
  assert.ok(routes.every((r) => r.id && r.fromId && r.toId && r.label));

  const events = parseTimeline('..', new Map(), new Set());
  assert.ok(events.length >= 70);
  assert.ok(events.every((e) => e.dateText && e.eventHtml));

  const research = parseResearchData('..', new Map());
  assert.ok(research.activas.length >= 5);
  assert.ok(research.resueltas.length >= 12);
  assert.ok(research.enEspera.length >= 7);
  assert.ok(research.descartadas.length >= 15);
  assert.ok(research.busquedasNegativas.length >= 5);

  const contributions = parseContributionsData('..', new Map());
  assert.ok(contributions.aportaciones.length >= 5);
  assert.ok(contributions.aportaciones.every((a) => a.id && a.titulo && a.colaboradorNombre));
});

test('calculateContributionPoints and computeContributorRanking separate titular and score accurately', () => {
  const contribs = parseContributionsData('..', new Map()).aportaciones;
  assert.equal(
    calculateContributionPoints({
      estado: 'pendiente',
      personasNuevas: 5,
      datosCorregidos: 2,
      documentosAportados: 1,
      fotosAportadas: 1,
    }),
    0
  );
  assert.equal(
    calculateContributionPoints({
      estado: 'verificada',
      personasNuevas: 2,
      datosCorregidos: 1,
      documentosAportados: 1,
      fotosAportadas: 0,
    }),
    5 + 6 + 2 + 5 + 2
  );

  const ext = computeContributorRanking(contribs, {}, { includeTitular: false });
  const all = computeContributorRanking(contribs, {}, { includeTitular: true });

  assert.ok(ext.length >= 4);
  assert.ok(ext.every((c) => !c.esTitular));
  assert.ok(all.length > ext.length);
  assert.ok(all.some((c) => c.esTitular && c.badges.some((b) => b.id === 'titular')));
  // Verify descending order by points
  for (let i = 1; i < ext.length; i++) {
    assert.ok(ext[i - 1].puntos >= ext[i].puntos);
  }
});
