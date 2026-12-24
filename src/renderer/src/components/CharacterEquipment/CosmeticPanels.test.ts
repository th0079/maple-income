import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { ZeroLook, ZeroLookImage } from '@shared/types'
import { AndroidPanel, CashBeautyPanel, PetPanel } from './CosmeticPanels'
import { ItemDetail } from './CosmeticWindow'
import {
  activePetKind,
  petTypeTone,
  availableCashPresets,
  beautyColorText,
  cashPresetItems,
  expireBadge,
  petSlots,
  prismLines,
  readPrism
} from './lib/cosmetic'
import type {
  AndroidEquipmentResponse,
  BeautyEquipmentResponse,
  CashItemEquipmentResponse,
  PetEquipmentResponse
} from './cosmeticTypes'

/* 착용 장비 확인의 캐시·뷰티·안드로이드·펫 탭 (2026-11-19 실제 응답 모양) */

const NOW = Date.parse('2026-11-19T12:00+09:00')

const pet: PetEquipmentResponse = {
  date: null,
  pet_1_name: '플로리안',
  pet_1_nickname: '플로리안',
  pet_1_icon: 'pet1.png',
  pet_1_pet_type: '루나 쁘띠',
  pet_1_date_expire: '2027-01-31T22:00+09:00',
  pet_1_equipment: {
    item_name: '블루밍 플로라',
    item_icon: 'eq1.png',
    item_option: [
      { option_type: '공격력', option_value: '44' },
      { option_type: '마력', option_value: '44' }
    ],
    scroll_upgrade: 8,
    scroll_upgradable: 0
  },
  pet_1_auto_skill: {
    skill_1: '블레싱 마하',
    skill_1_icon: 's1.png',
    skill_2: null,
    skill_2_icon: null
  },
  pet_1_skill: ['아이템 줍기', '자동 줍기'],
  pet_2_name: null,
  pet_3_name: '아기 사자',
  pet_3_nickname: '사자',
  pet_3_pet_type: '루나 드림',
  pet_3_date_expire: 'expired',
  pet_3_equipment: { item_name: null },
  pet_3_auto_skill: null,
  pet_3_skill: []
}

describe('펫 묶기', () => {
  it('이름이 있는 펫 자리만, 번호별 칸을 한 마리로 모은다', () => {
    const slots = petSlots(pet)
    expect(slots.map((slot) => slot.no)).toEqual([1, 3])
    expect(slots[0]).toMatchObject({
      name: '플로리안',
      petType: '루나 쁘띠',
      dateExpire: '2027-01-31T22:00+09:00',
      autoSkills: [{ name: '블레싱 마하', icon: 's1.png' }],
      skills: ['아이템 줍기', '자동 줍기']
    })
    expect(slots[0].equipment?.item_name).toBe('블루밍 플로라')
    expect(slots[1]).toMatchObject({ nickname: '사자', equipment: null, autoSkills: [] })
    expect(petSlots(null)).toEqual([])
  })
})

describe('남은 기간·색 글', () => {
  it('만료·남은 날·영구', () => {
    expect(expireBadge(null, NOW)).toBeNull()
    expect(expireBadge('expired', NOW)).toEqual({ text: '만료', expired: true })
    expect(expireBadge('2026-11-18T00:00+09:00', NOW)).toEqual({ text: '만료', expired: true })
    expect(expireBadge('2026-11-19T20:00+09:00', NOW)).toEqual({ text: 'D-day', expired: false })
    expect(expireBadge('2026-11-22T12:00+09:00', NOW)).toEqual({ text: 'D-3', expired: false })
  })

  it('헤어·성형 색은 믹스 염색이면 섞은 색·비율까지', () => {
    expect(
      beautyColorText({
        hair_name: 'x',
        base_color: '파란색',
        mix_color: '빨간색',
        mix_rate: '50'
      })
    ).toBe('파란색 · 빨간색 50%')
    expect(
      beautyColorText({ face_name: 'x', base_color: '파란색', mix_color: null, mix_rate: '0' })
    ).toBe('파란색')
    expect(beautyColorText(null)).toBeNull()
  })
})

describe('탭 화면', () => {
  it('캐시·뷰티: 헤어·성형·피부와 캐시 장비, 두 번째 외형은 있을 때만', () => {
    const cash = {
      date: null,
      character_gender: '남',
      character_class: '아란',
      cash_item_equipment_base: [
        {
          cash_item_equipment_part: '모자',
          cash_item_equipment_slot: '모자',
          cash_item_name: '달달 머리띠',
          cash_item_icon: 'hat.png',
          date_expire: null,
          cash_item_label: '스페셜라벨'
        },
        {
          cash_item_equipment_part: '기타',
          cash_item_equipment_slot: '새 부위',
          cash_item_name: '모르는 부위 아이템',
          cash_item_icon: 'x.png',
          date_expire: 'expired',
          date_option_expire: '2099-01-01T00:00+09:00'
        }
      ],
      additional_cash_item_equipment_base: []
    } as CashItemEquipmentResponse
    const beauty = {
      date: null,
      character_hair: {
        hair_name: '파란색 사고뭉치 헤어',
        base_color: '파란색',
        mix_color: '빨간색',
        mix_rate: '50'
      },
      character_face: {
        face_name: '한 입만 얼굴',
        base_color: '파란색',
        mix_color: null,
        mix_rate: '0'
      },
      character_skin: { skin_name: '홍조 꽃잎 피부' },
      additional_character_hair: null
    } as BeautyEquipmentResponse
    const html = renderToStaticMarkup(
      createElement(CashBeautyPanel, { cash, beauty, avatarUrl: 'me.png', characterName: '나' })
    )
    const cell = (slot: string): string =>
      html.split(`data-cosmetic-slot="${slot}"`)[1]?.split('data-cosmetic-slot')[0] ?? ''
    // 게임 코디 창처럼 부위 칸에 끼운다
    expect(cell('모자')).toContain('title="달달 머리띠"')
    expect(cell('모자')).toContain('src="hat.png"')
    expect(cell('망토')).toContain('disabled')
    // 아래 헤어·성형·피부
    expect(cell('beauty:hair')).toContain('title="파란색 사고뭉치 헤어"')
    expect(cell('beauty:skin')).toContain('title="홍조 꽃잎 피부"')
    // 배치에 없는 부위는 창 아래 줄에, 만료는 빨간 테두리
    expect(cell('새 부위')).toContain('title="모르는 부위 아이템 · 만료"')
    expect(cell('새 부위')).toContain('#ff5c5caa')
    // 남은 기간 뱃지: 만료는 칸에 `만료`, 영구 아이템은 뱃지 없음
    expect(cell('새 부위')).toMatch(/data-expire-badge="item"[^>]*>만료</)
    // 옵션 기간은 왼쪽 위에 보라 `D-N`
    expect(cell('새 부위')).toMatch(/data-expire-badge="option"[^>]*>D-\d+</)
    expect(cell('모자')).not.toContain('data-expire-badge')
    expect(html).toContain('src="me.png"')
    expect(html).not.toContain('두 번째 외형')
  })

  it('안드로이드: 없으면 없음, 있으면 이름·상점·캐시 장비', () => {
    expect(
      renderToStaticMarkup(
        createElement(AndroidPanel, {
          android: { android_name: null } as AndroidEquipmentResponse
        })
      )
    ).toContain('안드로이드 없음')
    const html = renderToStaticMarkup(
      createElement(AndroidPanel, {
        android: {
          date: null,
          android_name: '아스트리드로이드',
          android_nickname: '안드로이드',
          android_icon: 'a.png',
          android_description: null,
          android_hair: { hair_name: null, base_color: null, mix_color: null, mix_rate: '0' },
          android_face: { face_name: null, base_color: null, mix_color: null, mix_rate: '0' },
          android_skin: null,
          android_cash_item_equipment: [
            {
              cash_item_equipment_slot: '모자',
              cash_item_name: '메소레인저 화이트 헬멧',
              cash_item_icon: 'h.png',
              date_expire: null
            }
          ],
          android_gender: '기타',
          android_grade: '9',
          android_shop_usable_flag: '가능',
          android_ear_sensor_clip_flag: '미적용',
          android_non_humanoid_flag: '비인간형'
        }
      })
    )
    expect(html).toContain('아스트리드로이드')
    expect(html).toContain('잡화상점 가능 · 이어센서 클립 미적용')
    expect(html).toContain('title="메소레인저 화이트 헬멧"')
    // 헤어·성형이 없는 비인간형은 헤어 칸이 빈 칸
    const hair = html.split('data-cosmetic-slot="beauty:hair"')[1]?.split('data-cosmetic-slot')[0]
    expect(hair).toContain('disabled')
  })

  it('펫: 한 마리 한 줄, 펫 장비 주문서·옵션, 자동 스킬은 아이콘', () => {
    const html = renderToStaticMarkup(createElement(PetPanel, { pet }))
    expect(html.match(/data-pet-slot=/g)).toHaveLength(2)
    expect(html).toMatch(/블루밍 플로라<span[^>]*>\+(<!-- -->)?8<\/span>/)
    expect(html).toContain('공격력 +44 · 마력 +44')
    expect(html).toContain('title="블레싱 마하"')
    expect(html).toContain('펫 장비 없음')
    expect(renderToStaticMarkup(createElement(PetPanel, { pet: null }))).toContain('펫 없음')
  })
})

describe('코디 프리셋', () => {
  const item = (slot: string, name: string): Record<string, unknown> => ({
    cash_item_equipment_part: slot,
    cash_item_equipment_slot: slot,
    cash_item_name: name,
    cash_item_icon: `${name}.png`,
    date_expire: null
  })
  const cash = {
    date: null,
    character_gender: '남',
    character_class: '아란',
    preset_no: 1,
    cash_item_equipment_base: [item('모자', '달달 머리띠')],
    cash_item_equipment_preset_1: [item('모자', '꾸러기 모자'), item('무기', '슈퍼 참치')],
    cash_item_equipment_preset_2: [item('모자', '하보크 뿔')],
    cash_item_equipment_preset_3: [],
    additional_cash_item_equipment_base: [],
    additional_cash_item_equipment_preset_1: []
  } as unknown as CashItemEquipmentResponse

  it('착용 중·기본 코디·프리셋 1~3 중 아이템이 있는 것만 고르고, 고른 코디의 캐시 장비', () => {
    expect(availableCashPresets(cash, 'base')).toEqual(['equipped', 'basic', '1', '2'])
    expect(availableCashPresets(cash, 'additional')).toEqual(['equipped'])
    expect(cashPresetItems(cash, 'base', '1').map((i) => i.cash_item_name)).toEqual([
      '꾸러기 모자',
      '슈퍼 참치'
    ])
    expect(cashPresetItems(cash, 'base', 'basic')[0].cash_item_name).toBe('달달 머리띠')
    expect(cashPresetItems(null, 'base', '1')).toEqual([])
    expect(cashPresetItems(null, 'base', 'equipped')).toEqual([])
  })

  it('착용 중은 기본 코디 위에 적용 중인 프리셋을 칸마다 덮은 모습', () => {
    const names = (value: Record<string, unknown>): string[] =>
      cashPresetItems(value as unknown as CashItemEquipmentResponse, 'base', 'equipped').map(
        (i) => i.cash_item_name
      )
    const overall = { ...item('상의', '산타 한벌옷'), cash_item_equipment_part: '한벌옷' }
    const layered = {
      ...cash,
      cash_item_equipment_base: [
        item('모자', '크라운'),
        item('상의', '로브'),
        item('하의', '바지'),
        item('무기', '불타는 검')
      ],
      cash_item_equipment_preset_1: [item('모자', '산타 모자'), overall],
      cash_item_equipment_preset_2: [item('상의', '셔츠')]
    }
    // 프리셋이 비운 무기는 기본 코디, 한벌옷이 덮은 하의는 가려진다
    expect(names(layered)).toEqual(['산타 모자', '산타 한벌옷', '불타는 검'])
    expect(names({ ...layered, preset_no: 2 })).toEqual(['셔츠', '크라운', '바지', '불타는 검'])
    // 적용 중인 프리셋이 비었거나 번호를 모르면 기본 코디 그대로 (기본 코디 탭은 따로 두지 않는다)
    for (const preset_no of [3, 0, null, undefined]) {
      expect(names({ ...layered, preset_no })).toEqual(['크라운', '로브', '바지', '불타는 검'])
      expect(
        availableCashPresets(
          { ...layered, preset_no } as unknown as CashItemEquipmentResponse,
          'base'
        )
      ).toEqual(['equipped', '1', '2'])
    }
  })

  it('창 위에 착용 중·기본 코디·프리셋 탭, 처음은 착용 중', () => {
    const html = renderToStaticMarkup(
      createElement(CashBeautyPanel, { cash, beauty: null, avatarUrl: null, characterName: '나' })
    )
    expect(html).toContain('aria-label="코디 프리셋"')
    expect(html).toMatch(/aria-pressed="true"[^>]*>착용 중</)
    expect(html).toContain('>프리셋 1<')
    expect(html).toContain('>프리셋 2<')
    expect(html).not.toContain('>프리셋 3<')
    expect(html).toContain('>기본 코디<')
    expect(html).not.toContain('두 번째 외형')
    expect(html).toContain('title="꾸러기 모자"')
    expect(html).not.toContain('title="달달 머리띠"')
  })

  it('제로는 알파·베타를 나눠 고르고, 가운데 그림도 고른 쪽 한 명', () => {
    const zero = {
      ...cash,
      character_class: '제로',
      character_look_mode: '1',
      cash_item_equipment_base: [item('모자', '크라운')],
      cash_item_equipment_preset_1: [item('모자', '알파 머리띠')],
      additional_cash_item_equipment_base: [item('모자', '크라운'), item('무기', '검')],
      additional_cash_item_equipment_preset_1: [item('모자', '베타 모자')]
    } as unknown as CashItemEquipmentResponse
    expect(cashPresetItems(zero, 'base', 'equipped').map((i) => i.cash_item_name)).toEqual([
      '알파 머리띠'
    ])
    expect(cashPresetItems(zero, 'additional', 'equipped').map((i) => i.cash_item_name)).toEqual([
      '베타 모자',
      '검'
    ])
    const image = (url: string): ZeroLookImage => ({
      url,
      date: '2026-12-23',
      refreshedAt: '2026-12-24'
    })
    const render = (look: ZeroLook | null): string =>
      renderToStaticMarkup(
        createElement(CashBeautyPanel, {
          cash: zero,
          beauty: null,
          avatarUrl: 'beta.png',
          look,
          characterName: '나'
        })
      )
    const html = render({
      alpha: image('alpha.png'),
      beta: image('beta.png'),
      checkedThrough: '2026-12-23'
    })
    expect(html).toMatch(/aria-pressed="true"[^>]*>알파</)
    expect(html).toContain('>베타<')
    expect(html).not.toContain('두 번째 외형')
    expect(html).toContain('src="alpha.png"')
    expect(html).not.toContain('src="beta.png"')
    expect(html).not.toContain('data-zero-pair')
    // 알파 그림을 아직 못 찾았으면 지금 조작 중인 베타 그림을 알파로 보여 주지 않는다
    expect(render(null)).not.toContain('src="beta.png"')
  })
})

describe('월드 공유', () => {
  it('월드 공유 마스터라벨 장착 장비가 있으면 코디에 월드 공유 (기본 외형만)', () => {
    const cash = {
      date: null,
      character_gender: '남',
      character_class: '아란',
      cash_item_equipment_base: [],
      world_share_master_label_activate_flag: '1',
      world_share_master_label_base: [
        {
          cash_item_equipment_part: '모자',
          cash_item_equipment_slot: '모자',
          cash_item_name: '마스터라벨 모자',
          cash_item_icon: 'm.png',
          date_expire: null
        }
      ]
    } as unknown as CashItemEquipmentResponse
    expect(availableCashPresets(cash, 'base')).toEqual(['equipped', 'world'])
    expect(availableCashPresets(cash, 'additional')).toEqual(['equipped'])
    expect(cashPresetItems(cash, 'base', 'world')[0].cash_item_name).toBe('마스터라벨 모자')
    const html = renderToStaticMarkup(
      createElement(CashBeautyPanel, { cash, beauty: null, avatarUrl: null, characterName: '나' })
    )
    expect(html).toContain('>월드 공유<')
  })

  const worldPet: PetEquipmentResponse = {
    date: null,
    pet_activate_flag: '1',
    pet_1_name: '캐릭터 펫',
    world_share_pet_1_name: '공유 펫',
    world_share_pet_1_pet_type: '루나 스윗',
    world_share_pet_1_skill: ['아이템 줍기']
  }

  it('월드 공유 펫은 world_share_pet_N_* 칸, 활성화된 쪽은 pet_activate_flag', () => {
    expect(activePetKind(worldPet)).toBe('world')
    expect(activePetKind(pet)).toBe('character')
    expect(petSlots(worldPet, 'world')).toMatchObject([
      { no: 1, name: '공유 펫', petType: '루나 스윗', skills: ['아이템 줍기'] }
    ])
    expect(petSlots(worldPet).map((slot) => slot.name)).toEqual(['캐릭터 펫'])
  })

  it('펫 탭: 월드 공유 펫이 활성화돼 있으면 처음부터 월드 공유 펫, 활성화된 쪽에 ON', () => {
    const html = renderToStaticMarkup(createElement(PetPanel, { pet: worldPet }))
    expect(html).toContain('aria-label="펫 종류"')
    expect(html).toMatch(/aria-pressed="true"[^>]*>월드 공유 펫<span[^>]*>ON</)
    expect(html).toContain('공유 펫')
    expect(html).not.toContain('>캐릭터 펫</span>')
    // 월드 공유 펫이 없고 캐릭터 펫이 활성화돼 있으면 탭 없이 캐릭터 펫
    expect(renderToStaticMarkup(createElement(PetPanel, { pet }))).not.toContain('펫 종류')
  })
})

describe('캐시 장비 상세의 옵션 유효 기간', () => {
  const detail = (optionExpire: string | null): string =>
    renderToStaticMarkup(
      createElement(ItemDetail, {
        item: {
          slot: '모자',
          name: '라벨 모자',
          icon: null,
          options: ['올스탯 : +5'],
          dateExpire: null,
          optionExpire
        }
      })
    )

  it('옵션 줄 아래에 옵션 유효 기간, 만료면 만료, 무제한이면 표시 없음', () => {
    expect(detail('2099-12-20T00:00+09:00')).toMatch(
      /옵션 유효 기간 : 2099-12-20 00:00까지 \(D-\d+\)/
    )
    expect(detail('expired')).toContain('옵션 유효 기간 만료')
    expect(detail(null)).not.toContain('data-option-expire')
    expect(detail(null)).toContain('올스탯 : +5')
  })
})

describe('컬러링·이펙트 프리즘', () => {
  // 2026-11-27 실제 응답 모양 (색조 0~359, 채도·명도 ±)
  const prism = {
    color_range: '전체 색상 계열',
    hue: 198,
    saturation: -12,
    value: 0,
    black_inclusive_flag: '1'
  }

  it('readPrism: 값이 있으면 화면 값, 없으면 null', () => {
    expect(readPrism(prism)).toEqual({
      colorRange: '전체 색상 계열',
      hue: 198,
      saturation: -12,
      value: 0,
      blackInclusive: true
    })
    expect(readPrism(null)).toBeNull()
    expect(readPrism({ color_range: null, hue: null, saturation: null, value: null })).toBeNull()
  })

  it('readPrism: 검은색 포함 칸이 없으면(안드로이드) null', () => {
    expect(readPrism({ color_range: '빨간색 계열', hue: 5, saturation: 0, value: 0 })).toEqual({
      colorRange: '빨간색 계열',
      hue: 5,
      saturation: 0,
      value: 0,
      blackInclusive: null
    })
    expect(readPrism(undefined)).toBeNull()
  })

  it('prismLines: 부호 붙인 색조·채도·명도, 검은색 포함이면 한 줄 더', () => {
    expect(prismLines(readPrism(prism)!)).toEqual([
      '색상 범위 : 전체 색상 계열',
      '색조 : 198',
      '채도 : -12',
      '명도 : 0',
      '순수한 검은색 명도 조절 포함'
    ])
  })

  it('코디 프리셋 아이템은 적용 여부가 0이어도 프리즘 값이 있으면 무지개 점 (실제 응답 모양)', () => {
    const cash = {
      date: null,
      character_gender: '여',
      character_class: '아란',
      cash_item_equipment_base: [],
      cash_item_equipment_preset_1: [
        {
          cash_item_equipment_part: '모자',
          cash_item_equipment_slot: '모자',
          cash_item_name: '파핑 스카이 캡',
          cash_item_icon: 'cap.png',
          date_expire: null,
          cash_item_coloring_prism: {
            color_range: '파란색 계열',
            hue: 128,
            saturation: 10,
            value: 47,
            black_inclusive_flag: '0'
          },
          coloring_prism_flag: '0',
          cash_item_effect_prism: null,
          effect_prism_flag: '0'
        }
      ]
    } as unknown as CashItemEquipmentResponse
    expect(cashPresetItems(cash, 'base', '1')).toHaveLength(1)
    const item = cashPresetItems(cash, 'base', '1')[0]
    expect(readPrism(item.cash_item_coloring_prism)).toMatchObject({
      colorRange: '파란색 계열',
      hue: 128
    })
  })

  it('캐시 장비 칸에 무지개 점, 상세에 컬러링·이펙트 프리즘 (값 없는 아이템은 없음)', () => {
    const cash = {
      date: null,
      character_gender: '남',
      character_class: '아란',
      cash_item_equipment_base: [
        {
          cash_item_equipment_part: '무기',
          cash_item_equipment_slot: '무기',
          cash_item_name: '프리즘 무기',
          cash_item_icon: 'weapon.png',
          date_expire: null,
          cash_item_coloring_prism: prism,
          coloring_prism_flag: '1',
          cash_item_effect_prism: { ...prism, hue: 359, value: 74, black_inclusive_flag: '0' },
          effect_prism_flag: '1'
        },
        {
          cash_item_equipment_part: '모자',
          cash_item_equipment_slot: '모자',
          cash_item_name: '그냥 모자',
          cash_item_icon: 'hat.png',
          date_expire: null,
          cash_item_coloring_prism: null,
          coloring_prism_flag: '0',
          cash_item_effect_prism: null,
          effect_prism_flag: '0'
        }
      ]
    } as CashItemEquipmentResponse
    const html = renderToStaticMarkup(
      createElement(CashBeautyPanel, { cash, beauty: null, avatarUrl: null, characterName: '나' })
    )
    const cell = (slot: string): string =>
      html.split(`data-cosmetic-slot="${slot}"`)[1]?.split('data-cosmetic-slot')[0] ?? ''
    expect(cell('무기')).toContain('data-prism-dot')
    expect(cell('무기')).toContain('title="컬러링 프리즘 · 이펙트 프리즘"')
    expect(cell('모자')).not.toContain('data-prism-dot')

    const detail = renderToStaticMarkup(
      createElement(ItemDetail, {
        item: {
          slot: '무기',
          name: '프리즘 무기',
          icon: null,
          options: [],
          dateExpire: null,
          coloringPrism: readPrism(prism),
          effectPrism: readPrism({ ...prism, hue: 359, value: 74, black_inclusive_flag: '0' })
        }
      })
    )
    expect(detail).toContain('data-prism-detail="컬러링 프리즘"')
    expect(detail).toContain('data-prism-detail="이펙트 프리즘"')
    expect(detail).toContain('색조 : 198')
    expect(detail).toContain('색조 : 359')
    expect(detail).toContain('명도 : +74')
    expect(detail.match(/순수한 검은색 명도 조절 포함/g)).toHaveLength(1)
  })

  it('안드로이드 캐시 장비도 값이 있으면 무지개 점', () => {
    const android = {
      date: null,
      android_name: '안드로이드',
      android_icon: 'a.png',
      android_cash_item_equipment: [
        {
          cash_item_equipment_slot: '모자',
          cash_item_name: '안드 모자',
          cash_item_icon: 'ah.png',
          date_expire: null,
          cash_item_coloring_prism: { color_range: '빨간색 계열', hue: 5, saturation: 0, value: 0 }
        }
      ]
    } as unknown as AndroidEquipmentResponse
    const html = renderToStaticMarkup(createElement(AndroidPanel, { android }))
    expect(html).toContain('data-prism-dot')
  })
})

describe('펫 종류 뱃지', () => {
  it('루나 쁘띠 보라 · 루나 드림 파랑 · 루나 스윗 분홍 · 원더 블랙 노랑 · 그 밖은 일반 (띄어쓰기 무시)', () => {
    expect(petTypeTone('루나 쁘띠')).toBe('petit')
    expect(petTypeTone('루나드림')).toBe('dream')
    expect(petTypeTone('루나 스윗')).toBe('sweet')
    expect(petTypeTone('원더 블랙')).toBe('wonderBlack')
    expect(petTypeTone('일반 펫')).toBe('normal')
    expect(petTypeTone(null)).toBe('normal')
    const html = renderToStaticMarkup(createElement(PetPanel, { pet }))
    expect(html).toMatch(/data-pet-type="petit"[^>]*>루나 쁘띠</)
    expect(html).toMatch(/data-pet-type="dream"[^>]*>루나 드림</)
    // 종류가 비어 있으면(원더 펫이 아니면) 일반 펫
    const normal = renderToStaticMarkup(
      createElement(PetPanel, {
        pet: { date: null, pet_1_name: '아기 하마', pet_1_pet_type: null }
      })
    )
    expect(normal).toMatch(/data-pet-type="normal"[^>]*>일반 펫</)
  })
})
