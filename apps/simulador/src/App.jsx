// Purchase simulator: loads the project's config, keeps the buyer's budget in the URL and lays
// out header, budget panel (side panel on desktop, bottom sheet on phones) and the results area:
// the plan (zoomed on one stage) with the chosen lot's card, or the filtered list. A lot opens its
// detail and consultation.
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { ChevronDown, Info, SlidersHorizontal } from 'lucide-react';
import { API_BASE, VISOR_URL } from './api/simulator.js';
import BudgetPanel from './components/BudgetPanel.jsx';
import Consultation from './components/Consultation.jsx';
import Dialog from './components/Dialog.jsx';
import HowItWorks from './components/HowItWorks.jsx';
import LotCard from './components/LotCard.jsx';
import LotDetail from './components/LotDetail.jsx';
import FiltersButton from './components/FiltersButton.jsx';
import LotFilters from './components/LotFilters.jsx';
import LotList from './components/LotList.jsx';
import LotMap from './components/LotMap.jsx';
import SimulatorHeader from './components/SimulatorHeader.jsx';
import SimulatorGuide from './components/SimulatorGuide.jsx';
import StageSwitch from './components/StageSwitch.jsx';
import ViewSwitch from './components/ViewSwitch.jsx';
import { useImageSize } from './hooks/useImageSize.js';
import { useIntroOpen } from './hooks/useIntroOpen.js';
import { PHONE_QUERY, useMediaQuery } from './hooks/useMediaQuery.js';
import { useSentConsultations } from './hooks/useSentConsultations.js';
import { useSimulatorConfig } from './hooks/useSimulatorConfig.js';
import { useSimulatorState } from './hooks/useSimulatorState.js';
import { planLots, planStages } from './planLayout.js';
import { createQueryClient } from './queryClient.js';
import SimulatorIntro from './components/SimulatorIntro.jsx';
import { cheapestOption, computeSimulation, filterLots, filterOptions, formatArs, visorLotUrl } from './simulator.js';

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
  // Filters come from `state`: they aren't checked against the project like the rest.
  const { state, selection, dispatch } = useSimulatorState(project);
  // First visit or a reload on it: the intro. A shared link or a reload after it: the plan.
  const [introOpen, closeIntro] = useIntroOpen();
  // Only the hero leads through the guide. Shared simulations go straight to the results.
  const [guideOpen, setGuideOpen] = useState(false);
  const isPhone = useMediaQuery(PHONE_QUERY);
  const isLandscape = useMediaQuery('(orientation: landscape)');
  const planImage = useImageSize(project?.planImageUrl);
  const [budgetOpen, setBudgetOpen] = useState(false);
  // Resizing to a phone and back should preserve the desktop preference.
  const [panelOpen, setPanelOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Lot modal: `{ step: 'detail' | 'consult', fromList, terms }`, null when closed.
  const [detail, setDetail] = useState(null);
  // Lives here, not in the form, so closing the modal or consulting another lot keeps what was typed.
  const [contact, setContact] = useState({ name: '', phone: '' });
  // Lots already consulted from this browser: one consultation per lot, also after a reload.
  const { sent, markSent, replaceSent } = useSentConsultations(project?.id ?? null);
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
  const { monthlyArs = 0, downPaymentArs, planId } = selection ?? {};
  // A lot, stage, view or filter change leaves the budget intact. Keep the same object so
  // those interactions don't queue another calculation and sort of every lot.
  const budget = useMemo(
    () => (planId ? { monthlyArs, downPaymentArs, planId } : null),
    [monthlyArs, downPaymentArs, planId],
  );
  // The results trail the slider by a frame or two when React is busy, so redrawing dozens of
  // lots on the plan never makes the slider stutter. The panel keeps reading `selection`.
  const deferred = useDeferredValue(budget);
  const simulation = useMemo(
    () => (project && deferred ? computeSimulation(project, deferred) : null),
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
  // Filters narrow the list only: the plan keeps showing every lot in budget.
  const listed = useMemo(() => filterLots(simulation?.candidates ?? [], state.filters), [simulation, state.filters]);
  const options = useMemo(() => (project ? filterOptions(project.lots) : null), [project]);
  // Stages the plan can zoom on, framed by all their drawn lots (empty with a single stage).
  const stages = useMemo(() => (project ? planStages(project.lots) : []), [project]);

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

  const panelProps = { project, selection, dispatch, onShowRates: () => setHelpOpen(true) };
  // Shared by the intro and the simulator: the budget's (i) button opens it from both.
  const helpDialog = (
    <Dialog title="Cómo funciona" open={helpOpen} onClose={() => setHelpOpen(false)}>
      <HowItWorks project={project} />
    </Dialog>
  );

  if (introOpen) {
    return (
      <>
        <SimulatorIntro project={project} panelProps={panelProps} onStart={() => {
          setGuideOpen(true);
          closeIntro();
        }} />
        {helpDialog}
      </>
    );
  }

  const candidates = simulation?.candidates ?? [];
  // Opens the 360 viewer on `lotId`, with every lot in budget highlighted. `lotId` can be
  // the cheapest lot shown when nothing fits, so it isn't always among the candidates.
  const openInVisor = (lotId) => {
    if (!simulation) return;
    const eligibleLotIds = candidates.map((lot) => lot.id);
    // A viewer embedded in the same landing listens for this (useRecommendedLots in the visor).
    window.parent?.postMessage({
      type: 'notry:simulator-view-lots',
      projectId: project.id,
      eligibleLotIds,
      monthlyUcb: simulation.monthlyUcb,
      downPaymentUcb: simulation.downPaymentUcb,
      planId: deferred.planId,
    }, '*');

    if (!project.viewerLoteoId) return;
    const url = visorLotUrl({ visorUrl: VISOR_URL, apiBase: API_BASE, loteoId: project.viewerLoteoId, lotId, recommendedIds: eligibleLotIds });
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const count = candidates.length;
  // Nothing in budget: the plan only has the cheapest lot, so it zooms on that lot's stage.
  const cheapestStage = !count && stages.some((item) => item.name === cheapest?.lot.sector) ? cheapest.lot.sector : null;
  const stage = cheapestStage ?? selection.stage;
  const focus = stages.find((item) => item.name === stage)?.bounds;
  // Lots of the zoomed stage: the only ones with tags and the ones the card picks from. The plan
  // still draws the rest, faded, so switching stages slides between them.
  const stageLots = stage ? mapLots.filter((lot) => lot.sector === stage) : mapLots;
  // Lots in budget per stage, for the switch. Without any, mapLots holds the cheapest one: not "in budget".
  const stageCounts = new Map(stages.map(({ name }) => [name, count ? mapLots.filter((lot) => lot.sector === name).length : 0]));
  // The stage on screen has nothing in budget but another one does: point the buyer there.
  const busiestStage = [...stageCounts].sort((a, b) => b[1] - a[1])[0];
  const emptyStage = stage && count > 0 && !stageLots.length && busiestStage?.[1] ? busiestStage[0] : null;
  // A lot picked in a shared link, or earlier, stays chosen only while it's still on the plan.
  const selectedId = stageLots.some((lot) => lot.id === selection.lotId) ? selection.lotId : stageLots[0]?.id ?? null;
  // No drawing, a broken image or no outlined lot: no plan, only the list.
  const showMap = planImage.status !== 'error' && project.lots.some((lot) => lot.outline);
  const view = showMap ? selection.view : 'lista';
  // Nothing in budget: the card offers the cheapest lot even when it isn't drawn on the plan.
  const cardLot = stageLots.find((lot) => lot.id === selectedId) ?? (count ? null : cheapest?.lot ?? null);
  const filterCount = Object.keys(state.filters).length;
  const canFilter = options.sectors.length + options.minAreas.length + options.maxPricesUsd.length > 0;
  const hasStages = showMap && stages.length > 0;
  // What the sheet's button leads back to: the filtered list in list view, the plan otherwise.
  const shown = view === 'lista' ? listed.length : count;
  let applyLabel = 'Ver ajuste sugerido';
  if (shown) applyLabel = `Ver ${shown} ${shown === 1 ? 'lote' : 'lotes'}`;
  else if (count) applyLabel = 'Revisar filtros';

  const applyMonthly = (value) => dispatch({ type: 'setMonthly', value });
  const locate = (lotId) => {
    // The lot may be in the stage that's out of frame: zoom there first.
    const lotStage = candidates.find((lot) => lot.id === lotId)?.sector;
    if (stages.some((item) => item.name === lotStage)) dispatch({ type: 'setStage', stage: lotStage });
    dispatch({ type: 'selectLot', lotId });
    dispatch({ type: 'setView', view: 'plano' });
  };
  // The modal keeps its own copy of the lot and terms: if a 409 refetches the config and the lot
  // drops out of the candidates, the open modal still has what it was showing.
  const openDetail = (lotId, fromList = false) => {
    const lot = candidates.find((item) => item.id === lotId);
    if (!lot) return;
    dispatch({ type: 'selectLot', lotId });
    setDetail({
      step: 'detail',
      fromList,
      terms: { lot, plan: simulation.plan, downPaymentArs: deferred.downPaymentArs, downPaymentUcb: simulation.downPaymentUcb },
    });
  };
  const detailLot = detail?.terms.lot;
  const monthlyLabel = monthlyArs ? `${formatArs(monthlyArs)} / mes` : 'Sin cuota';

  return (
    <div className="sim-app">
      <SimulatorHeader projectName={project.name} logoUrl={project.logoUrl} onHelp={() => setHelpOpen(true)} />
      <main className="sim-main">
        {isPhone ? (
          <>
            <button type="button" className="sim-budget-toggle primary-button" onClick={() => setBudgetOpen(true)}>
              <b><SlidersHorizontal aria-hidden="true" />Ajustar presupuesto</b>
              <span>{monthlyLabel}</span>
            </button>
            <Dialog variant="sheet" label="Ajustar presupuesto" open={budgetOpen} onClose={() => setBudgetOpen(false)}>
              <BudgetPanel {...panelProps} onClose={() => setBudgetOpen(false)} onApply={() => setBudgetOpen(false)} applyLabel={applyLabel} />
            </Dialog>
          </>
        ) : (
          <aside className="sim-aside" aria-label="Simulador de compra">
            {/* Keep the trigger mounted and anchored above the form in both states. */}
            <div className="view-switch">
              <button type="button" aria-expanded={panelOpen} aria-controls="desktop-budget"
                onClick={() => setPanelOpen(!panelOpen)}>
                <SlidersHorizontal aria-hidden="true" />Presupuesto
                <ChevronDown aria-hidden="true" />
              </button>
            </div>
            <div id="desktop-budget" hidden={!panelOpen}>
              <BudgetPanel {...panelProps} />
            </div>
          </aside>
        )}

        <section className={`sim-results${view === 'lista' ? ' is-listing' : ''}`} aria-label="Lotes">
          <div className="sim-toolbar">
            {/* One slot left of Plano / Lista: the stage picker on the plan, Filtros on the list. */}
            {(hasStages || canFilter) && (
              <div className="sim-toolbar__lead">
                {hasStages && (
                  <StageSwitch
                    stages={stages.map((item) => item.name)}
                    counts={stageCounts}
                    value={stage}
                    onChange={(next) => dispatch({ type: 'setStage', stage: next })}
                    inactive={view === 'lista'}
                  />
                )}
                {canFilter && (
                  <FiltersButton count={filterCount} onClick={() => setFiltersOpen(true)} inactive={view !== 'lista'} />
                )}
              </div>
            )}
            <ViewSwitch view={view} onChange={(next) => dispatch({ type: 'setView', view: next })} hasMap={showMap} />
          </div>
          {/* Plan and card stay mounted in list view, only hidden under the list: remounting them
              meant measuring again and decoding the drawing again, so the tags showed up before
              the image and slow phones stuttered on every switch back to Plano. */}
          {showMap && (
            <LotMap
              image={planImage}
              lots={mapLots}
              stage={stage}
              focus={focus}
              // On phones, shift edge stages to avoid a gap beside the photo.
              fill={isPhone}
              selectedId={selectedId}
              onSelect={(lotId) => dispatch({ type: 'selectLot', lotId })}
              // Phones keep north steady by device orientation; desktop turns only if it pays off.
              landscape={isPhone ? isLandscape : undefined}
              inactive={view === 'lista'}
            />
          )}
          {showMap && cardLot && (
            <LotCard
              lot={cardLot}
              guideOpen={guideOpen}
              monthlyArs={monthlyArs}
              suggestedArs={count ? null : cheapest?.monthlyArs}
              onUseMonthly={applyMonthly}
              onOpen={() => openDetail(cardLot.id)}
              inactive={view === 'lista'}
            />
          )}
          {showMap && emptyStage && (
            <div className="sim-stage-empty" inert={view === 'lista'}>
              <p>Ningún lote de {stage} entra en tu presupuesto.</p>
              <button type="button" className="sim-link" onClick={() => dispatch({ type: 'setStage', stage: emptyStage })}>
                Ver {emptyStage} ({stageCounts.get(emptyStage)})
              </button>
            </div>
          )}
          {view === 'lista' && (
            <LotList
              // A new filter set remounts the list, so it starts again from the top.
              key={JSON.stringify(state.filters)}
              lots={listed}
              inBudget={count}
              cheapest={cheapest}
              monthlyArs={monthlyArs}
              onOpen={(lotId) => openDetail(lotId, true)}
              onLocate={showMap ? locate : null}
              onClearFilters={() => dispatch({ type: 'setFilters', filters: {} })}
              onUseMonthly={applyMonthly}
            />
          )}
        </section>
      </main>

      {guideOpen && (
        <SimulatorGuide
          isPhone={isPhone}
          listing={view === 'lista'}
          hasMap={showMap}
          hasStages={hasStages}
          canFilter={canFilter}
          emptyStage={emptyStage}
          inBudget={count > 0}
          onClose={() => setGuideOpen(false)}
        />
      )}

      <Dialog
        title={detail?.step === 'consult' ? 'Tu consulta' : detailLot?.name}
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        scrollKey={detail?.step}
      >
        {detail?.step === 'detail' && (
          <LotDetail
            project={project}
            terms={detail.terms}
            sentEntry={sent[detailLot.id] ?? null}
            onConsult={() => setDetail({ ...detail, step: 'consult' })}
            // From the plan the lot is already in sight; from the list it's one tap away.
            onLocate={detail.fromList && showMap && detailLot.outline ? () => { setDetail(null); locate(detailLot.id); } : null}
            onViewInVisor={project.viewerLoteoId ? () => openInVisor(detailLot.id) : null}
          />
        )}
        {detail?.step === 'consult' && (
          <Consultation
            project={project}
            terms={detail.terms}
            monthlyArs={deferred.monthlyArs}
            contact={contact}
            onContactChange={setContact}
            sentEntry={sent[detailLot.id] ?? null}
            onSent={markSent}
            onReplaceSent={replaceSent}
            onBack={() => setDetail({ ...detail, step: 'detail' })}
            onClose={() => setDetail(null)}
          />
        )}
      </Dialog>
      {helpDialog}
      <Dialog title="Filtrar lista" open={filtersOpen} onClose={() => setFiltersOpen(false)}>
        {/* Mounted only while open, so a draft closed without applying starts over next time. */}
        {filtersOpen && (
          <LotFilters
            options={options}
            filters={state.filters}
            onApply={(filters) => { dispatch({ type: 'setFilters', filters }); setFiltersOpen(false); }}
            onClear={() => { dispatch({ type: 'setFilters', filters: {} }); setFiltersOpen(false); }}
          />
        )}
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
