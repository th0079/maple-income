import { defineConfig } from 'eslint/config'
import tseslint from '@electron-toolkit/eslint-config-ts'
import eslintConfigPrettier from '@electron-toolkit/eslint-config-prettier'
import eslintPluginReact from 'eslint-plugin-react'
import eslintPluginReactHooks from 'eslint-plugin-react-hooks'
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh'

export default defineConfig(
  {
    ignores: [
      '**/node_modules',
      '**/dist',
      '**/out',
      'scripts/e2e/.output',
      'scripts/pages/.output'
    ]
  },
  tseslint.configs.recommended,
  eslintPluginReact.configs.flat.recommended,
  eslintPluginReact.configs.flat['jsx-runtime'],
  {
    settings: {
      react: {
        version: 'detect'
      }
    }
  },
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    plugins: {
      'react-hooks': eslintPluginReactHooks,
      'react-refresh': eslintPluginReactRefresh
    },
    rules: {
      ...eslintPluginReactHooks.configs.recommended.rules,
      'react-hooks/set-state-in-effect': 'off',
      ...eslintPluginReactRefresh.configs.vite.rules
    }
  },
  {
    files: ['scripts/**/*.{js,cjs,mjs}'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      'no-useless-escape': 'off'
    }
  },
  {
    files: [
      'src/renderer/src/components/CharacterSpec/HexaMatrix.tsx',
      'src/renderer/src/components/CharacterSpec/VMatrix.tsx',
      'src/renderer/src/utils/cachedSkillIcon.ts'
    ],
    rules: {
      'react-hooks/set-state-in-effect': 'off'
    }
  },
  {
    files: [
      'src/renderer/src/App.tsx',
      'src/renderer/src/components/CharacterHistory/CharacterHistoryPage.tsx',
      'src/renderer/src/components/DropItemSettings/index.tsx',
      'src/renderer/src/utils/cachedSkillIcon.ts'
    ],
    rules: {
      'react-hooks/exhaustive-deps': 'off'
    }
  },
  eslintConfigPrettier,
  {
    rules: {
      'prettier/prettier': ['error', { endOfLine: 'lf' }]
    }
  }
)
