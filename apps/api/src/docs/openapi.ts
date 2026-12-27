export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'TripSphere Booking & Inventory API',
    version: '1.0.0',
    description:
      'REST API for TripSphere travel search, hotel inventory holds, concurrency-safe reservations, sandbox payments, cancellations, refunds, and webhooks.',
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
    '/properties': {
      get: { summary: 'Search published properties', tags: ['Properties'], responses: { '200': { description: 'Paginated list' } } },
      post: { summary: 'Create property (Manager/Admin)', tags: ['Properties'], security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/properties/{id}/availability': {
      get: { summary: 'Check date-range room availability', tags: ['Properties'], responses: { '200': { description: 'Availability' } } },
    },
    '/holds': {
      post: { summary: 'Create transactional inventory hold', tags: ['Holds'], security: [{ bearerAuth: [] }], responses: { '201': { description: 'Hold created' }, '409': { description: 'Insufficient inventory' } } },
    },
    '/holds/{id}/release': {
      post: { summary: 'Release active inventory hold', tags: ['Holds'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Released' } } },
    },
    '/reservations': {
      get: { summary: 'List user reservations', tags: ['Reservations'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'List' } } },
      post: { summary: 'Create reservation from active hold', tags: ['Reservations'], security: [{ bearerAuth: [] }], responses: { '201': { description: 'Pending payment' } } },
    },
    '/reservations/{id}/pay': {
      post: { summary: 'Process sandbox payment (SUCCEEDED/FAILED)', tags: ['Payments'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Updated reservation' } } },
    },
    '/reservations/{id}/cancel': {
      post: { summary: 'Cancel reservation & trigger refund if eligible', tags: ['Cancellations'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Cancelled/Refunded' } } },
    },
    '/webhooks/payments': {
      post: { summary: 'HMAC-verified idempotent payment webhook', tags: ['Webhooks'], responses: { '200': { description: 'Processed or deduplicated' } } },
    },
  },
};
