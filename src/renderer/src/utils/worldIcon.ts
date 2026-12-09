/**
 * 월드 아이콘 (assets/worlds). 대시보드 주간 결정 제한(월드당 90개)처럼 월드를 구별해 보여 줄 때 쓴다
 */
import arcane from '../assets/worlds/arcane.png'
import aurora from '../assets/worlds/aurora.webp'
import bera from '../assets/worlds/bera.webp'
import challengers from '../assets/worlds/challengers.png'
import croa from '../assets/worlds/croa.png'
import elysium from '../assets/worlds/elysium.png'
import enosis from '../assets/worlds/enosis.png'
import eos from '../assets/worlds/eos.png'
import helios from '../assets/worlds/helios.png'
import luna from '../assets/worlds/luna.png'
import nova from '../assets/worlds/nova.png'
import red from '../assets/worlds/red.png'
import scania from '../assets/worlds/scania.webp'
import union from '../assets/worlds/union.png'
import zenith from '../assets/worlds/zenith.png'

/** 넥슨 API 월드 이름 → 월드 아이콘. 챌린저스는 챌린저스2·3·4도 같은 아이콘 */
const WORLD_ICONS: Record<string, string> = {
  스카니아: scania,
  베라: bera,
  루나: luna,
  제니스: zenith,
  크로아: croa,
  유니온: union,
  엘리시움: elysium,
  이노시스: enosis,
  레드: red,
  오로라: aurora,
  아케인: arcane,
  노바: nova,
  에오스: eos,
  핼리오스: helios,
  헬리오스: helios
}

export function getWorldIcon(worldName: string | null | undefined): string | null {
  const name = worldName?.trim() ?? ''
  if (!name) return null
  if (name.startsWith('챌린저스')) return challengers
  return WORLD_ICONS[name] ?? null
}
