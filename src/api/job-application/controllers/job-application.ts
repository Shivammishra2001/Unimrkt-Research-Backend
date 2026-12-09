import { factories } from '@strapi/strapi';

interface FormidableFile {
  filepath: string;
  originalFilename?: string | null;
  newFilename?: string;
  mimetype?: string | null;
  size: number;
}

const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const RESUME_TYPES: Record<string, { mimes: string[]; magic: number[] }> = {
  '.pdf': { mimes: ['application/pdf'], magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  '.doc': { mimes: ['application/msword'], magic: [0xd0, 0xcf, 0x11, 0xe0] }, // OLE2
  '.docx': {
    mimes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    magic: [0x50, 0x4b, 0x03, 0x04], // ZIP
  },
};

/** Returns an error message, or null when the resume is an allowed PDF/DOC/DOCX within the size cap. */
async function checkResume(file: FormidableFile): Promise<string | null> {
  if (!file.size || file.size > MAX_RESUME_BYTES) return 'Resume must be a file under 5MB.';
  const name = (file.originalFilename || '').toLowerCase();
  const ext = Object.keys(RESUME_TYPES).find((e) => name.endsWith(e));
  if (!ext) return 'Resume must be a .pdf, .doc or .docx file.';
  const { mimes, magic } = RESUME_TYPES[ext];
  // Browsers/OSes occasionally send a generic type; the signature check below is the real gate.
  if (file.mimetype && !mimes.includes(file.mimetype) && file.mimetype !== 'application/octet-stream') {
    return 'Resume must be a .pdf, .doc or .docx file.';
  }
  const fs = await import('fs/promises');
  const handle = await fs.open(file.filepath, 'r');
  try {
    const buf = Buffer.alloc(magic.length);
    await handle.read(buf, 0, magic.length, 0);
    if (!magic.every((b, i) => buf[i] === b)) return 'Resume file content does not match its type.';
  } finally {
    await handle.close();
  }
  return null;
}

/**
 * Custom `create` — the base factory controller's `create()` (see
 * @strapi/core's collection-type controller) only ever reads
 * `ctx.request.body.data` and never touches `ctx.request.files` at all,
 * so it cannot handle this endpoint's multipart "data" + "files.resume"
 * submission (Figma node 924:23856's Resume/CV upload) out of the box.
 * Two fixes layered on top of the base behaviour:
 *
 * 1. koa-body's multipart parser (formidable v2, pinned by this
 *    project's @strapi/core) never JSON.parses the "data" field for a
 *    multipart request the way it does for a plain application/json
 *    body — it arrives as a raw string — so it's parsed by hand here
 *    before validating/sanitizing it, exactly as the base controller
 *    would if this were a JSON request.
 * 2. The uploaded resume is persisted via the upload plugin's own
 *    internal service (never a public /api/upload endpoint — that
 *    would let an anonymous caller attach files to arbitrary
 *    ref/refId/field combinations on ANY content type, a materially
 *    bigger public surface than this task asked for) and its resulting
 *    media id is merged into the entry's `data.resume` before creating
 *    it — the same "upload first, reference by id" flow the Strapi
 *    admin panel itself uses for every media field.
 */
export default factories.createCoreController('api::job-application.job-application', ({ strapi }) => ({
  async create(ctx) {
    const rawBody = ctx.request.body as { data?: unknown } | undefined;
    let parsedData: Record<string, unknown>;
    try {
      parsedData = typeof rawBody?.data === 'string' ? JSON.parse(rawBody.data) : ((rawBody?.data as Record<string, unknown>) ?? {});
    } catch {
      return ctx.badRequest('Invalid JSON in "data" field.');
    }
    if (typeof parsedData !== 'object' || parsedData === null) {
      return ctx.badRequest('Missing "data" payload in the request body.');
    }

    const files = (ctx.request as unknown as { files?: Record<string, FormidableFile | FormidableFile[]> }).files;
    const resumeFile = files?.['files.resume'];
    if (!resumeFile || Array.isArray(resumeFile)) {
      return ctx.badRequest('A single "files.resume" upload is required.');
    }

    // This endpoint is public and the upload lands in /uploads on the SAME origin as the site, so an
    // unrestricted file (.html/.svg/.js) would be a stored-XSS vector. Mirror the frontend's own limits
    // (views/work-with-us/JobApplicationModal.tsx: .pdf/.doc/.docx, 5MB) and check the file signature,
    // since both the extension and the client-sent MIME type are attacker-controlled.
    const resumeError = await checkResume(resumeFile);
    if (resumeError) {
      return ctx.badRequest(resumeError);
    }

    const [uploadedFile] = await strapi.plugin('upload').service('upload').upload({
      data: {},
      files: {
        filepath: resumeFile.filepath,
        originalFilename: resumeFile.originalFilename ?? resumeFile.newFilename ?? 'resume',
        mimetype: resumeFile.mimetype ?? 'application/octet-stream',
        size: resumeFile.size,
      },
    });

    (ctx.request.body as { data: Record<string, unknown> }).data = { ...parsedData, resume: uploadedFile.id };

    try {
      await this.validateQuery(ctx);
      const sanitizedQuery = await this.sanitizeQuery(ctx);
      const { body = {} } = ctx.request as { body?: { data?: unknown } };
      await this.validateInput(body.data, ctx);
      const sanitizedInputData = await this.sanitizeInput(body.data, ctx);
      // Matches @strapi/core's own collection-type create() exactly (see
      // node_modules/@strapi/core/dist/core-api/controller/collection-type.js)
      // — strapi.service(uid), not strapi.documents(uid), is what the base
      // controller actually calls.
      const entity = await strapi.service('api::job-application.job-application').create({
        ...sanitizedQuery,
        data: sanitizedInputData,
      });
      const sanitizedEntity = await this.sanitizeOutput(entity, ctx);
      ctx.status = 201;
      return this.transformResponse(sanitizedEntity);
    } catch (err) {
      // Don't leave an orphaned public file behind when the rest of the submission is rejected.
      await strapi.plugin('upload').service('upload').remove(uploadedFile).catch(() => undefined);
      throw err;
    }
  },
}));
