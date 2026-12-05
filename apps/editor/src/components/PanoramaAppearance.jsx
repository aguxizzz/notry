// The panorama's display controls share the toolbar with the lot tools.
// Keeping them in a disclosure leaves room for the drawing tools on narrow panes.
import { Layers } from 'lucide-react';

const LAYERS = [
  { key: 'lotes', label: 'Lotes' },
  { key: 'manzanas', label: 'Manzanas' },
  { key: 'calles', label: 'Calles' },
];

export default function PanoramaAppearance({ appearance, onChange }) {
  const { layersVisible, manzanaOpacity, colorMode } = appearance;

  return (
    <details className="panorama-appearance">
      <summary className="tool-btn" aria-label="Apariencia del panorama" title="Apariencia del panorama">
        <Layers size={18} />
      </summary>
      <div className="panorama-appearance__panel">
        <div className="panorama-appearance__layers" role="group" aria-label="Capas visibles">
          {LAYERS.map(({ key, label }) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={layersVisible[key]}
                onChange={e => onChange({ ...appearance, layersVisible: { ...layersVisible, [key]: e.target.checked } })}
              />
              {label}
            </label>
          ))}
        </div>
        <label>
          Opacidad de manzanas
          <input
            type="range"
            min="0.15"
            max="1"
            step="0.05"
            value={manzanaOpacity}
            onChange={e => onChange({ ...appearance, manzanaOpacity: Number(e.target.value) })}
          />
        </label>
        <label>
          Color
          <select value={colorMode} onChange={e => onChange({ ...appearance, colorMode: e.target.value })}>
            <option value="light">Claro</option>
            <option value="dark">Oscuro</option>
          </select>
        </label>
      </div>
    </details>
  );
}
