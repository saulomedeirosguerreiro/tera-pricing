import js from '@eslint/js'
import prettierConfig from 'eslint-config-prettier'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  // src/types/database.ts é gerado por `supabase gen types` (Fase 1) — não é editado à mão.
  { ignores: ['dist', 'coverage', 'supabase/**', 'src/types/database.ts'] },
  // Código da aplicação (src/**): lint com informação de tipos, cobre tsconfig.app.json.
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommendedTypeChecked],
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/test/**', 'src/**/*.test.{ts,tsx}'],
    languageOptions: { globals: globals.node },
  },
  // Arquivos de configuração na raiz: lint sem informação de tipos (não pertencem a
  // tsconfig.app.json/tsconfig.node.json, então projectService não teria onde incluí-los).
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['vite.config.ts', 'eslint.config.js', 'commitlint.config.js'],
    languageOptions: { globals: globals.node },
  },
  prettierConfig,
)
