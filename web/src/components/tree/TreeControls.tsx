import { ZoomIn, ZoomOut, Maximize2, Crosshair } from 'lucide-react';

interface Props {
  scale: number;
  visibleCount: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitToView: () => void;
  onCenterTitular: () => void;
}

export default function TreeControls({
  scale,
  visibleCount,
  onZoomIn,
  onZoomOut,
  onFitToView,
  onCenterTitular,
}: Props) {
  return (
    <>
      <div className="tree-floating-controls">
        <button type="button" className="btn btn--icon" title="Acercar (+)" onClick={onZoomIn}>
          <ZoomIn size={16} />
        </button>
        <span className="tree-zoom-readout">{Math.round(scale * 100)}%</span>
        <button type="button" className="btn btn--icon" title="Alejar (-)" onClick={onZoomOut}>
          <ZoomOut size={16} />
        </button>
        <button
          type="button"
          className="btn btn--icon"
          title="Encajar todo en pantalla (0)"
          onClick={onFitToView}
        >
          <Maximize2 size={16} />
        </button>
        <button
          type="button"
          className="btn btn--icon"
          title="Centrar en Jorge (Titular)"
          onClick={onCenterTitular}
        >
          <Crosshair size={16} />
        </button>
      </div>

      <div className="tree-legend">
        <span className="tree-legend__item">
          <i className="tree-legend__swatch swatch--paterna" /> Paterna
        </span>
        <span className="tree-legend__item">
          <i className="tree-legend__swatch swatch--materna" /> Materna
        </span>
        <span className="tree-legend__item">
          <i className="tree-legend__swatch swatch--titular" /> Titular
        </span>
        <span className="tree-legend__item">
          <i className="tree-legend__swatch swatch--politica" /> Política
        </span>
        <span className="tree-legend__item">
          <i className="tree-legend__line line--solid" /> ≥75%
        </span>
        <span className="tree-legend__item">
          <i className="tree-legend__line line--dashed" /> Hipótesis
        </span>
        <span className="tree-legend__item">
          <span className="tree-node__deceased">✝</span> Fallecido/a
        </span>
        <span className="tree-legend__count">{visibleCount} personas visibles</span>
      </div>
    </>
  );
}
