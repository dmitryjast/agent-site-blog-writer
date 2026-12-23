import type { BlogCategory, BlogPost, WatchedSource } from '../../../src/index'

// DemoCompany: a fictional studio in Madrid that builds websites, booking systems and AI
// automation for small service businesses (democompany.example, a reserved domain). Its blog is
// what the topic step compares new ideas with; the CLI, the evals and the examples all use it.

export const SITE = 'https://democompany.example'

/** What the company does for its clients: topics and the owner's question come from this */
export const COMPANY = `DemoCompany. A small studio in Madrid that builds websites, online booking and AI automation for local service businesses: clinics, workshops, schools, restaurants.
Services: Business websites; Online booking and payments; Web apps that replace spreadsheets; AI and workflow automation; Maintenance.
Automations it builds: Enquiry intake and reply; Answers in several languages; Quotes from a form; Booking and CRM sync; Document intake.`

export const AUDIENCE =
  'Owners and managers of small and mid-sized businesses in Spain and Europe who decide whether to invest in AI and automation'

// New abilities, not new paperwork: the blog of a company that builds with AI
export const DIRECTIONS = [
  'AI agents that do real work in a company: new models, agent platforms, tool use, what can be automated now that could not a year ago',
  'Being found in AI search: Google AI Overviews and AI Mode, ChatGPT, Perplexity, Gemini; how sites get cited by them',
  'AI assistants that sell and support: on websites, in WhatsApp and other messengers, by voice',
  'AI inside the tools a business already uses: CRM, ERP, email, calendars, documents',
  'New ways to build websites and web apps with AI: speed, personalisation, interfaces that answer',
]

// Topics that belong to the blogs of accountants, lawyers and consultants
export const AVOID = [
  'Tax, invoicing and accounting rules (e.g. VeriFactu, e-invoicing)',
  'Employment law, data protection paperwork and other general compliance',
  'Price changes of a tool, unless they change what can be built with it',
  'Laws, unless they are about AI itself and change what can be built or shown',
  'Generic marketing and social media advice',
]

export const CATEGORIES: BlogCategory[] = [
  {
    slug: 'websites',
    name: 'Websites',
    description: 'Sites that bring enquiries, not only visits',
  },
  { slug: 'automation', name: 'Automation', description: 'What is worth handing to software' },
  { slug: 'booking', name: 'Booking', description: 'Appointments, payments and reminders' },
  { slug: 'apps', name: 'Web apps', description: 'When spreadsheets stop being enough' },
]

const post = (
  slug: string,
  title: string,
  category: string,
  date: string,
  excerpt: string,
  headings: string[],
): BlogPost => ({
  title,
  path: `/blog/${slug}`,
  published: true,
  excerpt,
  category,
  date,
  headings,
})

export const POSTS: BlogPost[] = [
  post(
    'ai-agent-in-your-crm',
    'An AI agent in your CRM: which fields it may change alone',
    'automation',
    '2026-12-18',
    'An agent that updates the CRM from emails and calls saves hours, but a 90% accuracy figure means one change in ten is wrong. Which fields to hand over and how to measure first.',
    [
      'What an AI agent in a CRM does',
      'What 90% accuracy means in practice',
      'Fields it can change on its own',
      'Fields that stay with a person',
      'How to test it before launch',
      'Frequently asked questions',
    ],
  ),
  post(
    'website-chatbot-mistakes',
    'Five mistakes a website chatbot makes, and how to prevent them',
    'automation',
    '2026-12-10',
    'A chatbot speaks in your name. Five ways it goes wrong, from promises nobody approved to careless personal data, and what to ask before you switch one on.',
    [
      'Why a chatbot is different from a contact form',
      'It promises what nobody approved',
      'It can be talked into things',
      'Visitors cannot reach a person',
      'Personal data in the chat',
      'Nobody owns it',
      'Frequently asked questions',
    ],
  ),
  post(
    'be-recommended-by-ai-assistants',
    'How to get your business recommended by AI assistants',
    'websites',
    '2026-11-28',
    'ChatGPT, Gemini and Perplexity answer "who can do this near me?". What they read on a site, and the pages that make a small business the one they name.',
    [
      'How AI assistants choose whom to name',
      'Pages that answer the question directly',
      'Facts they can quote: prices, areas, hours',
      'Reviews and mentions elsewhere',
      'Frequently asked questions',
    ],
  ),
  post(
    'whatsapp-enquiries',
    'WhatsApp enquiries without losing customers',
    'automation',
    '2026-11-14',
    'Customers write on WhatsApp at any hour. How to answer fast, keep every enquiry in one place and know which ones became sales.',
    [
      'Why WhatsApp enquiries get lost',
      'One number, several people',
      'Quick answers and away messages',
      'Moving the enquiry into the CRM',
      'Frequently asked questions',
    ],
  ),
  post(
    'what-to-automate-first',
    'What to automate first in a small business',
    'automation',
    '2026-10-30',
    'Not everything repetitive is worth automating. A simple way to rank tasks by hours saved and risk, with the five that usually come first.',
    [
      'How to list the tasks',
      'Hours saved against risk',
      'The five that usually come first',
      'What to leave manual',
    ],
  ),
  post(
    'online-booking-no-shows',
    'Online booking that cuts no-shows',
    'booking',
    '2026-10-16',
    'Reminders, deposits and easy rescheduling: what reduces missed appointments in clinics and workshops, and what only annoys customers.',
    [
      'Why people do not come',
      'Reminders that work',
      'Deposits and cancellation rules',
      'Letting people move the booking',
    ],
  ),
  post(
    'website-cost-2027',
    'What a small business website costs in 2027',
    'websites',
    '2026-10-02',
    'From a one-page site to a booking system: what each level costs, what is included and where the price really goes.',
    [
      'Three levels of website',
      'What is in the price',
      'Running costs after launch',
      'How to compare offers',
    ],
  ),
  post(
    'spreadsheet-to-web-app',
    'When a spreadsheet should become a web app',
    'apps',
    '2026-09-18',
    'Several people editing one file, copies by email, formulas nobody dares to touch: signs that a small web app would pay for itself.',
    [
      'Signs the spreadsheet is too small',
      'What a web app changes',
      'What it costs',
      'Starting small',
    ],
  ),
]

const official = (name: string, ...domains: string[]): WatchedSource => ({
  name,
  domains,
  kind: 'official',
})
const expert = (name: string, ...domains: string[]): WatchedSource => ({
  name,
  domains,
  kind: 'expert',
})

/**
 * Companies, regulators and authors the research follows first. Official sources prove facts;
 * an expert's claim is a lead whose original must be found. Exact subdomains where the main
 * domain also hosts other people's pages.
 */
export const WATCHLIST: WatchedSource[] = [
  // AI and platforms
  official('OpenAI', 'openai.com'),
  official('Anthropic', 'anthropic.com', 'claude.com'),
  official(
    'Google',
    'blog.google',
    'deepmind.google',
    'developers.google.com',
    'support.google.com',
    'cloud.google.com',
    'status.search.google.com',
  ),
  official('Microsoft', 'microsoft.com'),
  official(
    'Meta and WhatsApp',
    'meta.com',
    'about.fb.com',
    'developers.facebook.com',
    'whatsapp.com',
    'whatsappbusiness.com',
  ),
  official('Amazon and AWS', 'aboutamazon.com', 'aws.amazon.com'),
  official('NVIDIA', 'nvidia.com'),
  // AI inside the tools a business already uses
  official('HubSpot', 'hubspot.com'),
  official('Salesforce', 'salesforce.com'),
  official('Attio', 'attio.com'),
  official('Shopify', 'shopify.com'),
  official('Stripe', 'stripe.com'),
  official('Cloudflare', 'cloudflare.com'),
  // Robots and devices
  official('Boston Dynamics', 'bostondynamics.com'),
  official('Figure', 'figure.ai'),
  official('Unitree', 'unitree.com'),
  official('International Federation of Robotics', 'ifr.org'),
  official('Connectivity Standards Alliance (Matter)', 'csa-iot.org'),
  official('Home Assistant', 'home-assistant.io'),
  // Rules
  official('European Union', 'europa.eu'),
  official('Spanish state (BOE, Agencia Tributaria, AEPD)', 'boe.es', 'gob.es', 'aepd.es'),

  // AI in practice
  expert('Simon Willison', 'simonwillison.net'),
  expert('Ethan Mollick', 'oneusefulthing.org'),
  expert('Andrej Karpathy', 'karpathy.ai', 'karpathy.bearblog.dev'),
  expert('Latent Space', 'latent.space'),
  expert('Jack Clark (Import AI)', 'importai.substack.com', 'jack-clark.net'),
  expert('Hamel Husain', 'hamel.dev'),
  // Sceptics, so that a topic is not built on vendors' enthusiasm alone
  expert('Arvind Narayanan and Sayash Kapoor', 'normaltech.ai'),
  expert('Gary Marcus', 'garymarcus.substack.com'),
  // Robots and devices
  expert('Rodney Brooks', 'rodneybrooks.com'),
  expert('Chris Paxton', 'itcanthink.substack.com'),
  expert('The Robot Report', 'therobotreport.com'),
  expert('IEEE Spectrum', 'spectrum.ieee.org'),
  expert('Matter Alpha', 'matteralpha.com'),
  // Websites, search, business
  expert('Barry Schwartz (Search Engine Roundtable)', 'seroundtable.com'),
  expert('Lily Ray', 'lilyraynyc.substack.com'),
  expert('Jakob Nielsen', 'jakobnielsenphd.substack.com'),
  expert('Ben Thompson (Stratechery)', 'stratechery.com'),
]

/** Pages the writer may link to besides the posts (by path; never typed by the model) */
export const PAGES = [
  { path: '/automation', title: 'AI and workflow automation for small businesses' },
  { path: '/booking', title: 'Online booking and payments' },
  { path: '/contact', title: 'Contact DemoCompany' },
]
