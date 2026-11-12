// Connection to the Supabase project (Project Settings, API).
// The anon key is meant to be public: access is enforced by the row level
// security rules in supabase/schema.sql, not by keeping this file secret.
// While supabaseUrl is empty the site runs in demo mode on local browser storage.
export const config = {
  supabaseUrl: 'https://qyuinwidetufdyrjcjba.supabase.co',
  supabaseAnonKey: 'sb_publishable_eXWTr7mxGygwbdAX4SGRZg_yLmW_eC1',
  // Logins are by name. Supabase needs an email, so "Joan" signs in as joan@<loginDomain>.
  // The accounts were created with this domain: changing it locks everyone out.
  loginDomain: 'familiekalender.example',
  // Public half of the key pair that signs notifications. The private half is
  // only in Supabase (Edge Functions, Secrets). Empty turns notifications off.
  vapidPublicKey: 'BOjQrTDBIC5HGOl-WKiho32GRPvRh1GUo6PZngF1QKzeV2fRXMLB9YEeOoOReLL2oJAfY7hUC5ib_NSB8YjWxEY',
  // The sister sites Rimbak links to (js/hub.js). They share one other Supabase project;
  // storageKey is where each site keeps its login and must match that site's own code.
  sites: {
    supabaseUrl: 'https://rdabjsryzearizqbafpu.supabase.co',
    supabaseAnonKey: 'sb_publishable_WUhWksp7U4qkCj6kh3yZUg_B6AED-Ee',
    list: [
      { name: 'Krarim', path: '/krarim/', loginDomain: 'krarim.example', storageKey: 'sb-rdabjsryzearizqbafpu-auth-token' },
      { name: 'Kririm', path: '/kririm/', loginDomain: 'kririm.example', storageKey: 'kririm-auth' },
      { name: 'The Rimmens', path: '/rimmens/', loginDomain: 'rimmens.example', storageKey: 'rimmens-auth' },
    ],
  },
};
