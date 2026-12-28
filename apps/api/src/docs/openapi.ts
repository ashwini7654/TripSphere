export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'TripSphere Booking & Inventory API',
    version: '1.0.0',
    description:
      'REST API for TripSphere travel search, hotel inventory holds, concurrency-safe reservations, sandbox payments, cancellations, refunds, webhooks, and platform administration.',
  },
  servers: [{ url: '/api/v1', description: 'API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/auth/register': { post: { summary: 'Register traveler or property manager', tags: ['Auth'], responses: { '201': { description: 'Created' } } } },
    '/auth/login': { post: { summary: 'Authenticate and issue JWT + refresh token', tags: ['Auth'], responses: { '200': { description: 'OK' } } } },
    '/auth/refresh': { post: { summary: 'Rotate refresh token', tags: ['Auth'], responses: { '200': { description: 'OK' } } } },
    '/auth/logout': { post: { summary: 'Revoke refresh token', tags: ['Auth'], responses: { '200': { description: 'OK' } } } },
    '/search': { get: { summary: 'Ranked property search via FastAPI', tags: ['Search'], responses: { '200': { description: 'Ranked results' } } } },
    '/search/destinations': { get: { summary: 'Destination analytics (Redis-cached)', tags: ['Search'], responses: { '200': { description: 'Destination stats' } } } },
    '/properties': {
      get: { summary: 'List published properties', tags: ['Properties'], responses: { '200': { description: 'Paginated list' } } },
      post: { summary: 'Create property (Manager/Admin)', tags: ['Properties'], security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/properties/quote': { post: { summary: 'Calculate itemized stay pricing quote', tags: ['Properties'], responses: { '200': { description: 'Price quote' } } } },
    '/properties/mine': { get: { summary: 'List properties managed by current staff user', tags: ['Properties'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Managed properties' } } } },
    '/properties/reservations': { get: { summary: 'List reservations for managed properties', tags: ['Properties'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Property reservations' } } } },
    '/properties/{id}': { get: { summary: 'Get property details & rate plans', tags: ['Properties'], responses: { '200': { description: 'Property detail' } } } },
    '/properties/{id}/availability': { get: { summary: 'Check date-range room availability', tags: ['Properties'], responses: { '200': { description: 'Availability' } } } },
    '/properties/{id}/room-types': { post: { summary: 'Add room type & initialize 90d inventory', tags: ['Properties'], security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } } },
    '/properties/{id}/inventory': { put: { summary: 'Update date-range totalUnits safely', tags: ['Properties'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Updated' } } } },
    '/holds': {
      get: { summary: 'List recent holds (Support/Admin)', tags: ['Holds'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Holds list' } } },
      post: { summary: 'Create transactional inventory hold', tags: ['Holds'], security: [{ bearerAuth: [] }], responses: { '201': { description: 'Hold created' }, '409': { description: 'Insufficient inventory' } } },
    },
    '/holds/{id}/release': { post: { summary: 'Release active inventory hold', tags: ['Holds'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Released' } } } },
    '/reservations': {
      get: { summary: 'List reservations', tags: ['Reservations'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'List' } } },
      post: { summary: 'Create reservation from active hold', tags: ['Reservations'], security: [{ bearerAuth: [] }], responses: { '201': { description: 'Pending payment' } } },
    },
    '/reservations/{id}/pay': { post: { summary: 'Process sandbox payment (SUCCEEDED/FAILED)', tags: ['Payments'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Updated reservation' } } } },
    '/reservations/{id}/cancel': { post: { summary: 'Cancel reservation & trigger refund if eligible', tags: ['Cancellations'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Cancelled/Refunded' } } } },
    '/itinerary/{bookingCode}': { get: { summary: 'Lookup full itinerary by booking code', tags: ['Itinerary'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Itinerary' } } } },
    '/webhooks/payments': { post: { summary: 'HMAC-verified idempotent payment webhook', tags: ['Webhooks'], responses: { '200': { description: 'Processed or deduplicated' } } } },
    '/admin/overview': { get: { summary: 'Platform KPIs (Admin)', tags: ['Admin'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Overview' } } } },
    '/admin/users': { get: { summary: 'List platform users (Admin)', tags: ['Admin'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Users' } } } },
    '/admin/audit-logs': { get: { summary: 'Inspect immutable audit logs (Admin)', tags: ['Admin'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Audit logs' } } } },
    '/admin/sweep-holds': { post: { summary: 'Manually trigger stale hold sweep (Admin)', tags: ['Admin'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Sweep result' } } } },
  },
};
