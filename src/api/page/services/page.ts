import { factories } from '@strapi/strapi';

/**
 * The single source of truth for `page`'s deep-populate shape — one
 * branch per dynamic-zone component. Never trust a caller-supplied
 * `populate` query string; the controller always forces this instead.
 */
export function buildPagePopulate() {
  return {
    seo: { populate: ['shareImage'] },
    blocks: {
      on: {
        'blocks.hero': { populate: { media: true, actions: true, sideMenu: { populate: { icon: true } } } },
        'blocks.content': { populate: { media: true } },
        'blocks.feature-grid': { populate: { items: { populate: { icon: true, link: true } } } },
        'blocks.testimonials': {
          populate: { testimonials: { populate: { avatar: true, companyLogo: true } } },
        },
        'blocks.cta': { populate: { actions: true, background: true } },
        'blocks.stats-band': { populate: { items: { populate: { image: true } } } },
        'blocks.service-band': { populate: { background: true, cta: true, items: { populate: { icon: true } } } },
        'blocks.industry-grid': {
          populate: { background: true, cta: true, items: { populate: { image: true } } },
        },
        'blocks.media-gallery': {
          populate: { actions: true, items: { populate: { media: true } } },
        },
        'blocks.faq': { populate: { background: true, items: true, cta: true } },
        'blocks.blog-teaser': {
          populate: { actions: true, posts: { populate: { image: true } } },
        },
        // items reuse blocks.feature-item (same icon+link populate as
        // blocks.feature-grid's items above).
        'blocks.why-choose-us': { populate: { items: { populate: { icon: true, link: true } } } },
        'blocks.process-steps': { populate: { steps: { populate: { icon: true } } } },
        'blocks.ecosystem-tabs': { populate: { background: true, tabs: { populate: { cards: true } } } },
        // Dedicated-page content (one block per page entry) — each mirrors
        // the populate of the single type it replaced.
        'page-content.our-company': {
          populate: {
            heroImage: true,
            heroCta: true,
            stats: true,
            aboutImage: true,
            insightsCards: { populate: { image: true, icon: true } },
            ecosystemCards: { populate: { image: true, icon: true } },
            valuesCards: { populate: { image: true, icon: true } },
            industriesCards: { populate: { image: true, icon: true } },
            blogBand: true,
            faqBand: { populate: { cta: true } },
            faqItems: true,
            finalCta: { populate: { action: true } },
            seo: { populate: { shareImage: true } },
          },
        },
        'page-content.work-with-us': {
          populate: {
            heroImage: true,
            heroCta: true,
            valuesCards: { populate: { image: true, icon: true } },
            benefitsImage: true,
            benefits: { populate: { image: true, icon: true } },
            jobs: true,
            journeySteps: { populate: { image: true, icon: true } },
            faqBand: { populate: { cta: true } },
            faqItems: true,
            finalCta: { populate: { action: true } },
            seo: { populate: { shareImage: true } },
          },
        },
        'page-content.case-study': {
          populate: {
            heroImage: true,
            heroCta: true,
            approachSteps: { populate: { image: true, icon: true } },
            testimonials: true,
            listingFaqItems: true,
            bottomCtaAction: true,
          },
        },
        'page-content.contact': {
          populate: {
            heroImage: true,
            heroCta: true,
            stats: true,
            offices: { populate: { image: true } },
            whyCards: { populate: { image: true, icon: true } },
            howSteps: { populate: { image: true, icon: true } },
            formImage: true,
            faqBand: { populate: { cta: true } },
            faqItems: true,
            finalCta: { populate: { action: true } },
            workWithUsCta: true,
            workWithUsImage: true,
            seo: { populate: { shareImage: true } },
          },
        },
        'page-content.our-team': {
          populate: { heroImage: true, bottomCtaAction: true, seo: { populate: { shareImage: true } } },
        },
        // /industries sections (Pages > Industries) — each one self-contained, images beside their text.
        'industries-page.hero': { populate: { image: true, primaryCta: true, secondaryCta: true } },
        'industries-page.intro': { populate: { image: true } },
        'industries-page.grid': { populate: { backgroundImage: true, cardFallbackImage: true } },
        'industries-page.beyond': { populate: { cards: { populate: { icon: true } } } },
        'industries-page.band': { populate: { backgroundImage: true, personImage: true, cta: true } },
        'industries-page.insights': { populate: { backgroundImage: true, cutoutImage: true, items: { populate: { icon: true } } } },
        'industries-page.cases': { populate: { cards: { populate: { icon: true } } } },
        'industries-page.reach': { populate: { stats: { populate: { icon: true } } } },
        'industries-page.process': { populate: { steps: { populate: { icon: true } } } },
        'industries-page.testimonials': { populate: { backgroundWavesImage: true, items: true } },
        'industries-page.faq': { populate: { cta: true, items: true } },
        'industries-page.about': { populate: '*' },
        'industries-page.final-cta': { populate: { image: true, action: true } },
        // /services sections (Pages > Services) — same one-component-per-section shape as /industries.
        'services-page.hero': { populate: { image: true, primaryCta: true, secondaryCta: true } },
        'services-page.intro': { populate: { image: true } },
        'services-page.showcase': { populate: '*' },
        'services-page.why': { populate: { stats: { populate: { icon: true } } } },
        'services-page.process': { populate: { steps: { populate: { icon: true } } } },
        'services-page.band': { populate: { personImage: true, cta: true } },
        'services-page.coverage': { populate: { cards: { populate: { icon: true } } } },
        'services-page.industries': { populate: '*' },
        'services-page.case-band': { populate: { cta: true, personImage: true, chartImage: true } },
        'services-page.testimonials': { populate: '*' },
        'services-page.faq': { populate: { cta: true, items: true } },
        'services-page.about': { populate: '*' },
        'services-page.final-cta': { populate: { image: true, action: true } },
        // /blogs listing + shared blog-post labels, and /gallery.
        'page-content.blog': {
          populate: {
            heroCta: true,
            heroImage: true,
            blogBand: true,
            faqBand: { populate: { cta: true } },
            faqItems: true,
            finalCta: { populate: { action: true } },
            seo: { populate: { shareImage: true } },
          },
        },
        'page-content.gallery': {
          populate: { heroImage: true, finalCta: { populate: { action: true } }, finalCtaImage: true, seo: { populate: { shareImage: true } } },
        },
        'page-content.privacy-policy': {
          populate: {
            heroImage: true,
            tocItems: true,
            lawfulPurposesList: true,
            lawfulBasisList: true,
            panelDataSourcesList: true,
            sections: true,
            seo: { populate: { shareImage: true } },
          },
        },
      },
    },
  };
}

export default factories.createCoreService('api::page.page');
