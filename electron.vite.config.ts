import { resolve } from 'path'
import { defineConfig, loadEnv } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'fs'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf-8'))

  const isDev = mode === 'development'
  const devUrl = env.VITE_SUPABASE_DEV_URL || process.env.VITE_SUPABASE_DEV_URL || ''
  const devAnonKey = env.VITE_SUPABASE_DEV_ANON_KEY || process.env.VITE_SUPABASE_DEV_ANON_KEY || ''
  const hasDevCloud = isDev && Boolean(devUrl && devAnonKey)

  const supabaseUrl = hasDevCloud
    ? devUrl
    : env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
  const supabaseAnonKey = hasDevCloud
    ? devAnonKey
    : env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''

  return {
    main: {
      define: {
        __SUPABASE_URL__: JSON.stringify(supabaseUrl),
        __SUPABASE_ANON_KEY__: JSON.stringify(supabaseAnonKey),
        __IS_DEV_CLOUD__: JSON.stringify(hasDevCloud)
      },
      resolve: {
        alias: {
          '@shared': resolve('src/shared')
        }
      }
    },
    preload: {
      resolve: {
        alias: {
          '@shared': resolve('src/shared')
        }
      }
    },
    renderer: {
      define: {
        __APP_VERSION__: JSON.stringify(pkg.version),
        __SUPABASE_URL__: JSON.stringify(supabaseUrl),
        __SUPABASE_ANON_KEY__: JSON.stringify(supabaseAnonKey),
        __IS_DEV_CLOUD__: JSON.stringify(hasDevCloud)
      },
      resolve: {
        alias: {
          '@renderer': resolve('src/renderer/src'),
          '@shared': resolve('src/shared')
        }
      },
      plugins: [react(), tailwindcss()]
    }
  }
})
