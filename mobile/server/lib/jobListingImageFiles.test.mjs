import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import {
  JOB_LISTINGS_UPLOAD_DIR,
  materializeJobListingMedia,
} from './jobListingImageFiles.mjs';

test('materializeJobListingMedia converts data URL to public path', async () => {
  const tinyPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const { row, changed } = await materializeJobListingMedia({
    id: 'st_test_1',
    storeMainPhoto: tinyPng,
    image: tinyPng,
  });
  assert.equal(changed, true);
  assert.match(String(row.storeMainPhoto), /^\/api\/uploads\/job-listings\//);
  assert.match(String(row.image), /^\/api\/uploads\/job-listings\//);
  const fileName = path.basename(String(row.storeMainPhoto));
  const abs = path.join(JOB_LISTINGS_UPLOAD_DIR, fileName);
  const stat = await fs.stat(abs);
  assert.ok(stat.size > 0);
  await fs.unlink(abs).catch(() => {});
  const imageName = path.basename(String(row.image));
  if (imageName !== fileName) {
    await fs.unlink(path.join(JOB_LISTINGS_UPLOAD_DIR, imageName)).catch(() => {});
  }
});
