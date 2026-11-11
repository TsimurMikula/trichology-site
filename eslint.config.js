// @ts-check
import eslint from '@eslint/js';
import angular from 'angular-eslint';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Запрещённые способы обойти защиту Angular от XSS. */
const noXssBypass = [
  {
    selector: 'AssignmentExpression[left.property.name=/^(innerHTML|outerHTML)$/]',
    message: 'innerHTML / outerHTML запрещены: Angular экранирует вывод сам.',
  },
  {
    selector: 'CallExpression[callee.property.name=/^(bypassSecurityTrust.*|insertAdjacentHTML)$/]',
    message: 'Обход защиты Angular и insertAdjacentHTML запрещены.',
  },
  {
    selector: 'Identifier[name=/^bypassSecurityTrust/]',
    message: 'bypassSecurityTrust* запрещены.',
  },
];

const banImports = (message, ...groups) => ({
  'no-restricted-imports': ['error', { patterns: groups.map((group) => ({ group, message })) }],
});

export default tseslint.config(
  {
    ignores: [
      'mockup/**',
      'dist/**',
      '.angular/**',
      '.wrangler/**',
      'node_modules/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      'no-restricted-syntax': ['error', ...noXssBypass],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      // TypeScript (noPropertyAccessFromIndexSignature) требует скобки для env['X']
      '@typescript-eslint/dot-notation': ['error', { allowIndexSignaturePropertyAccess: true }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    // Сайт (Angular): не импортирует worker (общее — через domain)
    files: ['src/**/*.ts'],
    languageOptions: { globals: globals.browser },
    extends: [...angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      'no-restricted-syntax': [
        'error',
        ...noXssBypass,
        {
          selector: "Decorator[expression.callee.name='Component'] Property[key.name='styles']",
          message: 'Стили компонента — только в .css и токенах (stylelint)',
        },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'app', style: 'camelCase' },
      ],
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'app', style: 'kebab-case' },
      ],
      ...banImports('src не импортирует worker (общее — через domain)', [
        '**/worker/**',
        '**/worker',
      ]),
    },
  },
  {
    files: ['src/**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
    rules: {
      '@angular-eslint/template/no-inline-styles': 'error',
      'no-restricted-syntax': [
        'error',
        { selector: "BoundAttribute[name='innerHTML']", message: '[innerHTML] запрещён' },
      ],
    },
  },
  {
    // Сервер (Cloudflare Worker): ни Angular, ни src
    files: ['worker/**/*.ts'],
    languageOptions: { globals: globals.serviceworker },
    rules: banImports(
      'worker не импортирует Angular и src (общее — через domain)',
      ['@angular/*', '@angular/**'],
      ['**/src/app/**', '**/src/app', '**/src/main*'],
    ),
  },
  {
    // Логика магазина: чистый TypeScript, ни Angular, ни Cloudflare, ни DOM
    files: ['domain/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...noXssBypass,
        {
          selector: 'ImportExpression[source.value=/^(@angular|@cloudflare|cloudflare:|wrangler)/]',
          message: 'domain не знает про Angular и Cloudflare (динамический import тоже)',
        },
        {
          selector: 'MemberExpression[object.name="globalThis"]',
          message: 'domain не использует globalThis (DOM и среда выполнения)',
        },
      ],
      ...banImports(
        'domain ни от чего не зависит (ни Angular, ни Cloudflare, ни src / worker)',
        ['@angular/*', '@angular/**'],
        ['@cloudflare/*', '@cloudflare/**', 'cloudflare:*', 'wrangler'],
        ['**/src/**', '**/worker/**'],
      ),
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'sessionStorage'],
    },
  },
  {
    // В тестах после проверки длины допустим `!`
    files: ['**/*.test.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    files: ['scripts/**/*.mjs', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: ['**/*.html'],
    ...tseslint.configs.disableTypeChecked,
  },
);
