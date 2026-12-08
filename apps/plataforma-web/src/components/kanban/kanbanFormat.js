// Kanban and the inventory tooltip use the same WhatsApp number formatting.
export function buildWhatsAppUrl(phone) {
  if (!phone) return null;
  const cleanPhone = phone.replace(/[^\d+]/g, '');
  const whatsappPhone = cleanPhone.startsWith('+') ? cleanPhone : `+54${cleanPhone.replace(/^0/, '')}`;
  return `https://wa.me/${whatsappPhone}`;
}
