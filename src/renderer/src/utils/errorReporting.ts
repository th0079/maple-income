import { DataNotLoadedError } from '../stores/storeGuards'
import { useNoticeStore } from '../stores/noticeStore'

const UNEXPECTED_ERROR_MESSAGE =
  '작업 중 오류가 발생했습니다. 설정 → 로그 폴더 열기에서 자세한 내용을 볼 수 있습니다.'

/**
 * 오류를 로그에 남기고 사용자에게 알린다. console 출력은 Main 로그 파일에도 남는다.
 * userMessage가 없으면 일반 오류 문구를 쓴다.
 */
export function reportError(context: string, error: unknown, userMessage?: string): void {
  if (error instanceof DataNotLoadedError) {
    useNoticeStore.getState().pushNotice(error.message, 'info')
    return
  }
  console.error(`[${context}]`, error)
  useNoticeStore.getState().pushNotice(userMessage ?? UNEXPECTED_ERROR_MESSAGE)
}

/** 저장이 실패했을 때. 화면 상태는 그대로 두므로 다음 저장 때 다시 시도된다 */
export function reportPersistError(error: unknown): void {
  reportError('persist', error, '저장에 실패했습니다. 잠시 후 다시 시도해 주세요.')
}
