import React, { Component } from 'react'
import { Button } from '../../design-system'

interface AppErrorBoundaryState {
  error: Error | null
}

/**
 * 화면을 그리다 난 오류가 창 전체를 하얗게 만들지 않도록 최상위에서 잡는다.
 * 오류는 console로 남기고(Main 로그 파일에도 기록됨) 다시 불러오기 버튼을 보여 준다.
 */
export default class AppErrorBoundary extends Component<
  {
    children: React.ReactNode
    /** 메인 창이면 L자 틀(제목 표시줄·창 버튼 영역)과 같은 사이드바 색 바탕에 그린다 */
    shell?: boolean
  },
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('[AppErrorBoundary] render error:', error, info.componentStack)
  }

  render(): React.ReactNode {
    const { error } = this.state
    if (!error) return this.props.children

    const { shell = false } = this.props
    return (
      <div
        className={`flex min-h-screen items-center justify-center p-6 text-gray-800 dark:text-gray-100 ${
          shell ? 'bg-white dark:bg-gray-800' : 'bg-canvas dark:bg-gray-900'
        }`}
      >
        <div
          className={`w-full max-w-md rounded-2xl border border-gray-200 p-6 shadow-sm dark:border-gray-700 ${
            shell ? 'bg-canvas dark:bg-gray-900' : 'bg-white dark:bg-gray-800'
          }`}
        >
          <h1 className="text-base font-bold">화면을 그리는 중 문제가 생겼습니다</h1>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
            저장된 데이터는 그대로 있습니다. 다시 불러와도 같은 문제가 반복되면 설정 → 로그 폴더
            열기에서 로그 파일을 확인해 주세요.
          </p>
          <Button size="lg" fullWidth onClick={() => window.location.reload()} className="mt-4">
            다시 불러오기
          </Button>
        </div>
      </div>
    )
  }
}
