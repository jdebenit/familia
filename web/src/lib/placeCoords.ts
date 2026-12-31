import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import type { VaultData } from './vault/types';
import { HUB_PLACE_ID } from './config';
import { normalizeRama } from './personMeta';
import { withBase } from './url';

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

export function loadFamilyRoutes(vaultRoot: string = path.resolve(process.cwd(), '..')): MapRouteDTO[] {
  const routesFile = path.join(vaultRoot, 'Datos', 'rutas_mapa.yaml');
  if (!fs.existsSync(routesFile)) return [];
  const raw = fs.readFileSync(routesFile, 'utf8');
  const parsed = matter(`---\n${raw}\n---`).data as { rutas?: unknown[] };
  if (!Array.isArray(parsed.rutas)) return [];

  const routes: MapRouteDTO[] = [];
  for (const entry of parsed.rutas) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = String(obj.id || '').trim();
    const fromId = String(obj.fromId || '').trim();
    const toId = String(obj.toId || '').trim();
    const branch = String(obj.branch || '').trim();
    const label = String(obj.label || '').trim();
    if (!id || !fromId || !toId || !label) continue;
    if (branch !== 'paterna' && branch !== 'materna' && branch !== 'politica') continue;
    routes.push({ id, fromId, toId, branch, label });
  }
  return routes;
}

export function buildMapPlaceDTOs(vault: VaultData): MapPlaceDTO[] {
  const results: MapPlaceDTO[] = [];

  for (const lugar of vault.lugares) {
    if (lugar.lat === undefined || lugar.lng === undefined) continue;
    const { lat, lng } = lugar;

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
    if (lugar.id === HUB_PLACE_ID) {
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
