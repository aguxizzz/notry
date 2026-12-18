// Second step of the lot modal: how the buyer reaches the sales team with what they simulated.
// Form (creates a prospect) when the organization's plan has the CRM, WhatsApp when it has a
// phone, and a message to copy when it has neither. Once sent, the buyer can correct it or undo it.
import { useState } from 'react';
import { MessageCircle, Pencil, Undo2 } from 'lucide-react';
import Button from '../../../plataforma-web/src/ui/components/Button.jsx';
import {
  isValidPersonName, isValidPhone, normalizePersonNameInput, normalizePhoneInput, whatsappUrl,
} from '../../../visor/src/contactFields.js';
import { isLotGone, useConsultation, useConsultationChange } from '../hooks/useConsultation.js';
import { t } from '../i18n.js';
import { isEditable } from '../sentConsultations.js';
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

/**
 * Mirror of SentBadge for an undone consultation: the green check erases itself, the circle
 * fades to neutral and an undo arrow turns in (Consultation.css; still with reduced motion).
 */
function UndoneBadge() {
  return (
    <div className="sent-badge undone-badge" aria-hidden="true">
      <span className="sent-badge__circle">
        <svg className="undone-badge__check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 12.5l4 4 8-9" />
        </svg>
        <Undo2 className="undone-badge__arrow" />
      </span>
    </div>
  );
}

/** The same check the back runs, with copy for the buyer. Empty when the contact is fine. */
function contactError({ name, phone }) {
  if (!isValidPersonName(name)) return t.consultation.invalidName;
  if (!isValidPhone(phone)) return t.consultation.invalidPhone;
  return '';
}

/** Name and phone inputs, shared by the first send and the correction. */
function ContactFields({ contact, onChange }) {
  return (
    <>
      <label htmlFor="consultation-name">{t.consultation.name}</label>
      <input id="consultation-name" name="name" autoComplete="name" maxLength={255} value={contact.name}
        onChange={(event) => onChange({ ...contact, name: normalizePersonNameInput(event.target.value) })} />
      <label htmlFor="consultation-phone">{t.consultation.phone}</label>
      <input id="consultation-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={25} value={contact.phone}
        onChange={(event) => onChange({ ...contact, phone: normalizePhoneInput(event.target.value) })} />
    </>
  );
}

/** Read-only message with a copy button, for projects without a form or a WhatsApp number. */
function CopyMessage({ message }) {
  const [label, setLabel] = useState(t.consultation.copy);
  const copy = async (event) => {
    // Selected first, so if the clipboard is blocked (iframe, old browser) the buyer can copy by hand.
    event.currentTarget.previousElementSibling.select();
    try {
      await navigator.clipboard.writeText(message);
      setLabel(t.consultation.copied);
    } catch {
      setLabel(t.consultation.copyByHand);
    }
  };
  return (
    <>
      <p>{t.consultation.copyIntro}</p>
      <textarea className="consultation__message" readOnly value={message} />
      <Button size="lg" className="consultation__action" onClick={copy}>{label}</Button>
    </>
  );
}

/** Keep typing local to the consultation. Only the contact survives closing or changing lots. */
export default function Consultation({ terms, ...props }) {
  const [contact, setContact] = useState({ name: '', phone: '' });
  // Unmount the form to reset errors, edits and send status on the next visit.
  if (!terms) return null;
  return <ConsultationForm {...props} terms={terms} contact={contact} onContactChange={setContact} />;
}

/**
 * `terms` is the snapshot of the detail (lot, plan, down payment) and `monthlyArs` the amount the
 * buyer said they can pay, sent so the back writes the simulation into the prospect's notes.
 * `sentEntry` is this lot's earlier consultation (sentConsultations.js), if any:
 * then there's no form, only what was sent. `onSent` records a new one and `onReplaceSent(lotId,
 * entry | null)` a correction or an undo. `onBack` returns to the detail.
 */
function ConsultationForm({
  project, terms, monthlyArs, contact, onContactChange, sentEntry, onSent, onReplaceSent, onBack, onClose,
}) {
  const { lot, plan, downPaymentArs } = terms;
  const message = consultationMessage(project, lot, { downPaymentArs, plan });
  const phone = project.whatsappPhone;
  const consultation = useConsultation({ onSent });
  const update = useConsultationChange('update', { replaceSent: onReplaceSent });
  const undo = useConsultationChange('delete', { replaceSent: onReplaceSent });
  const [fieldError, setFieldError] = useState('');
  // Correction form: null when closed, else the draft contact.
  const [draft, setDraft] = useState(null);
  // What the buyer last did here, for the line that confirms it: 'updated' | 'undone' | 'missing'.
  const [notice, setNotice] = useState(null);

  const saveCorrection = (event) => {
    event.preventDefault();
    const error = contactError(draft);
    if (error) return setFieldError(error);
    setFieldError('');
    const corrected = { name: draft.name.trim(), phone: draft.phone.trim() };
    setDraft(null);
    setNotice('updated');
    // The next lot's form starts from the corrected contact too.
    onContactChange(corrected);
    update.mutate({ lotId: lot.id, entry: sentEntry, contact: corrected }, {
      // Other errors keep 'updated': the screen stays still and the error says what happened.
      onError: (error) => { if (error.status === 404) setNotice('missing'); },
    });
  };

  const undoConsultation = () => {
    setNotice('undone');
    // "Volver a enviarla" resends exactly what the advisor was going to get.
    onContactChange({ name: sentEntry.name, phone: sentEntry.phone });
    // Back to the form: the next send is a new consultation, with its own animation.
    consultation.reset();
    undo.mutate({ lotId: lot.id, entry: sentEntry }, {
      // 404: it was already gone, which is what the buyer wanted.
      onError: (error) => { if (error.status !== 404) setNotice(null); },
    });
  };

  if (draft) {
    return (
      <form className="sim-form consultation" onSubmit={saveCorrection} noValidate>
        <p>{t.consultation.correctIntro(lot.name)}</p>
        <ContactFields contact={draft} onChange={setDraft} />
        {fieldError && <p className="consultation__error" role="alert">{fieldError}</p>}
        <Button type="submit" size="lg" className="consultation__action">{t.consultation.save}</Button>
        <button type="button" className="sim-link" onClick={() => { setDraft(null); setFieldError(''); }}>{t.consultation.cancel}</button>
      </form>
    );
  }

  // One consultation per lot. Just sent: the animated badge. Sent before (another visit, or the
  // modal was closed) or corrected: the same screen, still, with the date.
  if (consultation.isSuccess || sentEntry) {
    const justSent = consultation.isSuccess && notice !== 'updated';
    const entry = sentEntry ?? { phone: contact.phone };
    const editable = isEditable(sentEntry);
    const busy = update.isPending || undo.isPending;
    // A 409 isn't shown as an error: the entry is locked and the line below says why.
    const changeError = [update.error, undo.error].find((error) => error && error.status !== 409);
    // A correction that went through (or is going) gets its own title instead of "ya consultaste".
    const corrected = notice === 'updated' && !changeError;
    let title = t.consultation.alreadySent;
    if (justSent) title = t.consultation.sent;
    else if (corrected) title = t.consultation.updated;
    return (
      <div className={`consultation__done${justSent ? ' is-sent' : ''}`} aria-live="polite">
        <SentBadge />
        <h3>{title}</h3>
        <p>
          {!justSent && !corrected && sentEntry && t.consultation.sentOn(formatDayMonth(new Date(sentEntry.sentAt)))}
          {t.consultation.willContact(entry.phone.trim(), lot.name)}
        </p>
        {sentEntry?.locked && <p className="consultation__hint">{t.consultation.locked}</p>}
        {editable && (
          <>
            <p className="consultation__hint">{t.consultation.changeHint(corrected)}</p>
            <div className="consultation__changes">
              <button type="button" className="sim-link" disabled={busy}
                onClick={() => setDraft({ name: sentEntry.name, phone: sentEntry.phone })}>
                <Pencil aria-hidden="true" />{t.consultation.correct}
              </button>
              <button type="button" className="sim-link" disabled={busy} onClick={undoConsultation}>
                <Undo2 aria-hidden="true" />{t.consultation.undo}
              </button>
            </div>
          </>
        )}
        {changeError && <p className="consultation__error" role="alert">{changeError.message}</p>}
        {phone && <WhatsAppButton phone={phone} message={message}>{t.consultation.alsoWhatsapp}</WhatsAppButton>}
        <button type="button" className="sim-link" onClick={onClose}>{t.close}</button>
      </div>
    );
  }

  if (isLotGone(consultation.error)) {
    return (
      <div className="consultation__done" aria-live="polite">
        <h3>{t.consultation.gone}</h3>
        <p>{t.consultation.goneText}</p>
        <Button size="lg" className="consultation__action" onClick={onClose}>{t.consultation.otherLots}</Button>
      </div>
    );
  }

  // Organizations on the visor-only plan have no CRM: a prospect from the form would reach no one.
  if (project.hideContactForm) {
    if (!phone) return <CopyMessage message={message} />;
    return (
      <>
        <p>{t.consultation.whatsappIntro}</p>
        <blockquote className="consultation__message">{message}</blockquote>
        <WhatsAppButton phone={phone} message={message}>{t.consultation.openWhatsapp}</WhatsAppButton>
        <button type="button" className="sim-link" onClick={onBack}>{t.consultation.back}</button>
      </>
    );
  }

  // Retrying is this same submit: mutations never retry by themselves (it could duplicate the prospect).
  const send = () => consultation.mutate({
    lotId: lot.id,
    name: contact.name.trim(),
    phone: contact.phone.trim(),
    simulation: { planId: plan.id, monthlyArs, downPaymentArs },
  });

  const handleSubmit = (event) => {
    event.preventDefault();
    const error = contactError(contact);
    if (error) return setFieldError(error);
    setFieldError('');
    setNotice(null);
    send();
  };

  // Just undone: its own screen, so the buyer sees it went away and can bring it back in one tap.
  // Stays up while the resend is out; once it lands, sentEntry is back and the sent screen shows.
  if (notice === 'undone') {
    return (
      <div className="consultation__done is-undone" aria-live="polite">
        <UndoneBadge />
        <h3>{t.consultation.undone}</h3>
        <p>{t.consultation.undoneText(lot.name)}</p>
        <p className="consultation__hint">{t.consultation.undoneHint}</p>
        {consultation.error && <p className="consultation__error" role="alert">{consultation.error.message}</p>}
        <Button size="lg" className="consultation__action" onClick={send}
          disabled={consultation.isPending} aria-busy={consultation.isPending}>
          {consultation.isPending && <span className="consultation__spinner" aria-hidden="true" />}
          {consultation.isPending ? t.consultation.sending : t.consultation.resend}
        </Button>
        <button type="button" className="sim-link" disabled={consultation.isPending} onClick={() => setNotice(null)}>{t.consultation.otherDetails}</button>
        <button type="button" className="sim-link" onClick={onClose}>{t.close}</button>
      </div>
    );
  }
  const error = fieldError || consultation.error?.message;

  return (
    <form className="sim-form consultation" onSubmit={handleSubmit} noValidate>
      {notice === 'missing' && <p className="consultation__notice" role="status">{t.consultation.missing}</p>}
      <p>{t.consultation.formIntro(lot.name)}</p>
      <ContactFields contact={contact} onChange={onContactChange} />
      {error && <p className="consultation__error" role="alert">{error}</p>}
      {/* Not Button's `loading`: its spinner needs plataforma-web's Loader.css, and it hides the label. */}
      <Button type="submit" size="lg" className="consultation__action" disabled={consultation.isPending} aria-busy={consultation.isPending}>
        {consultation.isPending && <span className="consultation__spinner" aria-hidden="true" />}
        {consultation.isPending ? t.consultation.sending : consultation.isError ? t.consultation.retry : t.consultation.send}
      </Button>
      {phone && (
        <a className="sim-link" href={whatsappUrl(phone, message)} target="_blank" rel="noopener noreferrer">{t.consultation.preferWhatsapp}</a>
      )}
      <button type="button" className="sim-link" onClick={onBack}>{t.consultation.back}</button>
    </form>
  );
}
