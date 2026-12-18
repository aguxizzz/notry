// Between the hero and results, a single SVG dims the page except for the real controls.
// Measure again when the fonts settle, the phone turns or a project changes the toolbar.
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { CircleHelp, Map as MapIcon, MapPin, SlidersHorizontal } from 'lucide-react';
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
import { guidePath, guideWindow } from '../guideLayout.js';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import Dialog from './Dialog.jsx';
import './SimulatorGuide.css';

const icons = { budget: SlidersHorizontal, view: MapIcon, lot: MapPin, help: CircleHelp };

export default function SimulatorGuide({ isPhone, listing, hasMap, hasStages, canFilter, emptyStage, inBudget, onClose }) {
  const root = useRef(null);
  const mask = useId();
  const [windows, setWindows] = useState([]);
  const [step, setStep] = useState(0);
  const [tight, setTight] = useState(false);
  const landscape = useMediaQuery('(max-height: 540px) and (max-width: 850px)');
  const compact = useMediaQuery('(max-height: 640px), (max-width: 365px) and (max-height: 720px)');
  // In a list the first row sits immediately below the toolbar, blocking a shared route.
  const short = compact || listing || tight;
  const notes = [
    ['budget', 'Presupuesto', 'Ajustá la cuota, el anticipo y el plazo.'],
    ['view', hasStages && !listing ? 'Etapa y vista' : hasMap ? 'Vista' : 'Filtros',
      hasStages && !listing ? 'Elegí una etapa o pasá del plano a la lista.' : hasMap ? 'Alterná entre el plano y la lista.' : 'Filtrá los lotes que te interesan.'],
    ['help', 'Cómo funciona', 'Consultá cómo se calcula la cuota y por qué varía.'],
    ['lot', listing ? 'Lotes disponibles' : emptyStage ? 'Otra etapa' : inBudget ? 'Lote elegido' : 'Lote más cercano',
      listing ? 'Abrí un lote para ver su ficha.' : emptyStage ? 'Buscá lotes en otra etapa.' : inBudget ? 'Revisá la cuota y abrí la ficha para consultar.' : 'Mirá cuánto te falta por mes para alcanzarlo.'],
  ].filter(([id]) => (id !== 'view' || hasMap || canFilter) && (id !== 'lot' || !listing || inBudget));
  // Short windows have room for one caption at a time. Keep a direct exit available.
  const current = Math.min(step, notes.length - 1);
  const visible = short ? [notes[current]] : notes;
  const more = short && current < notes.length - 1;

  useLayoutEffect(() => {
    const guide = root.current;
    const panel = guide.querySelector('.sim-guide__panel');
    const copy = guide.querySelector('.sim-guide__copy');
    const app = guide.closest('.sim-app');
    const selectors = {
      budget: '.sim-aside > .view-switch, .sim-budget-toggle',
      view: '.sim-toolbar .view-switch:not([inert])',
      help: '.sim-header__help',
      lot: listing ? '.lot-list__row:first-child' : '.lot-card, .sim-stage-empty',
    };
    const items = [...guide.querySelectorAll('[data-note]')].map(label => ({
      label, id: label.dataset.note, targets: [...app.querySelectorAll(selectors[label.dataset.note])],
    })).filter(item => item.targets.length);

    const measure = () => {
      const { width, height } = guide.getBoundingClientRect();
      if (!width || !height) return;
      const holes = items.map(({ targets }) => guideWindow(targets.map(el => el.getBoundingClientRect()), width, height));
      // Fit the explanations in the clear space between the top controls and the lot card.
      const toolbar = app.querySelector('.sim-toolbar').getBoundingClientRect();
      const lot = app.querySelector(selectors.lot)?.getBoundingClientRect();
      const budget = app.querySelector(selectors.budget).getBoundingClientRect();
      const top = landscape ? budget.bottom : listing && lot ? lot.bottom : toolbar.bottom;
      const bottom = landscape || listing ? height : lot?.top ?? height;
      // A wrapped toolbar can leave too little room even on tall phones. Base the
      // threshold on the four captions plus footer, independent of the active step.
      setTight(bottom - top < (isPhone ? 310 : 350));
      guide.style.setProperty('--middle', `${(top + bottom) / 2}px`);
      // Center the tab and card together, but connect the lines to the card itself.
      const bounds = copy.getBoundingClientRect();
      setWindows(items.map(({ id, label }, i) => ({
        id, box: holes[i], line: guidePath(id, label.getBoundingClientRect(), holes[i], width, isPhone, landscape, bounds),
      })));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(guide);
    observer.observe(panel);
    observer.observe(copy);
    observer.observe(app.querySelector('.sim-toolbar'));
    const card = app.querySelector(selectors.lot);
    if (card) observer.observe(card);
    for (const { label, targets } of items) {
      observer.observe(label);
      targets.forEach(target => observer.observe(target));
    }
    measure();
    return () => observer.disconnect();
  }, [isPhone, listing, landscape, short, current, hasStages, hasMap, canFilter, emptyStage, inBudget]);

  return (
    <Dialog open variant="guide" label="Guía de controles" onClose={onClose}>
      <div className={`sim-guide${short ? ' is-short' : ''}`} ref={root}>
        <svg width="100%" height="100%" aria-hidden="true">
          <mask id={mask}>
            <rect width="100%" height="100%" fill="white" />
            {windows.map(({ id, box }) => <rect key={id} {...box} rx="16" fill="black" />)}
          </mask>
          <rect width="100%" height="100%" mask={`url(#${mask})`} fill="#050505" fillOpacity=".88" />
          {windows.map(({ id, box, line }) => (
            <g key={id} stroke="currentColor" strokeWidth="2" fill="none" strokeLinejoin="round">
              <rect {...box} rx="16" />
              <path d={line.d} pathLength="1" />
              <circle cx={line.x} cy={line.y} r="3" fill="currentColor" />
            </g>
          ))}
        </svg>
        <div className="sim-guide__panel">
          <h1 className="sim-guide__tab">Guía de controles</h1>
          <div className="sim-guide__copy" aria-live="polite">
            {visible.map(([id, title, text]) => {
              const Icon = icons[id];
              return (
                <div key={id} data-note={id}>
                  <h2><Icon aria-hidden="true" />{title}</h2>
                  <p>{text}</p>
                </div>
              );
            })}
            <div className="sim-guide__actions">
              <Button onClick={more ? () => setStep(current + 1) : onClose}>
                {more ? `Siguiente · ${current + 1}/${notes.length}` : 'Entendido'}
              </Button>
              {more && <button className="sim-link" onClick={onClose}>Omitir</button>}
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
