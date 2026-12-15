/**
 * One-time migration: replaces the Home page's "Global Research Panel" `blocks.cta` with a `blocks.ecosystem-tabs`
 * block (2 tabs x 3 cards), in the same dynamic-zone position, on both the draft and the published Home row. The CTA's
 * background upload (photo or video) is carried over, and the old CTA rows are removed.
 *
 * Idempotent: a Home row that already has a `blocks.ecosystem-tabs` block is left untouched, so editor changes are never
 * overwritten. Direct row edits (no republish), so no unrelated draft edits go live with it.
 *
 * Run once per environment, AFTER the frontend that renders blocks.ecosystem-tabs is deployed:
 *   npm run seed:ecosystem-tabs
 */
import { compileStrapi, createStrapi } from '@strapi/strapi';
import { notifyRevalidate } from '../src/utils/revalidate';

type Icon = 'chart' | 'globe' | 'medical' | 'briefcase' | 'users' | 'map';
interface Card { tag: string; title: string; description: string; icon: Icon; linkUrl: string }

const TABS: { label: string; cards: Card[] }[] = [
  {
    label: 'Unimrkt Group',
    cards: [
      {
        tag: 'MARKET RESEARCH & CONSULTING',
        title: 'Unimrkt Research',
        description:
          'End-to-end quantitative, qualitative and B2B / consumer research that turns data from global markets into clear, decision-ready insight.',
        icon: 'chart',
        linkUrl: '/about',
      },
      {
        tag: 'LIFE SCIENCES & PHARMA',
        title: 'Healthcare',
        description:
          'Specialist research with physicians, KOLs, patients and allied healthcare professionals worldwide, built for life-sciences rigour.',
        icon: 'medical',
        linkUrl: '/industries',
      },
      {
        tag: 'TIER-1, 2 & 3 INDIA REACH',
        title: 'Bharat',
        description:
          'Hyper-local, multilingual coverage of Indian households, including rural and semi-urban respondents across states and socio-economic segments.',
        icon: 'map',
        linkUrl: '/contact',
      },
    ],
  },
  {
    label: "Unimrkt's Proprietary Panel",
    cards: [
      {
        tag: 'B2B & DECISION-MAKERS',
        title: 'Expert IQ',
        description:
          'Vetted C-suite executives, industry specialists and B2B decision-makers for high-precision qualitative and quantitative studies.',
        icon: 'briefcase',
        linkUrl: '/contact',
      },
      {
        tag: 'GLOBAL CONSUMER INSIGHTS',
        title: 'Opinion Edge',
        description:
          'Online consumer communities, rapid polling and verified multi-country survey reach for fast, reliable reads on what people think.',
        icon: 'globe',
        linkUrl: '/services',
      },
      {
        tag: 'CONSUMER & YOUTH PANEL',
        title: 'Scoop',
        description:
          'Deeply profiled, double-opted-in consumer respondents for fast-turnaround brand, media and product research.',
        icon: 'users',
        linkUrl: '/contact',
      },
    ],
  },
];

async function main() {
  const appContext = await compileStrapi();
  const strapi: any = await createStrapi(appContext).load();
  try {
    const knex = strapi.db.connection;
    const table = (uid: string): string => strapi.db.metadata.get(uid).tableName;
    const cmps = async (uid: string) => {
      const name = `${table(uid)}_cmps`;
      if (!(await knex.schema.hasTable(name))) throw new Error(`missing join table ${name} — is the new schema built and the CMS restarted?`);
      return name;
    };
    const pagesCmps = await cmps('api::page.page');
    const blockCmps = await cmps('blocks.ecosystem-tabs');
    const tabCmps = await cmps('blocks.ecosystem-tab');
    const ctaCmps = `${table('blocks.cta')}_cmps`;

    const homes = await knex(table('api::page.page')).where({ slug: 'home' }).select('id', 'published_at');
    let migrated = 0;
    for (const page of homes) {
      const joins = await knex(pagesCmps).where({ entity_id: page.id, field: 'blocks' });
      if (joins.some((j: any) => j.component_type === 'blocks.ecosystem-tabs')) continue;

      let target: { join: any; cta: any } | undefined;
      for (const j of joins.filter((x: any) => x.component_type === 'blocks.cta')) {
        const cta = await knex(table('blocks.cta')).where({ id: j.cmp_id }).first();
        if (cta && (cta.anchor_id === 'global-panel' || /global research panel/i.test(String(cta.heading ?? '')))) {
          target = { join: j, cta };
          break;
        }
      }
      if (!target) {
        // eslint-disable-next-line no-console
        console.log(`[ecosystem-tabs] home row ${page.id}: no Global Research Panel CTA found, skipped`);
        continue;
      }

      const block = await strapi.db.query('blocks.ecosystem-tabs').create({ data: { anchorId: 'global-panel' } });
      for (const [ti, tab] of TABS.entries()) {
        const tabRow = await strapi.db.query('blocks.ecosystem-tab').create({ data: { label: tab.label } });
        await knex(blockCmps).insert({ entity_id: block.id, cmp_id: tabRow.id, component_type: 'blocks.ecosystem-tab', field: 'tabs', order: ti + 1 });
        for (const [ci, card] of tab.cards.entries()) {
          const cardRow = await strapi.db.query('blocks.ecosystem-card').create({
            data: { ...card, linkLabel: 'EXPLORE', openInNewTab: false },
          });
          await knex(tabCmps).insert({ entity_id: tabRow.id, cmp_id: cardRow.id, component_type: 'blocks.ecosystem-card', field: 'cards', order: ci + 1 });
        }
      }

      // Carry the CTA's background upload over, then swap the dynamic-zone slot in place (same order).
      const bg = await knex('files_related_mph').where({ related_type: 'blocks.cta', related_id: target.cta.id, field: 'background' }).first();
      if (bg) {
        await knex('files_related_mph').insert({ file_id: bg.file_id, related_id: block.id, related_type: 'blocks.ecosystem-tabs', field: 'background', order: 1 });
      }
      await knex(pagesCmps).where({ id: target.join.id }).update({ cmp_id: block.id, component_type: 'blocks.ecosystem-tabs' });

      // Remove the old CTA: its action links, its media link, then the CTA row (its own join rows cascade).
      const links = await knex(ctaCmps).where({ entity_id: target.cta.id, component_type: 'shared.link' }).select('cmp_id');
      if (links.length) await knex(table('shared.link')).whereIn('id', links.map((l: any) => l.cmp_id)).del();
      await knex('files_related_mph').where({ related_type: 'blocks.cta', related_id: target.cta.id }).del();
      await knex(ctaCmps).where({ entity_id: target.cta.id }).del();
      await knex(table('blocks.cta')).where({ id: target.cta.id }).del();

      migrated += 1;
      // eslint-disable-next-line no-console
      console.log(`[ecosystem-tabs] home row ${page.id} (${page.published_at ? 'published' : 'draft'}): CTA ${target.cta.id} -> ecosystem-tabs ${block.id}${bg ? `, background file ${bg.file_id}` : ''}`);
    }
    if (migrated) {
      await notifyRevalidate('page-home');
      await notifyRevalidate('pages');
    }
    // eslint-disable-next-line no-console
    console.log(`[ecosystem-tabs] migrated ${migrated} of ${homes.length} home row(s)`);
  } finally {
    await strapi.destroy();
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    // eslint-disable-next-line no-console
    console.error('[ecosystem-tabs] failed:', err);
    process.exit(1);
  },
);
