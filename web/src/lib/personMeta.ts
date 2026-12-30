export type BaseRama = 'titular' | 'paterna' | 'materna' | 'politica' | 'colateral' | 'candidato';

export function normalizeRama(rama: string): BaseRama {
  const r = (rama || '').toLowerCase().trim();
  if (r === 'titular') return 'titular';
  if (r.startsWith('paterna')) return 'paterna';
  if (r.startsWith('materna')) return 'materna';
  if (r.startsWith('politica') || r.includes('egarmin')) return 'politica';
  if (r.includes('candidat')) return 'candidato';
  return 'colateral';
}

export function getRamaLabel(rama: string): string {
  const r = (rama || '').toLowerCase().trim();
  const exact: Record<string, string> = {
    titular: 'Titular',
    paterna: 'Paterna',
    'paterna-colateral': 'Paterna (colateral)',
    'paterna-politica': 'Paterna (política)',
    'paterna-colateral-politica': 'Paterna (política)',
    materna: 'Materna',
    'materna-colateral': 'Materna (colateral)',
    'materna-politica': 'Materna (política)',
    'materna-colateral-politica': 'Materna (política)',
    politica: 'Política',
    'politica-egarmin': 'Política (Egarmin)',
    colateral: 'Colateral',
    'colateral-politica': 'Colateral (política)',
    candidato: 'Candidato',
  };
  return exact[r] || rama;
}

export function getSubtipoLabel(subtipo: string): string {
  const s = (subtipo || '').toLowerCase().trim();
  const exact: Record<string, string> = {
    'arbol-manuscrito-familiar': 'Árbol manuscrito',
    'archivo-municipal': 'Archivo municipal',
    'archivos-y-referencias': 'Archivos y referencias',
    'boe-colegial-sanidad': 'BOE / Sanidad',
    'boe-gaceta': 'BOE / Gaceta',
    'boe-gaceta-prensa': 'BOE / Gaceta y prensa',
    'busqueda-negativa': 'Búsqueda negativa',
    'catalogo-signaturas': 'Catálogo y signaturas',
    'censo-electoral': 'Censo electoral',
    documento: 'Documento',
    esquela: 'Esquela',
    'indice-sacramental': 'Índice sacramental',
    'sanidad-sacyl': 'Sanidad (SACYL)',
  };
  if (exact[s]) return exact[s];
  const readable = s.replace(/[-_]+/g, ' ').trim();
  return readable ? readable.charAt(0).toUpperCase() + readable.slice(1) : subtipo;
}

export function getReliabilityTone(val: number): 'high' | 'med' | 'low' {
  if (val >= 85) return 'high';
  if (val >= 70) return 'med';
  return 'low';
}
