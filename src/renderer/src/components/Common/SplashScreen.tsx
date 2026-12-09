import React, { useEffect, useState } from 'react'
import appLogo from '../../assets/app-logo.png'
import { Sparkles } from 'lucide-react'

interface SplashScreenProps {
  isLoading: boolean
  onFinish?: () => void
}

export default function SplashScreen({
  isLoading,
  onFinish
}: SplashScreenProps): React.JSX.Element | null {
  const [shouldRender, setShouldRender] = useState(true)
  const [isFadingOut, setIsFadingOut] = useState(false)
  const [statusText, setStatusText] = useState('데이터 불러오는 중...')

  useEffect(() => {
    const t1 = setTimeout(() => {
      setStatusText('보스 결정 및 캐릭터 정보 확인 중...')
    }, 800)

    return () => {
      clearTimeout(t1)
    }
  }, [])

  useEffect(() => {
    if (!isLoading) {
      setIsFadingOut(true)
      const timer = setTimeout(() => {
        setShouldRender(false)
        onFinish?.()
      }, 500)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [isLoading, onFinish])

  if (!shouldRender) return null

  return (
    <div
      data-covers-title-bar
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white text-gray-900 dark:bg-gray-800 dark:text-gray-100 select-none transition-opacity duration-500 ease-out ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* 배경 글로우 효과 */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-blue-500/10 dark:bg-blue-600/15 rounded-full blur-3xl pointer-events-none animate-pulse" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-amber-400/15 dark:bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

      {/* 중앙 로고 및 타이틀 */}
      <div className="relative z-10 flex flex-col items-center text-center px-4 animate-in fade-in zoom-in-95 duration-500">
        <div className="relative mb-6">
          <div className="w-24 h-24 rounded-3xl bg-canvas/90 border border-gray-200 shadow-xl shadow-gray-900/5 dark:bg-gray-900/80 dark:border-gray-700/80 dark:shadow-2xl dark:shadow-black/40 flex items-center justify-center p-4 backdrop-blur-xl relative group">
            <img
              src={appLogo}
              alt="Maple Income Logo"
              className="w-full h-full object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.12)] dark:drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)]"
            />
            {/* 회전하는 은은한 테두리 하이라이트 */}
            <div className="absolute -inset-0.5 rounded-3xl bg-gradient-to-r from-amber-400/25 via-blue-500/25 to-purple-500/25 dark:from-amber-500/30 dark:via-blue-500/30 dark:to-purple-500/30 -z-10 blur-xs" />
          </div>
          <div className="absolute -top-1 -right-1 flex h-4 w-4">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-4 w-4 bg-amber-500 items-center justify-center">
              <Sparkles size={9} className="text-amber-950" />
            </span>
          </div>
        </div>

        <h1 className="text-2xl font-black tracking-tight bg-gradient-to-r from-gray-900 via-gray-800 to-gray-600 dark:from-gray-50 dark:via-gray-100 dark:to-gray-300 bg-clip-text text-transparent">
          Maple Income
        </h1>
        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mt-1 mb-8">
          메이플스토리 주간 보스 정산 & 자산 관리
        </p>

        {/* 로딩 인디케이터 바 및 문구 */}
        <div className="w-56 flex flex-col items-center gap-3">
          <div className="w-full h-1.5 bg-gray-100 border border-gray-200 dark:bg-gray-900/90 dark:border-gray-700/60 rounded-full overflow-hidden relative">
            <div className="h-full bg-gradient-to-r from-blue-500 via-indigo-400 to-amber-400 rounded-full w-1/2 animate-[splash-indeterminate_1.5s_infinite_ease-in-out]" />
          </div>
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 tracking-wide">
            {statusText}
          </span>
        </div>
      </div>

      {/* 하단 버전/출처 표시 */}
      <div className="absolute bottom-6 flex flex-col items-center gap-0.5 opacity-70">
        <span className="text-[9px] text-gray-400 dark:text-gray-500">
          Powered by NEXON Open API
        </span>
      </div>

      {/* 커스텀 애니메이션 키프레임 인라인 스타일 */}
      <style>{`
        @keyframes splash-indeterminate {
          0% {
            transform: translateX(-100%) scaleX(0.5);
          }
          50% {
            transform: translateX(100%) scaleX(1);
          }
          100% {
            transform: translateX(300%) scaleX(0.5);
          }
        }
      `}</style>
    </div>
  )
}
