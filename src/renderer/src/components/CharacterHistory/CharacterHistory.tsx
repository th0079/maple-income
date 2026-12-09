// [SOLID 리팩터링] S, D 원칙 적용: CharacterHistory 컴포넌트는 렌더링만 담당하고 계산 책임은 utils로 분리
import React, { useMemo } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line
} from 'recharts'
import type { CharacterProgressSnapshot } from '@shared/types'
import {
  buildCharacterHistoryPrediction,
  formatCombatPowerCompact,
  normalizeCharacterHistory
} from '../../utils/characterHistory'

interface Props {
  history: CharacterProgressSnapshot[]
}

function HistoryCard({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="rounded-2xl border border-gray-700 bg-gray-800 p-5 shadow-[0_18px_40px_rgba(7,12,20,0.22)]">
      <h3 className="mb-4 text-lg font-bold text-white">{title}</h3>
      {children}
    </div>
  )
}

export default function CharacterHistory({ history }: Props): React.JSX.Element {
  const normalizedHistory = useMemo(() => normalizeCharacterHistory(history), [history])
  const prediction = useMemo(
    () => buildCharacterHistoryPrediction(normalizedHistory),
    [normalizedHistory]
  )

  if (normalizedHistory.length === 0) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center text-gray-400 dark:bg-gray-800">
        <p className="text-sm">
          히스토리 데이터가 아직 없습니다. 캐릭터 스펙을 조회하면 자동으로 기록됩니다.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <HistoryCard
        title={`경험치 히스토리${
          prediction
            ? ` (예상 날짜: ${prediction.expectedDate?.toLocaleDateString('ko-KR') ?? '-'} / 평균 ${prediction.avgGain.toFixed(3)}%)`
            : ''
        }`}
      >
        <div className="h-[230px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={normalizedHistory}>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
              <XAxis
                dataKey="dateLabel"
                tick={{ fill: 'rgba(255,255,255,0.62)', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                domain={[0, 100]}
                tickFormatter={(value) => `${value}%`}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                contentStyle={{
                  background: '#0f1724',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: 12
                }}
                labelStyle={{ color: 'rgba(255,255,255,0.7)' }}
                formatter={(value) => [`${Number(value).toFixed(3)}%`, '경험치']}
                labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDateLabel ?? ''}
              />
              <Bar dataKey="expRate" radius={[8, 8, 0, 0]} fill="#53c4c8" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </HistoryCard>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <HistoryCard title="레벨 히스토리">
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={normalizedHistory}>
                <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fill: 'rgba(255,255,255,0.62)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    background: '#0f1724',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: 12
                  }}
                  formatter={(value) => [`Lv.${value}`, '레벨']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDateLabel ?? ''}
                />
                <Line
                  type="monotone"
                  dataKey="level"
                  stroke="#53c4c8"
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#53c4c8' }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </HistoryCard>

        <HistoryCard title="전투력 히스토리">
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={normalizedHistory}>
                <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fill: 'rgba(255,255,255,0.62)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis hide />
                <Tooltip
                  contentStyle={{
                    background: '#0f1724',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: 12
                  }}
                  formatter={(value) => [Number(value).toLocaleString(), '전투력']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDateLabel ?? ''}
                />
                <Line
                  type="monotone"
                  dataKey="combatPower"
                  stroke="#53c4c8"
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#53c4c8' }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </HistoryCard>

        <HistoryCard title="유니온 히스토리">
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={normalizedHistory}>
                <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fill: 'rgba(255,255,255,0.62)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    background: '#0f1724',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: 12
                  }}
                  formatter={(value) => [
                    value == null ? '-' : Number(value).toLocaleString(),
                    '유니온'
                  ]}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDateLabel ?? ''}
                />
                <Line
                  type="monotone"
                  dataKey="unionLevel"
                  stroke="#53c4c8"
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#53c4c8' }}
                  activeDot={{ r: 6 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </HistoryCard>

        <HistoryCard title="최근 기록">
          <div className="space-y-3">
            {normalizedHistory
              .slice(-6)
              .reverse()
              .map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-white">{item.fullDateLabel}</p>
                    <p className="text-white/45">
                      Lv.{item.level} / {item.expRate.toFixed(3)}%
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-white">
                      {formatCombatPowerCompact(item.combatPower)}
                    </p>
                    <p className="text-white/45">
                      유니온 {item.unionLevel?.toLocaleString() ?? '-'}
                    </p>
                  </div>
                </div>
              ))}
          </div>
        </HistoryCard>
      </div>
    </div>
  )
}
