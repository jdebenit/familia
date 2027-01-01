import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const VAULT_ROOT = path.resolve(process.cwd(), '..');

function walkMd(dir) {
  if (!fs.existsSync(dir)) return [];
  const res = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) res.push(...walkMd(full));
    else if (e.name.endsWith('.md')) res.push(full);
  }
  return res;
}

const personFiles = walkMd(path.join(VAULT_ROOT, 'Personas'));
const fuenteFiles = walkMd(path.join(VAULT_ROOT, 'Fuentes'));
const lugarFiles = walkMd(path.join(VAULT_ROOT, 'Lugares'));
const pistaFiles = walkMd(path.join(VAULT_ROOT, 'Pistas_e_Hipotesis'));

const rootNoteIds = fs
  .readdirSync(VAULT_ROOT, { withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith('.md'))
  .map((e) => path.basename(e.name, '.md'));

const validPersonIds = new Set(personFiles.map((f) => path.basename(f, '.md')));
const validLugarIds = new Set(lugarFiles.map((f) => path.basename(f, '.md')));
const allValidNoteIds = new Set([
  ...validPersonIds,
  ...fuenteFiles.map((f) => path.basename(f, '.md')),
  ...validLugarIds,
  ...pistaFiles.map((f) => path.basename(f, '.md')),
  ...rootNoteIds,
]);

const errors = [];
const warnings = [];
const personsById = {};

const taxonomy = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'src/lib/vault/taxonomy.json'), 'utf8')
);
const VALID_RAMAS = new Set(taxonomy.validRamas);
const VALID_ESTADOS_EVIDENCIA = new Set(taxonomy.validEstadosEvidencia);
const VALID_SEXOS = new Set(taxonomy.validSexos);
const ALLOWED_PISTA_KEYS = new Set(taxonomy.allowedPistaKeys);

function normalizeRelId(entry) {
  const raw =
    typeof entry === 'string'
      ? entry
      : entry && typeof entry === 'object'
        ? String(entry.id ?? entry.persona ?? entry.targetId ?? '')
        : '';
  const trimmed = raw.trim();
  const wiki = trimmed.match(/^\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]$/);
  return (wiki ? wiki[1] : trimmed).trim();
}

function checkAttachments(relFile, rawAdjuntos) {
  if (!Array.isArray(rawAdjuntos)) return;
  for (const entry of rawAdjuntos) {
    if (!entry || typeof entry !== 'object') continue;
    const archivo = typeof entry.archivo === 'string' ? entry.archivo.trim() : '';
    if (!archivo) {
      errors.push(`${relFile}: entrada en adjuntos sin campo "archivo"`);
      continue;
    }
    const abs = path.resolve(VAULT_ROOT, archivo);
    if (!fs.existsSync(abs)) {
      errors.push(`${relFile}: archivo adjunto no encontrado -> ${archivo}`);
    }
    if (Array.isArray(entry.personas)) {
      for (const pid of entry.personas) {
        if (!validPersonIds.has(String(pid))) {
          errors.push(`${relFile}: adjunto referencia persona inexistente -> ${pid}`);
        }
      }
    }
  }
}

function checkWikiLinks(relFile, body) {
  for (const m of body.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g)) {
    const target = m[1].replace(/\\+$/, '').trim();
    if (!allValidNoteIds.has(target)) {
      errors.push(`${relFile}: wikienlace roto -> [[${target}]]`);
    }
  }
}

// 1. Validate Personas
for (const filePath of personFiles) {
  const id = path.basename(filePath, '.md');
  const relFile = path.relative(VAULT_ROOT, filePath);
  let parsed;
  try {
    parsed = matter(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    errors.push(`${relFile}: error de sintaxis YAML -> ${err.message}`);
    continue;
  }

  const d = parsed.data || {};
  for (const reqKey of ['tipo', 'nombre', 'sexo', 'generacion', 'rama', 'fiabilidad_datos', 'fiabilidad_vinculo', 'estado_evidencia']) {
    if (d[reqKey] === undefined || (reqKey === 'nombre' && !String(d[reqKey]).trim())) {
      errors.push(`${relFile}: falta campo YAML obligatorio "${reqKey}"`);
    }
  }
  if (d.sexo !== undefined && !VALID_SEXOS.has(String(d.sexo).toUpperCase().trim())) {
    errors.push(`${relFile}: valor de "sexo" inválido (use M, F o U) -> ${d.sexo}`);
  }
  for (const placeKey of ['lugar_nacimiento_id', 'lugar_defuncion_id']) {
    const val = typeof d[placeKey] === 'string' ? d[placeKey].trim() : '';
    if (val && !validLugarIds.has(val)) {
      errors.push(`${relFile}: "${placeKey}" apunta a lugar inexistente -> ${val}`);
    }
  }
  if (typeof d.vivo !== 'boolean') {
    errors.push(`${relFile}: falta booleano obligatorio "vivo: true|false" en YAML`);
  }
  if (!d.relaciones || typeof d.relaciones !== 'object' || Array.isArray(d.relaciones)) {
    errors.push(`${relFile}: falta bloque obligatorio "relaciones:" en YAML`);
  }
  if (d.rama !== undefined && !VALID_RAMAS.has(String(d.rama).toLowerCase().trim())) {
    errors.push(`${relFile}: valor de "rama" fuera de catálogo -> ${d.rama}`);
  }
  if (
    d.estado_evidencia !== undefined &&
    !VALID_ESTADOS_EVIDENCIA.has(String(d.estado_evidencia).toLowerCase().trim())
  ) {
    errors.push(`${relFile}: valor de "estado_evidencia" fuera de catálogo -> ${d.estado_evidencia}`);
  }

  if (typeof d.foto === 'string' && d.foto.trim()) {
    const absFoto = path.resolve(VAULT_ROOT, d.foto.trim());
    if (!fs.existsSync(absFoto)) {
      errors.push(`${relFile}: foto no encontrada -> ${d.foto}`);
    }
  }

  checkAttachments(relFile, d.adjuntos);
  checkWikiLinks(relFile, parsed.content);

  const gen =
    typeof d.generacion === 'number'
      ? d.generacion
      : d.generacion !== undefined && d.generacion !== '' && !Number.isNaN(Number(d.generacion))
        ? Number(d.generacion)
        : null;

  const rel = d.relaciones && typeof d.relaciones === 'object' ? d.relaciones : null;
  const extractIds = (arr) =>
    Array.isArray(arr)
      ? arr.map(normalizeRelId).filter((targetId) => {
          if (!targetId) return false;
          if (!validPersonIds.has(targetId)) {
            errors.push(`${relFile}: relación YAML apunta a persona inexistente -> ${targetId}`);
            return false;
          }
          if (targetId === id) {
            errors.push(`${relFile}: auto-referencia en relaciones YAML -> ${targetId}`);
            return false;
          }
          return true;
        })
      : [];

  personsById[id] = {
    id,
    relFile,
    gen,
    hasYamlRel: Boolean(rel),
    parents: rel ? extractIds(rel.padres ?? rel.parents) : [],
    spouses: rel ? extractIds(rel.conyuges ?? rel.cónyuges ?? rel.spouses) : [],
    children: rel ? extractIds(rel.hijos ?? rel.children) : [],
    siblings: rel ? extractIds(rel.hermanos ?? rel.siblings) : [],
  };
}

// 2. Validate relational consistency across Personas
for (const p of Object.values(personsById)) {
  if (!p.hasYamlRel) continue;
  if (p.parents.length > 2) {
    errors.push(`${p.relFile}: más de 2 padres declarados (${p.parents.join(', ')})`);
  }
  for (const pid of p.parents) {
    const target = personsById[pid];
    if (p.gen !== null && target.gen !== null && target.gen <= p.gen) {
      errors.push(`${p.relFile} (G${p.gen}): padre ${pid} tiene generación G${target.gen}`);
    }
    if (target.hasYamlRel && !target.children.includes(p.id)) {
      warnings.push(`${p.relFile}: declara padre ${pid}, pero ${pid} no declara hijo ${p.id}`);
    }
  }
  for (const cid of p.children) {
    const target = personsById[cid];
    if (p.gen !== null && target.gen !== null && target.gen >= p.gen) {
      errors.push(`${p.relFile} (G${p.gen}): hijo ${cid} tiene generación G${target.gen}`);
    }
    if (target.hasYamlRel && !target.parents.includes(p.id)) {
      warnings.push(`${p.relFile}: declara hijo ${cid}, pero ${cid} no declara padre ${p.id}`);
    }
  }
  for (const sid of p.spouses) {
    const target = personsById[sid];
    if (target.hasYamlRel && !target.spouses.includes(p.id)) {
      warnings.push(`${p.relFile}: declara cónyuge ${sid}, pero ${sid} no declara cónyuge ${p.id}`);
    }
  }
  for (const sibId of p.siblings) {
    const target = personsById[sibId];
    if (p.gen !== null && target.gen !== null && target.gen !== p.gen) {
      errors.push(`${p.relFile} (G${p.gen}): hermano ${sibId} tiene generación G${target.gen}`);
    }
    if (target.hasYamlRel && !target.siblings.includes(p.id)) {
      warnings.push(`${p.relFile}: declara hermano ${sibId}, pero ${sibId} no declara hermano ${p.id}`);
    }
  }
}

// 3. Validate Fuentes, Lugares, Pistas
for (const filePath of [...fuenteFiles, ...lugarFiles, ...pistaFiles]) {
  const relFile = path.relative(VAULT_ROOT, filePath);
  let parsed;
  try {
    parsed = matter(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    errors.push(`${relFile}: error de sintaxis YAML -> ${err.message}`);
    continue;
  }
  checkAttachments(relFile, parsed.data?.adjuntos);
  checkWikiLinks(relFile, parsed.content);
  const d = parsed.data || {};
  if (d.estado_evidencia !== undefined && !VALID_ESTADOS_EVIDENCIA.has(String(d.estado_evidencia).toLowerCase().trim())) {
    errors.push(`${relFile}: valor de "estado_evidencia" fuera de catálogo -> ${d.estado_evidencia}`);
  }
  if (d.tipo === 'pista') {
    if (d.rama !== undefined && !VALID_RAMAS.has(String(d.rama).toLowerCase().trim())) {
      errors.push(`${relFile}: valor de "rama" fuera de catálogo -> ${d.rama}`);
    }
    for (const key of Object.keys(d)) {
      if (!ALLOWED_PISTA_KEYS.has(key)) {
        warnings.push(`${relFile}: clave YAML no estándar en pista -> ${key}`);
      }
    }
  }
  if (d.tipo === 'lugar') {
    if (d.lat === undefined || d.lng === undefined || Number.isNaN(Number(d.lat)) || Number.isNaN(Number(d.lng))) {
      errors.push(`${relFile}: faltan coordenadas numéricas obligatorias "lat"/"lng" en YAML`);
    }
  }
  if (Array.isArray(d.personas)) {
    for (const pid of d.personas) {
      if (!validPersonIds.has(String(pid))) {
        errors.push(`${relFile}: YAML personas apunta a persona inexistente -> ${pid}`);
      }
    }
  }
}

// 4. Validate Datos/rutas_mapa.yaml and Datos/eventos.yaml
const routesFile = path.join(VAULT_ROOT, 'Datos', 'rutas_mapa.yaml');
if (fs.existsSync(routesFile)) {
  try {
    const parsed = matter(`---\n${fs.readFileSync(routesFile, 'utf8')}\n---`).data;
    const rutas = Array.isArray(parsed.rutas) ? parsed.rutas : [];
    for (const r of rutas) {
      if (!r || typeof r !== 'object') continue;
      if (!validLugarIds.has(String(r.fromId || ''))) {
        errors.push(`Datos/rutas_mapa.yaml (${r.id}): fromId inexistente -> ${r.fromId}`);
      }
      if (!validLugarIds.has(String(r.toId || ''))) {
        errors.push(`Datos/rutas_mapa.yaml (${r.id}): toId inexistente -> ${r.toId}`);
      }
      if (!['paterna', 'materna', 'politica'].includes(String(r.branch || ''))) {
        errors.push(`Datos/rutas_mapa.yaml (${r.id}): branch inválido -> ${r.branch}`);
      }
    }
  } catch (err) {
    errors.push(`Datos/rutas_mapa.yaml: error de sintaxis YAML -> ${err.message}`);
  }
}

const eventsFile = path.join(VAULT_ROOT, 'Datos', 'eventos.yaml');
if (fs.existsSync(eventsFile)) {
  try {
    const parsed = matter(`---\n${fs.readFileSync(eventsFile, 'utf8')}\n---`).data;
    const eventos = Array.isArray(parsed.eventos) ? parsed.eventos : [];
    for (let i = 0; i < eventos.length; i++) {
      const e = eventos[i];
      if (!e || typeof e !== 'object') continue;
      const combined = [e.suceso, e.personas, e.lugar, e.fuente].map((x) => String(x || '')).join(' ');
      checkWikiLinks(`Datos/eventos.yaml[evento #${i + 1}]`, combined);
    }
  } catch (err) {
    errors.push(`Datos/eventos.yaml: error de sintaxis YAML -> ${err.message}`);
  }
}

const contribFile = path.join(VAULT_ROOT, 'Datos', 'aportaciones.yaml');
if (fs.existsSync(contribFile)) {
  const VALID_CONTRIB_TIPOS = new Set([
    'nuevas_personas',
    'correccion',
    'dato_biografico',
    'documento',
    'foto',
    'historia',
    'pista',
  ]);
  const VALID_CONTRIB_ESTADOS = new Set(['pendiente', 'incorporada', 'verificada', 'descartada']);
  const VALID_CONTRIB_CANALES = new Set(['correo', 'whatsapp', 'presencial', 'documento', 'investigacion', 'otro']);
  try {
    const parsed = matter(`---\n${fs.readFileSync(contribFile, 'utf8')}\n---`).data;
    const aportaciones = Array.isArray(parsed.aportaciones) ? parsed.aportaciones : [];
    const seenIds = new Set();
    for (let i = 0; i < aportaciones.length; i++) {
      const a = aportaciones[i];
      if (!a || typeof a !== 'object') continue;
      const label = `Datos/aportaciones.yaml[${a.id || `#${i + 1}`}]`;
      if (a.id) {
        if (seenIds.has(String(a.id))) errors.push(`${label}: id duplicado -> ${a.id}`);
        seenIds.add(String(a.id));
      }
      const colId = String(a.colaborador_id || '').trim();
      if (colId && !validPersonIds.has(colId)) {
        errors.push(`${label}: colaborador_id apunta a persona inexistente -> ${colId}`);
      }
      if (!VALID_CONTRIB_TIPOS.has(String(a.tipo || '').toLowerCase().trim())) {
        errors.push(`${label}: tipo inválido -> ${a.tipo}`);
      }
      if (!VALID_CONTRIB_ESTADOS.has(String(a.estado || '').toLowerCase().trim())) {
        errors.push(`${label}: estado inválido -> ${a.estado}`);
      }
      if (!VALID_CONTRIB_CANALES.has(String(a.canal || '').toLowerCase().trim())) {
        errors.push(`${label}: canal inválido -> ${a.canal}`);
      }
      const rama = String(a.rama || '').toLowerCase().trim();
      if (rama && rama !== 'general' && !VALID_RAMAS.has(rama)) {
        errors.push(`${label}: rama fuera de catálogo -> ${a.rama}`);
      }
      const refs = Array.isArray(a.referencias) ? a.referencias.map(String).join(' ') : '';
      checkWikiLinks(label, `${String(a.resumen || '')} ${refs}`);
    }
  } catch (err) {
    errors.push(`Datos/aportaciones.yaml: error de sintaxis YAML -> ${err.message}`);
  }
}

console.log(
  `[validate-vault] Revisadas ${personFiles.length} personas, ${fuenteFiles.length} fuentes, ${lugarFiles.length} lugares y ${pistaFiles.length} pistas.`
);

if (warnings.length > 0) {
  console.warn(`[validate-vault] ${warnings.length} aviso(s):`);
  for (const w of warnings) console.warn(`  ⚠ ${w}`);
}

if (errors.length > 0) {
  console.error(`[validate-vault] ${errors.length} error(es):`);
  for (const e of errors) console.error(`  ✖ ${e}`);
  process.exit(1);
}

console.log('[validate-vault] OK — 0 errores.');
