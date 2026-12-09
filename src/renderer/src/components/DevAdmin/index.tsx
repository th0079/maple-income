import React, { useState } from 'react'
import { Clock, Database, FileSpreadsheet, Layers, ShieldAlert, Sparkles } from 'lucide-react'
import PageHeader from '../Common/PageHeader'
import NoticePatchManager from './NoticePatchManager'

type AdminTab = 'notices' | 'system'

export default function DevAdmin(): React.JSX.Element {
  const [currentTab, setCurrentTab] = useState<AdminTab>('notices')

  return (
    <div className="min-h-full space-y-6 p-6">
      {/* 관리자 헤더 */}
      <PageHeader
        icon={ShieldAlert}
        title="개발자 관리자 (Dev Admin)"
        description="개발 환경(DEV) 전용 메이플 공지 분석, 데이터 자동 패치 및 시스템 제어 도구"
        tone="violet"
        actions={
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-violet-300 bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700 dark:border-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
              <span className="h-2 w-2 rounded-full bg-violet-500 animate-pulse" />
              DEV MODE ONLY
            </span>
          </div>
        }
      />

      {/* 탭 네비게이션 */}
      <div className="flex items-center gap-2 border-b border-gray-200 dark:border-gray-700">
        <button
          type="button"
          onClick={() => setCurrentTab('notices')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
            currentTab === 'notices'
              ? 'border-violet-600 text-violet-600 dark:border-violet-400 dark:text-violet-400'
              : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
          }`}
        >
          <Sparkles size={15} />
          공지 영향도 & 자동 패치 관리자
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('system')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
            currentTab === 'system'
              ? 'border-violet-600 text-violet-600 dark:border-violet-400 dark:text-violet-400'
              : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
          }`}
        >
          <Layers size={15} />
          시스템 디버그 개요
        </button>
      </div>

      {/* 탭 컨텐츠 */}
      {currentTab === 'notices' && <NoticePatchManager />}

      {currentTab === 'system' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700/80 dark:bg-gray-800">
            <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 mb-2">
              개발 환경(DEV) 전용 테스트 옵션 안내
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              본 애플리케이션은 보안 및 데이터 무결성을 위해 프로덕션 배포판(Packaged)에서는 디버그
              IPC 채널 및 테스트 옵션을 차단합니다 (
              <code className="text-violet-600 dark:text-violet-400">assertDevOnly</code>).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700/80 dark:bg-gray-800 space-y-2">
              <div className="flex items-center gap-2 text-violet-600 dark:text-violet-400 font-bold text-xs">
                <Clock size={16} />
                가상 시간 (Virtual Now)
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                주간/월간 초기화 경계 및 특정 일자의 스펙 히스토리를 재현할 수 있도록 Main
                프로세스의 가상 시계를 조작합니다.
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700/80 dark:bg-gray-800 space-y-2">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-xs">
                <Database size={16} />
                SQLite 레코드 검색
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                로컬 SQLite 데이터베이스의 <code>app_state</code>, <code>app_meta</code> 테이블
                레코드를 실시간 쿼리하여 데이터 정합성을 점검합니다.
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700/80 dark:bg-gray-800 space-y-2">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-xs">
                <FileSpreadsheet size={16} />
                샘플 데이터 생성기
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                52주차 주간 결산 추이 및 차트 이상치 테스트를 위한 대용량 난수 샘플 데이터를 일괄
                생성/정리합니다.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
