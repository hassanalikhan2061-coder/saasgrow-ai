/**
 * FAQ content.
 *
 * ⚠️ PARITY INVARIANT: each array below is the single source for BOTH the visible
 * accordion and the FAQPage JSON-LD. The <Faq> component renders the questions and emits
 * the structured data from the same value in one pass.
 *
 * Never hand-write a second copy of these questions into a JSON-LD block. Structured
 * data that does not match the visible page is a manual-action risk with search engines,
 * and the two copies drift the first time someone edits one of them.
 */

export type FaqItem = { question: string; answer: string };

export const SUBMIT_FAQ: FaqItem[] = [
  {
    question: 'How much does it cost to list a tool?',
    answer:
      'Nothing. Listings are free. You add our badge to your site, we verify it, and your listing goes live with a dofollow link.',
  },
  {
    question: 'Where does the badge need to go?',
    answer:
      "Anywhere on your site, as long as it appears in the page's HTML source. If your site is built with React or Next.js, render the badge from a server component — a badge injected by JavaScript after load is invisible to plain-HTML crawlers.",
  },
  {
    question: 'What happens if I remove the badge later?',
    answer:
      'We check listed sites daily. If the badge disappears we email you a warning and give you seven days to restore it. After that the listing is unpublished, and you can re-verify at any time to bring it back.',
  },
  {
    question: 'How long does approval take?',
    answer:
      'It is immediate. Your submission is screened when you submit it, and the listing publishes the moment we can see your badge — there is no review queue to wait in.',
  },
  {
    question: 'What kind of tools get listed?',
    answer:
      'Software products that help SaaS companies grow. We do not list agencies, consultancies or done-for-you services — they are legitimate businesses, just not products people sign up for and use.',
  },
];

export const DIRECTORY_FAQ: FaqItem[] = [
  {
    question: 'How are tools chosen for this directory?',
    answer:
      'Every tool is screened before it is listed. Editorial picks are researched and reviewed by us; maker submissions are screened on the details the maker provides and published once they verify our badge on their site.',
  },
  {
    question: 'Is this directory free to use?',
    answer: 'Yes. Browsing is free and there is no account required to read anything.',
  },
  {
    question: 'How often is the directory updated?',
    answer:
      'Continuously. Makers can submit at any time, and listings publish as soon as the badge is verified.',
  },
];

export function faqJsonLd(items: FaqItem[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
}
