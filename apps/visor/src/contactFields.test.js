// Rules for the contact forms of the visor and the simulator (contactFields.js).
import { describe, it, expect } from 'vitest';
import { isValidPersonName, isValidPhone, normalizePersonNameInput, normalizePhoneInput, whatsappUrl } from './contactFields.js';

describe('contactFields', () => {
  it('acepta teléfonos de 7 a 15 dígitos con separadores', () => {
    expect(isValidPhone('+54 9 11 5555-0123')).toBe(true);
    expect(isValidPhone('0351 (555) 1234')).toBe(true);
    // Has to start with a digit or +: an area code in parentheses at the front doesn't pass.
    expect(isValidPhone('(0351) 555-1234')).toBe(false);
    expect(isValidPhone('123456')).toBe(false);
    expect(isValidPhone('1234567890123456')).toBe(false);
    expect(isValidPhone('11 5555 abc')).toBe(false);
  });

  it('acepta nombres con acentos y rechaza números', () => {
    expect(isValidPersonName('María José O\'Neil')).toBe(true);
    expect(isValidPersonName('A')).toBe(false);
    expect(isValidPersonName('Juan 2')).toBe(false);
  });

  it('limpia lo que no puede ir mientras se escribe', () => {
    expect(normalizePhoneInput('+54 (11) 5555-x0123')).toBe('+54 (11) 5555-0123');
    expect(normalizePersonNameInput('Juan3 Pérez!')).toBe('Juan Pérez');
  });

  it('arma el link de WhatsApp con solo dígitos y el texto codificado', () => {
    expect(whatsappUrl('+54 9 11 5555-0123', 'Hola, ¿qué tal?')).toBe('https://wa.me/5491155550123?text=Hola%2C%20%C2%BFqu%C3%A9%20tal%3F');
  });
});
