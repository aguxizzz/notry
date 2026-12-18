// Ficha de un lote (datos, galería, consulta o lotes parecidos), la misma en el
// panel de escritorio y en la hoja de celular. Los textos salen de i18n.js.
import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { PrecalificacionForm, PrecalificacionOverlay } from './Precalificacion.jsx';
import { formatPrice, getSubmittedLotsSet, markLotAsSubmitted, STATUS_LABEL } from '../lotFormat.js';
import { hasServices } from '../serviceDefs.js';
import { I } from '../icons/uiIcons.js';
import { annId, lotStatus, lotArea, fmtArea, lotManzana, lotMedidas } from '../lotData.js';
import { Ico, IconWhatsApp, WhatsAppLink, LotNum, LotRow, ServicesList } from './LotUi.jsx';
import { LOCALE, t } from '../i18n.js';

function shareUrl(ann) {
  const url = new URL(window.location.href);
  url.searchParams.set('lote', ann.slug || annId(ann));
  return url.toString();
}

function Gallery({ images, title }) {
  const [index, setIndex] = useState(0);
  if (!images.length) return null;
  const i = Math.min(index, images.length - 1);
  return (
    <div className="lp-gallery">
      <img src={images[i]} alt={t.ficha.image(title, i + 1)} draggable={false} />
      {images.length > 1 && (
        <div className="lp-gallery-dots">
          {images.map((_, k) => (
            <button key={k} type="button" aria-label={t.ficha.seeImage(k + 1)} aria-current={k === i} onClick={() => setIndex(k)} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Ficha del lote abierto. Las props salen de useLotUi (`fichaProps`) más cómo
 * volver (`onBack`, `backLabel`) y, en celular, `onClose`. Se monta con
 * `key` del lote: cada lote arranca con su estado limpio.
 */
export function LotFicha({ ann, browser, services, contact, showPrice, launched = true, elsewhere = null, onSelect, onHover, form, onBack, backLabel, onClose }) {
  const { labelOf, visibleLots, lots: allLots, filtersActive, clearFilters } = browser;
  const { whatsappPhone, hideContactForm, origin, loteoId, showcase } = contact;
  const { showForm, setShowForm, submitStatus, setSubmitStatus, resetForm } = form;
  const [copied, setCopied] = useState(false);
  const [submittedLots, setSubmittedLots] = useState(getSubmittedLotsSet);
  const id = annId(ann);
  const label = labelOf(ann);
  const status = lotStatus(ann);
  const area = lotArea(ann);
  const manzana = lotManzana(ann);
  const medidas = lotMedidas(ann);
  const images = Array.isArray(ann.image_urls) ? ann.image_urls : [];
  const title = ann.tooltip || label;
  const submittedKey = `${loteoId}:${id}`;
  const alreadySubmitted = submittedLots.has(submittedKey);

  useEffect(() => {
    if (!copied) return undefined;
    const t = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(t);
  }, [copied]);

  const i = visibleLots.findIndex((l) => annId(l) === id);
  const hasNav = i !== -1 && visibleLots.length > 1;
  // El lote se puede abrir igual desde el mapa aunque el filtro lo deje afuera.
  const outOfFilter = filtersActive && i === -1;
  const prev = hasNav ? visibleLots[(i - 1 + visibleLots.length) % visibleLots.length] : null;
  const next = hasNav ? visibleLots[(i + 1) % visibleLots.length] : null;

  const similar = useMemo(() => {
    if (status === 'available') return [];
    return allLots
      .filter((l) => lotStatus(l) === 'available' && annId(l) !== id)
      .sort((a, b) => Math.abs((lotArea(a) ?? 0) - (area ?? 0)) - Math.abs((lotArea(b) ?? 0) - (area ?? 0)))
      .slice(0, 3);
  }, [allLots, id, status, area]);

  const share = async () => {
    try { await navigator.clipboard.writeText(shareUrl(ann)); } catch (_) { /* sin permiso de portapapeles */ }
    setCopied(true);
  };

  const waTrack = { type: 'lote', id };
  const specs = [
    area != null && [t.ficha.area, fmtArea(area)],
    medidas && [t.ficha.measures, medidas],
    ann.orientation && [t.ficha.orientation, ann.orientation],
    // Etapa no lanzada: el precio no se muestra aunque el proyecto lo tenga activado.
    [t.ficha.price, !launched ? t.panel.comingSoon : showPrice && ann.price ? formatPrice(ann.price) : null],
  ].filter(Boolean);

  return (
    <article className="lp-ficha" aria-labelledby="lp-ficha-title">
      <button type="button" className="lp-ficha-back" onClick={onBack}><Ico d={I.back} />{backLabel}</button>
      <header className="lp-ficha-head">
        <LotNum label={label} status={status} large />
        <div className="lp-ficha-title">
          {manzana && <small>{t.list.block(manzana)}</small>}
          <h2 id="lp-ficha-title">{title}</h2>
        </div>
        <div className="lp-ficha-tools">
          <button type="button" className="lp-icon-btn" onClick={share} aria-label={t.ficha.copyLink} title={t.ficha.copyLink}><Ico d={I.share} /></button>
          {onClose && <button type="button" className="lp-icon-btn" onClick={onClose} aria-label={t.ficha.close} title={t.ficha.closeShort}><Ico d={I.close} /></button>}
        </div>
      </header>
      {copied && createPortal(
        <div className="lp-toast" role="status"><Ico d={I.check} />{t.ficha.linkCopied}</div>,
        document.body,
      )}
      <span className={`lp-st-pill s-${status}`}><i className={`lp-dot s-${status}`} />{STATUS_LABEL[status]}</span>

      {outOfFilter && (
        <p className="lp-off-filter" role="status">
          {t.ficha.outOfFilter} · <button type="button" className="lp-link" onClick={clearFilters}>{t.ficha.removeFilter}</button>
        </p>
      )}

      <Gallery images={images} title={title} />

      <dl className="lp-ficha-grid">
        {specs.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd className={v ? undefined : 'lp-muted'}>{v ?? t.ficha.onRequest}</dd></div>
        ))}
      </dl>

      {ann.comments && (
        <div className="lp-comments">
          <span>{t.ficha.details}</span>
          <p>{ann.comments}</p>
        </div>
      )}

      {!launched ? (
        // Etapa no lanzada: ni consulta ni lotes parecidos (tampoco están a la venta), solo el aviso.
        <div className="lp-ficha-alt">
          <p className="lp-alt-note">{t.ficha.notLaunched}</p>
          {whatsappPhone && (
            <WhatsAppLink
              className="lp-btn lp-btn--ghost lp-btn--block"
              phone={whatsappPhone}
              text={t.whatsapp.launch(title, shareUrl(ann))}
              loteoId={loteoId}
              track={waTrack}
            >
              <Ico d={I.bell} />{t.ficha.notifyLaunch}
            </WhatsAppLink>
          )}
        </div>
      ) : status === 'available' ? (
        <div className="lp-ficha-cta">
          {!hideContactForm && (alreadySubmitted ? (
            <p className="lp-note lp-note--ok">{t.ficha.alreadySent}</p>
          ) : showForm ? (
            <PrecalificacionForm
              lotDetail={{ title, markerId: id, estado: status }}
              origin={origin}
              loteoId={loteoId}
              onClose={resetForm}
              submitStatus={submitStatus}
              setSubmitStatus={setSubmitStatus}
              onSubmitted={() => {
                markLotAsSubmitted(submittedKey);
                setSubmittedLots((prevSet) => new Set(prevSet).add(submittedKey));
              }}
              showcase={showcase}
            />
          ) : (
            <button type="button" className="lp-btn lp-btn--primary lp-btn--block" onClick={() => setShowForm(true)}>{t.ficha.wantInfo}</button>
          ))}
          {whatsappPhone && (
            <WhatsAppLink
              className="lp-btn lp-btn--wa lp-btn--block"
              phone={whatsappPhone}
              text={t.whatsapp.lot(title, shareUrl(ann))}
              loteoId={loteoId}
              track={waTrack}
            >
              <IconWhatsApp />{t.ficha.whatsapp}
            </WhatsAppLink>
          )}
        </div>
      ) : elsewhere ? (
        // No disponible acá pero a la venta en otra etapa (mismo nombre y manzana): eso va primero.
        // Si esa etapa no está lanzada, el botón abre el aviso de "Próximamente" (goToStage).
        <div className="lp-ficha-alt">
          <p className="lp-alt-note">{t.ficha.soldIn[0]}<b>{elsewhere.stageName}</b>{t.ficha.soldIn[1]}</p>
          <button type="button" className="lp-btn lp-btn--primary lp-btn--block" onClick={elsewhere.onView}>
            {t.ficha.viewIn(elsewhere.stageName)}<Ico d={I.next} />
          </button>
        </div>
      ) : (
        <div className="lp-ficha-alt">
          <p className="lp-alt-note">
            {t.ficha.isStatus[0]}<b>{STATUS_LABEL[status].toLocaleLowerCase(LOCALE)}</b>{t.ficha.isStatus[1]}
            {similar.length > 0 && t.ficha.similar}
          </p>
          {similar.length > 0 && (
            <div className="lp-lot-list lp-lot-list--compact">
              {similar.map((l) => (
                <LotRow key={annId(l)} ann={l} label={labelOf(l)} selected={false} onSelect={onSelect} onHover={onHover} />
              ))}
            </div>
          )}
          {whatsappPhone && (
            <WhatsAppLink
              className="lp-btn lp-btn--ghost lp-btn--block"
              phone={whatsappPhone}
              text={t.whatsapp.notify(title, shareUrl(ann))}
              loteoId={loteoId}
              track={waTrack}
            >
              <Ico d={I.bell} />{t.ficha.notify}
            </WhatsAppLink>
          )}
        </div>
      )}

      {hasServices(services) && (
        <section className="lp-ficha-more">
          <h3 className="lp-sub">{t.ficha.lotServices}</h3>
          <ServicesList services={services} />
        </section>
      )}

      {hasNav && (
        <nav className="lp-ficha-nav" aria-label={t.ficha.otherLots}>
          <button type="button" onClick={() => onSelect(annId(prev))}><Ico d={I.prev} />{prev.tooltip || labelOf(prev)}</button>
          <span>{t.ficha.position(i + 1, visibleLots.length)}</span>
          <button type="button" onClick={() => onSelect(annId(next))}>{next.tooltip || labelOf(next)}<Ico d={I.next} /></button>
        </nav>
      )}
    </article>
  );
}

// Carga / éxito / error del envío, encima de la ficha.
export function LotFormOverlay({ form }) {
  return (
    <PrecalificacionOverlay
      submitStatus={form.submitStatus}
      setSubmitStatus={form.setSubmitStatus}
      onClose={form.resetForm}
    />
  );
}
