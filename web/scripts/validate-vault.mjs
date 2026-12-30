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
const allValidNoteIds = new Set([
  ...validPersonIds,
  ...fuenteFiles.map((f) => path.basename(f, '.md')),
  ...lugarFiles.map((f) => path.basename(f, '.md')),
  ...pistaFiles.map((f) => path.basename(f, '.md')),
  ...rootNoteIds,
]);

const errors = [];
const warnings = [];
const personsById = {};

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
  for (const reqKey of ['tipo', 'generacion', 'rama', 'fiabilidad_datos', 'fiabilidad_vinculo', 'estado_evidencia']) {
    if (d[reqKey] === undefined) {
      errors.push(`${relFile}: falta campo YAML obligatorio "${reqKey}"`);
    }
  }
  if (typeof d.vivo !== 'boolean') {
    warnings.push(`${relFile}: falta booleano explícito "vivo: true|false" en YAML`);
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
  if (Array.isArray(parsed.data?.personas)) {
    for (const pid of parsed.data.personas) {
      if (!validPersonIds.has(String(pid))) {
        errors.push(`${relFile}: YAML personas apunta a persona inexistente -> ${pid}`);
      }
    }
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
