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
    materna: 'Materna',
    'materna-colateral': 'Materna (colateral)',
    politica: 'Política',
    'politica-egarmin': 'Política (Egarmin)',
    colateral: 'Colateral',
    'colateral-politica': 'Colateral (política)',
    candidato: 'Candidato',
  };
  return exact[r] || rama;
}

export function getReliabilityTone(val: number): 'high' | 'med' | 'low' {
  if (val >= 85) return 'high';
  if (val >= 70) return 'med';
  return 'low';
}
