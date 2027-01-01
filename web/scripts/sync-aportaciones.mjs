import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const VAULT_ROOT = path.resolve(process.cwd(), '..');
const IN_FILE = path.join(VAULT_ROOT, 'Datos', 'aportaciones.yaml');
const OUT_FILE = path.join(VAULT_ROOT, '08_Registro_Aportaciones.md');

if (!fs.existsSync(IN_FILE)) {
  console.error('[sync-aportaciones] No se encuentra Datos/aportaciones.yaml');
  process.exit(1);
}

const raw = fs.readFileSync(IN_FILE, 'utf8');
const parsed = matter(`---\n${raw}\n---`).data;
const aportaciones = Array.isArray(parsed.aportaciones) ? parsed.aportaciones : [];

const POINTS = {
  baseAportacion: 5,
  personaNueva: 3,
  datoCorregido: 2,
  documento: 5,
  foto: 4,
  bonusVerificada: 2,
};

function calcPoints(a) {
  if (a.estado !== 'incorporada' && a.estado !== 'verificada') return 0;
  return (
    POINTS.baseAportacion +
    Number(a.personas_nuevas || 0) * POINTS.personaNueva +
    Number(a.datos_corregidos || 0) * POINTS.datoCorregido +
    Number(a.documentos_aportados || 0) * POINTS.documento +
    Number(a.fotos_aportadas || 0) * POINTS.foto +
    (a.estado === 'verificada' ? POINTS.bonusVerificada : 0)
  );
}

function escapeCell(text) {
  return String(text ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '[[$1\\|$2]]')
    .trim();
}

const TIPO_LABELS = {
  nuevas_personas: 'Nuevas personas',
  correccion: 'Corrección',
  dato_biografico: 'Dato biográfico',
  documento: 'Documento',
  foto: 'Fotografía',
  historia: 'Historia / recuerdo',
  pista: 'Pista',
};

const ESTADO_LABELS = {
  pendiente: 'Pendiente',
  incorporada: 'Incorporada',
  verificada: 'Verificada',
  descartada: 'Descartada',
};

// Aggregate leaderboard
const byCollab = new Map();
for (const a of aportaciones) {
  const key = String(a.colaborador_id || a.colaborador_nombre || 'desconocido').trim();
  if (!byCollab.has(key)) {
    byCollab.set(key, {
      id: String(a.colaborador_id || '').trim(),
      nombre: String(a.colaborador_nombre || key).trim(),
      relacion: String(a.relacion || '').trim(),
      esTitular: Boolean(a.es_titular),
      aportaciones: 0,
      verificadas: 0,
      personasNuevas: 0,
      datosCorregidos: 0,
      documentos: 0,
      fotos: 0,
      puntos: 0,
    });
  }
  const agg = byCollab.get(key);
  const counts = a.estado === 'incorporada' || a.estado === 'verificada';
  if (counts) {
    agg.aportaciones += 1;
    if (a.estado === 'verificada') agg.verificadas += 1;
    agg.personasNuevas += Number(a.personas_nuevas || 0);
    agg.datosCorregidos += Number(a.datos_corregidos || 0);
    agg.documentos += Number(a.documentos_aportados || 0);
    agg.fotos += Number(a.fotos_aportadas || 0);
    agg.puntos += calcPoints(a);
  }
}

const sortBoard = (list) =>
  list.sort((x, y) => y.puntos - x.puntos || y.aportaciones - x.aportaciones || x.nombre.localeCompare(y.nombre, 'es'));

const externalRanking = sortBoard([...byCollab.values()].filter((c) => !c.esTitular && c.aportaciones > 0));
const titularStats = [...byCollab.values()].filter((c) => c.esTitular);

const today = String(parsed.ultima_actualizacion || new Date().toISOString().slice(0, 10));
const lines = [
  '---',
  'tipo: registro-aportaciones',
  'titulo: Registro y Ranking de Aportaciones Familiares',
  `ultima_actualizacion: ${today}`,
  'tags:',
  '  - genealogia',
  '  - aportaciones',
  '  - colaboradores',
  '---',
  '',
  '# Registro y Ranking de Aportaciones Familiares',
  '',
  '> *Vista generada automáticamente desde `Datos/aportaciones.yaml` (`npm run sync:aportaciones` en `web/`). Edita `Datos/aportaciones.yaml` como fuente única de verdad.*',
  '',
  '## 1. Ranking de colaboradores familiares (sin incluir al titular)',
  '',
  '| Pos. | Colaborador | Parentesco | Aportaciones | Personas nuevas | Correcciones | Docs / Fotos | Puntos |',
  '| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: |',
];

const medals = ['🥇', '🥈', '🥉'];
externalRanking.forEach((c, idx) => {
  const pos = idx < 3 ? medals[idx] : `${idx + 1}.º`;
  const link = c.id ? `[[${c.id}\\|${c.nombre}]]` : c.nombre;
  lines.push(
    `| ${pos} | **${link}** | ${escapeCell(c.relacion)} | ${c.aportaciones} | ${c.personasNuevas} | ${c.datosCorregidos} | ${c.documentos} / ${c.fotos} | **${c.puntos}** |`
  );
});

if (titularStats.length > 0) {
  lines.push('', '### Actividad del titular e investigador principal', '');
  for (const t of titularStats) {
    const link = t.id ? `[[${t.id}|${t.nombre}]]` : t.nombre;
    lines.push(
      `- **${link}**: ${t.aportaciones} bloques registrados · ${t.personasNuevas} personas nuevas · ${t.datosCorregidos} correcciones · ${t.documentos} documentos · ${t.fotos} fotos (**${t.puntos} pts**).`
    );
  }
}

lines.push(
  '',
  '## 2. Sistema de puntuación',
  '',
  `- **+${POINTS.baseAportacion} pts** por cada aportación incorporada o verificada`,
  `- **+${POINTS.personaNueva} pts** por cada persona nueva incorporada al árbol`,
  `- **+${POINTS.datoCorregido} pts** por cada dato corregido o ampliado`,
  `- **+${POINTS.documento} pts** por cada documento, facsímil o manuscrito aportado`,
  `- **+${POINTS.foto} pts** por cada fotografía aportada`,
  `- **+${POINTS.bonusVerificada} pts** adicionales si la aportación ya está verificada documentalmente`,
  '',
  '## 3. Control cronológico de aportaciones',
  '',
  '| Fecha | Colaborador | Tipo | Rama | Estado | Impacto | Resumen |',
  '| :--- | :--- | :--- | :--- | :---: | :--- | :--- |'
);

const sortedEntries = [...aportaciones].sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
for (const a of sortedEntries) {
  const collabLink = a.colaborador_id
    ? `[[${a.colaborador_id}\\|${a.colaborador_nombre || a.colaborador_id}]]`
    : escapeCell(a.colaborador_nombre);
  const impactParts = [];
  if (Number(a.personas_nuevas || 0) > 0) impactParts.push(`+${a.personas_nuevas} pers.`);
  if (Number(a.datos_corregidos || 0) > 0) impactParts.push(`+${a.datos_corregidos} corr.`);
  if (Number(a.documentos_aportados || 0) > 0) impactParts.push(`${a.documentos_aportados} doc.`);
  if (Number(a.fotos_aportadas || 0) > 0) impactParts.push(`${a.fotos_aportadas} foto`);
  const pts = calcPoints(a);
  if (pts > 0) impactParts.push(`**${pts} pts**`);

  lines.push(
    `| ${escapeCell(a.fecha)} | ${collabLink} | ${TIPO_LABELS[a.tipo] || escapeCell(a.tipo)} | \`${escapeCell(a.rama)}\` | ${ESTADO_LABELS[a.estado] || escapeCell(a.estado)} | ${impactParts.join(' · ') || '—'} | **${escapeCell(a.titulo)}:** ${escapeCell(a.resumen)} |`
  );
}

fs.writeFileSync(OUT_FILE, lines.join('\n') + '\n', 'utf8');
console.log(
  `[sync-aportaciones] Generada vista con ${aportaciones.length} aportaciones (${externalRanking.length} colaboradores externos) en 08_Registro_Aportaciones.md`
);
