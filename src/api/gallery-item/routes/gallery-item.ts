import { factories } from '@strapi/strapi';

// Draft reads (?status=draft) are limited to full-access API tokens, same as blog/service/industry/page —
// without the policy the public role can list unpublished entries.
export default factories.createCoreRouter('api::gallery-item.gallery-item', {
  config: {
    find: { policies: ['global::is-preview-allowed'] },
    findOne: { policies: ['global::is-preview-allowed'] },
  },
});
