// The package's public API: everything apps import from '@helpdesk/shared'.
// Code lives in feature modules under src/modules/<module>/.
export * from './modules/auth/auth.js';
export * from './modules/dashboard/dashboard.js';
export * from './modules/email/inbound-email.js';
export * from './modules/health/health.js';
export * from './modules/tickets/ticket.js';
export * from './modules/tickets/ticket-detail.js';
export * from './modules/tickets/ticket-list.js';
export * from './modules/tickets/ticket-summary.js';
export * from './modules/users/user.js';
