/**
 * Adds the Singapore office as the 4th Contact page office (draft and published rows alike), after the existing ones.
 * Idempotent: a contact row that already has an office whose name mentions Singapore is left untouched, so editor
 * changes are never overwritten. Direct row insert (no republish, so no unrelated draft edits go live).
 *
 * Run once per environment:  npm run seed:singapore-office
 */
import { compileStrapi, createStrapi } from '@strapi/strapi';
import { notifyRevalidate } from '../src/utils/revalidate';

const SINGAPORE = {
  name: 'Singapore Office',
  address: '101 Cecil Street, #09-08, Tong Eng Building, Singapore 069533',
  email: 'sales@unimrkt.com',
  // The international sales line the USA and UK offices already list; editors can change it in Strapi.
  phone: '+1.646.712.9302',
  featured: false,
  // Tong Eng Building, Cecil Street (CBD).
  mapLatitude: 1.2806,
  mapLongitude: 103.8495,
  mapLabel: 'Singapore Office',
};

const JOIN_TABLE = 'components_page_content_contacts_cmps';

async function main() {
  const appContext = await compileStrapi();
  const strapi: any = await createStrapi(appContext).load();
  try {
    const knex = strapi.db.connection;
    const contacts = await strapi.db.query('page-content.contact').findMany({ populate: { offices: true } });
    let added = 0;
    for (const contact of contacts) {
      const offices: { name?: string }[] = contact.offices ?? [];
      if (offices.some((o) => /singapore/i.test(String(o.name ?? '')))) continue;
      const office = await strapi.db.query('contact.office-location').create({ data: SINGAPORE });
      const last = await knex(JOIN_TABLE).where({ entity_id: contact.id, field: 'offices' }).max({ max: 'order' }).first();
      await knex(JOIN_TABLE).insert({
        entity_id: contact.id,
        cmp_id: office.id,
        component_type: 'contact.office-location',
        field: 'offices',
        order: Number(last?.max ?? 0) + 1,
      });
      added += 1;
    }
    if (added) {
      await notifyRevalidate('pages');
      await notifyRevalidate('page-contact');
    }
    // eslint-disable-next-line no-console
    console.log(`[singapore-office] added to ${added} of ${contacts.length} contact row(s)`);
  } finally {
    await strapi.destroy();
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    // eslint-disable-next-line no-console
    console.error('[singapore-office] failed:', err);
    process.exit(1);
  },
);
