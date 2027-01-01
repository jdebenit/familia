import { useMemo, useState } from 'react';
import { Award, Plus, Search, Filter, CheckCircle2, Clock, FileCheck2, XCircle } from 'lucide-react';
import type { ContributionRecord, ContributionStatus } from '../lib/vault/types';
import {
  calculateContributionPoints,
  CONTRIBUTION_CHANNEL_LABELS,
  CONTRIBUTION_KIND_LABELS,
  CONTRIBUTION_POINTS,
  CONTRIBUTION_STATUS_LABELS,
  type ContributorProfile,
} from '../lib/contributions';
import { getRamaLabel, normalizeRama } from '../lib/personMeta';
import { normalizeSearchText } from '../lib/text';
import SuggestCorrectionModal from './SuggestCorrectionModal';
import './ContributionsDashboard.css';

interface Props {
  aportaciones: ContributionRecord[];
  rankingExternal: ContributorProfile[];
  rankingAll: ContributorProfile[];
  ultimaActualizacion: string;
}

const MEDALS = ['🥇', '🥈', '🥉'];

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function StatusIcon({ estado }: { estado: ContributionStatus }) {
  if (estado === 'verificada') return <FileCheck2 size={13} />;
  if (estado === 'incorporada') return <CheckCircle2 size={13} />;
  if (estado === 'pendiente') return <Clock size={13} />;
  return <XCircle size={13} />;
}

export default function ContributionsDashboard({
  aportaciones,
  rankingExternal,
  rankingAll,
  ultimaActualizacion,
}: Props) {
  const [includeTitular, setIncludeTitular] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'todas' | ContributionStatus>('todas');
  const [collabFilter, setCollabFilter] = useState<string>('todos');
  const [ramaFilter, setRamaFilter] = useState<string>('todas');
  const [query, setQuery] = useState('');
  const [showSuggestModal, setShowSuggestModal] = useState(false);

  const activeRanking = includeTitular ? rankingAll : rankingExternal;
  const scopedContributions = useMemo(
    () => (includeTitular ? aportaciones : aportaciones.filter((a) => !a.esTitular)),
    [aportaciones, includeTitular]
  );

  const kpis = useMemo(() => {
    const scored = scopedContributions.filter((a) => a.estado === 'incorporada' || a.estado === 'verificada');
    return {
      colaboradores: activeRanking.length,
      aportaciones: scored.length,
      personasNuevas: scored.reduce((s, a) => s + a.personasNuevas, 0),
      documentosYFotos: scored.reduce((s, a) => s + a.documentosAportados + a.fotosAportadas, 0),
      pendientes: scopedContributions.filter((a) => a.estado === 'pendiente').length,
    };
  }, [activeRanking, scopedContributions]);

  const statusCounts = useMemo(() => {
    const counts: Record<'todas' | ContributionStatus, number> = {
      todas: scopedContributions.length,
      verificada: 0,
      incorporada: 0,
      pendiente: 0,
      descartada: 0,
    };
    for (const a of scopedContributions) {
      counts[a.estado] += 1;
    }
    return counts;
  }, [scopedContributions]);

  const availableRamas = useMemo(() => {
    return [...new Set(scopedContributions.map((a) => a.rama).filter(Boolean))].sort();
  }, [scopedContributions]);

  const filteredContributions = useMemo(() => {
    const q = normalizeSearchText(query);
    return scopedContributions.filter((item) => {
      if (statusFilter !== 'todas' && item.estado !== statusFilter) return false;
      const itemCollabKey = item.colaboradorId || item.colaboradorNombre.toLowerCase();
      if (collabFilter !== 'todos' && itemCollabKey !== collabFilter) return false;
      if (ramaFilter !== 'todas' && item.rama !== ramaFilter) return false;
      if (q) {
        const hay = normalizeSearchText(
          `${item.titulo} ${item.resumenText} ${item.colaboradorNombre} ${item.relacion} ${item.fecha}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedContributions, statusFilter, collabFilter, ramaFilter, query]);

  const podium = activeRanking.slice(0, 3);

  const handleToggleTitular = (checked: boolean) => {
    setIncludeTitular(checked);
    if (!checked && collabFilter !== 'todos') {
      const stillExists = rankingExternal.some((c) => c.key === collabFilter);
      if (!stillExists) setCollabFilter('todos');
    }
  };

  return (
    <div className="contrib-page">
      <header className="contrib-header">
        <div>
          <h1>Aportaciones y Ranking Familiar</h1>
          <p>
            Control transparente de datos, correcciones, fotografías y documentos aportados por la familia.
            {ultimaActualizacion && <> Última actualización: <strong>{ultimaActualizacion}</strong>.</>}
          </p>
        </div>
        <div className="contrib-header__actions print-hide">
          <button type="button" className="btn btn--primary" onClick={() => setShowSuggestModal(true)}>
            <Plus size={15} />
            <span>Aportar dato o foto</span>
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => window.print()}
            title="Imprimir o guardar en PDF"
          >
            🖨 Imprimir
          </button>
        </div>
      </header>

      <div className="contrib-scope-bar card print-hide">
        <label className="contrib-toggle">
          <input
            type="checkbox"
            checked={includeTitular}
            onChange={(e) => handleToggleTitular(e.target.checked)}
          />
          <span>
            Incluir al investigador titular (<strong>Jorge</strong>) en el ranking y estadísticas
          </span>
        </label>
        <span className="contrib-scope-bar__hint">
          {includeTitular
            ? 'Mostrando colaboradores familiares y al titular'
            : 'Mostrando solo colaboradores familiares y externos'}
        </span>
      </div>

      <section className="contrib-kpis" aria-label="Indicadores de aportaciones">
        <div className="card contrib-kpi">
          <span className="contrib-kpi__num">{kpis.colaboradores}</span>
          <span className="contrib-kpi__label">Colaboradores activos</span>
        </div>
        <div className="card contrib-kpi">
          <span className="contrib-kpi__num">{kpis.aportaciones}</span>
          <span className="contrib-kpi__label">Aportaciones incorporadas</span>
        </div>
        <div className="card contrib-kpi">
          <span className="contrib-kpi__num">+{kpis.personasNuevas}</span>
          <span className="contrib-kpi__label">Personas añadidas</span>
        </div>
        <div className="card contrib-kpi">
          <span className="contrib-kpi__num">{kpis.documentosYFotos}</span>
          <span className="contrib-kpi__label">Docs y fotos aportados</span>
        </div>
        <div className="card contrib-kpi">
          <span className={`contrib-kpi__num ${kpis.pendientes > 0 ? 'contrib-kpi__num--warn' : ''}`}>
            {kpis.pendientes}
          </span>
          <span className="contrib-kpi__label">Pendientes de revisar</span>
        </div>
      </section>

      {/* PODIO Y RANKING */}
      <section className="card contrib-section">
        <div className="contrib-section__head">
          <div>
            <h2>
              <Award size={19} className="contrib-inline-icon" /> Ranking de colaboradores
            </h2>
            <p className="contrib-lead">
              Reconocimiento a quienes ayudan a reconstruir, corregir y documentar la historia familiar.
            </p>
          </div>
          <details className="contrib-rules">
            <summary>¿Cómo se calculan los puntos?</summary>
            <ul>
              <li><strong>+{CONTRIBUTION_POINTS.baseAportacion} pts</strong> por cada aportación incorporada o verificada</li>
              <li><strong>+{CONTRIBUTION_POINTS.personaNueva} pts</strong> por cada persona nueva añadida al árbol</li>
              <li><strong>+{CONTRIBUTION_POINTS.datoCorregido} pts</strong> por cada dato corregido o ampliado</li>
              <li><strong>+{CONTRIBUTION_POINTS.documento} pts</strong> por cada documento o manuscrito aportado</li>
              <li><strong>+{CONTRIBUTION_POINTS.foto} pts</strong> por cada fotografía aportada</li>
              <li><strong>+{CONTRIBUTION_POINTS.bonusVerificada} pts</strong> extra cuando queda verificada documentalmente</li>
            </ul>
          </details>
        </div>

        {podium.length === 0 ? (
          <p className="contrib-empty">Todavía no hay aportaciones contabilizadas en esta vista.</p>
        ) : (
          <div className="contrib-podium">
            {podium.map((c, idx) => (
              <article key={c.key} className={`contrib-podium-card contrib-podium-card--rank-${idx + 1}`}>
                <div className="contrib-podium-card__top">
                  <span className="contrib-medal" aria-label={`Posición ${idx + 1}`}>
                    {MEDALS[idx]}
                  </span>
                  <div className="contrib-avatar">
                    {c.fotoUrl ? (
                      <img src={c.fotoUrl} alt={c.nombre} loading="lazy" />
                    ) : (
                      <span>{getInitials(c.nombre)}</span>
                    )}
                  </div>
                  <div className="contrib-podium-card__identity">
                    <h3>
                      {c.personHref ? <a href={c.personHref}>{c.nombre}</a> : c.nombre}
                    </h3>
                    <p>{c.relacion}</p>
                  </div>
                  <div className="contrib-points-pill">
                    <strong>{c.puntos}</strong>
                    <span>pts</span>
                  </div>
                </div>

                <div className="contrib-podium-card__stats">
                  <span><strong>{c.aportaciones}</strong> {c.aportaciones === 1 ? 'aporte' : 'aportes'}</span>
                  <span><strong>+{c.personasNuevas}</strong> personas</span>
                  <span><strong>{c.datosCorregidos}</strong> corr.</span>
                  <span><strong>{c.documentos + c.fotos}</strong> docs/fotos</span>
                </div>

                {c.badges.length > 0 && (
                  <div className="contrib-badges">
                    {c.badges.map((b) => (
                      <span key={b.id} className="contrib-badge" title={b.description}>
                        <span aria-hidden="true">{b.icon}</span> {b.label}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}

        {activeRanking.length > 0 && (
          <div className="contrib-table-wrap">
            <table className="contrib-table">
              <thead>
                <tr>
                  <th>Pos.</th>
                  <th>Colaborador</th>
                  <th>Aportes</th>
                  <th>Personas</th>
                  <th>Correcciones</th>
                  <th>Docs / Fotos</th>
                  <th>Medallas</th>
                  <th>Puntos</th>
                </tr>
              </thead>
              <tbody>
                {activeRanking.map((c, idx) => (
                  <tr
                    key={c.key}
                    className={collabFilter === c.key ? 'is-selected' : ''}
                    onClick={() => setCollabFilter(collabFilter === c.key ? 'todos' : c.key)}
                    title="Haz clic para filtrar el registro por este colaborador"
                  >
                    <td className="contrib-table__pos">{idx < 3 ? MEDALS[idx] : `${idx + 1}.º`}</td>
                    <td>
                      <div className="contrib-table__name">
                        {c.personHref ? (
                          <a href={c.personHref} onClick={(e) => e.stopPropagation()}>
                            {c.nombre}
                          </a>
                        ) : (
                          <strong>{c.nombre}</strong>
                        )}
                        <small>{c.relacion}</small>
                      </div>
                    </td>
                    <td className="contrib-table__num">{c.aportaciones}</td>
                    <td className="contrib-table__num">+{c.personasNuevas}</td>
                    <td className="contrib-table__num">{c.datosCorregidos}</td>
                    <td className="contrib-table__num">
                      {c.documentos} / {c.fotos}
                    </td>
                    <td>
                      <div className="contrib-table__badges">
                        {c.badges.map((b) => (
                          <span key={b.id} title={`${b.label}: ${b.description}`}>
                            {b.icon}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="contrib-table__pts">{c.puntos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* REGISTRO DE CONTROL DE APORTACIONES */}
      <section className="card contrib-section">
        <div className="contrib-section__head">
          <div>
            <h2>Control de aportaciones ({filteredContributions.length})</h2>
            <p className="contrib-lead">
              Historial verificable de cada dato recibido, su estado de revisión y las notas del archivo afectadas.
            </p>
          </div>
        </div>

        <div className="contrib-filters print-hide">
          <div className="contrib-status-pills" role="group" aria-label="Filtrar por estado">
            {(['todas', 'verificada', 'incorporada', 'pendiente', 'descartada'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`contrib-pill ${statusFilter === st ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {st === 'todas' ? 'Todas' : CONTRIBUTION_STATUS_LABELS[st]}
                <span className="contrib-pill__count">{statusCounts[st]}</span>
              </button>
            ))}
          </div>

          <div className="contrib-filter-row">
            <label className="contrib-search">
              <Search size={15} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por persona, lugar o resumen…"
              />
            </label>

            <label className="contrib-select-wrap">
              <Filter size={14} />
              <select
                value={collabFilter}
                onChange={(e) => setCollabFilter(e.target.value)}
                aria-label="Filtrar por colaborador"
              >
                <option value="todos">Todos los colaboradores</option>
                {activeRanking.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.nombre} ({c.aportaciones})
                  </option>
                ))}
              </select>
            </label>

            <select
              value={ramaFilter}
              onChange={(e) => setRamaFilter(e.target.value)}
              className="contrib-select"
              aria-label="Filtrar por rama"
            >
              <option value="todas">Todas las ramas</option>
              {availableRamas.map((r) => (
                <option key={r} value={r}>
                  {getRamaLabel(r)}
                </option>
              ))}
            </select>

            {(statusFilter !== 'todas' || collabFilter !== 'todos' || ramaFilter !== 'todas' || query) && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  setStatusFilter('todas');
                  setCollabFilter('todos');
                  setRamaFilter('todas');
                  setQuery('');
                }}
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </div>

        {filteredContributions.length === 0 ? (
          <p className="contrib-empty">No hay aportaciones que coincidan con los filtros seleccionados.</p>
        ) : (
          <div className="contrib-log">
            {filteredContributions.map((item) => {
              const pts = calculateContributionPoints(item);
              const collabProfile = activeRanking.find(
                (c) => c.key === (item.colaboradorId || item.colaboradorNombre.toLowerCase())
              );
              return (
                <article key={item.id} className="contrib-entry">
                  <div className="contrib-entry__head">
                    <div className="contrib-entry__title-wrap">
                      <span className="contrib-entry__date">{item.fecha}</span>
                      <h3>{item.titulo}</h3>
                    </div>
                    <div className="contrib-entry__badges">
                      <span className={`contrib-status contrib-status--${item.estado}`}>
                        <StatusIcon estado={item.estado} />
                        {CONTRIBUTION_STATUS_LABELS[item.estado]}
                      </span>
                      <span className="badge badge--mono">{CONTRIBUTION_KIND_LABELS[item.tipo]}</span>
                      <span className={`badge badge--${normalizeRama(item.rama)}`}>
                        {getRamaLabel(item.rama)}
                      </span>
                      {pts > 0 && <span className="contrib-entry__pts">+{pts} pts</span>}
                    </div>
                  </div>

                  <div className="contrib-entry__meta">
                    <span>
                      Aportado por:{' '}
                      {collabProfile?.personHref ? (
                        <a href={collabProfile.personHref}>
                          <strong>{item.colaboradorNombre}</strong>
                        </a>
                      ) : (
                        <strong>{item.colaboradorNombre}</strong>
                      )}
                      {item.relacion && <> · {item.relacion}</>}
                    </span>
                    <span className="contrib-entry__channel">
                      Canal: {CONTRIBUTION_CHANNEL_LABELS[item.canal]}
                    </span>
                  </div>

                  <p
                    className="contrib-entry__body"
                    dangerouslySetInnerHTML={{ __html: item.resumenHtml }}
                  />

                  <div className="contrib-entry__footer">
                    <div className="contrib-impact-chips">
                      {item.personasNuevas > 0 && (
                        <span className="contrib-chip">+{item.personasNuevas} personas nuevas</span>
                      )}
                      {item.datosCorregidos > 0 && (
                        <span className="contrib-chip">+{item.datosCorregidos} correcciones</span>
                      )}
                      {item.documentosAportados > 0 && (
                        <span className="contrib-chip">
                          {item.documentosAportados} {item.documentosAportados === 1 ? 'documento' : 'documentos'}
                        </span>
                      )}
                      {item.fotosAportadas > 0 && (
                        <span className="contrib-chip">
                          {item.fotosAportadas} {item.fotosAportadas === 1 ? 'foto' : 'fotos'}
                        </span>
                      )}
                    </div>

                    {item.referenciasHtml.length > 0 && (
                      <div className="contrib-entry__refs">
                        {item.referenciasHtml.map((refHtml, i) => (
                          <span
                            key={i}
                            className="contrib-ref-pill"
                            dangerouslySetInnerHTML={{ __html: refHtml }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {showSuggestModal && (
        <SuggestCorrectionModal
          personId="general"
          personName="Árbol familiar (nueva aportación)"
          onClose={() => setShowSuggestModal(false)}
        />
      )}
    </div>
  );
}
