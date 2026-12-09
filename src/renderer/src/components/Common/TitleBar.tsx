import React from 'react'
import appLogo from '../../assets/app-logo.png'

/**
 * 메인 창 제목 표시줄(창 끌기 영역). Windows 제목 표시줄을 숨긴 자리에 투명하게 깔려 뒤의 App 루트(사이드바와 같은 색, L자 틀)가 보이고,
 * 오른쪽 위 창 버튼은 Main titleBarOverlay가 그린다. 화면 오류(AppErrorBoundary)가 나도 창을 옮길 수 있게 App 밖에 둔다.
 * 가운데 통합 검색(Common/CommandBar)은 화면 이동이 필요해 App이 그린다
 */
export default function TitleBar(): React.JSX.Element {
  return (
    <div className="app-drag fixed inset-x-0 top-0 z-30 flex h-[var(--title-bar-height)] select-none items-center gap-1.5 overflow-hidden pl-2">
      <img src={appLogo} alt="" draggable={false} className="h-4 w-4" />
      <span aria-hidden className="text-xs text-gray-500 dark:text-gray-400">
        Maple Income
      </span>
    </div>
  )
}
