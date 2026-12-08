import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'

const unusedVars = ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }]

export default [
  { ignores: ['dist/**', 'src-tauri/**'] },
  {
    ...js.configs.recommended,
    files: ['**/*.{js,jsx,mjs}'],
  },
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'no-unused-vars': unusedVars,
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  // Release scripts and the root config files run in Node. Their console.log
  // is the command's output, so no-console stays an app-only rule.
  {
    files: ['scripts/**/*.mjs', '*.config.js', 'config/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      'no-unused-vars': unusedVars,
    },
  },
]
