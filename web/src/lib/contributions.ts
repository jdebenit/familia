import type {
  ContributionChannel,
  ContributionKind,
  ContributionRecord,
  ContributionStatus,
  PersonRecord,
} from './vault/types';

export const CONTRIBUTION_POINTS = {
  baseAportacion: 5,
  personaNueva: 3,
  datoCorregido: 2,
  documento: 5,
  foto: 4,
  bonusVerificada: 2,
} as const;

export const CONTRIBUTION_KIND_LABELS: Record<ContributionKind, string> = {
  nuevas_personas: 'Nuevas personas',
  correccion: 'Corrección',
  dato_biografico: 'Dato biográfico',
  documento: 'Documento',
  foto: 'Fotografía',
  historia: 'Historia / recuerdo',
  pista: 'Pista',
};

export const CONTRIBUTION_STATUS_LABELS: Record<ContributionStatus, string> = {
  pendiente: 'Pendiente',
  incorporada: 'Incorporada',
  verificada: 'Verificada',
  descartada: 'Descartada',
};

export const CONTRIBUTION_CHANNEL_LABELS: Record<ContributionChannel, string> = {
  correo: 'Correo',
  whatsapp: 'WhatsApp',
  presencial: 'Presencial',
  documento: 'Documento',
  investigacion: 'Investigación',
  otro: 'Otro',
};

export interface ContributorBadge {
  id: string;
  icon: string;
  label: string;
  description: string;
}

export interface ContributorProfile {
  key: string;
  colaboradorId: string;
  nombre: string;
  relacion: string;
  esTitular: boolean;
  personHref?: string;
  fotoUrl?: string;
  aportaciones: number;
  pendientes: number;
  verificadas: number;
  personasNuevas: number;
  datosCorregidos: number;
  documentos: number;
  fotos: number;
  puntos: number;
  primeraFecha: string;
  ultimaFecha: string;
  ramas: string[];
  badges: ContributorBadge[];
}

export function countsForScore(estado: ContributionStatus): boolean {
  return estado === 'incorporada' || estado === 'verificada';
}

export function calculateContributionPoints(entry: Pick<
  ContributionRecord,
  'estado' | 'personasNuevas' | 'datosCorregidos' | 'documentosAportados' | 'fotosAportadas'
>): number {
  if (!countsForScore(entry.estado)) return 0;
  return (
    CONTRIBUTION_POINTS.baseAportacion +
    Math.max(0, entry.personasNuevas) * CONTRIBUTION_POINTS.personaNueva +
    Math.max(0, entry.datosCorregidos) * CONTRIBUTION_POINTS.datoCorregido +
    Math.max(0, entry.documentosAportados) * CONTRIBUTION_POINTS.documento +
    Math.max(0, entry.fotosAportadas) * CONTRIBUTION_POINTS.foto +
    (entry.estado === 'verificada' ? CONTRIBUTION_POINTS.bonusVerificada : 0)
  );
}

export function computeContributorBadges(
  stats: Omit<ContributorProfile, 'badges'>,
  entries: ContributionRecord[]
): ContributorBadge[] {
  const badges: ContributorBadge[] = [];

  if (stats.esTitular) {
    badges.push({
      id: 'titular',
      icon: '🧭',
      label: 'Investigador titular',
      description: 'Coordinador principal del archivo familiar',
    });
  }
  if (stats.documentos >= 1) {
    badges.push({
      id: 'archivista',
      icon: '🏛️',
      label: 'Archivista',
      description: 'Ha aportado documentos, manuscritos o facsímiles',
    });
  }
  if (stats.personasNuevas >= 5) {
    badges.push({
      id: 'constructor',
      icon: '🌿',
      label: 'Constructor de rama',
      description: 'Ha incorporado 5 o más personas nuevas al árbol',
    });
  }
  if (stats.fotos >= 1) {
    badges.push({
      id: 'retratos',
      icon: '📸',
      label: 'Guardián de retratos',
      description: 'Ha aportado fotografías familiares',
    });
  }
  if (stats.datosCorregidos >= 2 || entries.some((e) => countsForScore(e.estado) && e.tipo === 'pista')) {
    badges.push({
      id: 'detective',
      icon: '🔍',
      label: 'Detective familiar',
      description: 'Ha corregido datos clave o abierto pistas verificables',
    });
  }
  if (stats.aportaciones >= 2 || entries.some((e) => countsForScore(e.estado) && e.tipo === 'historia')) {
    badges.push({
      id: 'cronista',
      icon: '📜',
      label: 'Cronista',
      description: 'Ha realizado múltiples aportaciones o relatos de memoria familiar',
    });
  }
  if (!stats.esTitular && stats.primeraFecha && stats.primeraFecha <= '2027-01-01') {
    badges.push({
      id: 'pionero',
      icon: '⭐',
      label: 'Pionero',
      description: 'Colaboró en la etapa fundacional del archivo',
    });
  }

  return badges;
}

export function computeContributorRanking(
  aportaciones: ContributionRecord[],
  personsById: Record<string, Pick<PersonRecord, 'id' | 'slug' | 'shortName' | 'fotoUrl'>>,
  options: { includeTitular: boolean; personBaseHref?: string } = { includeTitular: false }
): ContributorProfile[] {
  const baseHref = options.personBaseHref ?? '/persona/';
  const grouped = new Map<string, ContributionRecord[]>();

  for (const item of aportaciones) {
    if (!options.includeTitular && item.esTitular) continue;
    const key = item.colaboradorId || item.colaboradorNombre.toLowerCase();
    const arr = grouped.get(key) ?? [];
    arr.push(item);
    grouped.set(key, arr);
  }

  const profiles: ContributorProfile[] = [];

  for (const [key, items] of grouped.entries()) {
    const first = items[0];
    const person = first.colaboradorId ? personsById[first.colaboradorId] : undefined;
    const scored = items.filter((e) => countsForScore(e.estado));
    const pendientes = items.filter((e) => e.estado === 'pendiente').length;
    const verificadas = items.filter((e) => e.estado === 'verificada').length;

    const personasNuevas = scored.reduce((s, e) => s + Math.max(0, e.personasNuevas), 0);
    const datosCorregidos = scored.reduce((s, e) => s + Math.max(0, e.datosCorregidos), 0);
    const documentos = scored.reduce((s, e) => s + Math.max(0, e.documentosAportados), 0);
    const fotos = scored.reduce((s, e) => s + Math.max(0, e.fotosAportadas), 0);
    const puntos = scored.reduce((s, e) => s + calculateContributionPoints(e), 0);

    const fechas = items.map((e) => e.fecha).filter(Boolean).sort();
    const ramas = [...new Set(items.map((e) => e.rama).filter(Boolean))];

    const baseProfile: Omit<ContributorProfile, 'badges'> = {
      key,
      colaboradorId: first.colaboradorId,
      nombre: first.colaboradorNombre || person?.shortName || key,
      relacion: first.relacion,
      esTitular: first.esTitular,
      personHref: person ? `${baseHref}${person.slug}/` : undefined,
      fotoUrl: person?.fotoUrl,
      aportaciones: scored.length,
      pendientes,
      verificadas,
      personasNuevas,
      datosCorregidos,
      documentos,
      fotos,
      puntos,
      primeraFecha: fechas[0] ?? '',
      ultimaFecha: fechas[fechas.length - 1] ?? '',
      ramas,
    };

    profiles.push({
      ...baseProfile,
      badges: computeContributorBadges(baseProfile, items),
    });
  }

  return profiles.sort(
    (a, b) =>
      b.puntos - a.puntos ||
      b.aportaciones - a.aportaciones ||
      b.personasNuevas - a.personasNuevas ||
      a.nombre.localeCompare(b.nombre, 'es')
  );
}
