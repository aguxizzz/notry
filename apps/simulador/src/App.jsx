// Purchase simulator: loads the project's config, keeps the buyer's budget in the URL and lays
// out header, budget panel (side panel on desktop, bottom sheet on phones) and the results area.
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { ArrowUpRight, Info, SlidersHorizontal } from 'lucide-react';
import { API_BASE, VISOR_URL } from './api/simulator.js';
import BudgetPanel from './components/BudgetPanel.jsx';
import Dialog from './components/Dialog.jsx';
import HowItWorks from './components/HowItWorks.jsx';
import LotMap from './components/LotMap.jsx';
import SimulatorHeader from './components/SimulatorHeader.jsx';
import { useImageSize } from './hooks/useImageSize.js';
import { PHONE_QUERY, useMediaQuery } from './hooks/useMediaQuery.js';
import { useSimulatorConfig } from './hooks/useSimulatorConfig.js';
import { useSimulatorState } from './hooks/useSimulatorState.js';
import { planLots } from './planLayout.js';
import { createQueryClient } from './queryClient.js';
import { cheapestOption, computeSimulation, formatArs } from './simulator.js';

const PROJECT_ID = import.meta.env.VITE_NOTRY_PROJECT_ID;
// Deploy multi-proyecto: /<slug> resuelve el proyecto en runtime contra el backend.
// Sin slug en la URL, cae al proyecto fijo del deploy (compatibilidad con el modo mono-proyecto).
const PROJECT_SLUG = window.location.pathname.split('/').filter(Boolean)[0] || null;

/** Full-page message for the first load and for a config that couldn't load. */
function StatusScreen({ title, children, icon }) {
  return (
    <main className="sim-status">
      {icon}
      <h1>{title}</h1>
      <p>{children}</p>
    </main>
  );
}

function Simulator({ projectSlug, onFrameStatus }) {
  const hasProjectIdentity = Boolean(projectSlug || PROJECT_ID);
  const configQuery = useSimulatorConfig({ projectSlug, projectId: PROJECT_ID });
  const project = configQuery.data ?? null;
  const { selection, dispatch } = useSimulatorState(project);
  const isPhone = useMediaQuery(PHONE_QUERY);
  const isLandscape = useMediaQuery('(orientation: landscape)');
  const planImage = useImageSize(project?.planImageUrl);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const configurationError = hasProjectIdentity
    ? configQuery.error?.message ?? null
    : 'Esta URL no tiene un proyecto asociado. Agregá el slug del proyecto o configurá VITE_NOTRY_PROJECT_ID.';
  // isPending also covers the automatic retries: the error screen only shows after the last one.
  const isLoadingConfiguration = hasProjectIdentity && configQuery.isPending;

  // The sheet only exists on phones: growing the window past the breakpoint closes it, so it
  // doesn't pop back open when the window shrinks again. Adjusting state while rendering is
  // React's documented alternative to an effect for this.
  if (!isPhone && budgetOpen) setBudgetOpen(false);

  // Values from the selection, not the raw state: a shared link may carry amounts out of range.
  const { monthlyArs = 0 } = selection ?? {};
  // The results trail the slider by a frame or two when React is busy, so redrawing dozens of
  // lots on the plan never makes the slider stutter. The panel keeps reading `selection`.
  const deferred = useDeferredValue(selection);
  const simulation = useMemo(
    () => (project && deferred?.planId ? computeSimulation(project, deferred) : null),
    [project, deferred],
  );
  // With nothing in budget, the plan still points at the cheapest lot and what it would take.
  const cheapest = useMemo(
    () => (simulation && !simulation.candidates.length ? cheapestOption(project, deferred) : null),
    [project, deferred, simulation],
  );
  const mapLots = useMemo(
    () => planLots(simulation?.candidates.length ? simulation.candidates : cheapest ? [cheapest.lot] : []),
    [simulation, cheapest],
  );

  // Once per project, not on every background refetch of the same config.
  const projectId = project?.id;
  useEffect(() => {
    if (projectId) window.parent?.postMessage({ type: 'notry:simulator-ready', projectId }, '*');
  }, [projectId]);

  useEffect(() => {
    if (isLoadingConfiguration) return;
    if (project) onFrameStatus?.('ready');
    else onFrameStatus?.('error', configurationError);
  }, [isLoadingConfiguration, project, configurationError, onFrameStatus]);

  if (isLoadingConfiguration) {
    return <StatusScreen title="Preparando simulador…">Estamos consultando la configuración comercial del proyecto.</StatusScreen>;
  }

  // A failed background refetch keeps the last config: only a first load without data is an error.
  if (!project) {
    return <StatusScreen title="No pudimos iniciar el simulador." icon={<Info />}>{configurationError || 'El proyecto no está disponible.'}</StatusScreen>;
  }

  const candidates = simulation?.candidates ?? [];
  const openLots = (lotIds = candidates.map((lot) => lot.id)) => {
    if (!simulation) return;
    window.parent?.postMessage({
      type: 'notry:simulator-view-lots',
      projectId: project.id,
      eligibleLotIds: lotIds,
      monthlyUcb: simulation.monthlyUcb,
      downPaymentUcb: simulation.downPaymentUcb,
      planId: deferred.planId,
    }, '*');

    if (!project.viewerLoteoId) return;
    const dataUrl = `${API_BASE}/loteos/${project.viewerLoteoId}/group_visor_data`;
    window.open(`${VISOR_URL}/?data=${encodeURIComponent(dataUrl)}&recommended=${lotIds.join(',')}`, '_blank', 'noopener,noreferrer');
  };

  const panelProps = { project, selection, dispatch, onShowRates: () => setHelpOpen(true) };
  const count = candidates.length;
  // A lot picked in a shared link, or earlier, stays chosen only while it's still on the plan.
  const selectedId = mapLots.some((lot) => lot.id === selection.lotId) ? selection.lotId : mapLots[0]?.id ?? null;
  // No drawing, a broken image or no outlined lot: no plan (the list takes over in step 5).
  const showMap = planImage.status !== 'error' && project.lots.some((lot) => lot.outline);

  return (
    <div className="sim-app">
      <SimulatorHeader projectName={project.name} onHelp={() => setHelpOpen(true)} />
      <main className="sim-main">
        {isPhone ? (
          <>
            <button type="button" className="sim-budget-toggle primary-button" onClick={() => setBudgetOpen(true)}>
              <b><SlidersHorizontal aria-hidden="true" />Ajustar presupuesto</b>
              <span>{monthlyArs ? `${formatArs(monthlyArs)} / mes` : 'Sin cuota'}</span>
            </button>
            <Dialog variant="sheet" label="Ajustar presupuesto" open={budgetOpen} onClose={() => setBudgetOpen(false)}>
              <BudgetPanel
                {...panelProps}
                onClose={() => setBudgetOpen(false)}
                applyLabel={count ? `Ver ${count} ${count === 1 ? 'lote' : 'lotes'}` : 'Ver ajuste sugerido'}
              />
            </Dialog>
          </>
        ) : (
          <aside className="sim-aside"><BudgetPanel {...panelProps} /></aside>
        )}

        <section className={`sim-results${showMap ? ' has-map' : ''}`} aria-label="Lotes">
          {showMap && (
            <LotMap
              imageUrl={project.planImageUrl}
              image={planImage}
              lots={mapLots}
              selectedId={selectedId}
              onSelect={(lotId) => dispatch({ type: 'selectLot', lotId })}
              // Phones keep north steady by device orientation; desktop turns only if it pays off.
              landscape={isPhone ? isLandscape : undefined}
            />
          )}
          {/* Stand-in until step 5 brings the lot card and the list. Keeps "Ver lotes
              compatibles" (opens them in the visor) working meanwhile. */}
          <div className="sim-results__placeholder" aria-live="polite">
            <h2>{count ? `${count} ${count === 1 ? 'lote entra' : 'lotes entran'} en tu presupuesto` : 'Todavía no hay lotes para este presupuesto'}</h2>
            {!count && (
              <p>{cheapest
                ? `El ${cheapest.lot.name} es el más accesible: te faltan ${formatArs(cheapest.monthlyArs - monthlyArs)} por mes.`
                : 'Probá con una cuota más alta, un anticipo o un plazo más largo.'}</p>
            )}
            {count > 0 && <button type="button" className="primary-button btn-md" onClick={() => openLots()}>Ver lotes compatibles <ArrowUpRight aria-hidden="true" /></button>}
          </div>
        </section>
      </main>

      <Dialog title="Cómo funciona" open={helpOpen} onClose={() => setHelpOpen(false)}>
        <HowItWorks project={project} />
      </Dialog>
    </div>
  );
}

/** Entry point for the deploy and for showcase, which mounts it directly: the query provider lives here. */
function App({ projectSlug = PROJECT_SLUG, onFrameStatus } = {}) {
  const [queryClient] = useState(createQueryClient);
  // The recording frame supplies the project because its URL is shared by several scenes.
  return (
    <QueryClientProvider client={queryClient}>
      <Simulator projectSlug={projectSlug} onFrameStatus={onFrameStatus} />
    </QueryClientProvider>
  );
}

export default App;
