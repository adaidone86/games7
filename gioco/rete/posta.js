// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// I messaggi di chi prova la beta, spediti per email con EmailJS (https://www.emailjs.com).
// L'indirizzo di chi li riceve non è qui, dove lo leggerebbero tutti: sta nel modello su EmailJS, alla voce "To Email".
import { APP_CONFIG } from '../../config.js';

const URL = 'https://api.emailjs.com/api/v1.0/email/send';
const PAUSE = 30_000; // tra un messaggio e l'altro: il piano gratuito ne spedisce 200 al mese
let last = -Infinity;

export const mailReady = (c = APP_CONFIG.emailjs) => !!(c?.publicKey && c.serviceId && c.templateId);

// `params` riempie il modello: {{nome}}, {{messaggio}}, {{versione}}, {{dispositivo}}.
export async function sendMail(params, { config = APP_CONFIG.emailjs, post = fetch, now = Date.now() } = {}) {
  if (!mailReady(config)) throw new Error('L\'invio dei messaggi non è ancora attivo.');
  if (now - last < PAUSE) throw new Error('Hai appena inviato un messaggio: aspetta mezzo minuto.');
  const res = await post(URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ service_id: config.serviceId, template_id: config.templateId, user_id: config.publicKey, template_params: params }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res?.ok) {
    if (res) console.warn('EmailJS', res.status, await res.text().catch(() => ''));
    throw new Error('Messaggio non inviato: riprova più tardi. Il testo è ancora qui.');
  }
  last = now;
}
