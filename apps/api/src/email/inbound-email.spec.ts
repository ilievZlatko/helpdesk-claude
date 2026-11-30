import {
  NO_SUBJECT,
  fromPostmark,
  isAutomatedEmail,
  parseMessageIds,
} from './inbound-email.js';
import {
  postmarkInboundSchema,
  type PostmarkInbound,
} from './postmark-inbound.schema.js';

function payload(overrides: Partial<PostmarkInbound> = {}): PostmarkInbound {
  return postmarkInboundSchema.parse({
    MessageID: '883953f4-6105-42a2-a16a-77a8eac79483',
    FromFull: { Email: 'Student@Uni.edu', Name: ' Alan Turing ' },
    Subject: ' Cannot log in ',
    Date: 'Thu, 5 Nov 2026 16:33:54 -0500',
    TextBody: 'Hello',
    HtmlBody: '<p>Hello</p>',
    Headers: [{ Name: 'Message-ID', Value: '<abc@mail.uni.edu>' }],
    Attachments: [
      {
        Name: 'screenshot.png',
        Content: 'aGVsbG8=',
        ContentType: 'image/png',
        ContentLength: 5,
      },
    ],
    ...overrides,
  });
}

describe('parseMessageIds', () => {
  it('extracts every <id> in order', () => {
    expect(parseMessageIds(' <a@x> <b@y>\r\n\t<c@z>')).toEqual([
      '<a@x>',
      '<b@y>',
      '<c@z>',
    ]);
  });

  it('returns nothing for a missing or malformed value', () => {
    expect(parseMessageIds(undefined)).toEqual([]);
    expect(parseMessageIds('a@x')).toEqual([]);
  });
});

describe('isAutomatedEmail', () => {
  const person = 'student@uni.edu';

  it.each([
    ['Auto-Submitted: auto-replied', 'Auto-Submitted', 'auto-replied'],
    ['Auto-Submitted: auto-generated', 'auto-submitted', 'Auto-Generated'],
    ['X-Autoreply', 'X-Autoreply', 'yes'],
    ['X-Autorespond', 'X-Autorespond', 'yes'],
    ['Precedence: bulk', 'Precedence', 'bulk'],
    ['Precedence: auto_reply', 'Precedence', ' auto_reply '],
    ['Precedence: list', 'Precedence', 'list'],
  ])('flags %s', (_, name, value) => {
    expect(isAutomatedEmail([{ name, value }], person)).toBe(true);
  });

  it('flags bounces', () => {
    expect(isAutomatedEmail([], 'MAILER-DAEMON@mx.uni.edu')).toBe(true);
    expect(isAutomatedEmail([], 'postmaster@uni.edu')).toBe(true);
  });

  it('lets personal email through', () => {
    expect(isAutomatedEmail([], person)).toBe(false);
    expect(
      isAutomatedEmail(
        [
          { name: 'Auto-Submitted', value: 'no' },
          { name: 'Precedence', value: 'first-class' },
        ],
        person,
      ),
    ).toBe(false);
  });
});

describe('fromPostmark', () => {
  it('normalizes a new email', () => {
    expect(fromPostmark(payload())).toEqual({
      messageId: '<abc@mail.uni.edu>',
      inReplyTo: null,
      references: [],
      fromEmail: 'student@uni.edu',
      fromName: 'Alan Turing',
      subject: 'Cannot log in',
      textBody: 'Hello',
      htmlBody: '<p>Hello</p>',
      headers: [{ name: 'Message-ID', value: '<abc@mail.uni.edu>' }],
      attachments: [
        { name: 'screenshot.png', contentType: 'image/png', size: 5 },
      ],
      sentAt: new Date('2026-11-05T21:33:54.000Z'),
      isAutomated: false,
    });
  });

  it('reads the threading headers, whatever their case', () => {
    const email = fromPostmark(
      payload({
        Headers: [
          { Name: 'message-id', Value: '<reply@mail.uni.edu>' },
          { Name: 'IN-REPLY-TO', Value: '<b@helpdesk>' },
          { Name: 'References', Value: '<a@uni.edu> <b@helpdesk>' },
        ],
      }),
    );
    expect(email).toMatchObject({
      messageId: '<reply@mail.uni.edu>',
      inReplyTo: '<b@helpdesk>',
      references: ['<a@uni.edu>', '<b@helpdesk>'],
    });
  });

  it("falls back to Postmark's id without a Message-ID header", () => {
    expect(fromPostmark(payload({ Headers: [] })).messageId).toBe(
      '<883953f4-6105-42a2-a16a-77a8eac79483@inbound.postmarkapp.com>',
    );
  });

  it('fills in missing optional fields', () => {
    const email = fromPostmark(
      postmarkInboundSchema.parse({
        MessageID: 'id-1',
        FromFull: { Email: 'student@uni.edu', Name: '' },
        Date: 'not a date',
      }),
    );
    expect(email).toMatchObject({
      fromName: null,
      subject: NO_SUBJECT,
      textBody: null,
      htmlBody: null,
      headers: [],
      attachments: [],
      sentAt: null,
    });
  });

  it('leaves the date unset when there is none', () => {
    expect(fromPostmark(payload({ Date: undefined })).sentAt).toBeNull();
  });
});
