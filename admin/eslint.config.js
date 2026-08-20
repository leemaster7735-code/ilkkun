import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

/** PC 관리자 — 공통 규칙 + API 레이어 분산 방지(경고) */
export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ignores: ['dist/**', 'node_modules/**', 'public/**', 'scripts/**', '*.mjs', 'vite.config.ts'],
  },
  /** Service Worker — 브라우저 전역 */
  {
    files: ['sw.js'],
    languageOptions: {
      globals: {
        self: 'readonly',
        caches: 'readonly',
        fetch: 'readonly',
        Response: 'readonly',
        URL: 'readonly',
      },
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      /** 화면에서 베이스 URL 모듈을 직접 끌어오는 패턴을 줄이기 위한 힌트(신규 코드 위주) */
      'no-restricted-imports': [
        'warn',
        {
          paths: [
            {
              name: './services/api/getApiBaseUrl',
              message: '서비스 레이어 래퍼 또는 @ilkkun/api 경유를 검토하세요.',
            },
          ],
          patterns: [
            {
              group: ['**/services/api/getApiBaseUrl'],
              message: '가능하면 서비스 래퍼·@ilkkun/api 단일 레이어를 사용하세요.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/services/**/*.ts', '**/services/**/*.tsx'],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
);
