import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

/**
 * 모바일 웹 — 레거시 규모 때문에 코어 규칙 일부 완화(오류로 빌드 막지 않음).
 * 점진적으로 좁혀 가려면 services/features 등 폴더부터 오버레이 규칙 추가.
 */
export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'server/**',
      'android/**',
      'ios/**',
      'scripts/**',
      'public/**',
      'deploy/**',
      '*.mjs',
      'vite.config.ts',
    ],
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      /** ESLint 9 추천 — 재던지기 시 cause 요구; 기존 try/catch 패턴과 충돌 */
      'preserve-caught-error': 'off',
      /** 레거시 코드 호환 */
      'prefer-const': 'off',
      'no-useless-escape': 'off',
      'no-useless-assignment': 'off',
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/services/recruit/**', '**/services/recruit'],
              message:
                'services/recruit/ 레거시 폴더 import 금지. guinSlots/guinMhRows 또는 services/guin/·services/recruitMenu/ 모듈을 사용하세요.',
            },
          ],
        },
      ],
    },
  },
  /**
   * 구인 UI — god-module(guinMatchHelpers) 직접 참조 차단.
   * 허용: matchDetail/guinMatchDetailFacade·guinMatchTabFacade, 역할별 모듈.
   */
  {
    files: ['components/guin/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '../../services/guin/guinMatchHelpers',
              message:
                'components/guin: guinMatchHelpers 직접 import 금지. guinMatchDetailFacade, guinMatchTabFacade, guinSlots, guinMhRows, guinListCardState, guinMatchMap 을 사용하세요.',
            },
          ],
          patterns: [
            {
              group: ['**/services/guin/guinMatchHelpers', '**/guinMatchHelpers'],
              message:
                'components/guin: guinMatchHelpers 직접 import 금지. Facade 또는 guinSlots/guinMhRows/guinListCardState/guinMatchMap 으로 이전하세요.',
            },
          ],
        },
      ],
    },
  },
  /**
   * 구인 서비스 — guinMatchHelpers(삭제됨) 직접 참조 차단.
   */
  {
    files: ['services/guin/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: './guinMatchHelpers',
              message:
                'services/guin: guinMatchHelpers 직접 import 금지. guinSlots, guinMhRows, guinListCardState, guinMatchMap, guinMatchUi 를 사용하세요.',
            },
          ],
          patterns: [
            {
              group: ['**/services/guin/guinMatchHelpers', '**/guinMatchHelpers'],
              message:
                'services/guin: guinMatchHelpers 직접 import 금지. 역할별 모듈로 직접 import 하세요.',
            },
          ],
        },
      ],
    },
  },
);
