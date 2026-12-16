// Second step of the lot modal: how the buyer reaches the sales team with what they simulated.
// Form (creates a prospect) when the organization's plan has the CRM, WhatsApp when it has a
// phone, and a message to copy when it has neither.
import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
import {
  isValidPersonName, isValidPhone, normalizePersonNameInput, normalizePhoneInput, whatsappUrl,
} from '../../../visor/src/contactFields.js';
import { isLotGone, useConsultation } from '../hooks/useConsultation.js';
import { consultationMessage, formatDayMonth } from '../simulator.js';
import './Consultation.css';

/** Link that opens WhatsApp in a new tab with the message typed; `variant` as in Button. */
function WhatsAppButton({ phone, message, variant = 'primary', children }) {
  return (
    <Button as="a" variant={variant} size="lg" className="consultation__action" href={whatsappUrl(phone, message)} target="_blank" rel="noopener noreferrer">
      <MessageCircle aria-hidden="true" />{children}
    </Button>
  );
}

/**
 * Check mark for a sent consultation: the circle pops in, the check draws itself and the circle
 * gives one small beat when it's done (Consultation.css; still with reduced motion).
 */
function SentBadge() {
  return (
    <div className="sent-badge" aria-hidden="true">
      <span className="sent-badge__circle">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 12.5l4 4 8-9" />
        </svg>
      </span>
    </div>
  );
}

/** Read-only message with a copy button, for projects without a form or a WhatsApp number. */
function CopyMessage({ message }) {
  const [label, setLabel] = useState('Copiar mensaje');
  const copy = async (event) => {
    // Selected first, so if the clipboard is blocked (iframe, old browser) the buyer can copy by hand.
    event.currentTarget.previousElementSibling.select();
    try {
      await navigator.clipboard.writeText(message);
      setLabel('Mensaje copiado');
    } catch {
      setLabel('Copiá el texto seleccionado');
    }
  };
  return (
    <>
      <p>Copiá este mensaje y mandáselo a tu asesor.</p>
      <textarea className="consultation__message" readOnly value={message} />
      <Button size="lg" className="consultation__action" onClick={copy}>{label}</Button>
    </>
  );
}

/**
 * `terms` is the snapshot of the detail (lot, plan, down payment) and `monthlyArs` the amount the
 * buyer said they can pay, sent so the back writes the simulation into the prospect's notes.
 * `contact` ({ name, phone }) and `onContactChange` come from App, so what was typed survives
 * closing the modal. `sentEntry` is this lot's earlier consultation ({ phone, sentAt }), if any:
 * then there's no form, only what was sent. `onSent` records a new one. `onBack` returns to the detail.
 */
export default function Consultation({
  project, terms, monthlyArs, contact, onContactChange, sentEntry, onSent, onBack, onClose,
}) {
  const { lot, plan, downPaymentArs } = terms;
  const message = consultationMessage(project, lot, { downPaymentArs, plan });
  const phone = project.whatsappPhone;
  const consultation = useConsultation({ onSent });
  const [fieldError, setFieldError] = useState('');
  const { name, phone: contactPhone } = contact;

  // One consultation per lot. Just sent: the animated badge. Sent before (another visit, or the
  // modal was closed): the same screen, still, with the date.
  if (consultation.isSuccess || sentEntry) {
    const justSent = consultation.isSuccess;
    return (
      <div className={`consultation__done${justSent ? ' is-sent' : ''}`} aria-live="polite">
        <SentBadge />
        <h3>{justSent ? 'Consulta enviada' : 'Ya consultaste por este lote'}</h3>
        <p>
          {!justSent && `La enviaste el ${formatDayMonth(new Date(sentEntry.sentAt))}. `}
          Un asesor te va a contactar al {(sentEntry?.phone ?? contactPhone).trim()} con la disponibilidad del {lot.name}.
        </p>
        {phone && <WhatsAppButton phone={phone} message={message}>También escribir por WhatsApp</WhatsAppButton>}
        <button type="button" className="sim-link" onClick={onClose}>Cerrar</button>
      </div>
    );
  }

  if (isLotGone(consultation.error)) {
    return (
      <div className="consultation__done" aria-live="polite">
        <h3>Este lote ya no está disponible</h3>
        <p>Dejó de estar a la venta mientras lo mirabas. Actualizamos los lotes para que veas los que siguen disponibles.</p>
        <Button size="lg" className="consultation__action" onClick={onClose}>Ver otros lotes</Button>
      </div>
    );
  }

  // Organizations on the visor-only plan have no CRM: a prospect from the form would reach no one.
  if (project.hideContactForm) {
    if (!phone) return <CopyMessage message={message} />;
    return (
      <>
        <p>Te abrimos WhatsApp con este mensaje para el asesor:</p>
        <blockquote className="consultation__message">{message}</blockquote>
        <WhatsAppButton phone={phone} message={message}>Abrir WhatsApp</WhatsAppButton>
        <button type="button" className="sim-link" onClick={onBack}>Volver al detalle</button>
      </>
    );
  }

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!isValidPersonName(name)) return setFieldError('Ingresá un nombre válido, sin números ni símbolos.');
    if (!isValidPhone(contactPhone)) return setFieldError('Ingresá un teléfono válido de entre 7 y 15 dígitos.');
    setFieldError('');
    // Retrying is this same submit: mutations never retry by themselves (it could duplicate the prospect).
    consultation.mutate({
      lotId: lot.id,
      name: name.trim(),
      phone: contactPhone.trim(),
      simulation: { planId: plan.id, monthlyArs, downPaymentArs },
    });
  };
  const error = fieldError || consultation.error?.message;

  return (
    <form className="sim-form consultation" onSubmit={handleSubmit} noValidate>
      <p>Dejanos tus datos y un asesor te contacta con la disponibilidad del {lot.name} y lo que simulaste.</p>
      <label htmlFor="consultation-name">Nombre y apellido</label>
      <input id="consultation-name" name="name" autoComplete="name" maxLength={255} value={name}
        onChange={(event) => onContactChange({ ...contact, name: normalizePersonNameInput(event.target.value) })} />
      <label htmlFor="consultation-phone">Teléfono</label>
      <input id="consultation-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={25} value={contactPhone}
        onChange={(event) => onContactChange({ ...contact, phone: normalizePhoneInput(event.target.value) })} />
      {error && <p className="consultation__error" role="alert">{error}</p>}
      {/* Not Button's `loading`: its spinner needs plataforma-web's Loader.css, and it hides the label. */}
      <Button type="submit" size="lg" className="consultation__action" disabled={consultation.isPending} aria-busy={consultation.isPending}>
        {consultation.isPending && <span className="consultation__spinner" aria-hidden="true" />}
        {consultation.isPending ? 'Enviando consulta' : consultation.isError ? 'Reintentar' : 'Enviar consulta'}
      </Button>
      {phone && (
        <a className="sim-link" href={whatsappUrl(phone, message)} target="_blank" rel="noopener noreferrer">Prefiero escribir por WhatsApp</a>
      )}
      <button type="button" className="sim-link" onClick={onBack}>Volver al detalle</button>
    </form>
  );
}
