import { useState } from 'react';
import { useLotUi } from '../hooks/useLotUi.js';
import { LotFicha, LotFormOverlay } from './LotFicha.jsx';
import { projectWaText } from '../lotFormat.js';
import { hasServices } from '../serviceDefs.js';
import { I } from '../icons/uiIcons.js';
import {
  Ico, IconWhatsApp, WhatsAppLink, Brand, StageSwitch, ViewModeSwitch, LotTabs,
  Legend, ServicesList, SearchField, LotesPane, CercaPane, LanguageSwitch,
} from './LotUi.jsx';
import { t } from '../i18n.js';

/**
 * Panel lateral del visor en escritorio (prototipo design-lab/leyenda, versión
 * "Panel"): lista de lotes con buscador y filtros, lugares cercanos, datos del
 * proyecto y la ficha del lote, todo en la misma columna. En celular, LotFloat
 * arma lo mismo como piezas flotantes sobre la foto.
 */
export function LotPanel(props) {
  const {
    project, stageName, stages, currentStageId, stageBusy, onSelectStage,
    viewModes, viewMode, onSelectViewMode, services, selectedId, onSelectLot, onHoverLot, onCloseLot,
    onPoiSelect, onToggleCollapsed, whatsappPhone, loteoId,
  } = props;
  const [tab, setTab] = useState('lotes');
  const { browser, selected, form, fichaProps } = useLotUi(props);
  const { pois, counts, visibleLots } = browser;

  return (
    <>
      {/* Oculto/visible no pasa por acá: lo resuelve la clase lp-collapsed de <html> (ver usePanelLayout). */}
      <aside id="lot-panel" className="lp" data-selected={selected ? '1' : '0'} aria-label={t.panel.label}>
        <header className="lp-head">
          {/* La etapa ya está en el selector de abajo cuando hay más de una. */}
          <Brand project={project} stageName={stageName} showStage={stages.length <= 1} logoOnly />
          <div className="lp-head-tools">
            <LanguageSwitch />
            <button type="button" className="lp-icon-btn" onClick={onToggleCollapsed} aria-label={t.panel.hide} title={t.panel.hide}><Ico d={I.prev} /></button>
          </div>
        </header>

        <div className="lp-nav">
          {(stages.length > 1 || viewModes.length > 1) && (
            <div className="lp-controls">
              {stages.length > 1 && <StageSwitch stages={stages} currentStageId={currentStageId} busy={stageBusy} onSelect={onSelectStage} />}
              {viewModes.length > 1 && <ViewModeSwitch modes={viewModes} value={viewMode} onSelect={onSelectViewMode} />}
            </div>
          )}
          <LotTabs tab={tab} onTab={setTab} lotCount={visibleLots.length} poiCount={pois.length}>
            <button type="button" role="tab" aria-selected={tab === 'proyecto'} onClick={() => setTab('proyecto')}>{t.panel.project}</button>
          </LotTabs>
          {tab === 'lotes' && <SearchField browser={browser} onSelectLot={onSelectLot} />}
        </div>

        <div className="lp-body">
          {tab === 'lotes' && (
            <section className="lp-pane">
              <LotesPane browser={browser} selectedId={selectedId} onSelectLot={onSelectLot} onHoverLot={onHoverLot} />
            </section>
          )}

          {tab === 'cerca' && (
            <section className="lp-pane">
              <CercaPane pois={pois} onPoiSelect={onPoiSelect} />
            </section>
          )}

          {tab === 'proyecto' && (
            <section className="lp-pane">
              {hasServices(services) && (
                <>
                  <h3 className="lp-sub">{t.panel.services}</h3>
                  <ServicesList services={services} />
                </>
              )}
              <h3 className="lp-sub">{t.panel.legend}</h3>
              <Legend counts={counts} />
              {viewModes.includes('satellite') && (
                <>
                  <h3 className="lp-sub">{t.panel.location}</h3>
                  <button type="button" className="lp-btn lp-btn--ghost lp-btn--block" onClick={() => onSelectViewMode('satellite')}><Ico d={I.pin} />{t.panel.seeSatellite}</button>
                </>
              )}
            </section>
          )}

          <section className="lp-ficha-wrap" aria-hidden={!selected}>
            {selected && (
              <LotFicha
                key={selectedId}
                {...fichaProps}
                onBack={onCloseLot}
                backLabel={tab === 'cerca' ? t.panel.backToNearby : t.panel.backToLots}
              />
            )}
          </section>
          <LotFormOverlay form={form} />
        </div>

        {whatsappPhone && !selected && (
          <footer className="lp-foot">
            <WhatsAppLink
              className="lp-btn lp-btn--wa lp-btn--block"
              phone={whatsappPhone}
              text={projectWaText(project, stageName)}
              loteoId={loteoId}
              track={{ type: 'project' }}
            >
              <IconWhatsApp />{t.panel.advisor}
            </WhatsAppLink>
          </footer>
        )}
      </aside>

      <button type="button" className="lp-reopen" onClick={onToggleCollapsed}>
        <Ico d={I.next} /><b>{counts.available}</b> {t.panel.available}
      </button>
    </>
  );
}
