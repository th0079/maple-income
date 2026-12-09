import React, { useEffect, useState } from 'react'
import {
  Code2,
  Coffee,
  Database,
  HeartHandshake,
  Info,
  Mail,
  Scale,
  ShieldCheck,
  Sparkles,
  X
} from 'lucide-react'
import { Button, IconButton } from '../../design-system'
// 카카오페이 송금코드 QR (송금 링크는 PC 브라우저에서 열리지 않아 휴대폰으로 찍는 QR을 보여 준다)
import donationQr from '../../assets/donation-kakaopay-qr.png'

declare const __APP_VERSION__: string

export interface ProgramInfoModalProps {
  onClose: () => void
}

/**
 * 프로그램 안내 및 법적 고지 팝업 모달
 * - 팬메이드(Fan-made) 프로젝트 안내
 * - 넥슨 Open API 이용 및 공식 표기 가이드 준수
 * - 데이터 출처 및 계산 기준 안내
 * - 로컬 중심 데이터 저장 방식 및 프라이버시 보호
 * - 법적 고지 및 면책 조항
 */
export default function ProgramInfoModal({ onClose }: ProgramInfoModalProps): React.JSX.Element {
  const [showDonationQr, setShowDonationQr] = useState(false)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="dark w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/95 shadow-2xl text-slate-200"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="program-info-title"
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800/90 px-6 py-4 shrink-0 bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-500/15 p-2.5 text-blue-400 ring-1 ring-blue-500/30">
              <Info size={20} />
            </div>
            <div className="flex items-center gap-2">
              <h3 id="program-info-title" className="text-sm font-bold text-slate-100">
                프로그램 안내 및 법적 고지
              </h3>
              {typeof __APP_VERSION__ !== 'undefined' && (
                <span className="text-[11px] font-mono text-slate-400">v{__APP_VERSION__}</span>
              )}
            </div>
          </div>
          <IconButton
            icon={X}
            tone="dark"
            size="xs"
            iconSize={16}
            aria-label="닫기"
            onClick={onClose}
          />
        </div>

        {/* 본문 스크롤 영역 */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs">
          {/* 1. 비공식 팬메이드 안내 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-100 text-xs">
                <HeartHandshake size={15} className="text-pink-400" />
                <span>비공식 팬메이드(Fan-made) 프로젝트</span>
              </div>
              <span className="rounded bg-pink-500/10 border border-pink-500/20 px-1.5 py-0.5 text-[10px] text-pink-300 font-medium">
                무료 프로젝트
              </span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              <strong>Maple Income</strong>은 (주)넥슨코리아의 공식 프로그램이 아니며,
              메이플스토리를 플레이하는 유저들의 편의를 돕기 위해 무료로 제작된{' '}
              <strong>비공식 팬메이드(Fan-made) 프로젝트</strong>입니다.
            </p>
            <div className="rounded-lg bg-slate-900/80 p-2.5 border border-slate-800/80 text-[11px] text-slate-400 leading-normal">
              &apos;메이플스토리(MapleStory)&apos; 및 게임 관련 모든 텍스트, 이미지, 로고, 상표,
              음악, 캐릭터 디자인 등의 일체 지적재산권은{' '}
              <strong>(주)넥슨코리아(NEXON Korea Corp.)</strong>에 귀속됩니다.
            </div>
          </div>

          {/* 2. 넥슨 Open API 이용 & 라이선스 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-100 text-xs">
                <Code2 size={15} className="text-emerald-400" />
                <span>NEXON Open API 이용 및 정책 준수</span>
              </div>
              <span className="rounded bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300 font-mono">
                Data based on NEXON Open API
              </span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              본 애플리케이션은 (주)넥슨코리아가 공식 제공하는 <strong>NEXON Open API</strong>를
              통해 캐릭터 기본 정보, 장비, 세트 효과, 심볼, 유니온, 스케줄러 동기화 정보를 안전하게
              조회합니다.
            </p>
            <ul className="list-disc list-inside space-y-1 text-[11.5px] text-slate-400 pl-1">
              <li>
                사용자가 입력한 <strong className="text-slate-300">Nexon API Key</strong>는 개인
                PC의 로컬 환경에만 보관되며, 넥슨 공식 API 서버(
                <span className="font-mono text-emerald-400">open.api.nexon.co.kr</span>) 외 외부
                서버로 일체 전송되지 않습니다.
              </li>
              <li>
                넥슨 Open API 운영 정책 및 호출 제한(Rate Limit)을 철저히 준수하여 계정 안전성을
                보장합니다.
              </li>
              <li>
                앱 기본 글꼴인 <strong className="text-slate-300">메이플스토리 서체</strong>의 지적
                재산권을 포함한 모든 권리는 (주)넥슨코리아에 있습니다.
              </li>
            </ul>
          </div>

          {/* 3. 데이터 출처 및 계산 기준 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-100 text-xs">
                <Database size={15} className="text-amber-400" />
                <span>데이터 출처 및 기준 안내</span>
              </div>
              <span className="rounded bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300 font-medium">
                인게임 & 공지 기반
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11.5px]">
              <div className="rounded-lg bg-slate-900/80 p-2.5 border border-slate-800/80">
                <span className="font-semibold text-slate-200 block mb-1">
                  보스 결정석 및 수익 산정
                </span>
                <span className="text-slate-400 leading-normal block">
                  메이플스토리 공식 업데이트 공지사항 및 인게임 시스템의 최신 결정 가격, 주간 12개
                  캐릭터 제한, 메이플 ID별 90개 최적 판매 한도를 100% 정합성으로 반영합니다.
                </span>
              </div>
              <div className="rounded-lg bg-slate-900/80 p-2.5 border border-slate-800/80">
                <span className="font-semibold text-slate-200 block mb-1">
                  인게임 스케줄러 동기화
                </span>
                <span className="text-slate-400 leading-normal block">
                  넥슨 메이플 스케줄러 API 연동을 통해 인게임에서 등록한 보스 목록 및 처치 상태를
                  실시간으로 가져옵니다.
                </span>
              </div>
            </div>
          </div>

          {/* 4. 데이터 저장 방식 및 프라이버시 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-100 text-xs">
                <ShieldCheck size={15} className="text-blue-400" />
                <span>로컬 중심 데이터 저장 & 프라이버시 보호</span>
              </div>
              <span className="rounded bg-blue-500/10 border border-blue-500/20 px-1.5 py-0.5 text-[10px] text-blue-300 font-medium">
                로컬 단독 저장
              </span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              사용자의 모든 소중한 데이터는 오직 사용자의 컴퓨터 내부(SQLite DB 및 LocalStorage)에만
              안전하게 보관됩니다.
            </p>
            <div className="space-y-1.5 text-[11.5px] text-slate-400">
              <div className="flex items-start gap-2">
                <span className="text-blue-400 font-bold">✓</span>
                <span>
                  <strong className="text-slate-300">무단 수집/추적 배제:</strong> 분석 서버나
                  텔레메트리(Telemetry)를 탑재하지 않으며, 어떠한 개인 식별 정보도 수집하지
                  않습니다.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-blue-400 font-bold">✓</span>
                <span>
                  <strong className="text-slate-300">로컬 백업 지원:</strong> 필요 시 설정의 데이터
                  백업 기능을 통해 안전하게 JSON 파일로 내보내고 언제든지 복원할 수 있습니다.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-blue-400 font-bold">✓</span>
                <span>
                  <strong className="text-slate-300">오프라인 지원:</strong> 인터넷 연결 없이도
                  로컬에 보관된 캐릭터·보스 기록·가계부 내역을 열람하고 편집할 수 있습니다. 넥슨 API
                  조회와 캐릭터·아이템 이미지는 인터넷 연결이 필요합니다.
                </span>
              </div>
            </div>
          </div>

          {/* 5. 법적 고지 및 면책 사항 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-100 text-xs">
                <Scale size={15} className="text-slate-400" />
                <span>법적 고지 및 면책 사항 (Legal Disclaimer)</span>
              </div>
            </div>
            <div className="text-[11px] text-slate-400 space-y-1.5 leading-relaxed bg-slate-900/60 p-3 rounded-lg border border-slate-800/80">
              <p>
                본 소프트웨어는 &apos;있는 그대로(AS-IS)&apos; 무상으로 제공되며, 소프트웨어의
                사용으로 인해 발생하는 데이터 오류, 유실 또는 게임 내 환경 변화에 따른 직·간접적인
                손해에 대해 개발자는 법적 책임을 지지 않습니다.
              </p>
              <p>
                넥슨(NEXON)의 게임 패치, 결정석 시스템 개편, API 점검 및 이용 약관 변경에 따라 일부
                기능이 예고 없이 변경되거나 중단될 수 있습니다.
              </p>
            </div>
          </div>

          {/* 6. 문의 및 피드백 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-100 text-xs">
                <Mail size={15} className="text-blue-400" />
                <span>문의 및 피드백 (Support & Contact)</span>
              </div>
              <span className="rounded bg-blue-500/10 border border-blue-500/20 px-1.5 py-0.5 text-[10px] text-blue-300 font-mono">
                Contact
              </span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              버그 제보, 기능 건의 및 문의사항은 아래 이메일로 보내주시면 빠르게 확인하겠습니다.
            </p>
            <div className="flex items-center justify-between rounded-lg bg-slate-900/80 px-3 py-2 border border-slate-800/80 text-[11.5px]">
              <span className="font-mono text-blue-400 select-all font-medium">
                mapleincome@gmail.com
              </span>
              <a
                href="mailto:mapleincome@gmail.com"
                className="text-slate-400 hover:text-slate-200 underline text-xs"
              >
                메일 보내기
              </a>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-900/80 px-3 py-2 border border-slate-800/80 text-[11.5px]">
              <span className="flex items-center gap-1.5 font-medium text-slate-200">
                <Coffee size={13} className="text-yellow-400" />
                카카오페이 후원
              </span>
              <button
                type="button"
                aria-expanded={showDonationQr}
                onClick={() => setShowDonationQr((open) => !open)}
                data-donation-toggle
                className="rounded-md bg-yellow-400 px-2.5 py-1 text-xs font-semibold text-slate-900 hover:bg-yellow-300"
              >
                {showDonationQr ? '닫기' : '후원하기'}
              </button>
            </div>
            {showDonationQr && (
              <img
                src={donationQr}
                alt="카카오페이 송금 QR"
                data-donation-qr
                className="mx-auto w-56 rounded-lg"
              />
            )}
          </div>
        </div>

        {/* 푸터 */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-800/90 bg-slate-950/60 px-6 py-3.5 shrink-0">
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <Sparkles size={12} className="text-blue-400" />
            <span>Maple Income · Fan-made for Maplestory players</span>
          </div>

          <Button variant="outline" tone="dark" onClick={onClose}>
            닫기
          </Button>
        </div>
      </div>
    </div>
  )
}
