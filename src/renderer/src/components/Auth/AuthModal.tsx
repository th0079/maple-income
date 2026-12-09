import React, { useEffect, useState } from 'react'
import { useAuthStore } from '../../stores/authStore'
import { useShallow } from 'zustand/react/shallow'
import { X, LogIn, UserPlus, Lock, Mail, AlertCircle, Loader2, Cloud } from 'lucide-react'
import { IconButton } from '../../design-system'

export default function AuthModal(): React.ReactElement | null {
  const {
    isAuthModalOpen,
    closeAuthModal,
    authModalMode,
    openAuthModal,
    signIn,
    signUp,
    isSubmitting,
    authError,
    isConfigured
  } = useAuthStore(
    useShallow((state) => ({
      isAuthModalOpen: state.isAuthModalOpen,
      closeAuthModal: state.closeAuthModal,
      authModalMode: state.authModalMode,
      openAuthModal: state.openAuthModal,
      signIn: state.signIn,
      signUp: state.signUp,
      isSubmitting: state.isSubmitting,
      authError: state.authError,
      isConfigured: state.isConfigured
    }))
  )

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  const [signUpSuccessMessage, setSignUpSuccessMessage] = useState<string | null>(null)

  // 모달은 닫혀도 마운트 상태로 남으므로, 열리거나 로그인/회원가입 탭이 바뀔 때 입력값을 초기화한다
  useEffect(() => {
    if (!isAuthModalOpen) return
    setEmail('')
    setPassword('')
    setConfirmPassword('')
    setValidationError(null)
    setSignUpSuccessMessage(null)
  }, [isAuthModalOpen, authModalMode])

  if (!isAuthModalOpen) return null

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setValidationError(null)
    setSignUpSuccessMessage(null)

    if (!email.trim() || !password.trim()) {
      setValidationError('이메일과 비밀번호를 모두 입력해 주세요.')
      return
    }

    if (authModalMode === 'signup') {
      if (password.length < 6) {
        setValidationError('비밀번호는 최소 6자 이상이어야 합니다.')
        return
      }
      if (password !== confirmPassword) {
        setValidationError('비밀번호가 일치하지 않습니다.')
        return
      }

      const res = await signUp(email, password)
      if (res.success && !res.error) {
        setSignUpSuccessMessage('회원가입이 완료되었습니다! 로그인 상태로 전환됩니다.')
      }
    } else {
      await signIn(email, password)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-md bg-slate-900/95 border border-slate-700/70 rounded-2xl shadow-2xl overflow-hidden p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-100">
                {authModalMode === 'login' ? '클라우드 로그인' : '회원가입'}
              </h2>
              <p className="text-xs text-slate-400">
                어디서나 안전하게 데이터를 동기화하고 백업하세요
              </p>
            </div>
          </div>
          <IconButton
            icon={X}
            tone="dark"
            iconSize={20}
            aria-label="닫기"
            onClick={closeAuthModal}
          />
        </div>

        {/* 클라우드 미설정 안내 */}
        {!isConfigured && (
          <div className="mt-4 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
            <p>
              클라우드 연동 정보가 등록되어 있지 않습니다. <br />
              <span className="font-semibold">.env</span> 파일에{' '}
              <code className="text-amber-200">VITE_SUPABASE_URL</code>과{' '}
              <code className="text-amber-200">VITE_SUPABASE_ANON_KEY</code>를 설정해 주세요.
            </p>
          </div>
        )}

        {/* Mode Switch Tabs */}
        <div className="flex bg-slate-950/60 p-1 rounded-xl border border-slate-800 my-5">
          <button
            type="button"
            onClick={() => {
              setValidationError(null)
              openAuthModal('login')
            }}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              authModalMode === 'login'
                ? 'bg-slate-800 text-amber-400 shadow-sm border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            로그인
          </button>
          <button
            type="button"
            onClick={() => {
              setValidationError(null)
              openAuthModal('signup')
            }}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              authModalMode === 'signup'
                ? 'bg-slate-800 text-amber-400 shadow-sm border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            회원가입
          </button>
        </div>

        {/* Error / Success Messages */}
        {(authError || validationError) && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{authError || validationError}</span>
          </div>
        )}

        {signUpSuccessMessage && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
            <span>{signUpSuccessMessage}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">이메일 주소</label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@maple.com"
                required
                className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500/70 focus:ring-1 focus:ring-amber-500/50 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">비밀번호</label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6자 이상 입력"
                required
                className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500/70 focus:ring-1 focus:ring-amber-500/50 transition-colors"
              />
            </div>
          </div>

          {authModalMode === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                비밀번호 확인
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="비밀번호 다시 입력"
                  required
                  className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500/70 focus:ring-1 focus:ring-amber-500/50 transition-colors"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !isConfigured}
            className="w-full mt-2 py-3 px-4 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-sm rounded-xl shadow-lg shadow-amber-500/20 transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>처리 중...</span>
              </>
            ) : authModalMode === 'login' ? (
              <>
                <LogIn className="w-4 h-4" />
                <span>로그인</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>계정 생성하기</span>
              </>
            )}
          </button>
        </form>

        {/* Footer info */}
        <div className="mt-5 pt-4 border-t border-slate-800/80 text-center">
          <p className="text-[11px] text-slate-400 leading-relaxed">
            로그인하면 캐릭터 설정, 주간 보스 체크, 가계부 데이터를 클라우드에 저장해 다른 기기에서
            이어서 사용할 수 있습니다. 넥슨 API 키는 클라우드에 저장되지 않습니다.
          </p>
        </div>
      </div>
    </div>
  )
}
