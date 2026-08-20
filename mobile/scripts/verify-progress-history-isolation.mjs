#!/usr/bin/env node
/**
 * 통합 진행내역(ProgressHistory*) 레거시 파일이 다시 생기지 않았는지 검사.
 *
 *   node scripts/verify-progress-history-isolation.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const FORBIDDEN_PATHS = [
  'components/mobile/views/ProgressHistoryView.tsx',
  'components/mobile/views/ProgressHistoryListRow.tsx',
  'components/mobile/views/ProgressHistoryFilter.tsx',
  'components/mobile/views/SubPageViewMatchHistory.tsx',
  'components/mobile/views/MatchHistoryLegacyRedirect.tsx',
  'services/progress/progressHistoryFetch.ts',
  'services/progress/progressHistoryPrep.ts',
  'services/progress/progressHistoryRowKind.ts',
  'services/progress/progressJobsLiveSync.ts',
  'services/progress/progressHistoryRules.ts',
  'services/progress/progressMatchHistory.ts',
  'services/matchHistory/compactMatchHistoryItems.ts',
];

const violations = FORBIDDEN_PATHS.filter((rel) =>
  fs.existsSync(path.join(root, rel.replace(/\//g, path.sep))),
);

if (violations.length) {
  console.error('[verify-progress-history-isolation] FAILED — legacy files still present:');
  for (const v of violations) console.error(`  ${v}`);
  process.exit(1);
}

console.log('[verify-progress-history-isolation] OK');
