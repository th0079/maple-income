import type { HomeworkItem } from './homework'

/**
 * 숙제 그림 (assets/homework).
 * - 일일 퀘스트: 지역 심볼 (테네브리스 지역은 공용 아케인심볼)
 * - 아케인리버 주간 콘텐츠: 그 지역 심볼 (에르다 스펙트럼 → 소멸의 여로 … 프로텍트 에스페라 → 에스페라)
 * - 몬스터파크: NPC 몬스터파크 셔틀 (여백을 잘라 정사각형에 맞춤)
 * - 무릉도장·에픽 던전: 콘텐츠 가이드 배너,
 *   표 칸에는 배너 가운데를 잘라 쓰고 에픽 던전은 배너 그대로
 * - 지하 수로·플래그 레이스: 길드 콘텐츠 창 그림, 주간 미션: 길드 깃발
 * - 주간 퀘스트·유니온 드래곤: 게임 스케줄러의 보상 아이템 아이콘
 */

const modules = import.meta.glob<{ default: string }>('../assets/homework/*.png', { eager: true })
const byFile: Record<string, string> = {}
for (const [path, mod] of Object.entries(modules)) {
  byFile[path.split('/').pop()!.replace('.png', '')] = mod.default
}

/** 일일 퀘스트 지역(짧은 이름) → 심볼 */
const REGION_ICONS: Readonly<Record<string, string>> = {
  '소멸의 여로': 'symbol-vanishing-journey',
  '츄츄 아일랜드': 'symbol-chu-chu',
  레헬른: 'symbol-lachelein',
  아르카나: 'symbol-arcana',
  모라스: 'symbol-morass',
  에스페라: 'symbol-esfera',
  문브릿지: 'symbol-arcane',
  '고통의 미궁': 'symbol-arcane',
  리멘: 'symbol-arcane',
  세르니움: 'symbol-cernium',
  아르크스: 'symbol-arcus',
  오디움: 'symbol-odium',
  도원경: 'symbol-shangri-la',
  아르테리아: 'symbol-arteria',
  카르시온: 'symbol-carcion',
  탈라하트: 'symbol-tallahart',
  기어드락: 'symbol-geardrock',
  '울티마 폴리스': 'symbol-ultima-polis'
}

/** API 이름 → 그림 */
const NAME_ICONS: Readonly<Record<string, string>> = {
  몬스터파크: 'monsterpark',
  '[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?': 'monsterpark',
  무릉도장: 'mureung',
  '에르다 스펙트럼': 'symbol-vanishing-journey',
  '배고픈 무토': 'symbol-chu-chu',
  '미드나잇 체이서': 'symbol-lachelein',
  '스피릿 세이비어': 'symbol-arcana',
  '엔하임 디펜스': 'symbol-morass',
  '프로텍트 에스페라': 'symbol-esfera',
  '[길드] 지하 수로': 'culvert',
  '[길드] 플래그 레이스': 'flag-race',
  '[길드] 주간 미션 포인트': 'guild-mission',
  '[메이플 유니온] 주간 드래곤 퇴치': 'union-dragon',
  '[메이플 유니온] PC방 주간 드래곤 퇴치': 'union-dragon',
  '[주간 퀘스트] 성실한 조사에 대한 보답': 'symbol-vanishing-journey',
  '[주간 퀘스트] 크리티아스 주간 임무': 'weekly-critias',
  '[주간 퀘스트] 타락한 세계수 주간 임무': 'weekly-world-tree',
  '[주간 퀘스트] 타락한 세계수 정화에 대한 보답': 'weekly-world-tree',
  '[주간 퀘스트] 헤이븐 주간 임무': 'weekly-haven',
  '[주간 퀘스트] 꾸준한 의뢰에 대한 보답': 'weekly-haven',
  '에픽 던전 : 하이마운틴': 'epic-high-mountain',
  '에픽 던전 : 앵글러 컴퍼니': 'epic-angler-company',
  '에픽 던전 : 악몽선경': 'epic-nightmare',
  '에픽 던전 : 아우룸 레기스': 'epic-aurum-regis'
}

/** 숙제 그림 URL (없으면 null) */
export function homeworkIcon(item: Pick<HomeworkItem, 'name' | 'label' | 'group'>): string | null {
  const file =
    NAME_ICONS[item.name] ?? (item.group === '일일 퀘스트' ? REGION_ICONS[item.label] : undefined)
  return (file && byFile[file]) || null
}

/** 심볼 이름(`아케인심볼 : 소멸의 여로`) 또는 지역명(`소멸의 여로`) → 번들된 심볼 그림 URL (없으면 null) */
export function symbolIcon(symbolNameOrRegion: string): string | null {
  const colonIndex = symbolNameOrRegion.indexOf(':')
  const region =
    colonIndex >= 0 ? symbolNameOrRegion.slice(colonIndex + 1).trim() : symbolNameOrRegion.trim()
  const file = REGION_ICONS[region]
  return (file && byFile[file]) || null
}
