import {
  TICKET_SUMMARY_POINTS_MAX,
  ticketSummarySchema,
} from '../ticket-summary.js';

const summary = {
  summary: 'Ahmed is locked out because 2FA codes do not arrive.',
  keyPoints: ['Exam on Friday'],
  nextStep: null,
  generatedAt: '2026-12-04T10:00:00.000Z',
};

describe('ticketSummarySchema', () => {
  it('accepts a summary', () => {
    expect(ticketSummarySchema.parse(summary)).toEqual(summary);
  });

  it.each([
    { ...summary, summary: '' },
    {
      ...summary,
      keyPoints: Array.from(
        { length: TICKET_SUMMARY_POINTS_MAX + 1 },
        () => 'x',
      ),
    },
    { ...summary, nextStep: '' },
    { ...summary, generatedAt: 'yesterday' },
  ])('rejects an invalid summary %#', (input) => {
    expect(ticketSummarySchema.safeParse(input).success).toBe(false);
  });
});
