import { useEffect, useMemo, useRef, useState } from 'react';
import { X, ExternalLink, GitBranch, MapPin } from 'lucide-react';
import type LType from 'leaflet';
import type { MapPlaceDTO, MapRouteDTO } from '../lib/placeCoords';
import { getRamaLabel } from '../lib/personMeta';
import 'leaflet/dist/leaflet.css';
import './FamilyMap.css';

interface Props {
  places: MapPlaceDTO[];
  routes: MapRouteDTO[];
}

type ViewPreset = 'spain' | 'cyl' | 'italy' | 'russia' | 'all';

const PRESET_VIEWS: Record<ViewPreset, { center: [number, number]; zoom: number }> = {
  spain: { center: [39.9, -3.5], zoom: 6 },
  cyl: { center: [41.65, -4.8], zoom: 8 },
  italy: { center: [44.7, 10.63], zoom: 6 },
  russia: { center: [55.71, 60.55], zoom: 6 },
  all: { center: [48.5, 22.0], zoom: 3 },
};

const ROUTE_COLORS: Record<MapRouteDTO['branch'], string> = {
  paterna: '#2b4c7e',
  materna: '#9b3d2e',
  politica: '#2d6a5b',
};

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export default function FamilyMap({ places, routes }: Props) {
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const leafletRef = useRef<typeof LType | null>(null);
  const markersLayerRef = useRef<LType.LayerGroup | null>(null);
  const routesLayerRef = useRef<LType.LayerGroup | null>(null);

  const [preset, setPreset] = useState<ViewPreset>('spain');
  const [branchFilter, setBranchFilter] = useState<string>('todas');
  const [showRoutes, setShowRoutes] = useState<boolean>(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState<boolean>(false);

  const placesById = useMemo(
    () => Object.fromEntries(places.map((p) => [p.id, p])),
    [places]
  );

  const visiblePlaces = useMemo(() => {
    if (branchFilter === 'todas') return places;
    return places.filter(
      (p) => p.primaryBranch === branchFilter || p.branches.includes(branchFilter)
    );
  }, [places, branchFilter]);

  const visibleRoutes = useMemo(() => {
    if (!showRoutes) return [];
    return routes.filter((r) => {
      if (branchFilter !== 'todas' && r.branch !== branchFilter) return false;
      return Boolean(placesById[r.fromId] && placesById[r.toId]);
    });
  }, [routes, showRoutes, branchFilter, placesById]);

  const selectedPlace = selectedId ? placesById[selectedId] ?? null : null;

  // Initialize Leaflet map once on client
  useEffect(() => {
    let cancelled = false;
    const el = mapElRef.current;
    if (!el || mapRef.current) return;

    const init = async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !mapElRef.current) return;
      leafletRef.current = L;

      const map = L.map(mapElRef.current, {
        center: PRESET_VIEWS.spain.center,
        zoom: PRESET_VIEWS.spain.zoom,
        minZoom: 2,
        maxZoom: 16,
        zoomControl: true,
      });

      L.tileLayer(OSM_TILES, {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      routesLayerRef.current = L.layerGroup().addTo(map);
      markersLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setMapReady(true);
    };

    init();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      setMapReady(false);
    };
  }, []);

  // Update markers & routes whenever filters or selection change
  useEffect(() => {
    const L = leafletRef.current;
    const markersLayer = markersLayerRef.current;
    const routesLayer = routesLayerRef.current;
    if (!mapReady || !L || !markersLayer || !routesLayer) return;

    routesLayer.clearLayers();
    for (const r of visibleRoutes) {
      const from = placesById[r.fromId];
      const to = placesById[r.toId];
      if (!from || !to) continue;
      L.polyline(
        [
          [from.lat, from.lng],
          [to.lat, to.lng],
        ],
        {
          color: ROUTE_COLORS[r.branch],
          weight: 2.4,
          opacity: 0.65,
          dashArray: '7 7',
        }
      )
        .bindTooltip(r.label, { sticky: true })
        .addTo(routesLayer);
    }

    markersLayer.clearLayers();
    for (const place of visiblePlaces) {
      const isSelected = place.id === selectedId;
      const count = place.persons.length;
      const icon = L.divIcon({
        className: 'family-pin-icon',
        html: `<div class="family-pin family-pin--${place.primaryBranch} ${
          isSelected ? 'is-selected' : ''
        }">${count || '•'}</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      const marker = L.marker([place.lat, place.lng], { icon })
        .bindTooltip(
          `<strong>${place.title}</strong><br/>${count} ${count === 1 ? 'persona' : 'personas'}`,
          { direction: 'top', offset: [0, -14] }
        )
        .on('click', () => {
          setSelectedId(place.id);
          const map = mapRef.current;
          if (map && typeof window !== 'undefined' && window.innerWidth <= 768) {
            const zoom = map.getZoom();
            const pt = map.project([place.lat, place.lng], zoom);
            const offsetY = Math.round(map.getSize().y * 0.28);
            const target = map.unproject([pt.x, pt.y + offsetY], zoom);
            map.panTo(target, { animate: true, duration: 0.45 });
          }
        });

      marker.addTo(markersLayer);
    }
  }, [mapReady, visiblePlaces, visibleRoutes, placesById, selectedId]);

  const applyPreset = (next: ViewPreset) => {
    setPreset(next);
    const map = mapRef.current;
    if (!map) return;
    const target = PRESET_VIEWS[next];
    map.flyTo(target.center, target.zoom, { duration: 0.7 });
  };

  return (
    <div className="map-shell">
      <div className="map-toolbar">
        <div className="map-presets" role="group" aria-label="Vistas rápidas del mapa">
          <button
            type="button"
            className={`map-presets__btn ${preset === 'spain' ? 'is-active' : ''}`}
            onClick={() => applyPreset('spain')}
          >
            España
          </button>
          <button
            type="button"
            className={`map-presets__btn ${preset === 'cyl' ? 'is-active' : ''}`}
            onClick={() => applyPreset('cyl')}
          >
            Castilla y León
          </button>
          <button
            type="button"
            className={`map-presets__btn ${preset === 'italy' ? 'is-active' : ''}`}
            onClick={() => applyPreset('italy')}
          >
            Italia
          </button>
          <button
            type="button"
            className={`map-presets__btn ${preset === 'russia' ? 'is-active' : ''}`}
            onClick={() => applyPreset('russia')}
          >
            Rusia (Urales)
          </button>
          <button
            type="button"
            className={`map-presets__btn ${preset === 'all' ? 'is-active' : ''}`}
            onClick={() => applyPreset('all')}
          >
            Todo
          </button>
        </div>

        <div className="map-toolbar__group">
          <select
            className="map-select"
            aria-label="Filtrar lugares por rama"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
          >
            <option value="todas">Todas las ramas ({places.length} lugares)</option>
            <option value="paterna">Rama Paterna</option>
            <option value="materna">Rama Materna</option>
            <option value="politica">Rama Política</option>
            <option value="colateral">Colaterales</option>
          </select>

          <label className="map-toggle">
            <input
              type="checkbox"
              checked={showRoutes}
              onChange={(e) => setShowRoutes(e.target.checked)}
            />
            <span>Rutas familiares</span>
          </label>
        </div>
      </div>

      <div className="map-viewport">
        <div ref={mapElRef} className="map-canvas" />

        <div className="map-legend">
          <span className="map-legend__item">
            <i className="map-legend__dot" style={{ background: 'var(--branch-titular)' }} /> Núcleo (Valladolid)
          </span>
          <span className="map-legend__item">
            <i className="map-legend__dot" style={{ background: 'var(--branch-paterna)' }} /> Paterna
          </span>
          <span className="map-legend__item">
            <i className="map-legend__dot" style={{ background: 'var(--branch-materna)' }} /> Materna
          </span>
          <span className="map-legend__item">
            <i className="map-legend__dot" style={{ background: 'var(--branch-politica)' }} /> Política
          </span>
          <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
            {visiblePlaces.length} localidades
          </span>
        </div>

        {selectedPlace && (
          <aside className="map-inspector" aria-label="Detalle de localidad">
            <div className="map-inspector__handle" aria-hidden="true" />
            <div className="map-inspector__header">
              <div>
                <div className="map-inspector__badges">
                  <span className={`badge badge--${selectedPlace.primaryBranch}`}>
                    <MapPin size={12} /> {selectedPlace.pais}
                  </span>
                  {selectedPlace.fiabilidad > 0 && (
                    <span className="badge badge--mono">Vínculo {selectedPlace.fiabilidad}%</span>
                  )}
                </div>
                <h2 className="map-inspector__title">{selectedPlace.title}</h2>
                {selectedPlace.provincia && (
                  <p className="map-inspector__sub">{selectedPlace.provincia}</p>
                )}
              </div>
              <button
                type="button"
                className="btn btn--icon"
                aria-label="Cerrar panel"
                onClick={() => setSelectedId(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="map-inspector__actions">
              <a href={selectedPlace.href} className="btn btn--primary">
                <ExternalLink size={14} />
                Ver ficha del lugar
              </a>
            </div>

            <div className="map-inspector__body">
              <h3 className="map-inspector__section-title">
                Personas vinculadas ({selectedPlace.persons.length})
              </h3>
              {selectedPlace.persons.length === 0 ? (
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: 0 }}>
                  Sin personas enlazadas directamente todavía.
                </p>
              ) : (
                <ul className="map-person-list">
                  {selectedPlace.persons.map((person) => (
                    <li key={person.id} className="map-person-item">
                      <div className="map-person-item__info">
                        <a href={person.href} className="map-person-item__name">
                          {person.shortName}
                        </a>
                        <span className="map-person-item__meta">
                          {person.generacion !== null ? `G${person.generacion}` : 'Cand.'} ·{' '}
                          {getRamaLabel(person.rama)}
                          {person.lifespan ? ` · ${person.lifespan}` : ''}
                        </span>
                      </div>
                      <a
                        href={person.treeHref}
                        className="btn map-person-item__tree"
                        title="Ver en el árbol interactivo"
                      >
                        <GitBranch size={13} />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
