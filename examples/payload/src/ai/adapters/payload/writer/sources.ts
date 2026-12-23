import type { WatchedSource } from 'agent-site-blog-writer'

// What this blog follows. The audience and the directions are only the first values of
// Settings → AI → Article agent; the list of sources is used as it is here.

export const AUDIENCE =
  'Owners and managers of small and mid-sized businesses in Spain and Europe who decide whether to invest in AI and automation'

// New abilities, not new paperwork: the blog of a company that builds with AI
export const DIRECTIONS = [
  'AI agents that do real work in a company: new models, agent platforms, tool use, what can be automated now that could not a year ago',
  'Being found in AI search: Google AI Overviews and AI Mode, ChatGPT, Perplexity, Gemini; how sites get cited by them',
  'AI assistants that sell and support: on websites, in WhatsApp and other messengers, by voice',
  'AI inside the tools a business already uses: CRM, ERP, email, calendars, documents',
  'New ways to build websites and web apps with AI: speed, personalisation, interfaces that answer',
  'Robots and connected devices reaching small businesses, and how they connect to software',
]

// Topics that belong to the blogs of accountants, lawyers and consultants
export const AVOID = [
  'Tax, invoicing and accounting rules (e.g. VeriFactu, e-invoicing)',
  'Employment law, data protection paperwork and other general compliance',
  'Price changes of a tool, unless they change what can be built with it',
  'Laws, unless they are about AI itself and change what can be built or shown',
  'Generic marketing and social media advice',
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

// Exact subdomains where the main domain also hosts other people's pages (sites.google.com,
// substack.com). Authors were chosen by their feeds: active in the two months before
// 2026-12-21. A quiet blog only wastes searches.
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
