import type { PositionedNode } from '../../lib/treeLayout';
import { getReliabilityTone, normalizeRama } from '../../lib/personMeta';

interface Props {
  node: PositionedNode;
  isSelected: boolean;
  isFocused: boolean;
  isDimmed: boolean;
  privacyMode: boolean;
  onSelect: (id: string) => void;
  onFocus: (id: string) => void;
}

export default function TreeNodeCard({
  node,
  isSelected,
  isFocused,
  isDimmed,
  privacyMode,
  onSelect,
  onFocus,
}: Props) {
  const p = node.person;
  const baseRama = normalizeRama(p.rama);
  const isHyp = p.fiabilidadVinculo > 0 && p.fiabilidadVinculo < 75;
  const tone = getReliabilityTone(p.fiabilidadVinculo);
  const hidePrivate = privacyMode && p.isLiving;
  const displayDates = hidePrivate ? 'Persona viva (privacidad)' : p.lifespan || 'Fechas pendientes';

  return (
    <button
      type="button"
      className={`tree-node tree-node--${baseRama} ${isSelected ? 'is-selected' : ''} ${
        isFocused ? 'is-focused' : ''
      } ${isDimmed ? 'is-dimmed' : ''} ${isHyp ? 'is-hypothesis' : ''}`}
      style={{
        left: node.x,
        top: node.y,
        width: node.width,
        height: node.height,
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(p.id);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onFocus(p.id);
      }}
    >
      <div className="tree-node__top">
        <span className="tree-node__gen">
          {p.generacion !== null ? `G${p.generacion}` : 'Cand.'}
          {!p.isLiving && (
            <span className="tree-node__deceased" title="Fallecido/a" aria-label="Fallecido">
              {' '}✝
            </span>
          )}
          {p.attachments.length > 0 ? ` · 📄${p.attachments.length}` : ''}
        </span>
        <span className={`tree-node__rel tree-node__rel--${tone}`}>
          {p.fiabilidadVinculo ? `${p.fiabilidadVinculo}%` : '—'}
        </span>
      </div>
      <div className="tree-node__body">
        {p.fotoUrl && !hidePrivate && (
          <img
            src={p.fotoUrl}
            alt={p.shortName}
            className="tree-node__avatar"
            loading="lazy"
          />
        )}
        <div className="tree-node__text">
          <div className="tree-node__name">{p.shortName}</div>
          <div className="tree-node__dates">{displayDates}</div>
          {p.subtitle && !hidePrivate && <div className="tree-node__sub">{p.subtitle}</div>}
        </div>
      </div>
    </button>
  );
}
