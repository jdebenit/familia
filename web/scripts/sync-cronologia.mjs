import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const VAULT_ROOT = path.resolve(process.cwd(), '..');
const EVENTS_FILE = path.join(VAULT_ROOT, 'Datos', 'eventos.yaml');
const OUT_FILE = path.join(VAULT_ROOT, '02_Cronologia_Consolidada.md');

if (!fs.existsSync(EVENTS_FILE)) {
  console.error('[sync-cronologia] No se encuentra Datos/eventos.yaml');
  process.exit(1);
}

const raw = fs.readFileSync(EVENTS_FILE, 'utf8');
const parsed = matter(`---\n${raw}\n---`).data;
const eventos = Array.isArray(parsed.eventos) ? parsed.eventos : [];

function escapeCell(text) {
  return String(text ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '[[$1\\|$2]]')
    .trim();
}

const today = new Date().toISOString().slice(0, 10);
const lines = [
  '---',
  'tipo: cronologia',
  'titulo: Cronología Consolidada Familiar',
  `ultima_actualizacion: ${today}`,
  'tags:',
  '  - cronologia',
  '  - linea-temporal',
  '---',
  '',
  '# Cronología Consolidada',
  '',
  '> *Vista generada automáticamente desde `Datos/eventos.yaml` (`npm run sync:cronologia` en `web/`). Edita `Datos/eventos.yaml` como fuente única de verdad.*',
  '',
  'Todas las fechas incluyen la **certeza de la fuente** y el **porcentaje de fiabilidad del hecho en relación con el árbol de Jorge**.',
  '',
  '| Fecha / Año | Suceso | Personas implicadas | Lugar | Fuente | Fiabilidad hecho / vínculo |',
  '| :--- | :--- | :--- | :--- | :--- | :---: |',
];

for (const e of eventos) {
  lines.push(
    `| **${escapeCell(e.fecha)}** | ${escapeCell(e.suceso)} | ${escapeCell(e.personas)} | ${escapeCell(e.lugar)} | ${escapeCell(e.fuente)} | ${escapeCell(e.fiabilidad)} |`
  );
}

fs.writeFileSync(OUT_FILE, lines.join('\n') + '\n', 'utf8');
console.log(`[sync-cronologia] Generada tabla con ${eventos.length} eventos en 02_Cronologia_Consolidada.md`);
