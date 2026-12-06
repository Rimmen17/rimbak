// Connection to the Supabase project (Project Settings, API).
// The anon key is meant to be public: access is enforced by the row level
// security rules in supabase/schema.sql, not by keeping this file secret.
// While supabaseUrl is empty the site runs in demo mode on local browser storage.
// Since 2026-12-06 Rimbak lives in Krarim's project, in its own schema "rimbak"
// (supabase/move-to-krarim.sql). Its login is kept under storageKey, apart from
// Krarim's, which uses the project's default key on the same address.
export const config = {
  supabaseUrl: 'https://rdabjsryzearizqbafpu.supabase.co',
  supabaseAnonKey: 'sb_publishable_WUhWksp7U4qkCj6kh3yZUg_B6AED-Ee',
  schema: 'rimbak',
  storageKey: 'rimbak-auth',
  // Logins are by name. Supabase needs an email, so "Joan" signs in as joan@<loginDomain>.
  // The accounts were created with this domain: changing it locks everyone out.
  loginDomain: 'familiekalender.example',
  // Public half of the key pair that signs notifications. The private half is
  // only in Supabase (Edge Functions, Secrets). Empty turns notifications off.
  // Krarim's project key pair, shared by its functions notify and rimbak-notify.
  vapidPublicKey: 'BIOiueA5LG19tYfKfiQZgHyc2GtGscA79XXiAQSxY-d5FDJQxxGo4gf-z1kSFsH4AgF7Zbik1njPAb2r8Czb2eg',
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
