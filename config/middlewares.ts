export default ({ env }) => {
  // CORS allow-list. Strapi's default is origin '*' WITH credentials, which reflects ANY Origin back with
  // Access-Control-Allow-Credentials: true. The storefront calls Strapi server-side (no CORS involved) and the
  // admin panel is same-origin, so only our own origins need to be listed. Override with a comma-separated
  // CORS_ORIGINS if another browser origin ever needs direct API access.
  const corsOrigins = env.array('CORS_ORIGINS', [
    env('PUBLIC_URL', ''),
    'http://localhost:3000',
    'http://localhost:1337',
  ]).filter(Boolean);

  return [
    'strapi::logger',
    'strapi::errors',
    'strapi::security',
    { name: 'strapi::cors', config: { origin: corsOrigins } },
    // 'strapi::poweredBy' intentionally omitted: no need to advertise the stack in X-Powered-By.
    'global::form-rate-limit',
    'strapi::query',
    'global::active-only',
    'strapi::body',
    'strapi::session',
    'strapi::favicon',
    'strapi::public',
  ];
};
