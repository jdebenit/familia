import type { VaultData } from './vault/types';
import { normalizeRama } from './personMeta';
import { withBase } from './url';

export const PLACE_COORDS_FALLBACK: Record<string, { lat: number; lng: number }> = {
  Arroba_de_los_Montes_Ciudad_Real: { lat: 39.1536, lng: -4.5444 },
  Banos_y_Venta_de_Banos_Palencia: { lat: 41.9219, lng: -4.4944 },
  Benidorm_Alicante: { lat: 38.5411, lng: -0.1225 },
  Carbonero_el_Mayor_Segovia: { lat: 41.1233, lng: -4.2656 },
  Cevico_de_la_Torre_Palencia: { lat: 41.8528, lng: -4.4106 },
  Kyshtym_Cheliabinsk_Rusia: { lat: 55.7094, lng: 60.5536 },
  Lumbrales_Salamanca: { lat: 40.9347, lng: -6.7192 },
  Madrid_Capital: { lat: 40.4168, lng: -3.7038 },
  Medina_de_Rioseco_Valladolid: { lat: 41.8831, lng: -5.0419 },
  Reggio_nell_Emilia_Italia: { lat: 44.6989, lng: 10.6297 },
  Sant_Feliu_de_Llobregat_Barcelona: { lat: 41.3833, lng: 2.0439 },
  Sevilla_Capital: { lat: 37.3891, lng: -5.9845 },
  Tariego_de_Cerrato_Palencia: { lat: 41.9044, lng: -4.4797 },
  Tudela_Navarra: { lat: 42.0617, lng: -1.6067 },
  Valladolid_Capital: { lat: 41.6523, lng: -4.7245 },
  Viana_do_Bolo_Orense: { lat: 42.1803, lng: -7.1136 },
  Villalpando_y_Cerecinos_Zamora: { lat: 41.8644, lng: -5.4125 },
};

export interface MapPersonSummary {
  id: string;
  slug: string;
  shortName: string;
  generacion: number | null;
  rama: string;
  baseRama: string;
  lifespan: string;
  href: string;
  treeHref: string;
}

export interface MapPlaceDTO {
  id: string;
  slug: string;
  title: string;
  provincia: string;
  pais: string;
  fiabilidad: number;
  lat: number;
  lng: number;
  href: string;
  primaryBranch: 'titular' | 'paterna' | 'materna' | 'politica' | 'colateral';
  branches: string[];
  persons: MapPersonSummary[];
}

export interface MapRouteDTO {
  id: string;
  fromId: string;
  toId: string;
  branch: 'paterna' | 'materna' | 'politica';
  label: string;
}

export const FAMILY_ROUTES: MapRouteDTO[] = [
  // Rama Paterna -> Valladolid
  { id: 'p-viana-vall', fromId: 'Viana_do_Bolo_Orense', toId: 'Valladolid_Capital', branch: 'paterna', label: 'Rodríguez Jares → Valladolid' },
  { id: 'p-lumb-vall', fromId: 'Lumbrales_Salamanca', toId: 'Valladolid_Capital', branch: 'paterna', label: 'Benito – García → Valladolid' },
  { id: 'p-arroba-vall', fromId: 'Arroba_de_los_Montes_Ciudad_Real', toId: 'Valladolid_Capital', branch: 'paterna', label: 'Gutiérrez → Valladolid' },
  { id: 'p-villal-vall', fromId: 'Villalpando_y_Cerecinos_Zamora', toId: 'Valladolid_Capital', branch: 'paterna', label: 'De Prada – Gallego → Valladolid' },
  { id: 'p-vall-madrid', fromId: 'Valladolid_Capital', toId: 'Madrid_Capital', branch: 'paterna', label: 'De Benito – González (Valladolid ↔ Madrid)' },
  { id: 'p-vall-reggio', fromId: 'Valladolid_Capital', toId: 'Reggio_nell_Emilia_Italia', branch: 'paterna', label: 'González de Benito – Da Bonis (Valladolid → Reggio nell\'Emilia)' },
  { id: 'p-reggio-benidorm', fromId: 'Reggio_nell_Emilia_Italia', toId: 'Benidorm_Alicante', branch: 'paterna', label: 'Estela y Laura (Reggio nell\'Emilia → Benidorm)' },
  // Rama Materna -> Valladolid y Tudela
  { id: 'm-tariego-banos', fromId: 'Tariego_de_Cerrato_Palencia', toId: 'Banos_y_Venta_de_Banos_Palencia', branch: 'materna', label: 'Montoya (Tariego → Baños)' },
  { id: 'm-banos-vall', fromId: 'Banos_y_Venta_de_Banos_Palencia', toId: 'Valladolid_Capital', branch: 'materna', label: 'Montoya – Sánchez → Valladolid' },
  { id: 'm-carb-vall', fromId: 'Carbonero_el_Mayor_Segovia', toId: 'Valladolid_Capital', branch: 'materna', label: 'De Andrés – Herranz → Valladolid' },
  { id: 'm-rioseco-vall', fromId: 'Medina_de_Rioseco_Valladolid', toId: 'Valladolid_Capital', branch: 'materna', label: 'Sánchez González → Valladolid' },
  { id: 'm-rioseco-bcn', fromId: 'Medina_de_Rioseco_Valladolid', toId: 'Sant_Feliu_de_Llobregat_Barcelona', branch: 'materna', label: 'Sánchez González (Medina de Rioseco → Barcelona)' },
  { id: 'm-bcn-vall', fromId: 'Sant_Feliu_de_Llobregat_Barcelona', toId: 'Valladolid_Capital', branch: 'materna', label: 'Marciana Sánchez González (Barcelona → Valladolid)' },
  { id: 'm-vall-tudela', fromId: 'Valladolid_Capital', toId: 'Tudela_Navarra', branch: 'materna', label: 'Montoya Sánchez → Tudela' },
  // Rama Política -> España
  { id: 'pol-kyshtym-vall', fromId: 'Kyshtym_Cheliabinsk_Rusia', toId: 'Valladolid_Capital', branch: 'politica', label: 'Rama Egarmin (Kyshtym → España)' },
  { id: 'pol-sevilla-vall', fromId: 'Sevilla_Capital', toId: 'Valladolid_Capital', branch: 'politica', label: 'Cecilia Rivas (Sevilla → Valladolid)' },
];

export function buildMapPlaceDTOs(vault: VaultData): MapPlaceDTO[] {
  const results: MapPlaceDTO[] = [];

  for (const lugar of vault.lugares) {
    const fallback = PLACE_COORDS_FALLBACK[lugar.id];
    const lat = lugar.lat ?? fallback?.lat;
    const lng = lugar.lng ?? fallback?.lng;
    if (lat === undefined || lng === undefined) continue;

    // Use the curated linkedPersonas of the Lugar note (from YAML `personas:` when present)
    // so informants cited in the note body are never misattributed as residents.
    const personIdSet = new Set<string>(lugar.linkedPersonas);

    const persons: MapPersonSummary[] = [...personIdSet]
      .map((pid) => vault.personsById[pid])
      .filter(Boolean)
      .sort((a, b) => (a.generacion ?? 99) - (b.generacion ?? 99) || a.shortName.localeCompare(b.shortName, 'es'))
      .map((p) => ({
        id: p.id,
        slug: p.slug,
        shortName: p.shortName,
        generacion: p.generacion,
        rama: p.rama,
        baseRama: normalizeRama(p.rama),
        lifespan: p.lifespan,
        href: withBase(`/persona/${p.slug}/`),
        treeHref: `${withBase('/')}?focus=${encodeURIComponent(p.id)}`,
      }));

    const branchCounts: Record<string, number> = {};
    for (const p of persons) {
      branchCounts[p.baseRama] = (branchCounts[p.baseRama] || 0) + 1;
    }

    const branches = Object.keys(branchCounts);
    let primaryBranch: MapPlaceDTO['primaryBranch'] = 'colateral';
    if (lugar.id === 'Valladolid_Capital') {
      primaryBranch = 'titular';
    } else if (branches.length > 0) {
      const sorted = [...branches].sort((a, b) => (branchCounts[b] || 0) - (branchCounts[a] || 0));
      const top = sorted[0];
      if (top === 'titular' || top === 'paterna' || top === 'materna' || top === 'politica' || top === 'colateral') {
        primaryBranch = top;
      }
    }

    results.push({
      id: lugar.id,
      slug: lugar.slug,
      title: lugar.title,
      provincia: lugar.provincia || '',
      pais: lugar.pais || 'España',
      fiabilidad: lugar.fiabilidad,
      lat,
      lng,
      href: withBase(`/lugar/${lugar.slug}/`),
      primaryBranch,
      branches: branches.length > 0 ? branches : ['colateral'],
      persons,
    });
  }

  return results;
}
