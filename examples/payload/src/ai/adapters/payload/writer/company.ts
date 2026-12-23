import type { Payload } from 'payload'

/** The company in one line: replace with yours (or read it from a global of the site) */
const INTRO =
  'DemoCompany. Websites, online booking and AI automation for small service businesses.'

/**
 * What the company does, read from the site itself: services and automations are kept up to
 * date there anyway, so the agent needs nothing filled in by hand.
 */
export async function companyProfile(payload: Payload): Promise<string> {
  const [services, automations] = await Promise.all([
    payload.find({ collection: 'services', locale: 'en', depth: 0, pagination: false }),
    payload.find({ collection: 'automations', locale: 'en', depth: 0, pagination: false }),
  ])
  return [
    INTRO,
    services.docs.length > 0 &&
      `Services: ${services.docs.map((service) => `${service.name} (${service.heading})`).join('; ')}.`,
    automations.docs.length > 0 &&
      `Automations it builds: ${automations.docs.map((item) => item.name).join('; ')}.`,
  ]
    .filter(Boolean)
    .join('\n')
}
