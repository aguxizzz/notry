// Contact form rules shared by the visor's lot form (Precalificacion.jsx) and the simulator's
// consultation: what a name and a phone may contain, and the WhatsApp link with a ready message.
// Pure, without window or analytics, so the simulator can import it and both test runners load it.

const PHONE_ALLOWED = /^\+?[0-9][0-9\s().-]*$/;
const PERSON_NAME_ALLOWED = /^[\p{L}][\p{L}\p{M}\s.'-]*$/u;

/** Drops what a phone can't hold while typing (letters, symbols), keeping +, spaces and separators. */
export const normalizePhoneInput = (value) => String(value ?? '').replace(/[^0-9+\s().-]/g, '');

/** Same idea for names: only letters, accents, spaces, dots, apostrophes and hyphens get through. */
export const normalizePersonNameInput = (value) => String(value ?? '').replace(/[^\p{L}\p{M}\s.'-]/gu, '');

// 7 to 15 digits: a local number without area code up to the E.164 maximum.
export const isValidPhone = (value) => {
  const phone = String(value ?? '').trim();
  const digits = phone.replace(/\D/g, '');
  return PHONE_ALLOWED.test(phone) && digits.length >= 7 && digits.length <= 15;
};

export const isValidPersonName = (value) => {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ');
  return name.length >= 2 && name.length <= 255 && PERSON_NAME_ALLOWED.test(name);
};

/** wa.me link that opens a chat with `phone` and `text` already typed. wa.me wants digits only. */
export function whatsappUrl(phone, text) {
  return `https://wa.me/${String(phone).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}
