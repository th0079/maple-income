import { resolve } from 'path'
import { defineConfig } from 'vitest/config'

// 순수 로직(Main·Shared·Renderer utils) 단위 테스트 설정.
// TZ를 UTC로 고정해 KST가 아닌 환경에서만 드러나는 로컬 시간 의존 버그도 테스트에서 재현되게 한다.
export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve('src/shared'),
      '@renderer': resolve('src/renderer/src')
    }
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    // Vitest는 CSS import를 빈 문자열로 바꾼다. 디자인 시스템 테스트가 ?raw로 읽어 Tailwind로 컴파일하는
    // 스타일시트만 원문을 받게 한다 (src/renderer/src/design-system/designSystem.*.test.ts)
    css: {
      include: [
        /src[\\/]renderer[\\/]src[\\/]index\.css/,
        /design-system[\\/]theme\.css/,
        /design-system[\\/]themes\.css/,
        /tailwindcss[\\/]index\.css/
      ]
    },
    env: {
      TZ: 'UTC'
    }
  }
})
