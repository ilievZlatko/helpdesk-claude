// Dev/test tickets for `pnpm db:seed`: realistic support email for an online
// learning platform ("Lumen Academy"), with replies from the seeded agents.
//
// Student addresses use the reserved example domains (example.com/.org/.net,
// RFC 2606), so a reply sent from a seeded ticket can never reach a real inbox.
import {
  MessageDirection,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '@helpdesk/shared';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { SEED_USERS } from './seed-users.js';

export const SUPPORT_ADDRESS = 'support@lumen-academy.example.com';
const SUPPORT_NAME = 'Lumen Academy Support';

type AgentEmail = (typeof SEED_USERS)[number]['email'];

interface SeedAttachment {
  name: string;
  contentType: string;
  size: number;
}

interface SeedMessage {
  /** `student`, or the seeded agent who replied. */
  from: 'student' | AgentEmail;
  /** How long before the seed ran the message was sent, in hours. */
  hoursAgo: number;
  text: string;
  attachments?: SeedAttachment[];
}

export interface SeedTicket {
  /** Stable key: the seed's Message-IDs derive from it. */
  key: string;
  subject: string;
  requester: { name: string; email: string };
  status: TicketStatus;
  /** Null: not classified yet. */
  category: TicketCategory | null;
  /** Defaults to normal. */
  priority?: TicketPriority;
  /**
   * The agent working on it. Defaults to the last agent who replied; tickets
   * nobody has answered or picked up stay unassigned (in the shared queue).
   */
  assignee?: AgentEmail;
  /** Oldest first; the first one is the student's. */
  messages: SeedMessage[];
}

const maya: AgentEmail = 'maya.thompson@example.com';
const daniel: AgentEmail = 'daniel.okafor@example.com';
const sofia: AgentEmail = 'sofia.ramirez@example.com';
const liam: AgentEmail = 'liam.chen@example.com';
const priya: AgentEmail = 'priya.nair@example.com';

const { Open, Resolved, Closed } = TicketStatus;
const { GeneralQuestion, TechnicalQuestion, RefundRequest } = TicketCategory;
const { Low, High, Urgent } = TicketPriority;

const DAY = 24;

export const SEED_TICKETS: readonly SeedTicket[] = [
  {
    key: 'paid-no-access',
    subject: "Paid for the course but can't access it",
    requester: { name: 'Hannah Becker', email: 'hannah.becker@example.com' },
    status: Open,
    category: TechnicalQuestion,
    priority: High,
    messages: [
      {
        from: 'student',
        hoursAgo: 3,
        text: `Hi,

I bought "Data Analysis with Python" about an hour ago. The payment went through (I got the receipt email, order #LA-48213) but when I log in the course still shows the "Enroll for $149" button and I can't open any lessons.

I've logged out and back in and tried a different browser. Can you please check?

Thanks,
Hannah`,
        attachments: [
          { name: 'receipt.pdf', contentType: 'application/pdf', size: 48211 },
          {
            name: 'Screenshot 2026-11-30 at 09.12.44.png',
            contentType: 'image/png',
            size: 312_540,
          },
        ],
      },
    ],
  },
  {
    key: 'double-charge',
    subject: 'Charged twice for my subscription',
    requester: { name: 'Marcus Johnson', email: 'marcus.j@example.net' },
    status: Open,
    category: RefundRequest,
    priority: High,
    assignee: priya,
    messages: [
      {
        from: 'student',
        hoursAgo: 5,
        text: `Hello,

My card was charged $29.00 twice on November 28 for the monthly plan. I only have one account. Please refund the duplicate charge.

The last 4 digits of the card are 4417.

Marcus Johnson`,
      },
    ],
  },
  {
    key: 'video-buffering',
    subject: 'Videos keep buffering in Module 4',
    requester: { name: 'Aisha Rahman', email: 'aisha.rahman@example.org' },
    status: Open,
    category: TechnicalQuestion,
    messages: [
      {
        from: 'student',
        hoursAgo: 2 * DAY + 4,
        text: `Hi support team,

Every video in Module 4 of "Intro to UX Design" stops to buffer every 10-15 seconds. Other modules play fine, and YouTube/Netflix work normally on my connection (100 Mbps).

I'm on Chrome 131 on Windows 11. I already tried clearing the cache and lowering the quality to 480p.`,
      },
      {
        from: liam,
        hoursAgo: 2 * DAY,
        text: `Hi Aisha,

Thanks for the details, that helps a lot. We re-encoded a few Module 4 videos last week, so this may be on our side.

Could you open https://lumen-academy.example.com/speedtest and send me the result? It checks the connection to our video servers specifically.

Best,
Liam
Lumen Academy Support`,
      },
      {
        from: 'student',
        hoursAgo: 1 * DAY + 20,
        text: `Here it is: 94 Mbps down, latency 18 ms, region "eu-central".

Still buffering on lesson 4.3 and 4.5 for sure.

On Sat, Nov 28, 2026 at 10:02 AM Lumen Academy Support <${SUPPORT_ADDRESS}> wrote:
> Could you open https://lumen-academy.example.com/speedtest and send me the result?`,
      },
    ],
  },
  {
    key: 'certificate-name',
    subject: 'Name spelled wrong on my certificate',
    requester: { name: 'José Martínez', email: 'jose.martinez@example.com' },
    status: Resolved,
    category: GeneralQuestion,
    priority: Low,
    messages: [
      {
        from: 'student',
        hoursAgo: 6 * DAY,
        text: `Hi,

I completed "Project Management Fundamentals" and my certificate says "Jose Martinez". My name is José Martínez (with accents). I need it to be correct because I'm sending it to my employer.

Can you reissue it?

Thank you,
José`,
      },
      {
        from: sofia,
        hoursAgo: 5 * DAY + 18,
        text: `Hola José,

Congratulations on finishing the course! Certificates use the name on your profile, which was saved without the accents. I've corrected it to "José Martínez" and reissued the certificate. You can download the new one from My Learning → Certificates.

The verification link stays the same, so anything you already shared will show the corrected name.

Best,
Sofia
Lumen Academy Support`,
      },
    ],
  },
  {
    key: 'password-reset',
    subject: 'Password reset email never arrives',
    requester: { name: 'Emily Clarke', email: 'emily.clarke@example.org' },
    status: Resolved,
    category: TechnicalQuestion,
    messages: [
      {
        from: 'student',
        hoursAgo: 4 * DAY + 2,
        text: `I've requested a password reset 4 times today and nothing arrives. I checked spam. My email is emily.clarke@example.org.`,
      },
      {
        from: daniel,
        hoursAgo: 4 * DAY,
        text: `Hi Emily,

Sorry about that. Your account is registered under emily.clarke@example.com (.com, not .org), so the reset emails went there. If you no longer use that address, reply from it or let me know and I can verify your identity another way and change it.

Best,
Daniel
Lumen Academy Support`,
      },
      {
        from: 'student',
        hoursAgo: 3 * DAY + 21,
        text: `Oh no, that was a typo when I signed up. I got the reset email at the old one, all sorted. Thanks!`,
      },
    ],
  },
  {
    key: 'refund-not-as-described',
    subject: 'Refund request - course not what I expected',
    requester: { name: 'Oliver Smith', email: 'oliver.smith@example.net' },
    status: Open,
    category: RefundRequest,
    messages: [
      {
        from: 'student',
        hoursAgo: 9,
        text: `Hi,

I purchased "Advanced React Patterns" 3 days ago. The description says it covers React 19 and Server Components but most of the lessons use class components and the latest video is from 2021.

I've watched 2 lessons. I'd like a full refund please.

Oliver`,
      },
    ],
  },
  {
    key: 'student-discount',
    subject: 'Do you offer a student discount?',
    requester: { name: 'Mei Lin', email: 'mei.lin@student.example.org' },
    status: Open,
    category: null,
    priority: Low,
    messages: [
      {
        from: 'student',
        hoursAgo: 0.5,
        text: `Hello! I'm a full-time university student. Is there a discount for the annual plan? I can send my student ID.

Thanks,
Mei`,
      },
    ],
  },
  {
    key: 'quiz-score-zero',
    subject: 'Quiz submitted but my score shows 0%',
    requester: { name: 'Kwame Asante', email: 'kwame.asante@example.com' },
    status: Open,
    category: TechnicalQuestion,
    priority: High,
    messages: [
      {
        from: 'student',
        hoursAgo: 1 * DAY + 3,
        text: `Hi,

I submitted the Module 2 quiz in "Machine Learning Basics" and it says 0/20 even though I answered every question. The review page shows my answers as blank. I need this quiz to unlock Module 3.

I was using the mobile app (iOS) and my connection dropped for a second right before I pressed Submit, if that matters.

Kwame`,
        attachments: [
          { name: 'IMG_4821.PNG', contentType: 'image/png', size: 845_102 },
        ],
      },
    ],
  },
  {
    key: 'cancel-subscription',
    subject: 'Cancel my subscription',
    requester: { name: 'Sarah Williams', email: 'sarah.w@example.com' },
    status: Closed,
    category: GeneralQuestion,
    messages: [
      {
        from: 'student',
        hoursAgo: 14 * DAY,
        text: `Please cancel my monthly subscription. I couldn't find the option in settings.`,
      },
      {
        from: maya,
        hoursAgo: 13 * DAY + 20,
        text: `Hi Sarah,

I've cancelled your subscription. You keep access until the end of the current billing period (December 12), and you won't be charged again.

For future reference, the option is under Account → Billing → Manage plan (it only shows on the website, not in the app).

Best,
Maya
Lumen Academy Support`,
      },
      {
        from: 'student',
        hoursAgo: 13 * DAY + 18,
        text: `Great, thank you.`,
      },
    ],
  },
  {
    key: 'android-crash',
    subject: 'App crashes when opening downloaded lessons',
    requester: { name: 'Lukas Novak', email: 'lukas.novak@example.org' },
    status: Open,
    category: TechnicalQuestion,
    priority: High,
    assignee: liam,
    messages: [
      {
        from: 'student',
        hoursAgo: 7,
        text: `The Android app (version 5.8.2) crashes immediately when I open any downloaded lesson in airplane mode. Streaming works. Phone: Pixel 8, Android 15.

I travel a lot so offline is the main reason I subscribed.`,
      },
    ],
  },
  {
    key: 'invoice-employer',
    subject: 'Invoice with company details for reimbursement',
    requester: { name: 'Fatima Al-Sayed', email: 'fatima.alsayed@example.com' },
    status: Resolved,
    category: GeneralQuestion,
    messages: [
      {
        from: 'student',
        hoursAgo: 8 * DAY,
        text: `Hello,

My employer will reimburse my course but they need an invoice with the company name and VAT number, not just the receipt:

Brightline Logistics GmbH
VAT: DE123456789
Hauptstraße 12, 10115 Berlin

Order number: LA-47390

Thank you,
Fatima Al-Sayed`,
      },
      {
        from: priya,
        hoursAgo: 7 * DAY + 19,
        text: `Hi Fatima,

I've attached an invoice for order LA-47390 with your company's details and VAT number. You can also add company details yourself for future purchases under Account → Billing → Invoice details.

Best,
Priya
Lumen Academy Support`,
        attachments: [
          {
            name: 'Invoice-LA-47390.pdf',
            contentType: 'application/pdf',
            size: 61_884,
          },
        ],
      },
    ],
  },
  {
    key: 'deadline-extension',
    subject: 'Extension for final project deadline?',
    requester: { name: 'Daniel Kim', email: 'daniel.kim@example.net' },
    status: Open,
    category: GeneralQuestion,
    priority: High,
    messages: [
      {
        from: 'student',
        hoursAgo: 1 * DAY + 11,
        text: `Hi,

I'm in the November cohort of the Full-Stack Bootcamp. The final project is due December 3 but I was in the hospital last week and lost about 5 days. Is it possible to get an extension of a week? I can provide a doctor's note.

Best regards,
Daniel Kim`,
      },
      {
        from: maya,
        hoursAgo: 1 * DAY + 2,
        text: `Hi Daniel,

I'm sorry to hear that, I hope you're feeling better. Extensions for cohort projects are approved by the instructors, so I've forwarded your request to them. You should hear back within 1-2 business days. No need to send the doctor's note unless they ask for it.

Best,
Maya
Lumen Academy Support`,
      },
    ],
  },
  {
    key: 'trial-charged',
    subject: 'Charged after cancelling free trial',
    requester: { name: 'Grace Okoye', email: 'grace.okoye@example.com' },
    status: Resolved,
    category: RefundRequest,
    priority: High,
    messages: [
      {
        from: 'student',
        hoursAgo: 10 * DAY,
        text: `I cancelled my 7-day trial on day 5 and I still got charged $199 for the annual plan today. I have the cancellation confirmation email. I want my money back.`,
        attachments: [
          {
            name: 'cancellation-confirmation.eml',
            contentType: 'message/rfc822',
            size: 18_402,
          },
        ],
      },
      {
        from: daniel,
        hoursAgo: 9 * DAY + 21,
        text: `Hi Grace,

You're right, and I apologize. Your cancellation was recorded but a bug in our billing system charged a small number of trials anyway. I've refunded the full $199. It usually takes 5-10 business days to appear on your statement, depending on your bank.

Best,
Daniel
Lumen Academy Support`,
      },
    ],
  },
  {
    key: 'transfer-course',
    subject: 'Can I transfer my course to my sister?',
    requester: { name: 'Ravi Patel', email: 'ravi.patel@example.org' },
    status: Closed,
    category: GeneralQuestion,
    priority: Low,
    messages: [
      {
        from: 'student',
        hoursAgo: 21 * DAY,
        text: `Hi, I bought "Excel for Business" but my sister needs it more than me. Can I transfer it to her account? I haven't started it.`,
      },
      {
        from: sofia,
        hoursAgo: 20 * DAY + 22,
        text: `Hi Ravi,

Courses can't be moved between accounts, but since you haven't started it I can refund you, and your sister can buy it on her own account. Alternatively you can use the "Gift this course" option next time. Let me know which you'd prefer.

Best,
Sofia
Lumen Academy Support`,
      },
      {
        from: 'student',
        hoursAgo: 20 * DAY + 3,
        text: `Refund please, she'll buy it herself. Thanks!`,
      },
      {
        from: sofia,
        hoursAgo: 20 * DAY,
        text: `Done, the refund has been issued. Enjoy the course, Ravi's sister!

Best,
Sofia`,
      },
    ],
  },
  {
    key: 'materials-pdf',
    subject: "Can't download course materials",
    requester: { name: 'Chloe Dubois', email: 'chloe.dubois@example.com' },
    status: Open,
    category: null,
    messages: [
      {
        from: 'student',
        hoursAgo: 1.5,
        text: `Bonjour,

The "Download resources" button in lesson 1.2 of "Digital Marketing 101" gives me an "Access Denied" XML page. I'd like the workbook PDF.

Merci,
Chloé`,
      },
    ],
  },
  {
    key: 'captions-spanish',
    subject: 'Subtítulos en español',
    requester: {
      name: 'Lucía Fernández',
      email: 'lucia.fernandez@example.net',
    },
    status: Open,
    category: GeneralQuestion,
    priority: Low,
    messages: [
      {
        from: 'student',
        hoursAgo: 2 * DAY + 9,
        text: `Hola,

¿El curso "Fotografía digital" tiene subtítulos en español? En la página dice que sí, pero en el reproductor solo aparece inglés.

Gracias,
Lucía`,
      },
    ],
  },
  {
    key: 'safari-login-loop',
    subject: 'Login loop on Safari',
    requester: { name: 'Tom Henderson', email: 'tom.henderson@example.com' },
    status: Open,
    category: TechnicalQuestion,
    messages: [
      {
        from: 'student',
        hoursAgo: 11,
        text: `When I sign in on Safari (macOS 15.1) it redirects me back to the login page over and over. Works in Chrome. I'd rather not switch browsers just for this.`,
      },
      {
        from: liam,
        hoursAgo: 8,
        text: `Hi Tom,

This usually happens when Safari's "Prevent cross-site tracking" blocks our sign-in cookie. Could you try Safari → Settings → Privacy, turn that off briefly, and sign in again? If that fixes it, we know what to fix on our side.

Best,
Liam
Lumen Academy Support`,
      },
    ],
  },
  {
    key: 'team-enrollment',
    subject: 'Enrolling a team of 12',
    requester: { name: 'Nadia Petrova', email: 'nadia.petrova@example.org' },
    status: Open,
    category: GeneralQuestion,
    assignee: maya,
    messages: [
      {
        from: 'student',
        hoursAgo: 3 * DAY + 5,
        text: `Hello,

I manage a data team of 12 and we'd like to enroll everyone in the SQL and Python tracks. Do you have team plans with a single invoice and an admin view of everyone's progress? What would the price be for 12 seats for a year?

Kind regards,
Nadia Petrova
Head of Analytics`,
      },
    ],
  },
  {
    key: 'refund-medical',
    subject: 'Refund for bootcamp due to medical reasons',
    requester: { name: 'Ben Carter', email: 'ben.carter@example.com' },
    status: Open,
    category: RefundRequest,
    priority: High,
    messages: [
      {
        from: 'student',
        hoursAgo: 2 * DAY + 1,
        text: `Hi,

I enrolled in the January Data Science Bootcamp ($2,400) but I've been told I need surgery in January and won't be able to take part. The refund policy says refunds are possible until 14 days before the start. It starts January 12. Can I get a refund, or move to a later cohort?

Thanks,
Ben`,
      },
    ],
  },
  {
    key: 'wrong-currency',
    subject: 'Charged in USD instead of EUR',
    requester: { name: 'Sophie Müller', email: 'sophie.mueller@example.com' },
    status: Closed,
    category: GeneralQuestion,
    messages: [
      {
        from: 'student',
        hoursAgo: 25 * DAY,
        text: `Hi, the price on your site showed €129 but my bank charged $139 plus a foreign transaction fee. Why?`,
      },
      {
        from: priya,
        hoursAgo: 24 * DAY + 20,
        text: `Hi Sophie,

Prices are shown in your local currency, but your account's billing country was set to the United States, so the charge was made in USD. I've changed it to Germany so future charges will be in EUR, and refunded the $10 difference plus the bank fee as a credit to your account.

Best,
Priya
Lumen Academy Support`,
      },
    ],
  },
  {
    key: 'two-factor-sms',
    subject: '2FA code not arriving by SMS',
    requester: { name: 'Ahmed Hassan', email: 'ahmed.hassan@example.net' },
    status: Open,
    category: TechnicalQuestion,
    priority: Urgent,
    messages: [
      {
        from: 'student',
        hoursAgo: 4,
        text: `I turned on two-factor authentication last week and now the SMS codes don't arrive. I changed phones but kept the same number (+44). I'm locked out and have an exam on Friday. Please help urgently.`,
      },
    ],
  },
  {
    key: 'progress-reset',
    subject: 'My course progress was reset',
    requester: { name: 'Isabella Rossi', email: 'isabella.rossi@example.org' },
    status: Resolved,
    category: TechnicalQuestion,
    messages: [
      {
        from: 'student',
        hoursAgo: 5 * DAY + 6,
        text: `Hi,

I was 70% through "Spanish for Beginners" and today it shows 0% and all lessons unchecked. Did something happen? I really don't want to redo everything.

Isabella`,
      },
      {
        from: liam,
        hoursAgo: 5 * DAY + 1,
        text: `Hi Isabella,

Your progress wasn't lost: the course was updated to a new version yesterday, and your account was switched to it without carrying your progress over. I've restored your progress on the new version (70%, up to lesson 6.4). Sorry for the scare!

Best,
Liam
Lumen Academy Support`,
      },
    ],
  },
  {
    key: 'change-email',
    subject: 'Change the email on my account',
    requester: { name: 'Noah Brown', email: 'noah.brown@example.com' },
    status: Open,
    category: GeneralQuestion,
    messages: [
      {
        from: 'student',
        hoursAgo: 15,
        text: `I'm leaving my job and will lose access to this work address. How can I change my account email to my personal one (noah.b.personal@example.net) without losing my courses?`,
      },
    ],
  },
  {
    key: 'audio-sync',
    subject: 'Audio out of sync',
    requester: { name: 'Yuki Tanaka', email: 'yuki.tanaka@example.com' },
    status: Open,
    category: null,
    priority: Low,
    messages: [
      {
        from: 'student',
        hoursAgo: 0.2,
        text: `Hi, in "Guitar Basics" lesson 3.1 the audio is about 2 seconds behind the video, which makes it hard to follow the chords. Other lessons are fine.

Sent from my iPhone`,
      },
    ],
  },
];

/** The Message-ID of a seed message (stable, so re-seeding can skip it). */
function seedMessageId(ticket: SeedTicket, index: number): string {
  const host =
    ticket.messages[index]!.from === 'student'
      ? `mail.${ticket.requester.email.split('@')[1]}`
      : 'lumen-academy.example.com';
  return `<seed-${ticket.key}-${index + 1}@${host}>`;
}

function toHtml(text: string): string {
  const escape = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return text
    .split(/\n{2,}/)
    .map((p) => `<p>${escape(p).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}

/** The ticket and its messages as a Prisma create input. */
export function ticketCreateInput(
  ticket: SeedTicket,
  agentIds: ReadonlyMap<string, string>,
  now: Date,
): Prisma.TicketCreateInput {
  const at = (hoursAgo: number) =>
    new Date(now.getTime() - hoursAgo * 60 * 60 * 1000);
  const ids = ticket.messages.map((_, i) => seedMessageId(ticket, i));

  const messages = ticket.messages.map((message, i) => {
    const inbound = message.from === 'student';
    const agentName = inbound
      ? null
      : SEED_USERS.find((u) => u.email === message.from)!.name;
    const fromEmail = inbound ? ticket.requester.email : SUPPORT_ADDRESS;
    const fromName = inbound ? ticket.requester.name : SUPPORT_NAME;
    const toEmail = inbound ? SUPPORT_ADDRESS : ticket.requester.email;
    const subject = i === 0 ? ticket.subject : `Re: ${ticket.subject}`;
    const sentAt = at(message.hoursAgo);
    const references = ids.slice(0, i);
    const authorId = inbound ? undefined : agentIds.get(message.from);
    if (!inbound && !authorId) {
      throw new Error(`Seed agent ${message.from} (${agentName}) is missing`);
    }

    return {
      direction: inbound ? MessageDirection.Inbound : MessageDirection.Outbound,
      messageId: ids[i]!,
      inReplyTo: references.at(-1) ?? null,
      references,
      fromEmail,
      fromName,
      subject,
      textBody: message.text,
      htmlBody: toHtml(message.text),
      headers: [
        { name: 'From', value: `"${fromName}" <${fromEmail}>` },
        { name: 'To', value: toEmail },
        { name: 'Subject', value: subject },
        { name: 'Date', value: sentAt.toUTCString() },
        { name: 'Message-ID', value: ids[i]! },
        ...(references.length
          ? [
              { name: 'In-Reply-To', value: references.at(-1)! },
              { name: 'References', value: references.join(' ') },
            ]
          : []),
      ],
      attachments: (message.attachments ??
        []) as unknown as Prisma.InputJsonValue,
      sentAt,
      createdAt: sentAt,
      ...(authorId && { author: { connect: { id: authorId } } }),
    } satisfies Prisma.MessageCreateWithoutTicketInput;
  });

  const assignee =
    ticket.assignee ??
    ticket.messages.findLast((m) => m.from !== 'student')?.from;
  const assigneeId = assignee && agentIds.get(assignee);
  if (assignee && !assigneeId) {
    throw new Error(`Seed agent ${assignee} is missing`);
  }

  return {
    subject: ticket.subject,
    // Like a ticket from email: the first message's text.
    description: ticket.messages[0]!.text,
    status: ticket.status,
    category: ticket.category,
    priority: ticket.priority ?? TicketPriority.Normal,
    requesterEmail: ticket.requester.email,
    requesterName: ticket.requester.name,
    ...(assigneeId && { assignee: { connect: { id: assigneeId } } }),
    // Resolved when the agent last answered; closed with the last message.
    ...(ticket.status !== TicketStatus.Open && {
      resolvedAt: at(
        ticket.messages.findLast((m) => m.from !== 'student')!.hoursAgo,
      ),
    }),
    ...(ticket.status === TicketStatus.Closed && {
      closedAt: at(ticket.messages.at(-1)!.hoursAgo),
    }),
    createdAt: at(ticket.messages[0]!.hoursAgo),
    updatedAt: at(ticket.messages.at(-1)!.hoursAgo),
    messages: { create: messages },
  };
}

/**
 * Creates the SEED_TICKETS that don't exist yet (a ticket exists when its
 * first message's Message-ID does). Existing tickets are left as they are, so
 * changes made while testing survive a re-seed. Needs the seeded agents (they
 * wrote the replies).
 */
export async function seedTickets(
  prisma: PrismaClient,
  now = new Date(),
): Promise<SeedResult> {
  const agents = await prisma.user.findMany({
    where: { email: { in: SEED_USERS.map((u) => u.email) } },
    select: { id: true, email: true },
  });
  const agentIds = new Map(agents.map((a) => [a.email, a.id]));

  const found = await prisma.message.findMany({
    where: { messageId: { in: SEED_TICKETS.map((t) => seedMessageId(t, 0)) } },
    select: { messageId: true },
  });
  const existingIds = new Set(found.map((m) => m.messageId));

  const created: string[] = [];
  const existing: string[] = [];
  for (const ticket of SEED_TICKETS) {
    if (existingIds.has(seedMessageId(ticket, 0))) {
      existing.push(ticket.subject);
      continue;
    }
    await prisma.ticket.create({
      data: ticketCreateInput(ticket, agentIds, now),
    });
    created.push(ticket.subject);
  }
  return { created, existing };
}

interface SeedResult {
  created: string[];
  existing: string[];
}
