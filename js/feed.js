// Calendar subscription: one private link per account that Apple Calendar, Google Calendar
// and other calendar apps subscribe to; new and changed events then arrive by themselves.
// The link is served by the Edge Function "calendar-feed" in the shared Supabase project
// (source and SQL in the Krarim repository: supabase/functions/calendar-feed, supabase/calendar-feed.sql).
// The same file is used by Rimbak, Krarim, Kririm and The Rimmens.
import { el } from './dom.js';

export const feedUrl = (supabaseUrl, token) => `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/calendar-feed/${token}.ics`;
export const webcalUrl = (url) => url.replace(/^https?:/, 'webcal:');
export const googleUrl = (url) => `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalUrl(url))}`;
// Outlook's "subscribe from web" page: outlook.live.com for private Outlook and Hotmail accounts,
// outlook.office.com for work and school accounts. It takes the plain https address.
export const outlookUrl = (url, work = false) => `https://outlook.${work ? 'office' : 'live'}.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}`;

// Fills box with the controls. getToken(renew) returns the logged-in account's token;
// renew = true makes a new one, which stops the old link.
export function mountFeed(box, { supabaseUrl, getToken, demo = false }) {
  box.replaceChildren();
  if (demo) {
    box.append(el('p', { text: 'Kalenderabonnement virker kun på den rigtige side, ikke i demoen.' }));
    return;
  }
  const error = el('p', { class: 'feed-error', role: 'alert', hidden: true });
  const show = el('button', { type: 'button', class: 'feed-show', text: 'Vis mit kalenderlink', onclick: () => load(false) });
  box.append(el('p', { text: 'Få begivenhederne ind i din egen kalender på telefonen eller computeren. De opdaterer af sig selv.' }), show, error);

  async function load(renew) {
    error.hidden = true;
    try {
      const token = await getToken(renew);
      if (!token) throw new Error('no token');
      render(feedUrl(supabaseUrl, token), renew);
    } catch (err) {
      console.error(err);
      error.textContent = 'Kunne ikke hente dit kalenderlink. Prøv igen.';
      error.hidden = false;
      box.append(error);
    }
  }

  function render(url, renewed) {
    const input = el('input', { type: 'text', readonly: true, value: url, 'aria-label': 'Dit kalenderlink', onfocus: (e) => e.target.select() });
    const copied = el('span', { role: 'status' });
    const copy = el('button', {
      type: 'button',
      text: 'Kopiér link',
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(url);
          copied.textContent = 'Kopieret.';
        } catch {
          input.select();
          copied.textContent = 'Linket er markeret, kopiér det selv.';
        }
      },
    });
    // Two taps, like deleting: the old link stops working for every calendar that uses it.
    const renew = el('button', {
      type: 'button',
      class: 'link',
      text: 'Lav nyt link',
      onclick: () => {
        if (!renew.dataset.sure) {
          renew.dataset.sure = '1';
          renew.textContent = 'Tryk igen for at lave et nyt link. Det gamle holder op med at virke.';
          return;
        }
        load(true);
      },
    });
    box.replaceChildren(
      el('p', { text: renewed
        ? 'Nyt link lavet. Det gamle virker ikke længere, så tilføj det nye i din kalender.'
        : 'Dit eget link. Del det ikke: alle der har linket, kan se kalenderen.' }),
      el('div', { class: 'feed-buttons' },
        el('a', { class: 'feed-button', href: webcalUrl(url), text: 'Tilføj til Apple Kalender' }),
        el('a', { class: 'feed-button', href: googleUrl(url), target: '_blank', rel: 'noopener', text: 'Tilføj til Google Kalender' }),
        el('a', { class: 'feed-button', href: outlookUrl(url), target: '_blank', rel: 'noopener', text: 'Tilføj til Outlook' }),
        el('a', { class: 'feed-button', href: outlookUrl(url, true), target: '_blank', rel: 'noopener', text: 'Outlook (arbejde/skole)' })),
      el('p', { text: 'Google og Outlook gøres bedst fra en computer og opdaterer typisk inden for nogle timer, Outlook nogle gange først efter et døgn. Apple Kalender opdaterer oftere.' }),
      input,
      el('div', { class: 'feed-copy' }, copy, copied),
      renew,
      error,
    );
  }
}
