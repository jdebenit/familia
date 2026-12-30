import { X, FileText, MapPin, Lightbulb, ExternalLink, Compass } from 'lucide-react';
import type { TreePersonDTO } from '../../lib/treeLayout';
import { getRamaLabel, getReliabilityTone, normalizeRama } from '../../lib/personMeta';
import { withBase } from '../../lib/url';
import SuggestCorrectionButton from '../SuggestCorrectionButton';

interface Props {
  person: TreePersonDTO;
  personsById: Record<string, TreePersonDTO>;
  privacyMode: boolean;
  onClose: () => void;
  onFocus: (id: string) => void;
  onJumpToPerson: (id: string) => void;
}

export default function TreeInspector({
  person,
  personsById,
  privacyMode,
  onClose,
  onFocus,
  onJumpToPerson,
}: Props) {
  const hidePrivate = privacyMode && person.isLiving;
  const baseRama = normalizeRama(person.rama);
  const displayDate = hidePrivate
    ? 'Persona viva (privacidad activa)'
    : person.lifespan || 'Fechas pendientes';

  return (
    <aside className="tree-inspector" aria-label="Detalle de persona">
      <div className="tree-inspector__handle" aria-hidden="true" />
      <div className="tree-inspector__header">
        <div className="tree-inspector__head-row">
          {person.fotoUrl && !hidePrivate && (
            <img
              src={person.fotoUrl}
              alt={person.shortName}
              className="tree-inspector__avatar"
            />
          )}
          <div>
            <div className="tree-inspector__badges">
              <span className={`badge badge--${baseRama}`}>{getRamaLabel(person.rama)}</span>
              {person.generacion !== null && (
                <span className="badge badge--mono">G{person.generacion}</span>
              )}
              {!person.isLiving && (
                <span className="badge badge--deceased" title="Fallecido/a">
                  ✝ Fallecido/a
                </span>
              )}
              <span
                className={`badge badge--mono badge--rel-${getReliabilityTone(
                  person.fiabilidadVinculo
                )}`}
              >
                Vínculo {person.fiabilidadVinculo}%
              </span>
            </div>
            <h2 className="tree-inspector__title">{person.title}</h2>
          </div>
        </div>
        <button
          type="button"
          className="btn btn--icon"
          aria-label="Cerrar panel"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>

      <div className="tree-inspector__actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => onFocus(person.id)}
        >
          <Compass size={15} />
          Centrar árbol aquí
        </button>
        <a href={withBase(`/persona/${person.slug}/`)} className="btn">
          <ExternalLink size={15} />
          Ver ficha completa
        </a>
        <SuggestCorrectionButton
          personId={person.id}
          personName={person.title}
          compact={true}
        />
      </div>

      <div className="tree-inspector__body">
        <div className="tree-inspector__section">
          <h3>Datos vitales</h3>
          <dl className="tree-dl">
            <dt>Fechas</dt>
            <dd>{displayDate}</dd>
            {person.lugarNacimiento && !hidePrivate && (
              <>
                <dt>Nacimiento</dt>
                <dd>{person.lugarNacimiento}</dd>
              </>
            )}
            {person.lugarDefuncion && (
              <>
                <dt>Defunción</dt>
                <dd>{person.lugarDefuncion}</dd>
              </>
            )}
            <dt>Fiabilidad</dt>
            <dd>
              Datos <strong>{person.fiabilidadDatos}%</strong> · Vínculo{' '}
              <strong>{person.fiabilidadVinculo}%</strong> ({person.estadoEvidencia})
            </dd>
            {person.subtitle && !hidePrivate && (
              <>
                <dt>Notas</dt>
                <dd>{person.subtitle}</dd>
              </>
            )}
          </dl>
        </div>

        {[
          { label: 'Padres', items: person.parents },
          { label: 'Cónyuge(s)', items: person.spouses },
          { label: 'Hijos', items: person.children },
          { label: 'Hermanos', items: person.siblings },
        ].map(
          (group) =>
            group.items.length > 0 && (
              <div key={group.label} className="tree-inspector__section">
                <h3>{group.label}</h3>
                <ul className="tree-rel-list">
                  {group.items.map((rel) => {
                    const target = personsById[rel.targetId];
                    if (!target) return null;
                    return (
                      <li key={rel.targetId}>
                        <button
                          type="button"
                          className="tree-rel-btn"
                          onClick={() => onJumpToPerson(target.id)}
                        >
                          <span>{target.shortName}</span>
                          <span className={`tree-rel-pct ${rel.isHypothesis ? 'is-hyp' : ''}`}>
                            {rel.confidence}%
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )
        )}

        {person.attachments.length > 0 && (
          <div className="tree-inspector__section">
            <h3>Documentos descargados ({person.attachments.length})</h3>
            <div className="tree-links-stack">
              {person.attachments.map((att) => (
                <a
                  key={att.href}
                  href={att.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tree-ref-chip chip--pdf"
                >
                  <FileText size={13} />
                  <span>
                    {att.title}
                    {att.page ? ` (p. ${att.page})` : ''}
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}

        {person.externalLinks.length > 0 && (
          <div className="tree-inspector__section">
            <h3>Fuentes originales online ({person.externalLinks.length})</h3>
            <div className="tree-links-stack">
              {person.externalLinks.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tree-ref-chip"
                  title={link.url}
                >
                  <ExternalLink size={12} />
                  <span>
                    {link.label} <em style={{ opacity: 0.7 }}>({link.host})</em>
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}

        {(person.linkedFuentes.length > 0 ||
          person.linkedPistas.length > 0 ||
          person.linkedLugares.length > 0) && (
          <div className="tree-inspector__section">
            <h3>Archivo vinculado</h3>
            <div className="tree-links-stack">
              {person.linkedFuentes.map((f) => (
                <a key={f.id} href={f.href} className="tree-ref-chip chip--fuente">
                  <FileText size={13} />
                  <span>{f.title}</span>
                </a>
              ))}
              {person.linkedPistas.map((p) => (
                <a key={p.id} href={p.href} className="tree-ref-chip chip--pista">
                  <Lightbulb size={13} />
                  <span>{p.title}</span>
                </a>
              ))}
              {person.linkedLugares.map((l) => (
                <a key={l.id} href={l.href} className="tree-ref-chip chip--lugar">
                  <MapPin size={13} />
                  <span>{l.title}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
