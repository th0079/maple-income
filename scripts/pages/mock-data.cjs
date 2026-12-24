// SVG 데이터 URL 아이콘 생성기 (캐릭터 아바타, 장비 아이콘, 스킬 아이콘)
function svgDataUrl(svg) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`
}

function makeAvatar(bg1, bg2, accent) {
  return svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg1}"/>
          <stop offset="100%" stop-color="${bg2}"/>
        </linearGradient>
      </defs>
      <circle cx="150" cy="150" r="42" fill="url(#g)" stroke="${accent}" stroke-width="3"/>
      <circle cx="150" cy="142" r="18" fill="#fde68a"/>
      <path d="M130 132 Q150 115 170 132 L166 139 Q150 127 134 139 Z" fill="${accent}"/>
      <circle cx="144" cy="141" r="2.3" fill="#1e293b"/>
      <circle cx="156" cy="141" r="2.3" fill="#1e293b"/>
      <path d="M145 148 Q150 152 155 148" stroke="#1e293b" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M128 182 Q132 162 150 162 Q168 162 172 182 Z" fill="${accent}"/>
    </svg>
  `)
}

function makeItemIcon(bg1, bg2, border, symbolText) {
  return svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
      <defs>
        <linearGradient id="ig" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg1}"/>
          <stop offset="100%" stop-color="${bg2}"/>
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#ig)" stroke="${border}" stroke-width="2.5"/>
      <circle cx="32" cy="28" r="14" fill="rgba(255,255,255,0.16)"/>
      <text x="32" y="34" font-family="sans-serif" font-size="14" font-weight="800" fill="#ffffff" text-anchor="middle">${symbolText}</text>
      <text x="32" y="52" font-family="sans-serif" font-size="8.5" font-weight="700" fill="#fde047" text-anchor="middle">★22</text>
    </svg>
  `)
}

const AVATARS = {
  hero: makeAvatar('#1e3a8a', '#3b82f6', '#f59e0b', 'HERO'),
  bishop: makeAvatar('#581c87', '#a855f7', '#fde047', 'BISHOP'),
  nightlord: makeAvatar('#0f172a', '#334155', '#38bdf8', 'N.LORD'),
  adele: makeAvatar('#312e81', '#6366f1', '#cbd5e1', 'ADELE'),
  archmage: makeAvatar('#064e3b', '#10b981', '#6ee7b7', 'F/P'),
  viper: makeAvatar('#7c2d12', '#f97316', '#fdba74', 'VIPER')
}

const WEEKLY_BOSS_CONFIG = [
  ['림보__노멀', '림보', 'normal', 2],
  ['발드릭스__노멀', '발드릭스', 'normal', 2],
  ['카링__노멀', '카링', 'normal', 1],
  ['감시자 칼로스__카오스', '감시자 칼로스', 'chaos', 1],
  ['최초의 대적자__하드', '최초의 대적자', 'hard', 1],
  ['선택받은 세렌__익스트림', '선택받은 세렌', 'extreme', 2],
  ['스우__익스트림', '스우', 'extreme', 1],
  ['벨로나__노멀', '벨로나', 'normal', 1],
  ['찬란한 흉성__노멀', '찬란한 흉성', 'normal', 2],
  ['진 힐라__하드', '진 힐라', 'hard', 1],
  ['듄켈__하드', '듄켈', 'hard', 1],
  ['더스크__카오스', '더스크', 'chaos', 1]
]

const SUB_BOSS_CONFIG = [
  ['선택받은 세렌__하드', '선택받은 세렌', 'hard', 1],
  ['감시자 칼로스__노멀', '감시자 칼로스', 'normal', 1],
  ['카링__이지', '카링', 'easy', 1],
  ['최초의 대적자__노멀', '최초의 대적자', 'normal', 1],
  ['스우__하드', '스우', 'hard', 1],
  ['데미안__하드', '데미안', 'hard', 1],
  ['루시드__하드', '루시드', 'hard', 1],
  ['윌__하드', '윌', 'hard', 1],
  ['더스크__카오스', '더스크', 'chaos', 1],
  ['진 힐라__하드', '진 힐라', 'hard', 1],
  ['듄켈__하드', '듄켈', 'hard', 1],
  ['가디언 엔젤 슬라임__카오스', '가디언 엔젤 슬라임', 'chaos', 1]
]

function buildBossEntries(list, clearedCount, clearIso, includeMonthly = 'cleared') {
  const entries = list.map(([bossKey, , , partySize], idx) => ({
    bossKey,
    partySize,
    isCleared: idx < clearedCount,
    clearedAt: idx < clearedCount ? clearIso : null,
    clearState: idx < clearedCount ? 'cleared' : 'pending'
  }))
  if (includeMonthly === 'cleared') {
    entries.push({
      bossKey: '검은 마법사__익스트림',
      partySize: 2,
      isCleared: true,
      clearedAt: clearIso,
      clearState: 'cleared'
    })
  } else if (includeMonthly === 'hard-cleared') {
    entries.push({
      bossKey: '검은 마법사__하드',
      partySize: 1,
      isCleared: true,
      clearedAt: clearIso,
      clearState: 'cleared'
    })
  } else if (includeMonthly === 'locked') {
    entries.push({
      bossKey: '검은 마법사__하드',
      partySize: 1,
      isCleared: true,
      clearedAt: clearIso,
      clearState: 'locked',
      manualLockMonth: clearIso.slice(0, 7)
    })
  }
  return entries
}

function buildCharacters(clearIso) {
  return [
    {
      id: 'char-hero-1',
      name: '캐릭터A',
      ocid: 'demo-ocid-hero-0001',
      worldName: '스카니아',
      className: '히어로',
      level: 288,
      avatarUrl: AVATARS.hero,
      guildName: '단풍잎',
      bossMode: 'auto',
      lastSchedulerSyncedAt: clearIso,
      bosses: buildBossEntries(WEEKLY_BOSS_CONFIG, 9, clearIso, 'cleared')
    },
    {
      id: 'char-bishop-2',
      name: '캐릭터B',
      ocid: 'demo-ocid-bishop-0002',
      worldName: '스카니아',
      className: '비숍',
      level: 285,
      avatarUrl: AVATARS.bishop,
      guildName: '단풍잎',
      bossMode: 'auto',
      lastSchedulerSyncedAt: clearIso,
      bosses: buildBossEntries(SUB_BOSS_CONFIG, 12, clearIso, 'hard-cleared')
    },
    {
      id: 'char-nl-3',
      name: '캐릭터C',
      ocid: 'demo-ocid-nl-0003',
      worldName: '루나',
      className: '나이트로드',
      level: 282,
      avatarUrl: AVATARS.nightlord,
      guildName: '별빛길드',
      bossMode: 'manual',
      lastSchedulerSyncedAt: clearIso,
      bosses: buildBossEntries(SUB_BOSS_CONFIG, 8, clearIso, 'locked')
    },
    {
      id: 'char-adele-4',
      name: '캐릭터D',
      ocid: 'demo-ocid-adele-0004',
      worldName: '스카니아',
      className: '아델',
      level: 276,
      avatarUrl: AVATARS.adele,
      guildName: '단풍잎',
      bossMode: 'manual',
      lastSchedulerSyncedAt: clearIso,
      bosses: buildBossEntries(SUB_BOSS_CONFIG, 10, clearIso, 'locked')
    }
  ]
}

const EQUIP_SLOTS = [
  [
    '무기',
    '무기',
    '제네시스 투핸드소드',
    '#7c2d12',
    '#ef4444',
    'GEN',
    '보스 몬스터 공격 시 데미지 +40%',
    '공격력 +12%',
    '공격력 +9%',
    '공격력 +12%',
    '공격력 +9%',
    '공격력 +9%'
  ],
  [
    '보조무기',
    '보조무기',
    '드래곤 칸자르',
    '#1e3a8a',
    '#3b82f6',
    'SUB',
    '보스 몬스터 공격 시 데미지 +40%',
    '방어율 무시 +40%',
    '공격력 +12%',
    '공격력 +12%',
    '공격력 +9%',
    'STR +7%'
  ],
  [
    '엠블렘',
    '엠블렘',
    '미트라의 분노 : 전사',
    '#78350f',
    '#f59e0b',
    'EMB',
    '공격력 +12%',
    '공격력 +12%',
    '방어율 무시 +40%',
    '공격력 +12%',
    '공격력 +9%',
    '공격력 +9%'
  ],
  [
    '모자',
    '모자',
    '에테르넬 나이트헬름',
    '#312e81',
    '#6366f1',
    'HAT',
    '모든 스킬의 재사용 대기시간 -2초',
    '모든 스킬의 재사용 대기시간 -1초',
    'STR +10%',
    'STR +9%',
    '공격력 +11',
    'STR +6%'
  ],
  [
    '상의',
    '상의',
    '에테르넬 나이트아머',
    '#312e81',
    '#6366f1',
    'TOP',
    'STR +13%',
    'STR +10%',
    'STR +10%',
    'STR +9%',
    'STR +6%',
    '공격력 +11'
  ],
  [
    '하의',
    '하의',
    '에테르넬 나이트팬츠',
    '#312e81',
    '#6366f1',
    'BOT',
    'STR +13%',
    'STR +10%',
    'STR +10%',
    'STR +9%',
    'STR +6%',
    '공격력 +11'
  ],
  [
    '어깨장식',
    '어깨장식',
    '에테르넬 나이트숄더',
    '#312e81',
    '#6366f1',
    'SHD',
    'STR +13%',
    'STR +10%',
    'STR +10%',
    'STR +9%',
    'STR +6%',
    '공격력 +11'
  ],
  [
    '장갑',
    '장갑',
    '에테르넬 나이트글러브',
    '#312e81',
    '#6366f1',
    'GLV',
    '크리티컬 데미지 +8%',
    '크리티컬 데미지 +8%',
    'STR +10%',
    '크리티컬 데미지 +3%',
    'STR +7%',
    '공격력 +11'
  ],
  [
    '망토',
    '망토',
    '에테르넬 나이트케이프',
    '#312e81',
    '#6366f1',
    'CAP',
    'STR +13%',
    'STR +10%',
    '올스탯 +10%',
    'STR +9%',
    'STR +6%',
    '공격력 +11'
  ],
  [
    '신발',
    '신발',
    '에테르넬 나이트부츠',
    '#312e81',
    '#6366f1',
    'SHO',
    'STR +13%',
    'STR +10%',
    'STR +10%',
    'STR +9%',
    'STR +6%',
    '공격력 +11'
  ],
  [
    '얼굴장식',
    '얼굴장식',
    '루즈 컨트롤 머신 마크',
    '#4c1d95',
    '#8b5cf6',
    'ACC',
    'STR +12%',
    'STR +9%',
    'STR +9%',
    'STR +8%',
    'STR +6%',
    '공격력 +10'
  ],
  [
    '눈장식',
    '눈장식',
    '마력이 깃든 안대',
    '#4c1d95',
    '#8b5cf6',
    'EYE',
    'STR +12%',
    'STR +9%',
    '올스탯 +6%',
    'STR +8%',
    'STR +6%',
    '공격력 +10'
  ],
  [
    '귀고리',
    '귀고리',
    '커맨더 포스 이어링',
    '#4c1d95',
    '#8b5cf6',
    'EAR',
    'STR +12%',
    'STR +9%',
    'STR +9%',
    'STR +8%',
    'STR +6%',
    '공격력 +10'
  ],
  [
    '펜던트',
    '펜던트',
    '고통의 근원',
    '#4c1d95',
    '#8b5cf6',
    'PND',
    'STR +12%',
    'STR +9%',
    'STR +9%',
    'STR +8%',
    'STR +6%',
    '공격력 +10'
  ],
  [
    '펜던트2',
    '펜던트2',
    '죽음의 맹세',
    '#581c87',
    '#c084fc',
    'OATH',
    'STR +13%',
    'STR +10%',
    'STR +10%',
    'STR +9%',
    'STR +6%',
    '공격력 +11'
  ],
  [
    '벨트',
    '벨트',
    '몽환의 벨트',
    '#4c1d95',
    '#8b5cf6',
    'BLT',
    'STR +12%',
    'STR +9%',
    '올스탯 +6%',
    'STR +8%',
    'STR +6%',
    '공격력 +10'
  ],
  [
    '반지1',
    '반지1',
    '거대한 공포',
    '#4c1d95',
    '#8b5cf6',
    'RNG1',
    'STR +12%',
    'STR +9%',
    'STR +9%',
    'STR +8%',
    'STR +6%',
    '공격력 +10'
  ],
  [
    '반지2',
    '반지2',
    '마이스터링',
    '#065f46',
    '#10b981',
    'RNG2',
    'STR +12%',
    'STR +9%',
    'STR +9%',
    'STR +7%',
    'STR +5%',
    '공격력 +10'
  ],
  [
    '반지3',
    '반지3',
    '가디언 엔젤 링',
    '#065f46',
    '#10b981',
    'RNG3',
    'STR +12%',
    'STR +9%',
    '올스탯 +6%',
    'STR +8%',
    'STR +6%',
    '공격력 +10'
  ],
  [
    '반지4',
    '반지4',
    '컨티뉴어스 링',
    '#78350f',
    '#fbbf24',
    'CONT',
    '특수 스킬 반지 Lv.4',
    null,
    null,
    null,
    null,
    null
  ],
  [
    '포켓 아이템',
    '포켓 아이템',
    '저주받은 적의 마도서',
    '#4c1d95',
    '#8b5cf6',
    'BOOK',
    null,
    null,
    null,
    null,
    null,
    null
  ],
  ['뱃지', '뱃지', '창세의 뱃지', '#4c1d95', '#8b5cf6', 'BDG', null, null, null, null, null, null],
  ['훈장', '훈장', '불멸의 유산', '#78350f', '#f59e0b', 'MDL', null, null, null, null, null, null],
  [
    '기계 심장',
    '기계 심장',
    '컴플리트 언더컨트롤',
    '#4c1d95',
    '#8b5cf6',
    'HRT',
    'STR +12%',
    'STR +9%',
    'STR +9%',
    'STR +8%',
    '공격력 +10',
    'STR +6%'
  ]
]

function buildEquipmentResponse() {
  const equip = EQUIP_SLOTS.map(([slot, part, name, c1, c2, sym, p1, p2, p3, a1, a2, a3]) => ({
    item_equipment_part: part,
    item_equipment_slot: slot,
    item_name: name,
    item_icon: makeItemIcon(c1, c2, '#fbbf24', sym),
    item_description: null,
    item_total_option: {
      str: '245',
      dex: '110',
      max_hp: '4500',
      attack_power: slot === '무기' ? '1185' : '165',
      boss_damage: slot === '무기' ? '30' : '0',
      ignore_monster_armor: slot === '무기' ? '20' : '10',
      all_stat: '12',
      base_equipment_level: 250
    },
    item_base_option: {
      str: '65',
      dex: '40',
      max_hp: '1500',
      attack_power: slot === '무기' ? '480' : '25',
      boss_damage: slot === '무기' ? '30' : '0',
      ignore_monster_armor: slot === '무기' ? '20' : '10',
      base_equipment_level: 250
    },
    item_add_option: {
      str: '88',
      dex: '24',
      attack_power: slot === '무기' ? '215' : '0',
      all_stat: '7',
      boss_damage: slot === '무기' ? '12' : '0'
    },
    item_etc_option: {
      str: '32',
      attack_power: slot === '무기' ? '135' : '45'
    },
    item_starforce_option: {
      str: '60',
      dex: '46',
      attack_power: slot === '무기' ? '355' : '95'
    },
    item_exceptional_option: ['얼굴장식', '눈장식', '귀고리', '벨트'].includes(slot)
      ? {
          str: '15',
          dex: '15',
          int: '15',
          luk: '15',
          attack_power: '15',
          magic_power: '15',
          max_hp: '750',
          max_mp: '750',
          exceptional_upgrade: 1
        }
      : undefined,
    potential_option_grade: p1 ? '레전드리' : null,
    additional_potential_option_grade: a1 ? '레전드리' : null,
    potential_option_1: p1,
    potential_option_2: p2,
    potential_option_3: p3,
    additional_potential_option_1: a1,
    additional_potential_option_2: a2,
    additional_potential_option_3: a3,
    scroll_upgrade: '8',
    cuttable_count: '10',
    golden_hammer_flag: '1',
    scroll_resilience_count: '0',
    scroll_upgradable_count: '0',
    soul_name: slot === '무기' ? '위대한 진 힐라의 소울' : null,
    soul_option: slot === '무기' ? '공격력 +3%' : null,
    soul_pad: slot === '무기' ? '20' : null,
    soul_active: slot === '무기' ? '1' : null,
    starforce: ['엠블렘', '보조무기', '포켓 아이템', '뱃지', '훈장', '반지4'].includes(slot)
      ? '0'
      : '22',
    starforce_scroll_flag: '0',
    special_ring_level: slot === '반지4' ? 4 : null
  }))

  return {
    date: null,
    character_gender: '남',
    character_class: '히어로',
    preset_no: 1,
    item_equipment: equip,
    item_equipment_preset_1: equip,
    item_equipment_preset_2: equip,
    item_equipment_preset_3: equip
  }
}

function buildStatResponse(combatPower = 584200000) {
  return {
    date: null,
    character_class: '히어로',
    remain_ap: 0,
    final_stat: [
      { stat_name: '전투력', stat_value: String(combatPower) },
      { stat_name: '최소 스탯공격력', stat_value: '185400000' },
      { stat_name: '최대 스탯공격력', stat_value: '205900000' },
      { stat_name: '데미지', stat_value: '132.00' },
      { stat_name: '보스 몬스터 데미지', stat_value: '485.00' },
      { stat_name: '최종 데미지', stat_value: '148.50' },
      { stat_name: '방어율 무시', stat_value: '97.42' },
      { stat_name: '크리티컬 확률', stat_value: '100' },
      { stat_name: '크리티컬 데미지', stat_value: '122.50' },
      { stat_name: '공격력', stat_value: '9420' },
      { stat_name: 'STR', stat_value: '92450' },
      { stat_name: 'DEX', stat_value: '14820' },
      { stat_name: 'HP', stat_value: '98500' },
      { stat_name: 'MP', stat_value: '32400' },
      { stat_name: '아케인포스', stat_value: '1350' },
      { stat_name: '어센틱포스', stat_value: '660' },
      { stat_name: '공격 속도', stat_value: '8' },
      { stat_name: '버프 지속시간', stat_value: '65' },
      { stat_name: '재사용 대기시간 감소 (초)', stat_value: '4' },
      { stat_name: '재사용 대기시간 감소 (%)', stat_value: '5' },
      { stat_name: '아이템 드롭률', stat_value: '240' },
      { stat_name: '메소 획득량', stat_value: '100' },
      { stat_name: '추가 경험치 획득', stat_value: '185' }
    ]
  }
}

function buildHexaMatrixResponse() {
  return {
    date: null,
    character_hexa_core_equipment: [
      {
        hexa_core_name: '스피릿 칼리버',
        hexa_core_level: 30,
        hexa_core_type: '스킬 코어',
        linked_skill: [{ hexa_skill_id: '레이지 업라이징 VI' }]
      },
      {
        hexa_core_name: '레이징 블로우 VI',
        hexa_core_level: 30,
        hexa_core_type: '마스터리 코어',
        linked_skill: [{ hexa_skill_id: '레이징 블로우 VI' }]
      },
      {
        hexa_core_name: '라이징 레이지 VI',
        hexa_core_level: 30,
        hexa_core_type: '마스터리 코어',
        linked_skill: [{ hexa_skill_id: '라이징 레이지 VI' }]
      },
      {
        hexa_core_name: '소드 오브 버닝 소울 강화',
        hexa_core_level: 30,
        hexa_core_type: '강화 코어',
        linked_skill: [{ hexa_skill_id: '소드 오브 버닝 소울' }]
      },
      {
        hexa_core_name: '인스팅트 콤보 강화',
        hexa_core_level: 30,
        hexa_core_type: '강화 코어',
        linked_skill: [{ hexa_skill_id: '콤보 인스팅트' }]
      },
      {
        hexa_core_name: '소드 일루전 강화',
        hexa_core_level: 28,
        hexa_core_type: '강화 코어',
        linked_skill: [{ hexa_skill_id: '소드 일루전' }]
      },
      {
        hexa_core_name: '발할라 강화',
        hexa_core_level: 25,
        hexa_core_type: '강화 코어',
        linked_skill: [{ hexa_skill_id: '발할라' }]
      },
      {
        hexa_core_name: '솔 야누스',
        hexa_core_level: 30,
        hexa_core_type: '공용 코어',
        linked_skill: [{ hexa_skill_id: '솔 야누스' }]
      }
    ]
  }
}

function buildHexaStatResponse() {
  const core1 = [
    {
      slot_id: '0',
      main_stat_name: '크리티컬 데미지 증가',
      sub_stat_name_1: '공격력 증가',
      sub_stat_name_2: '보스 데미지 증가',
      main_stat_level: 8,
      sub_stat_level_1: 7,
      sub_stat_level_2: 5,
      stat_grade: 20
    }
  ]
  const core2 = [
    {
      slot_id: '0',
      main_stat_name: '공격력 증가',
      sub_stat_name_1: '크리티컬 데미지 증가',
      sub_stat_name_2: '주스탯 증가',
      main_stat_level: 9,
      sub_stat_level_1: 6,
      sub_stat_level_2: 5,
      stat_grade: 20
    }
  ]
  const core3 = [
    {
      slot_id: '0',
      main_stat_name: '보스 데미지 증가',
      sub_stat_name_1: '크리티컬 데미지 증가',
      sub_stat_name_2: '공격력 증가',
      main_stat_level: 8,
      sub_stat_level_1: 7,
      sub_stat_level_2: 5,
      stat_grade: 20
    }
  ]
  return {
    date: null,
    character_class: '히어로',
    character_hexa_stat_core: core1,
    character_hexa_stat_core_2: core2,
    character_hexa_stat_core_3: core3,
    preset_hexa_stat_core: core1,
    preset_hexa_stat_core_2: core2,
    preset_hexa_stat_core_3: core3
  }
}

function buildSymbolResponse() {
  const arcane = ['소멸의 여로', '츄츄 아일랜드', '레헬른', '아르카나', '모라스', '에스페라'].map(
    (area) => ({
      symbol_name: `아케인심볼 : ${area}`,
      symbol_icon: makeItemIcon('#1e3a8a', '#3b82f6', '#93c5fd', 'ARC'),
      symbol_description: '',
      symbol_force: '220',
      symbol_level: 20,
      symbol_str: '2200',
      symbol_dex: '0',
      symbol_int: '0',
      symbol_luk: '0',
      symbol_hp: '0',
      symbol_drop_rate: '0%',
      symbol_meso_rate: '0%',
      symbol_exp_rate: '0%',
      symbol_growth_count: 0,
      symbol_require_growth_count: 0
    })
  )
  const authentic = [
    '세르니움',
    '아르크스',
    '오디움',
    '도원경',
    '아르테리아',
    '카르시온',
    '탈라하트'
  ].map((area, i) => ({
    symbol_name: `어센틱심볼 : ${area}`,
    symbol_icon: makeItemIcon('#312e81', '#8b5cf6', '#c4b5fd', 'AUT'),
    symbol_description: '',
    symbol_force: String(i < 5 ? 110 : 90),
    symbol_level: i < 5 ? 11 : 9,
    symbol_str: String(i < 5 ? 2500 : 2100),
    symbol_dex: '0',
    symbol_int: '0',
    symbol_luk: '0',
    symbol_hp: '0',
    symbol_drop_rate: '0%',
    symbol_meso_rate: '0%',
    symbol_exp_rate: '0%',
    symbol_growth_count: i < 5 ? 0 : 1240,
    symbol_require_growth_count: i < 5 ? 0 : 2070
  }))
  return { date: null, character_class: '히어로', symbol: [...arcane, ...authentic] }
}

/** 유니온 아티팩트 (2026-12-17 패치부터 프리셋 3개, 최상위 값은 적용 중인 프리셋과 같다) */
function createUnionArtifact() {
  const crystals = (optionNames) =>
    ['주황버섯', '슬라임', '뿔버섯', '스텀프', '스톤골렘', '발록', '자쿰', '혼테일', '핑크빈'].map(
      (name) => ({
        name: `크리스탈 : ${name}`,
        level: 5,
        crystal_option_name_1: optionNames[0],
        crystal_option_name_2: optionNames[1],
        crystal_option_name_3: optionNames[2]
      })
    )
  const boss = {
    union_artifact_effect: [
      { name: '올스탯 150 증가, 최대 HP 7500 증가', level: 10 },
      { name: '공격력/마력 30 증가', level: 10 },
      { name: '데미지 15.00% 증가, 보스 몬스터 공격 시 데미지 15.00% 증가', level: 10 },
      { name: '방어율 무시 20% 증가, 크리티컬 데미지 4.00% 증가', level: 10 },
      { name: '버프 지속시간 20% 증가, 재사용 대기시간 미적용 확률 7.50% 증가', level: 10 },
      { name: '메소 획득량 12% 증가, 아이템 드롭률 12% 증가', level: 10 }
    ],
    union_artifact_crystal: crystals([
      '보스 몬스터 공격 시 데미지 증가',
      '크리티컬 데미지 증가',
      '공격력/마력 증가'
    ]),
    union_artifact_remain_ap: 0
  }
  const hunting = {
    union_artifact_effect: [
      { name: '메소 획득량 12% 증가', level: 10 },
      { name: '아이템 드롭률 12% 증가', level: 10 },
      { name: '추가 경험치 획득 12% 증가', level: 10 }
    ],
    union_artifact_crystal: crystals([
      '메소 획득량 증가',
      '아이템 드롭률 증가',
      '추가 경험치 획득 증가'
    ]),
    union_artifact_remain_ap: 0
  }
  return {
    date: null,
    ...boss,
    union_artifact_crystal: boss.union_artifact_crystal.map((crystal) => ({
      ...crystal,
      validity_flag: null,
      date_expire: null
    })),
    use_preset_no: 1,
    union_artifact_preset_1: boss,
    union_artifact_preset_2: hunting,
    union_artifact_preset_3: null
  }
}

function buildUnionAll() {
  return {
    union: {
      date: null,
      ouid: 'demo-ouid-0001',
      union_level: 9520,
      union_grade: '그랜드 마스터 유니온 4',
      union_artifact_level: 48,
      union_artifact_exp: 820,
      union_artifact_point: 14500
    },
    unionRanking: {
      ranking: [
        {
          date: '2026-10-30',
          ranking: 842,
          character_name: '캐릭터A',
          world_name: '스카니아',
          class_name: '전사',
          sub_class_name: '히어로',
          union_level: 9520,
          union_power: 865400000
        }
      ]
    },
    unionRaider: {
      date: null,
      ouid: 'demo-ouid-0001',
      union_raider_stat: [
        'STR 100 증가',
        'STR 100 증가',
        'STR 100 증가',
        'DEX 100 증가',
        '크리티컬 확률 5% 증가',
        '크리티컬 데미지 6% 증가',
        '보스 몬스터 공격 시 데미지 6% 증가',
        '방어율 무시 6% 증가',
        '스킬 재사용 대기시간 6% 감소',
        '메소 획득량 5% 증가'
      ],
      union_occupied_stat: [],
      union_inner_stat: [],
      union_block: [
        {
          block_type: '전사',
          block_class: '히어로',
          block_level: '288',
          block_control_point: { x: 0, y: 0 },
          block_position: []
        },
        {
          block_type: '마법사',
          block_class: '비숍',
          block_level: '285',
          block_control_point: { x: 0, y: 0 },
          block_position: []
        },
        {
          block_type: '도적',
          block_class: '나이트로드',
          block_level: '282',
          block_control_point: { x: 0, y: 0 },
          block_position: []
        },
        {
          block_type: '전사',
          block_class: '아델',
          block_level: '276',
          block_control_point: { x: 0, y: 0 },
          block_position: []
        },
        {
          block_type: '궁수',
          block_class: '보우마스터',
          block_level: '265',
          block_control_point: { x: 0, y: 0 },
          block_position: []
        },
        {
          block_type: '해적',
          block_class: '바이퍼',
          block_level: '262',
          block_control_point: { x: 0, y: 0 },
          block_position: []
        }
      ],
      use_preset_no: 1,
      union_state_stat: [
        '보스 몬스터 공격 시 데미지 40% 증가',
        '크리티컬 데미지 20.00% 증가',
        '방어율 무시 40% 증가',
        '버프 지속시간 40% 증가',
        '공격력/마력 35 증가',
        'STR 175 증가'
      ],
      union_max_point: 385
    },
    unionArtifact: createUnionArtifact(),
    unionChampion: {
      date: null,
      union_champion: [
        {
          champion_name: '캐릭터A',
          champion_slot: 1,
          champion_grade: 'SSS',
          champion_class: '히어로',
          champion_badge_info: [{ stat: '보스 몬스터 공격 시 데미지 5% 증가' }]
        },
        {
          champion_name: '캐릭터B',
          champion_slot: 2,
          champion_grade: 'SS',
          champion_class: '비숍',
          champion_badge_info: [{ stat: '크리티컬 데미지 3% 증가' }]
        },
        {
          champion_name: '캐릭터C',
          champion_slot: 3,
          champion_grade: 'SS',
          champion_class: '나이트로드',
          champion_badge_info: [{ stat: '공격력/마력 20 증가' }]
        }
      ],
      champion_badge_total_info: [
        { stat: '보스 몬스터 공격 시 데미지 5% 증가' },
        { stat: '크리티컬 데미지 3% 증가' },
        { stat: '공격력/마력 20 증가' }
      ]
    }
  }
}

function buildHomeworkScheduler(characterName, worldName) {
  return {
    date: '2026-10-30T00:00+09:00',
    character_name: characterName,
    world_name: worldName,
    character_level: 288,
    character_class: '히어로',
    daily_contents: [
      {
        content_name: '몬스터파크',
        type: 'contents',
        registration_flag: 'true',
        now_count: 7,
        max_count: 14,
        quest_state: null
      },
      {
        content_name: '[일일 퀘스트] 세르니움 조사',
        type: 'quest',
        registration_flag: 'true',
        now_count: 0,
        max_count: 0,
        quest_state: '2'
      },
      {
        content_name: '[일일 퀘스트] 호텔 아르크스 주변 청소',
        type: 'quest',
        registration_flag: 'true',
        now_count: 0,
        max_count: 0,
        quest_state: '2'
      },
      {
        content_name: '[일일 퀘스트] 오디움 일대 탐사',
        type: 'quest',
        registration_flag: 'true',
        now_count: 0,
        max_count: 0,
        quest_state: '2'
      },
      {
        content_name: '[일일 퀘스트] 도원경 오염 정화',
        type: 'quest',
        registration_flag: 'true',
        now_count: 0,
        max_count: 0,
        quest_state: characterName === '캐릭터A' ? '2' : '1'
      },
      {
        content_name: '[일일 퀘스트] 아르테리아 잔당 처치',
        type: 'quest',
        registration_flag: 'true',
        now_count: 0,
        max_count: 0,
        quest_state: characterName === '캐릭터A' ? '2' : '0'
      },
      {
        content_name: '[일일 퀘스트] 카르시온 복구 지원',
        type: 'quest',
        registration_flag: 'true',
        now_count: 0,
        max_count: 0,
        quest_state: characterName === '캐릭터A' ? '2' : '0'
      },
      {
        content_name: '[일일 퀘스트] 탈라하트 고대신 조사',
        type: 'quest',
        registration_flag: 'true',
        now_count: 0,
        max_count: 0,
        quest_state: characterName === '캐릭터A' ? '1' : '0'
      }
    ],
    weekly_contents: [
      {
        content_name: '에픽 던전 : 하이마운틴',
        type: 'contents',
        registration_flag: 'true',
        now_count: 5,
        max_count: 0,
        quest_state: null
      },
      {
        content_name: '에픽 던전 : 악몽선경',
        type: 'contents',
        registration_flag: 'true',
        now_count: 5,
        max_count: 0,
        quest_state: null
      },
      {
        content_name: '에픽 던전 : 앵글러 컴퍼니',
        type: 'contents',
        registration_flag: 'true',
        now_count: 0,
        max_count: 0,
        quest_state: null
      },
      {
        content_name: '[주간 퀘스트] 익스트림 몬스터파크',
        type: 'quest',
        registration_flag: 'true',
        now_count: 0,
        max_count: 0,
        quest_state: '2'
      },
      {
        content_name: '[길드] 지하 수로',
        type: 'contents',
        registration_flag: 'true',
        now_count: characterName === '캐릭터A' ? 148520 : 0,
        max_count: 0,
        quest_state: null
      },
      {
        content_name: '[길드] 플래그 레이스',
        type: 'contents',
        registration_flag: 'true',
        now_count: characterName === '캐릭터A' ? 1000 : 0,
        max_count: 0,
        quest_state: null
      },
      {
        content_name: '무릉도장',
        type: 'contents',
        registration_flag: 'true',
        now_count: characterName === '캐릭터A' ? 1 : 0,
        max_count: 0,
        quest_state: null
      }
    ],
    boss_contents: (characterName === '캐릭터A' ? WEEKLY_BOSS_CONFIG : SUB_BOSS_CONFIG)
      .map(([, bossName, difficulty], idx) => ({
        content_name: bossName,
        difficulty,
        cycle: 'bossWeekly',
        list_order_no: 10 + idx,
        registration_flag: 'true',
        complete_flag: String(characterName === '캐릭터A' ? idx < 9 : idx < 12)
      }))
      .concat([
        characterName === '캐릭터A'
          ? {
              content_name: '검은 마법사',
              difficulty: 'extreme',
              cycle: 'bossMonthly',
              list_order_no: 53,
              registration_flag: 'true',
              complete_flag: 'true'
            }
          : {
              content_name: '검은 마법사',
              difficulty: 'hard',
              cycle: 'bossMonthly',
              list_order_no: 52,
              registration_flag: 'true',
              complete_flag: 'true'
            }
      ]),
    weekly_boss_clear_count: characterName === '캐릭터A' ? 9 : 12,
    weekly_boss_clear_limit_count: 12
  }
}

function buildStarforceHistory(date) {
  const items = [
    ['에테르넬 나이트아머', 21, 22, '성공', 158400000],
    ['에테르넬 나이트아머', 20, 21, '성공', 142100000],
    ['에테르넬 나이트팬츠', 21, 22, '성공', 158400000],
    ['커맨더 포스 이어링', 21, 12, '파괴', 112500000],
    ['마력이 깃든 안대', 20, 21, '성공', 89400000],
    ['에테르넬 나이트숄더', 19, 20, '성공', 124000000],
    ['몽환의 벨트', 21, 22, '성공', 112500000],
    ['고통의 근원', 20, 19, '실패(하락)', 98200000]
  ]
  return {
    count: items.length,
    next_cursor: '',
    starforce_history: items.map(([target_item, before, after, result, cost], idx) => ({
      id: `sf-${date}-${idx}`,
      item_upgrade_result: result,
      item_level: 250,
      before_starforce_count: before,
      after_starforce_count: after,
      starcatch_result: '성공',
      superior_item_flag: '일반 아이템',
      destroy_defence: '파괴방지 미적용',
      chance_time: '찬스타임 미적용',
      event_field_flag: '성공 이벤트 미적용',
      upgrade_item: '',
      protect_shield: '프로텍트 실드 미적용',
      bonus_stat_upgrade: '보너스 스탯 미적용',
      character_name: '캐릭터A',
      world_name: '스카니아',
      target_item,
      date_create: `${date}T20:${String(10 + idx).padStart(2, '0')}:00+09:00`,
      starforce_cost: cost,
      starforce_event_list: [
        {
          success_rate: '30.0',
          destroy_decrease_rate: '30.0',
          cost_discount_rate: '30.0',
          plus_value: '0',
          starforce_event_range: '15성,16성',
          recovery_cost_discount_rate: '0'
        }
      ]
    }))
  }
}

function buildPotentialHistory(date) {
  const rows = [
    {
      target_item: '에테르넬 나이트글러브',
      part: '장갑',
      type: '잠재능력 재설정',
      result: '성공',
      beforeGrade: '유니크',
      afterGrade: '레전드리',
      guarantee: false,
      gCount: 14,
      beforeOpts: [
        { value: 'STR : +9%', grade: '유니크' },
        { value: 'STR : +6%', grade: '에픽' },
        { value: '최대 HP : +6%', grade: '에픽' }
      ],
      afterOpts: [
        { value: '크리티컬 데미지 : +8%', grade: '레전드리' },
        { value: '크리티컬 데미지 : +8%', grade: '레전드리' },
        { value: 'STR : +9%', grade: '유니크' }
      ]
    },
    {
      target_item: '미트라의 분노 : 전사',
      part: '엠블렘',
      type: '에디셔널 잠재능력 재설정',
      result: '실패',
      beforeGrade: '레전드리',
      afterGrade: '레전드리',
      guarantee: false,
      gCount: 0,
      beforeOpts: [
        { value: '공격력 : +12%', grade: '레전드리' },
        { value: '공격력 : +9%', grade: '유니크' },
        { value: 'STR : +9%', grade: '유니크' }
      ],
      afterOpts: [
        { value: '공격력 : +12%', grade: '레전드리' },
        { value: '공격력 : +12%', grade: '레전드리' },
        { value: '공격력 : +9%', grade: '유니크' }
      ]
    },
    {
      target_item: '거대한 공포',
      part: '반지',
      type: '잠재능력 재설정',
      result: '성공',
      beforeGrade: '에픽',
      afterGrade: '유니크',
      guarantee: true,
      gCount: 40,
      beforeOpts: [
        { value: 'STR : +6%', grade: '에픽' },
        { value: 'DEX : +6%', grade: '에픽' },
        { value: '방어력 : +6%', grade: '레어' }
      ],
      afterOpts: [
        { value: 'STR : +12%', grade: '유니크' },
        { value: 'STR : +9%', grade: '유니크' },
        { value: '올스탯 : +6%', grade: '에픽' }
      ]
    }
  ]

  return {
    count: rows.length,
    next_cursor: '',
    potential_history: rows.map((r, idx) => ({
      id: `pot-${date}-${idx}`,
      character_name: '캐릭터A',
      date_create: `${date}T21:${String(15 + idx * 4).padStart(2, '0')}:00+09:00`,
      potential_type: r.type,
      item_upgrade_result: r.result,
      miracle_time_flag: '이벤트 적용되지 않음',
      item_equipment_part: r.part,
      item_level: 250,
      target_item: r.target_item,
      potential_option_grade: r.afterGrade,
      additional_potential_option_grade: '레전드리',
      upgrade_guarantee: r.guarantee,
      upgrade_guarantee_count: r.gCount,
      before_potential_option: r.type.includes('에디') ? [] : r.beforeOpts.map((o) => ({ ...o })),
      before_additional_potential_option: r.type.includes('에디')
        ? r.beforeOpts.map((o) => ({ ...o }))
        : [],
      after_potential_option: r.type.includes('에디') ? [] : r.afterOpts.map((o) => ({ ...o })),
      after_additional_potential_option: r.type.includes('에디')
        ? r.afterOpts.map((o) => ({ ...o }))
        : []
    }))
  }
}

function buildCubeHistory(date) {
  const rows = [
    {
      target_item: '제네시스 투핸드소드',
      part: '무기',
      cube_type: '화이트 에디셔널 큐브',
      result: '성공',
      beforeGrade: '유니크',
      afterGrade: '레전드리',
      guarantee: false,
      gCount: 22,
      isAdditional: true,
      beforeOpts: [
        { value: '공격력 : +9%', grade: '유니크' },
        { value: 'STR : +6%', grade: '에픽' },
        { value: '데미지 : +6%', grade: '에픽' }
      ],
      afterOpts: [
        { value: '공격력 : +12%', grade: '레전드리' },
        { value: '공격력 : +9%', grade: '유니크' },
        { value: '보스 몬스터 공격 시 데미지 : +12%', grade: '유니크' }
      ]
    },
    {
      target_item: '에테르넬 나이트헬름',
      part: '모자',
      cube_type: '블랙 큐브',
      result: '실패',
      beforeGrade: '레전드리',
      afterGrade: '레전드리',
      guarantee: false,
      gCount: 0,
      isAdditional: false,
      beforeOpts: [
        { value: '모든 스킬의 재사용 대기시간 : -2초', grade: '레전드리' },
        { value: 'STR : +9%', grade: '유니크' },
        { value: '최대 HP : +9%', grade: '유니크' }
      ],
      afterOpts: [
        { value: '모든 스킬의 재사용 대기시간 : -2초', grade: '레전드리' },
        { value: '모든 스킬의 재사용 대기시간 : -1초', grade: '레전드리' },
        { value: 'STR : +9%', grade: '유니크' }
      ]
    },
    {
      target_item: '마력이 깃든 안대',
      part: '눈장식',
      cube_type: '카르마 화이트 에디셔널 큐브',
      result: '성공',
      beforeGrade: '에픽',
      afterGrade: '유니크',
      guarantee: true,
      gCount: 75,
      isAdditional: true,
      beforeOpts: [
        { value: '공격력 : +11', grade: '에픽' },
        { value: 'STR : +4%', grade: '에픽' },
        { value: '방어력 : +100', grade: '레어' }
      ],
      afterOpts: [
        { value: 'STR : +7%', grade: '유니크' },
        { value: '공격력 : +14', grade: '유니크' },
        { value: '올스탯 : +4%', grade: '에픽' }
      ]
    }
  ]

  return {
    count: rows.length,
    next_cursor: '',
    cube_history: rows.map((r, idx) => ({
      id: `cube-${date}-${idx}`,
      character_name: '캐릭터A',
      date_create: `${date}T22:${String(10 + idx * 5).padStart(2, '0')}:00+09:00`,
      cube_type: r.cube_type,
      item_upgrade_result: r.result,
      miracle_time_flag: '이벤트 적용되지 않음',
      item_equipment_part: r.part,
      item_level: 250,
      target_item: r.target_item,
      potential_option_grade: r.isAdditional ? '레전드리' : r.afterGrade,
      additional_potential_option_grade: r.isAdditional ? r.afterGrade : '레전드리',
      upgrade_guarantee: r.guarantee,
      upgrade_guarantee_count: r.gCount,
      before_potential_option: r.isAdditional ? [] : r.beforeOpts.map((o) => ({ ...o })),
      before_additional_potential_option: r.isAdditional ? r.beforeOpts.map((o) => ({ ...o })) : [],
      after_potential_option: r.isAdditional ? [] : r.afterOpts.map((o) => ({ ...o })),
      after_additional_potential_option: r.isAdditional ? r.afterOpts.map((o) => ({ ...o })) : []
    }))
  }
}

/** 노트 페이지 5개 탭(노트·보스 클리어 타임·착용 장비 메모·스펙업 목표·보스 파티) 안내용 데이터 */
function buildNotesData(nowMs, characters) {
  const iso = (daysAgo, hours = 0) =>
    new Date(nowMs - daysAgo * 24 * 60 * 60 * 1000 - hours * 60 * 60 * 1000).toISOString()
  const day = (daysAgo) => iso(daysAgo).slice(0, 10)
  const [charA, charB, charC] = characters
  const who = (char) => ({
    characterId: char.id,
    characterName: char.name,
    worldName: char.worldName
  })

  const notes = [
    {
      id: 'note-1',
      title: '이번 주 보스 루틴',
      content: [
        '## 목요일 리셋 후',
        '- [x] 캐릭터A 익스 검마 (고정팟)',
        '- [x] 캐릭터B 하세칼카',
        '- [ ] 캐릭터C 노멀 칼로스',
        '- [ ] 캐릭터D 하드 세렌',
        '',
        '> 결정 판매 한도 90개 남은 수량 확인'
      ].join('\n'),
      pinned: true,
      createdAt: iso(6),
      updatedAt: iso(0, 3)
    },
    {
      id: 'note-2',
      title: '익스 검마 패턴 메모',
      content: [
        '### 1페이즈',
        '- 레이저 2회 뒤 **점프 회피**',
        '### 3페이즈',
        '- 창조와 파괴 색 맞추기',
        '- 바인드는 **2분 주기**로 맞추기'
      ].join('\n'),
      pinned: true,
      createdAt: iso(12),
      updatedAt: iso(1)
    },
    {
      id: 'note-3',
      title: '썬데이 메이플 체크',
      content: '- [x] 스타포스 30% 할인\n- [ ] 샤이닝 스타포스 타임 장비 몰아서 강화',
      pinned: false,
      createdAt: iso(3),
      updatedAt: iso(2)
    },
    {
      id: 'note-4',
      title: '부캐 육성 순서',
      content: '1. 캐릭터D 280 달성\n2. 6차 오리진 스킬 Lv.20\n3. 어센틱 심볼 세르니움 만렙',
      pinned: false,
      createdAt: iso(20),
      updatedAt: iso(5)
    },
    {
      id: 'note-5',
      title: '경매장 시세 메모',
      content: '- 몽환의 벨트 36억 근처에서 판매\n- 고통의 근원 19억 아래면 구매',
      pinned: false,
      createdAt: iso(9),
      updatedAt: iso(8)
    }
  ]

  const clear = (id, char, bossName, difficulty, seconds, daysAgo, extra = {}) => ({
    id,
    ...who(char),
    bossKey: `${bossName}__${difficulty}`,
    bossName,
    difficulty,
    clearTimeSeconds: seconds,
    clearedDate: day(daysAgo),
    createdAt: iso(daysAgo),
    updatedAt: iso(daysAgo),
    ...extra
  })
  const bossClearTimes = [
    clear('clear-1', charA, '검은 마법사', '익스트림', 1312, 1, {
      damageDealt: '58200000000000000',
      partySize: 6,
      memo: '3페 바인드 맞춤'
    }),
    clear('clear-2', charA, '검은 마법사', '익스트림', 1405, 8, {
      damageDealt: '55100000000000000',
      partySize: 6
    }),
    clear('clear-3', charA, '검은 마법사', '익스트림', 1498, 15, { partySize: 6 }),
    clear('clear-10', charB, '검은 마법사', '익스트림', 1450, 8, {
      damageDealt: '41200000000000000',
      partySize: 6
    }),
    clear('clear-11', charB, '검은 마법사', '익스트림', 1380, 1, {
      damageDealt: '43900000000000000',
      partySize: 6
    }),
    clear('clear-4', charB, '선택받은 세렌', '하드', 452, 2, {
      damageDealt: '9800000000000000',
      partySize: 1
    }),
    clear('clear-5', charB, '선택받은 세렌', '하드', 488, 9, { partySize: 1 }),
    clear('clear-6', charA, '감시자 칼로스', '카오스', 735, 1, { partySize: 3 }),
    clear('clear-7', charA, '감시자 칼로스', '카오스', 802, 8, { partySize: 3 }),
    clear('clear-8', charC, '스우', '익스트림', 618, 3, { partySize: 2, memo: '2인 공대' }),
    clear('clear-9', charB, '카링', '노멀', 540, 2, { partySize: 1 })
  ]

  const equip = buildEquipmentResponse().item_equipment
  const title = {
    title_name: '정예 모험가',
    title_icon: makeItemIcon('#78350f', '#f59e0b', '#fde68a', 'TTL'),
    title_description: '모든 능력치 +30\n공격력/마력 +10',
    date_expire: null,
    date_option_expire: null
  }
  const snapshot = (id, name, presetNo, daysAgo, itemMemos, summaryMemo) => ({
    id,
    ...who(charA),
    avatarUrl: charA.avatarUrl,
    name,
    presetNo,
    snapshotDate: day(daysAgo),
    items: equip,
    title,
    itemMemos,
    summaryMemo,
    createdAt: iso(daysAgo),
    updatedAt: iso(daysAgo),
    refreshedAt: iso(daysAgo)
  })
  const equipmentSnapshots = [
    snapshot(
      'snap-1',
      '보스용 세팅',
      1,
      1,
      { 무기: '제네시스 해방 완료', 반지4: '컨티 4레벨 → 5레벨 목표', 벨트: '몽환의 벨트 22성' },
      '익스 검마 기준 세팅'
    ),
    snapshot('snap-2', '사냥용 세팅', 2, 4, { 장갑: '메획·아획 위주' }, '메획 120% 세팅'),
    snapshot('snap-3', '22성 전환 전', 1, 18, {}, '스타포스 22성 이전 기록')
  ]

  const goal = (id, char, title, category, estimatedCost, priority, completed, memo) => ({
    id,
    ...(char
      ? who(char)
      : { characterId: '__account__', characterName: '계정 공통', worldName: undefined }),
    title,
    category,
    estimatedCost,
    priority,
    completed,
    completedAt: completed ? iso(2) : undefined,
    memo,
    createdAt: iso(14),
    updatedAt: iso(completed ? 2 : 6)
  })
  const specGoals = [
    goal(
      'goal-1',
      charA,
      '마력이 깃든 안대 22성',
      '스타포스',
      42_000_000_000,
      'high',
      false,
      '스타포스 할인 때 진행'
    ),
    goal(
      'goal-2',
      charA,
      '고통의 근원 → 커맨더 포스 이어링 교체',
      '장비 교체',
      24_000_000_000,
      'high',
      false
    ),
    goal('goal-3', charB, '무기 레전드리 윗잠 3줄', '잠재·에디', 15_500_000_000, 'normal', false),
    goal('goal-4', charA, '6차 오리진 스킬 Lv.30', '6차·심볼', 9_800_000_000, 'normal', true),
    goal('goal-5', null, '유니온 아티팩트 레벨 50', '기타', 3_000_000_000, 'low', false)
  ]

  const member = (name, className, level, worldName, role, shareWeight, avatarUrl) => ({
    name,
    avatarUrl,
    className,
    level,
    worldName,
    role,
    shareWeight,
    refreshedAt: iso(2)
  })
  const savedPartyMembers = [
    member('캐릭터A', '히어로', 288, '스카니아', '공대장', 1, AVATARS.hero),
    member('파티원1', '비숍', 283, '스카니아', '서포터', 1, AVATARS.bishop),
    member('파티원2', '아크', 286, '스카니아', '딜러', 1, AVATARS.viper),
    member('파티원3', '카인', 284, '스카니아', '딜러', 1, AVATARS.archmage),
    member('파티원4', '칼리', 281, '스카니아', '딜러', 0.8, AVATARS.nightlord),
    member('파티원5', '렌', 282, '스카니아', '딜러', 1, AVATARS.adele)
  ]
  const bossParties = [
    {
      id: 'party-1',
      title: '익스 검마 고정팟',
      ...who(charA),
      bossKey: '검은 마법사__익스트림',
      bossName: '검은 마법사',
      difficulty: '익스트림',
      bosses: [
        { bossKey: '검은 마법사__익스트림', bossName: '검은 마법사', difficulty: '익스트림' }
      ],
      daysOfWeek: ['목', '일'],
      dayOfWeek: '목',
      time: '21:00',
      lootRule: '결정 균등 분배 · 드롭은 시세 판매 후 분배',
      members: savedPartyMembers,
      memo: '바인드 순서: 비숍 → 히어로 → 아크',
      createdAt: iso(30),
      updatedAt: iso(1)
    },
    {
      id: 'party-2',
      title: '카칼 3인팟',
      ...who(charA),
      bossKey: '감시자 칼로스__카오스',
      bossName: '감시자 칼로스',
      difficulty: '카오스',
      bosses: [
        { bossKey: '감시자 칼로스__카오스', bossName: '감시자 칼로스', difficulty: '카오스' },
        { bossKey: '카링__노멀', bossName: '카링', difficulty: '노멀' }
      ],
      daysOfWeek: ['금'],
      dayOfWeek: '금',
      time: '22:30',
      lootRule: '드롭 시세 기준 균등 분배',
      members: savedPartyMembers.slice(0, 3),
      createdAt: iso(21),
      updatedAt: iso(2)
    },
    {
      id: 'party-3',
      title: '익스 스우 2인',
      ...who(charC),
      bossKey: '스우__익스트림',
      bossName: '스우',
      difficulty: '익스트림',
      daysOfWeek: ['토'],
      dayOfWeek: '토',
      time: '20:00',
      members: [
        member('캐릭터C', '나이트로드', 282, '루나', '딜러', 1, AVATARS.nightlord),
        member('파티원6', '팔라딘', 280, '루나', '서포터', 1, AVATARS.bishop)
      ],
      createdAt: iso(10),
      updatedAt: iso(3)
    },
    {
      id: 'party-4',
      title: '하드 세렌 2인',
      ...who(charB),
      bossKey: '선택받은 세렌__하드',
      bossName: '선택받은 세렌',
      difficulty: '하드',
      daysOfWeek: ['화'],
      dayOfWeek: '화',
      time: '21:30',
      lootRule: '미트라·엠블렘 상자 시세 분배',
      members: [
        member('캐릭터B', '비숍', 285, '스카니아', '서포터', 1, AVATARS.bishop),
        member('파티원2', '아크', 286, '스카니아', '딜러', 1, AVATARS.viper)
      ],
      createdAt: iso(14),
      updatedAt: iso(2)
    }
  ]

  const link = (id, title, url, category, memo, daysAgo) => ({
    id: `link-${id}`,
    title,
    url,
    ...(category ? { category } : {}),
    ...(memo ? { memo } : {}),
    createdAt: iso(daysAgo),
    updatedAt: iso(daysAgo)
  })
  const links = [
    link(1, '메이플스토리 홈페이지', 'https://maplestory.nexon.com/', '공식', null, 20),
    link(2, '업데이트 공지', 'https://maplestory.nexon.com/News/Update', '공식', '패치노트', 18),
    link(3, '진행 중 이벤트', 'https://maplestory.nexon.com/News/Event', '공식', null, 15),
    link(4, '넥슨 Open API', 'https://openapi.nexon.com/ko/', '개발', 'API 키 발급', 12),
    link(5, '게임 가이드', 'https://maplestory.nexon.com/Guide', null, '직업·보스 정보', 6)
  ]

  return {
    notes,
    bossClearTimes,
    equipmentSnapshots,
    specGoals,
    bossParties,
    savedPartyMembers,
    links
  }
}

function makeEventThumbSvg(bg1, bg2, accent, badge, title, sub) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="285" height="120" viewBox="0 0 285 120">
    <defs>
      <linearGradient id="ebg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="285" height="120" fill="url(#ebg)"/>
    <circle cx="248" cy="24" r="46" fill="${accent}" fill-opacity="0.16"/>
    <circle cx="36" cy="108" r="34" fill="${accent}" fill-opacity="0.12"/>
    <rect x="16" y="18" width="76" height="20" rx="10" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-opacity="0.55"/>
    <text x="54" y="32" font-family="sans-serif" font-size="10" font-weight="800" fill="${accent}" text-anchor="middle">${badge}</text>
    <text x="16" y="66" font-family="sans-serif" font-size="17" font-weight="800" fill="#ffffff">${title}</text>
    <text x="16" y="90" font-family="sans-serif" font-size="11.5" font-weight="600" fill="#cbd5e1">${sub}</text>
  </svg>`.trim()
}

/** 새소식(이벤트·공지·업데이트·캐시샵) 및 썬데이 메이플 배너용 목 데이터 */
function buildNoticeMocks(nowMs) {
  const KST_MS = 9 * 60 * 60 * 1000
  const DAY_MS = 24 * 60 * 60 * 1000
  const kstNow = new Date(nowMs + KST_MS)
  const kstMidnightMs =
    Date.UTC(kstNow.getUTCFullYear(), kstNow.getUTCMonth(), kstNow.getUTCDate()) - KST_MS

  const kstDateTime = (daysOffset, hhmm = '10:00') => {
    const dayStr = new Date(kstMidnightMs + daysOffset * DAY_MS + KST_MS).toISOString().slice(0, 10)
    return `${dayStr}T${hhmm}+09:00`
  }

  // 다가오는 일요일 (오늘이 일요일이면 오늘)
  const daysToSunday = (7 - kstNow.getUTCDay()) % 7

  const eventNotice = [
    {
      notice_id: 9006,
      title: '썬데이 메이플',
      url: 'https://maplestory.nexon.com/News/Event/9006',
      date: kstDateTime(-2, '10:00'),
      date_event_start: kstDateTime(daysToSunday, '00:00'),
      date_event_end: kstDateTime(daysToSunday, '23:59')
    },
    {
      notice_id: 9005,
      title: '[이벤트] 하이퍼 버닝 MAX & 챌린저스 월드',
      url: 'https://maplestory.nexon.com/News/Event/9005',
      date: kstDateTime(-5, '10:00'),
      date_event_start: kstDateTime(-5, '10:00'),
      date_event_end: kstDateTime(21, '23:59')
    },
    {
      notice_id: 9004,
      title: '[이벤트] 차원의 대축제 출석 체크',
      url: 'https://maplestory.nexon.com/News/Event/9004',
      date: kstDateTime(-10, '10:00'),
      date_event_start: kstDateTime(-10, '10:00'),
      date_event_end: kstDateTime(12, '23:59')
    },
    {
      notice_id: 9003,
      title: '[이벤트] 코인샵 스페셜 위크',
      url: 'https://maplestory.nexon.com/News/Event/9003',
      date: kstDateTime(-7, '10:00'),
      date_event_start: kstDateTime(-7, '10:00'),
      date_event_end: kstDateTime(2, '23:59')
    },
    {
      notice_id: 9002,
      title: '[이벤트] 주간 보스 코인 2배 이벤트',
      url: 'https://maplestory.nexon.com/News/Event/9002',
      date: kstDateTime(-3, '10:00'),
      date_event_start: kstDateTime(-3, '10:00'),
      date_event_end: kstDateTime(8, '23:59')
    },
    {
      notice_id: 9001,
      title: '[이벤트] 스페셜 스텝업 미션 안내',
      url: 'https://maplestory.nexon.com/News/Event/9001',
      date: kstDateTime(-1, '10:00'),
      date_event_start: kstDateTime(3, '10:00'),
      date_event_end: kstDateTime(24, '23:59')
    }
  ]

  const eventThumbSvgs = {
    9005: makeEventThumbSvg(
      '#1e1b4b',
      '#7c2d12',
      '#fb923c',
      'HYPER BURNING',
      '하이퍼 버닝 MAX',
      '260레벨까지 1+4 초고속 성장'
    ),
    9004: makeEventThumbSvg(
      '#0f172a',
      '#1e3a8a',
      '#38bdf8',
      'ATTENDANCE',
      '차원의 대축제 출석',
      '일일 미션 완료 시 성장 보상'
    ),
    9003: makeEventThumbSvg(
      '#3b0764',
      '#831843',
      '#f472b6',
      'ENDING SOON',
      '코인샵 스페셜 위크',
      '전설의 명장 큐브 · 카르마 17성권'
    ),
    9002: makeEventThumbSvg(
      '#064e3b',
      '#0f172a',
      '#34d399',
      'BOSS EVENT',
      '주간 보스 코인 2배',
      '주간 보스 처치 시 추가 코인 지급'
    ),
    9001: makeEventThumbSvg(
      '#1e293b',
      '#312e81',
      '#a78bfa',
      'UPCOMING',
      '스페셜 스텝업 미션',
      '단계별 성장 목표 달성 리워드'
    )
  }

  const eventSiteHtml = Object.keys(eventThumbSvgs)
    .map(
      (id) =>
        `<a href="/News/Event/${id}"><img src="https://file.nexon.com/mock-event-thumb-${id}.svg" alt="" /></a>`
    )
    .join('\n')

  const notice = [
    {
      notice_id: 1006,
      title: '[점검] 11월 정기 점검 및 서버 안정화 안내',
      url: 'https://maplestory.nexon.com/News/Notice/1006',
      date: kstDateTime(0, '10:30')
    },
    {
      notice_id: 1005,
      title: '[패치] 클라이언트 1.2.425 마이너 패치 안내',
      url: 'https://maplestory.nexon.com/News/Notice/1005',
      date: kstDateTime(-1, '16:10')
    },
    {
      notice_id: 1004,
      title: '[안내] 경매장 및 메소마켓 이용 안내',
      url: 'https://maplestory.nexon.com/News/Notice/1004',
      date: kstDateTime(-3, '14:00')
    },
    {
      notice_id: 1003,
      title: '[점검] 넥슨 플랫폼 결제 서비스 점검 안내',
      url: 'https://maplestory.nexon.com/News/Notice/1003',
      date: kstDateTime(-5, '09:00')
    },
    {
      notice_id: 1002,
      title: '[안내] 불량 이용자 제재 현황 공지',
      url: 'https://maplestory.nexon.com/News/Notice/1002',
      date: kstDateTime(-7, '11:20')
    },
    {
      notice_id: 1001,
      title: '[패치] 테스트 월드 오류 수정 사항 안내',
      url: 'https://maplestory.nexon.com/News/Notice/1001',
      date: kstDateTime(-9, '18:00')
    }
  ]

  const updateNotice = [
    {
      notice_id: 2005,
      title: '[업데이트] 클라이언트 1.2.425 업데이트 안내',
      url: 'https://maplestory.nexon.com/News/Update/2005',
      date: kstDateTime(-1, '10:00')
    },
    {
      notice_id: 2004,
      title: '[업데이트] 보스 연습 모드 및 프리셋 개편',
      url: 'https://maplestory.nexon.com/News/Update/2004',
      date: kstDateTime(-15, '10:00')
    },
    {
      notice_id: 2003,
      title: '[업데이트] 6차 HEXA 스킬 밸런스 조정',
      url: 'https://maplestory.nexon.com/News/Update/2003',
      date: kstDateTime(-29, '10:00')
    },
    {
      notice_id: 2002,
      title: '[업데이트] 유니온 챔피언 시즌 개편',
      url: 'https://maplestory.nexon.com/News/Update/2002',
      date: kstDateTime(-43, '10:00')
    },
    {
      notice_id: 2001,
      title: '[업데이트] UI 편의성 및 경매장 개선',
      url: 'https://maplestory.nexon.com/News/Update/2001',
      date: kstDateTime(-57, '10:00')
    }
  ]

  const cashshopNotice = [
    {
      notice_id: 3006,
      title: '[캐시샵] 스페셜 라벨 142기 - 겨울 별빛 소나타',
      url: 'https://maplestory.nexon.com/News/CashShop/3006',
      date: kstDateTime(-1, '10:00'),
      thumbnail_url: null,
      date_sale_start: kstDateTime(-1, '10:00'),
      date_sale_end: kstDateTime(20, '23:59'),
      ongoing_flag: 'false'
    },
    {
      notice_id: 3005,
      title: '[캐시샵] 로얄 스타일 쿠폰 - 아케인 컬렉션',
      url: 'https://maplestory.nexon.com/News/CashShop/3005',
      date: kstDateTime(-3, '10:00'),
      thumbnail_url: null,
      date_sale_start: kstDateTime(-3, '10:00'),
      date_sale_end: kstDateTime(17, '23:59'),
      ongoing_flag: 'false'
    },
    {
      notice_id: 3004,
      title: '[캐시샵] 루나 쁘띠 펫 5기 - 별빛 요정',
      url: 'https://maplestory.nexon.com/News/CashShop/3004',
      date: kstDateTime(-6, '10:00'),
      thumbnail_url: null,
      date_sale_start: kstDateTime(-6, '10:00'),
      date_sale_end: kstDateTime(14, '23:59'),
      ongoing_flag: 'false'
    },
    {
      notice_id: 3003,
      title: '[캐시샵] 체인지 로얄 헤어/성형 쿠폰',
      url: 'https://maplestory.nexon.com/News/CashShop/3003',
      date: kstDateTime(-8, '10:00'),
      thumbnail_url: null,
      date_sale_start: kstDateTime(-8, '10:00'),
      date_sale_end: kstDateTime(10, '23:59'),
      ongoing_flag: 'false'
    },
    {
      notice_id: 3002,
      title: '[캐시샵] 하이퍼 확성기 · 슬롯 확장 패키지',
      url: 'https://maplestory.nexon.com/News/CashShop/3002',
      date: kstDateTime(-12, '10:00'),
      thumbnail_url: null,
      date_sale_start: null,
      date_sale_end: null,
      ongoing_flag: 'true'
    },
    {
      notice_id: 3001,
      title: '[캐시샵] 골드애플 스페셜 리워드 시즌',
      url: 'https://maplestory.nexon.com/News/CashShop/3001',
      date: kstDateTime(0, '10:00'),
      thumbnail_url: null,
      date_sale_start: kstDateTime(2, '10:00'),
      date_sale_end: kstDateTime(25, '23:59'),
      ongoing_flag: 'false'
    }
  ]

  return {
    eventNotice,
    eventSiteHtml,
    eventThumbSvgs,
    notice,
    updateNotice,
    cashshopNotice
  }
}

module.exports = {
  AVATARS,
  buildCharacters,
  buildNotesData,
  buildNoticeMocks,
  buildEquipmentResponse,
  buildStatResponse,
  buildHexaMatrixResponse,
  buildHexaStatResponse,
  buildSymbolResponse,
  buildUnionAll,
  buildHomeworkScheduler,
  buildStarforceHistory,
  buildPotentialHistory,
  buildCubeHistory
}
