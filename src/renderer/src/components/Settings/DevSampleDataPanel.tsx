import React, { useEffect, useState } from 'react'
import { CalendarClock, Database, Gem, Loader2, RotateCcw, Trash2, Users } from 'lucide-react'
import {
  addSampleData,
  removeSampleData,
  reproduceCrystalLimitScenario,
  reproduceMapleIdLimitScenario,
  reproduceMonthBoundaryMonthlyBoss,
  restoreDataBeforeScenario,
  type SampleDataCounts
} from '../../services/devSampleDataService'
import { getVirtualNowIso, getVirtualTimeChangedEventName } from '../../utils/resetTracker'
import { Button } from '../../design-system'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

function describeCounts(counts: SampleDataCounts): string {
  return `주간 결산 ${counts.weeks}주 · 가계부 ${counts.ledger}건 · 사냥 ${counts.potion}건`
}

/** ISO 시각을 KST 'M/D HH:mm'으로 표시한다 */
function formatKstTime(iso: string): string {
  const kst = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${kst.getUTCMonth() + 1}/${kst.getUTCDate()} ${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}`
}

/** 개발 모드 테스트 옵션: 수익 추이·사냥 기록 등을 실험할 샘플 기록을 채우거나 지운다 */
export default function DevSampleDataPanel(): React.JSX.Element {
  const [busy, setBusy] = useState<
    'add' | 'remove' | 'scenario' | 'crystal-limit' | 'maple-id-limit' | 'restore' | null
  >(null)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  // 시나리오는 가상 시간 안에서 재현되므로, 가상 시간이 켜져 있을 때만 되돌릴 백업이 있다
  const [canRestore, setCanRestore] = useState(() => !!getVirtualNowIso())

  useEffect(() => {
    const handler = (): void => setCanRestore(!!getVirtualNowIso())
    window.addEventListener(getVirtualTimeChangedEventName(), handler)
    return () => window.removeEventListener(getVirtualTimeChangedEventName(), handler)
  }, [])

  async function run(action: 'add' | 'remove'): Promise<void> {
    setBusy(action)
    setMessage(null)
    try {
      const counts = action === 'add' ? await addSampleData() : await removeSampleData()
      setMessage({
        tone: 'success',
        text:
          action === 'add'
            ? `샘플 데이터를 채웠습니다: ${describeCounts(counts)}`
            : `샘플 데이터를 지웠습니다: ${describeCounts(counts)}`
      })
    } catch (err) {
      setMessage({
        tone: 'error',
        text: userErrorMessage(err, '샘플 데이터를 처리하지 못했습니다.')
      })
    } finally {
      setBusy(null)
    }
  }

  async function runMonthBoundaryScenario(): Promise<void> {
    setBusy('scenario')
    setMessage(null)
    try {
      const result = await reproduceMonthBoundaryMonthlyBoss()
      setMessage({
        tone: 'success',
        text: `${result.characterName} · ${result.bossLabel}를 ${formatKstTime(result.beforeResetIso)}와 ${formatKstTime(result.afterResetIso)}에 처치했습니다. 이번 주 처치 ${result.weekClearCount}회로 잡힙니다. 가상 시간은 ${formatKstTime(result.afterResetIso)}이며, 위 '실시간 복귀'로 재현 전 데이터로 돌아갑니다.`
      })
    } catch (err) {
      setMessage({
        tone: 'error',
        text: userErrorMessage(err, '시나리오를 재현하지 못했습니다.')
      })
    } finally {
      setBusy(null)
    }
  }

  async function runCrystalLimitScenario(): Promise<void> {
    setBusy('crystal-limit')
    setMessage(null)
    try {
      const result = await reproduceCrystalLimitScenario()
      setMessage({
        tone: 'success',
        text: `${result.worldName} 테스트 캐릭터 ${result.characterCount}명으로 바꿨습니다 (가상 시간 ${formatKstTime(result.nowIso)}). 대시보드에서 주간 결정 제한 초과, 캐릭터 카드의 '월드 한도로 … 제외', 월간 잠금, 일간 처치 횟수, '이번 주 보스 클리어 · 완료'를 확인하세요. 위 '실시간 복귀'로 원래 데이터로 돌아갑니다.`
      })
    } catch (err) {
      setMessage({
        tone: 'error',
        text: userErrorMessage(err, '시나리오를 재현하지 못했습니다.')
      })
    } finally {
      setBusy(null)
    }
  }

  async function runMapleIdLimitScenario(): Promise<void> {
    setBusy('maple-id-limit')
    setMessage(null)
    try {
      const result = await reproduceMapleIdLimitScenario()
      setMessage({
        tone: 'success',
        text: `메이플 ID 테스트 캐릭터 ${result.characterCount}명으로 바꿨습니다 (가상 시간 ${formatKstTime(result.nowIso)}). 대시보드 전체 보기에서 메이플 ID·챌린저스별 주간 결정 제한 줄과 대표 캐릭터 이름, 월드 보기(스카니아·루나)에서 이 월드·다른 월드로 나뉜 게이지, 캐릭터 카드에서 판매 한도로 빠지는 보스 표시를 확인하세요. 위 '실시간 복귀'로 원래 데이터로 돌아갑니다.`
      })
    } catch (err) {
      setMessage({
        tone: 'error',
        text: userErrorMessage(err, '시나리오를 재현하지 못했습니다.')
      })
    } finally {
      setBusy(null)
    }
  }

  async function runRestore(): Promise<void> {
    setBusy('restore')
    setMessage(null)
    try {
      const restored = await restoreDataBeforeScenario()
      setMessage(
        restored
          ? { tone: 'success', text: '시나리오 재현 전 데이터로 되돌리고 실시간으로 복귀했습니다.' }
          : { tone: 'error', text: '가상 시간이 꺼져 있어 되돌릴 데이터가 없습니다.' }
      )
    } catch (err) {
      setMessage({
        tone: 'error',
        text: userErrorMessage(err, '데이터를 되돌리지 못했습니다.')
      })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mt-6 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-2xl p-5">
      <h3 className="text-sm font-semibold mb-1 flex items-center gap-2">
        <Database size={16} className="text-amber-500" />
        샘플 데이터
      </h3>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
        이번 주 이전 1년치 주간 결산·가계부와 최근 12주 사냥 기록을 임의로 채웁니다. 샘플 기록만
        따로 표시돼 있어, 직접 입력한 기록은 건드리지 않고 한 번에 지울 수 있습니다. 이미 결산이
        있는 주는 건너뜁니다.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button tone="amber" onClick={() => void run('add')} disabled={busy !== null}>
          {busy === 'add' ? <Loader2 size={14} className="animate-spin" /> : <Database size={14} />}
          샘플 데이터 채우기
        </Button>
        <Button
          variant="outline"
          tone="surface"
          onClick={() => void run('remove')}
          disabled={busy !== null}
        >
          {busy === 'remove' ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Trash2 size={14} />
          )}
          샘플 데이터 지우기
        </Button>
      </div>
      <div className="mt-4 border-t border-dashed border-gray-300 pt-4 dark:border-gray-600">
        <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
          월간 보스를 월간 초기화 직전(말일 23:55)과 직후(1일 00:05)에 한 번씩 잡고 아직 주간 초기화
          전인 상황을 가상 시간으로 재현합니다. 1일이 목요일이 아닌 가장 가까운 달을 쓰고, 수동 모드
          캐릭터의 월간 보스(없으면 검은 마법사 하드를 추가)로 처치합니다.
        </p>
        <Button
          variant="outline"
          tone="amber"
          fullWidth
          onClick={() => void runMonthBoundaryScenario()}
          disabled={busy !== null}
        >
          {busy === 'scenario' ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <CalendarClock size={14} />
          )}
          월 경계 월간 보스 재현 (가상 시간)
        </Button>
      </div>
      <div className="mt-4 border-t border-dashed border-gray-300 pt-4 dark:border-gray-600">
        <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
          지금 시각으로 가상 시간을 켜고, 캐릭터를 같은 월드 테스트 캐릭터 8명(주간 보스 12개씩
          처치, 월간 보스 처치 1·잠금 1, 일간 보스 일부 처치)으로 바꿉니다. 월드 결정이 90개를 넘어
          실현 수익이 예상 수익과 같아지는 대시보드를 확인할 수 있습니다. 가상 시간을 켜기 전 실제
          데이터를 백업하므로 &apos;실시간 복귀&apos;로 되돌아갑니다.
        </p>
        <Button
          variant="outline"
          tone="amber"
          fullWidth
          onClick={() => void runCrystalLimitScenario()}
          disabled={busy !== null}
        >
          {busy === 'crystal-limit' ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Gem size={14} />
          )}
          결정 한도 초과 대시보드 재현 (가상 시간)
        </Button>
      </div>
      <div className="mt-4 border-t border-dashed border-gray-300 pt-4 dark:border-gray-600">
        <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
          메이플 ID 결정 한도(11/19 주차부터 메이플 ID당 90개)를 확인하는 테스트 캐릭터로 바꿉니다.
          본 ID 스카니아 2명·루나 6명(일부는 가장 싼 보스를 아직 안 잡음)·챌린저스 1명, 부 ID
          엘리시움 1명이며, 지금이 그 주차 전이면 가상 시간을 11/20 21:00으로 켭니다. 가상 시간을
          켜기 전 실제 데이터를 백업하므로 &apos;실시간 복귀&apos;로 되돌아갑니다.
        </p>
        <Button
          variant="outline"
          tone="amber"
          fullWidth
          onClick={() => void runMapleIdLimitScenario()}
          disabled={busy !== null}
        >
          {busy === 'maple-id-limit' ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Users size={14} />
          )}
          메이플 ID 결정 한도 재현 (가상 시간)
        </Button>
      </div>
      <div className="mt-4 border-t border-dashed border-gray-300 pt-4 dark:border-gray-600">
        <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
          위 시나리오로 바뀐 캐릭터·기록을 가상 시간을 켜기 전 실제 데이터로 되돌리고 실시간으로
          복귀합니다 (가상 시간의 &apos;실시간 복귀&apos;와 같습니다).
        </p>
        <Button
          variant="outline"
          tone="surface"
          fullWidth
          onClick={() => void runRestore()}
          disabled={busy !== null || !canRestore}
        >
          {busy === 'restore' ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <RotateCcw size={14} />
          )}
          {canRestore ? '원래 데이터로 되돌리기' : '되돌릴 데이터 없음 (가상 시간 꺼짐)'}
        </Button>
      </div>
      {message && (
        <p
          className={`mt-3 rounded-lg px-3 py-2 text-xs ${
            message.tone === 'success'
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
          }`}
        >
          {message.text}
        </p>
      )}
    </div>
  )
}
