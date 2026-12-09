import log from 'electron-log/main'

/**
 * Main 프로세스 로거. 운영 빌드에서도 userData/logs/main.log 파일에 남긴다.
 * Renderer의 console 출력도 같은 파일에 모은다 (spyRendererConsole).
 * 모듈을 처음 불러올 때 설정하므로, 창을 만들기 전에 import되어야 한다 (main/index.ts가 먼저 불러온다).
 */
log.transports.file.level = 'info'
log.transports.file.maxSize = 5 * 1024 * 1024
// Renderer 쪽 electron-log API는 쓰지 않으므로 페이지에 preload를 넣지 않는다 (console 수집은 preload 없이 동작)
log.initialize({ preload: false, spyRendererConsole: true })

export type ScopedLogger = ReturnType<typeof log.scope>

/** 모듈 이름을 붙인 로거 (예: createLogger('resetScheduler')) */
export function createLogger(scope: string): ScopedLogger {
  return log.scope(scope)
}

export function getLogFilePath(): string {
  return log.transports.file.getFile().path
}

export default log
