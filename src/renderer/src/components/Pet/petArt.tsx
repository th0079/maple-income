import React from 'react'

/**
 * 펫 그림 — 메이플스토리 원형 몬스터 도트를 오른쪽 보기로 재현한 SVG (36×36).
 * 눈은 `pet-eye`(깜빡임), 몸 전체는 PetSprite의 `pet-motion`(숨쉬기·걷기·유영)이 움직인다 — 스타일은 index.css.
 * 스프라이트로 바꿀 때: 해당 id의 그림을 `<img src={…} className="h-full w-full" alt="" />`로 바꾸면 된다
 * (오른쪽을 보는 그림으로 그리면 왼쪽은 자동으로 뒤집힌다).
 */

const ART: Record<string, React.JSX.Element> = {
  // 달팽이: 메이플스토리 원형 도트(37×26, 오른쪽 보기) — 청록 소용돌이 껍데기·연보라 흰 몸·위로 솟은 두 눈자루와 웃는 눈
  snail: (
    <g transform="translate(1.2 9.4) scale(0.91 0.96)">
      {/* 뒤쪽 눈자루 (살짝 왼쪽 위) */}
      <path
        d="M27.5 14 Q26 7 29.5 3.6 Q32.5 2 34.5 5.2 Q34.5 9.5 30.8 11.5 Z"
        fill="#b8b8ee"
        stroke="#000000"
        strokeWidth={1.3}
        strokeLinejoin="round"
      />
      {/* 연보랏빛 흰 몸통 + 앞쪽 눈자루·둥근 눈방울 */}
      <path
        d="M4.5 24.8 Q11 23 17 20.5 Q24.5 17 27.5 12 Q28.5 7 31 4.2 Q35 2.6 36.2 6.8 Q36.8 11.5 32.8 13 Q30 14.5 28.8 18.8 Q27.2 23.8 22.8 25.2 H4.5 Z"
        fill="#f4f4ff"
        stroke="#000000"
        strokeWidth={1.35}
        strokeLinejoin="round"
      />
      {/* 연보라 몸통 아랫부분 음영 */}
      <path
        d="M8.5 23.6 Q17 21.8 24.5 17.5 Q27.5 14 28.8 10.5 Q29.6 13.8 27.6 18.6 Q26 22.8 21.8 24 H8.5 Z"
        fill="#b8b8ee"
      />
      {/* 둥근 눈알과 웃는 호(^) 눈 */}
      <circle cx={32.4} cy={8.2} r={3.8} fill="#ffffff" stroke="#000000" strokeWidth={1.15} />
      <g className="pet-eye">
        <path
          d="M30.2 8.8 Q32.4 5.4 34.6 8.8"
          fill="none"
          stroke="#000000"
          strokeWidth={1.55}
          strokeLinecap="round"
        />
      </g>
      {/* 청록 소용돌이 껍데기 (짙은 청록 바탕 → 밝은 옥빛 광택 → 안쪽 소용돌이) */}
      <path
        d="M12.5 2.4 C5.6 2.4 1.2 7.6 1.2 14 C1.2 19.6 5.4 23.2 11.6 23.2 C18.6 23.2 23.6 18.8 23.6 12.6 C23.6 6.8 18.8 2.4 12.5 2.4 Z"
        fill="#0d6e66"
        stroke="#000000"
        strokeWidth={1.45}
      />
      <path
        d="M12.6 3.5 C17.8 3.5 21.8 7.2 22 12.4 C20 7.6 16.2 5.4 10.4 6.2 C5.6 6.8 3.2 10.4 3 14.4 C2.2 9.2 6.4 3.5 12.6 3.5 Z"
        fill="#2ea89c"
      />
      <path
        d="M14.2 5.4 Q18.8 7.2 19.8 11.8"
        fill="none"
        stroke="#86efe3"
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      {/* 껍데기 나선 소용돌이선 */}
      <path
        d="M10.4 14.2 C10.4 12.6 12.2 12.2 13 13.4 C14.2 15.2 12.2 17.6 9.8 17.2 C6.8 16.6 5.6 13.2 7.2 10.4 C9.2 7 14.4 6.8 17.4 10 C19.8 12.8 19 18 15 20.6"
        fill="none"
        stroke="#042f2e"
        strokeWidth={1.45}
        strokeLinecap="round"
      />
      <path
        d="M9.8 17.8 C6.4 17.2 5 13.4 6.8 10.2"
        fill="none"
        stroke="#2ea89c"
        strokeWidth={0.9}
        strokeLinecap="round"
      />
    </g>
  ),
  // 슬라임: 메이플스토리 원형 도트(64×49, 오른쪽 보기) — 물방울 연두 젤리·뒤로 넘긴 방울 더듬이·노란 십자(+) 눈·:3 입
  slime: (
    <g transform="translate(1.2 7.2) scale(0.535 0.56)">
      {/* 머리 꼭대기에서 왼쪽 뒤로 크게 아치를 그리며 넘긴 더듬이와 끝 방울 */}
      <path
        d="M36 9 Q30 0.5 21.5 3.5 Q13.5 6.8 14 21.5 Q14 33 6 36.5"
        fill="none"
        stroke="#000000"
        strokeWidth={1.7}
        strokeLinecap="round"
      />
      <circle cx={5.4} cy={37} r={3.6} fill="#38d91e" stroke="#000000" strokeWidth={1.55} />
      <circle cx={4.4} cy={35.8} r={1.3} fill="#ccff66" />
      {/* 탱글탱글한 물방울형 연두 젤리 몸통 */}
      <path
        d="M36 9.2
           Q43 18 52.5 21.8
           Q61.5 25.5 61.5 34.5
           Q61.5 44.5 47.5 47.5
           Q34 49 23.5 44.8
           Q14.5 40.5 14.5 32.5
           Q14.5 24 23.5 18.5
           Q31.5 13.5 36 9.2 Z"
        fill="#3be320"
        stroke="#000000"
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      {/* 위쪽 밝은 연두 광택 & 아래쪽 짙은 초록 반사 음영 */}
      <path
        d="M35.8 11.4 Q41.5 19.5 51.5 23.2 Q58.5 26 59 33 Q52 27 40 27 Q25 27 18.5 35.5 Q16.5 26 24.5 20.5 Q31.5 15.8 35.8 11.4 Z"
        fill="#8ef840"
      />
      <path
        d="M18.5 39 Q28 46.5 46.5 45.8 Q57.5 43.2 59.5 35.8 Q56.5 41.8 45.5 43.5 Q30 44.5 18.5 39 Z"
        fill="#159918"
      />
      {/* 젤리 특유 하얀 반짝이 하이라이트 */}
      <ellipse cx={25.5} cy={27} rx={5.2} ry={3.4} fill="#e8ffcc" transform="rotate(-26 25.5 27)" />
      <circle cx={21} cy={33.5} r={1.8} fill="#ffffff" opacity={0.9} />
      <path
        d="M55.5 29 Q58.8 33 56.5 38"
        fill="none"
        stroke="#d9ff88"
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      {/* 노란 십자(+) 눈 — 검정 테두리 안에 선명한 노란 + 빛 */}
      <g className="pet-eye">
        <circle cx={36.2} cy={29.5} r={4.2} fill="#000000" />
        <path
          d="M36.2 26.6 V32.4 M33.3 29.5 H39.1"
          stroke="#ffee22"
          strokeWidth={2.1}
          strokeLinecap="round"
        />
      </g>
      <g className="pet-eye">
        <circle cx={53.6} cy={27.4} r={3.6} fill="#000000" />
        <path
          d="M53.6 24.9 V29.9 M51.1 27.4 H56.1"
          stroke="#ffee22"
          strokeWidth={1.9}
          strokeLinecap="round"
        />
      </g>
      {/* 작고 귀여운 :3(w) 입 */}
      <path
        d="M43 30.8 Q44.8 33.4 46.4 31.2 Q48.2 33.4 49.8 30.6"
        fill="none"
        stroke="#000000"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  ),
  // 주황버섯: 메이플스토리 원형 도트(63×58, 오른쪽 보기) — 노란 점박이 넓은 주황 갓·갈색 주름·통통한 크림 몸통·점눈·:3 입
  'orange-mushroom': (
    <g transform="translate(1.8 4.4) scale(0.515 0.525)">
      {/* 갓 안쪽 어두운 주름 테두리 */}
      <ellipse
        cx={31.5}
        cy={27.5}
        rx={24}
        ry={10}
        fill="#7d6e54"
        stroke="#000000"
        strokeWidth={1.8}
      />
      <path
        d="M12 28 L16 23 M18 25 L21 20 M45 25 L42 20 M51 28 L47 23"
        stroke="#4f4432"
        strokeWidth={1.4}
      />
      {/* 통통하고 둥근 크림빛 몸통 */}
      <path
        d="M15.5 26
           Q14 33 11.5 39
           Q9.5 47 15.5 53
           Q22 57.5 32.5 57.5
           Q44.5 57.5 50.5 52
           Q57.5 45.5 54 37.5
           Q50.5 32 47.5 26
           Q39 21 31.5 21
           Q23 21 15.5 26 Z"
        fill="#f6efd9"
        stroke="#000000"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {/* 몸통 왼쪽·아래쪽 부드러운 회베이지 음영 */}
      <path
        d="M16 27 Q14.5 34 12.2 40 Q10.8 48.5 18 53.5 Q25 56.2 35.5 56 Q23 54 18.5 47.5 Q15.5 41 19 30 Z"
        fill="#cfc6ab"
      />
      <path d="M19 54 Q32 57.2 47 52.5 Q36 54.5 24 53.8 Z" fill="#afa58b" />
      {/* 갓 아래쪽 그림자 */}
      <path
        d="M15.5 27.5 Q31.5 21.5 47.5 27.5 Q47 24 44.5 22.5 Q31.5 19.5 18.5 22.5 Q16 24 15.5 27.5 Z"
        fill="#b8ae93"
      />
      {/* 넓고 볼록한 주황색 버섯 갓 (바탕 칠 → 음영·노란 반점 → 검은 외곽선 순으로 그려 반점이 갓 밖으로 삐져나오지 않게 한다) */}
      <path
        d="M2.2 26.5
           C1.8 16 11.5 3.2 27.5 2.4
           C43.5 1.8 59.5 10.5 60.5 22.5
           C61 28.5 55.5 33.5 51.5 33
           C52.5 27 44.5 19.8 32 19.6
           C19 19.4 11 26.5 11.5 34.5
           C6.5 34.5 2.5 31.5 2.2 26.5 Z"
        fill="#f98208"
      />
      {/* 갓 아랫면 짙은 주황 음영 */}
      <path
        d="M4.2 29 Q9 32.5 11 33 Q10.8 25.5 18 22 Q11.5 22 4.2 29 Z M52.2 31.8 Q57.5 30.5 59.2 24.5 Q56 21 48 21.5 Q52.5 25.5 52.2 31.8 Z"
        fill="#c85304"
      />
      {/* 갓 안쪽 큼직한 노란 반점들 */}
      <ellipse cx={24.5} cy={11.2} rx={7} ry={5} fill="#ffee22" transform="rotate(-10 24.5 11.2)" />
      <ellipse
        cx={42.5}
        cy={11.8}
        rx={5.6}
        ry={3.8}
        fill="#ffee22"
        transform="rotate(18 42.5 11.8)"
      />
      <ellipse
        cx={11.2}
        cy={19.4}
        rx={3.6}
        ry={2.7}
        fill="#ffd418"
        transform="rotate(-26 11.2 19.4)"
      />
      <ellipse
        cx={52.6}
        cy={20.2}
        rx={3.2}
        ry={2.5}
        fill="#ffd418"
        transform="rotate(24 52.6 20.2)"
      />
      <ellipse cx={35.8} cy={16.6} rx={2.5} ry={1.8} fill="#ffbc14" />
      <path
        d="M2.2 26.5
           C1.8 16 11.5 3.2 27.5 2.4
           C43.5 1.8 59.5 10.5 60.5 22.5
           C61 28.5 55.5 33.5 51.5 33
           C52.5 27 44.5 19.8 32 19.6
           C19 19.4 11 26.5 11.5 34.5
           C6.5 34.5 2.5 31.5 2.2 26.5 Z"
        fill="none"
        stroke="#000000"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {/* 동글동글한 까만 점눈 + 귀여운 :3 입 */}
      <g className="pet-eye">
        <circle cx={23.5} cy={31.2} r={2.5} fill="#000000" />
      </g>
      <g className="pet-eye">
        <circle cx={42.2} cy={30.4} r={2.5} fill="#000000" />
      </g>
      <path
        d="M30 31.8 Q31.6 35 33.4 32.8 Q35.2 35 36.8 31.6"
        fill="none"
        stroke="#000000"
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  ),
  // 리본돼지: 메이플스토리 원형 도트(68×49, 오른쪽 보기) — 등 위 빨간 리본 매듭·몸통 빨간 띠·게슴츠레한 눈·둥근 코
  'ribbon-pig': (
    <g transform="translate(0.6 9.8) scale(0.515 0.515)">
      {/* 꼬불꼬불한 꼬리 */}
      <path
        d="M11 32 Q4 33 3.5 28.5 Q3 25 6.8 25.5 Q9.5 26 7.5 29"
        fill="none"
        stroke="#000000"
        strokeWidth={2.8}
        strokeLinecap="round"
      />
      <path
        d="M11 32 Q4 33 3.5 28.5 Q3 25 6.8 25.5 Q9.5 26 7.5 29"
        fill="none"
        stroke="#f8b4a0"
        strokeWidth={1.3}
        strokeLinecap="round"
      />
      {/* 통통한 살구분홍 몸통과 짧은 다리 */}
      <path
        d="M13 38 L12.5 45.5 H17.5 L19 42 H22 L22.5 45.5 H27 L28.5 42.5 Q39 44.5 51.5 44.5 Q61 44.5 63.5 39.5 Q65 32.5 60 25.5 Q56 17.5 46 14.8 Q34 12.2 23 17 Q14 21.5 11.5 31 Q11 35.5 13 38 Z"
        fill="#ffd5c4"
        stroke="#000000"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {/* 몸통 아래쪽·볼 살구-주황 음영 */}
      <path
        d="M13 35 Q20 41 34 41.5 Q49 43 60.5 39 Q56 44 45 43.5 Q28 43 13.5 38 Z"
        fill="#f0927e"
      />
      {/* 등·옆구리를 세로로 감는 빨간 리본 띠 + 등 위 리본 매듭 */}
      <path
        d="M35.5 14 Q25.5 22 26 32.5 Q26.5 39.5 32.5 43.2 L37.5 43.2 Q31.5 38.5 31.2 31.5 Q31 22 40.5 14.5 Z"
        fill="#dc2626"
        stroke="#000000"
        strokeWidth={1.7}
        strokeLinejoin="round"
      />
      <path
        d="M36 14 Q29.5 7 28 2.5 Q35 4.2 39 10.5 Q44 6.5 51 8.5 Q46.5 12.5 41 14 Z"
        fill="#ef4444"
        stroke="#000000"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <circle cx={38.8} cy={12.8} r={2.8} fill="#b91c1c" stroke="#000000" strokeWidth={1.3} />
      {/* 귀 & 앞다리 발굽 */}
      <path
        d="M43 17 Q47.5 14.5 52.5 16.5 Q50.5 20.5 44.5 20 Z"
        fill="#f2a28c"
        stroke="#000000"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <path
        d="M32 36 Q35.5 36 37 39.5 Q35 42.5 31.5 41 Z"
        fill="#6b3b2a"
        stroke="#000000"
        strokeWidth={1.3}
      />
      {/* 둥글고 볼록한 빨간빛 돼지 코 */}
      <ellipse
        cx={58}
        cy={38}
        rx={6.4}
        ry={5.4}
        fill="#fb7168"
        stroke="#000000"
        strokeWidth={1.9}
      />
      <ellipse cx={56.5} cy={35.8} rx={2.5} ry={1.4} fill="#fecaca" opacity={0.75} />
      <ellipse cx={56} cy={38.2} rx={1.4} ry={2.2} fill="#450a0a" />
      <ellipse cx={60.5} cy={38.2} rx={1.3} ry={2.1} fill="#450a0a" />
      {/* 메이플 리본돼지 특유의 게슴츠레 반쯤 감긴 흰 눈과 눈꺼풀 */}
      <g className="pet-eye">
        <ellipse
          cx={45.5}
          cy={29.5}
          rx={6.2}
          ry={5.4}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={1.8}
        />
        <path
          d="M39.5 27.5 Q45.5 25.5 51.5 28 L51.2 24.5 Q45.5 22.5 39.8 25 Z"
          fill="#f0a894"
          stroke="#000000"
          strokeWidth={1.4}
        />
        <circle cx={48.2} cy={30.4} r={1.8} fill="#000000" />
      </g>
      <g className="pet-eye">
        <ellipse
          cx={58.2}
          cy={29.2}
          rx={4.2}
          ry={4.6}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={1.7}
        />
        <path
          d="M54.2 27.2 Q58.5 25.5 62.2 27.5 L61.5 24.8 Q58 23.5 54.4 25.2 Z"
          fill="#f0a894"
          stroke="#000000"
          strokeWidth={1.3}
        />
        <circle cx={59.8} cy={30} r={1.5} fill="#000000" />
      </g>
    </g>
  ),
  // 스텀프: 메이플스토리 원형 도트(62×51, 오른쪽 보기) — 평평하게 잘린 어두운 갈색 나무 그루터기·나무껍질 결·중앙 세로 외눈·굵은 뿌리 다리
  stump: (
    <g transform="translate(1.8 6.8) scale(0.525 0.545)">
      {/* 왼쪽 뒤 어두운 뿌리 다리 */}
      <path
        d="M9 31 Q3 35 2.5 43 L4 48 H15.5 L16 43 Q12 42 12 36 Z"
        fill="#594228"
        stroke="#000000"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {/* 그루터기 몸통 + 앞·뒤 굵은 뿌리 다리 */}
      <path
        d="M6.5 3.5
           H51.5
           L54.5 9
           V28.5
           Q59.5 34 59.5 42.5
           L61 47.5
           H47.5
           L46.5 43.5
           Q44 43 42.5 40
           L39.5 45.5
           H29
           L31 40
           Q27 41 25.5 44.5
           L24.5 48.5
           H11.5
           L12 43.5
           Q13 38 11.5 33.5
           Q6.5 28 7 18
           V9 Z"
        fill="#9a7748"
        stroke="#000000"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {/* 나무껍질 왼쪽·아래 어두운 세로 음영 */}
      <path d="M7.8 4.5 H19.5 V29 Q15 31 12 33 Q7.8 27 7.8 18 Z" fill="#664b29" />
      <path
        d="M27 32 Q36 33 43 30 L40 43.5 H31 Z M48 34 Q54 36 58.5 42 L59.5 46.5 H48.5 Z"
        fill="#664b29"
      />
      {/* 나무껍질 세로 홈과 갈라진 결 */}
      <path
        d="M15 5 V28 M23 5 V31 M30 28 V42 M46 5 V28 M50 18 Q53 26 53 35 M18 33 Q24 35 23 44 M45 31 Q51 32 54 43"
        fill="none"
        stroke="#362410"
        strokeWidth={1.7}
        strokeLinecap="round"
      />
      <path
        d="M19 7 V24 M42 7 V26 M20 36 Q22 41 19 45 M50 32 Q54 36 53 42"
        fill="none"
        stroke="#c09a64"
        strokeWidth={1.4}
        strokeLinecap="round"
      />
      {/* 메이플 스텀프의 상징: 껍질 한가운데 박힌 세로형 주황 테두리 외눈 */}
      <g className="pet-eye">
        <path
          d="M37.5 6.5 Q45.5 13 44.5 20.5 Q43 26.5 37.5 28.5 Q31.5 26.5 30.2 20.5 Q29.5 13 37.5 6.5 Z"
          fill="#261608"
        />
        <path
          d="M37.5 8.5 Q42.5 13.5 42 19.5 Q41 24.8 37.5 26.2 Q33.8 24.8 32.8 19.5 Q32.5 13.5 37.5 8.5 Z"
          fill="#d96b14"
        />
        <ellipse
          cx={37.5}
          cy={17.5}
          rx={4.5}
          ry={6}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={1.3}
        />
        <ellipse cx={37.8} cy={17.8} rx={1.9} ry={2.6} fill="#000000" />
        <circle cx={38.6} cy={16.5} r={0.8} fill="#ffffff" />
      </g>
    </g>
  ),
  // 페페: 메이플스토리 원형 도트(63×56, 오른쪽 보기) — 통통한 파란 펭귄·노란 3봉 왕관과 빨간 보석·동그란 흰 눈·주황 부리·뒤로 뻗은 꼬리
  pepe: (
    <g transform="translate(1.4 4.6) scale(0.525 0.535)">
      {/* 노란 오리발 */}
      <path
        d="M23 50.5 H38.5 L40 54.5 H21 Z M42.5 50.5 H57.5 L59 54.5 H41 Z"
        fill="#facc15"
        stroke="#000000"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      {/* 뒤로 뾰족하게 뻗은 파란 꼬리 + 통통한 파란 펭귄 몸통 */}
      <path
        d="M2.5 49.5
           Q11 46.5 15 41.5
           Q14.5 26 22 15.5
           Q29.5 6.5 40.5 7
           Q52.5 7.5 56.5 19.5
           Q59.5 31 56.5 43.5
           Q53.5 51.5 37.5 52.5
           Q22 53 14.5 50.8
           Z"
        fill="#2277ee"
        stroke="#000000"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {/* 왼쪽 등 밝은 파랑 광택 & 아래 꼬리 짙은 파랑 음영 */}
      <path d="M23 18 Q29 10 39 10 Q32 13 27 21 Z" fill="#60a5fa" />
      <path d="M5 49 Q13 47 17 42 L24 50.5 Q15 51 5 49 Z" fill="#154fb3" />
      {/* 둥글고 넓은 하얀 배 */}
      <path
        d="M25.5 51.5 Q24.5 34 38 30 Q52.5 31 54.5 44.5 Q52.5 51.5 38.5 52 Z"
        fill="#ffffff"
        stroke="#94a3b8"
        strokeWidth={1.2}
      />
      {/* 양쪽 작은 파란 날개 */}
      <path
        d="M21 28 Q16 34 18 41.5 Q22 43.5 24.5 39 Q25 33 23 28.5 Z"
        fill="#2277ee"
        stroke="#000000"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <path
        d="M56.5 31 Q60.5 35.5 58.5 41.5 Q56 42.5 55 39 Z"
        fill="#154fb3"
        stroke="#000000"
        strokeWidth={1.7}
      />
      {/* 멍한 흰 타원 눈 (메이플 페페 특유의 넓은 눈 간격과 작은 점 동공) */}
      <g className="pet-eye">
        <ellipse
          cx={34}
          cy={23.5}
          rx={5}
          ry={3.8}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={1.7}
        />
        <circle cx={34.8} cy={23.6} r={1.3} fill="#000000" />
      </g>
      <g className="pet-eye">
        <ellipse
          cx={53.8}
          cy={23.2}
          rx={3.4}
          ry={3.6}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={1.7}
        />
        <circle cx={54.5} cy={23.4} r={1.2} fill="#000000" />
      </g>
      {/* 볼록한 주황-노랑 오리 부리 */}
      <path
        d="M41.5 25 Q46 21 51.5 24.8 Q55 27.5 51 30.2 Q45.5 32 41 28.8 Z"
        fill="#ffbb11"
        stroke="#000000"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <path d="M43 26.8 Q47 25.5 51 27.2" fill="none" stroke="#c26304" strokeWidth={1.1} />
      {/* 머리 위 살짝 기울어진 3봉 황금 왕관 + 빨간 보석 */}
      <path
        d="M39.5 11.5 L38.2 3.2 L43.2 5.6 L46.6 1.2 L49.6 6 L55 3.6 L53 12.2 Q46.2 14.5 39.5 11.5 Z"
        fill="#ffdd22"
        stroke="#000000"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <circle cx={46.5} cy={8.6} r={2} fill="#ef4444" stroke="#7f1d1d" strokeWidth={0.8} />
    </g>
  ),
  // 예티: 메이플스토리 원형 도트(100×107, 오른쪽 보기) — 긴 복슬복슬 하얀 털팔·이마 작은 뿔·지그재그 입·살구빛 발가락
  yeti: (
    <g transform="translate(2.5 2) scale(0.315 0.315)">
      {/* 뒤쪽(오른쪽) 다리와 살구빛 발가락 */}
      <path
        d="M52 72 L55 96 H82 L80 86 L74 72 Z"
        fill="#cbd5e1"
        stroke="#0f172a"
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <path
        d="M57 92 H81 V100 H57 Z"
        fill="#e5b88a"
        stroke="#0f172a"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path d="M65 92 V100 M73 92 V100" stroke="#7c4a24" strokeWidth={1.8} />
      {/* 커다란 흰 털 몸통과 둥근 머리 + 이마 작은 뿔 */}
      <path
        d="M16 42
           Q14 20 28 12
           Q44 5 64 11
           L72 15 L77 8 L83 18
           Q92 24 91 35
           Q89 46 84 56
           Q80 65 70 67
           Q66 76 62 84
           Q48 82 38 74
           Q24 62 16 42 Z"
        fill="#f8fafc"
        stroke="#0f172a"
        strokeWidth={2.6}
        strokeLinejoin="round"
      />
      {/* 복슬복슬한 회청색 털 음영 */}
      <path d="M36 52 Q52 60 72 64 Q64 78 52 80 Q40 74 36 52 Z" fill="#cbd5e1" />
      {/* 앞쪽(왼쪽) 굵고 긴 하얀 털팔 (땅까지 닿는 주먹과 발가락) */}
      <path
        d="M24 22
           Q10 38 11 58
           Q12 76 16 94
           H46
           Q49 84 44 64
           Q41 44 46 30"
        fill="#ffffff"
        stroke="#0f172a"
        strokeWidth={2.6}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M18 38 Q16 56 22 76 M36 42 Q35 60 39 78"
        stroke="#cbd5e1"
        strokeWidth={2.4}
        fill="none"
        strokeLinecap="round"
      />
      {/* 앞손 살구빛 굵은 손가락/발가락 */}
      <path
        d="M16 91 H46 V101 H16 Z"
        fill="#e8be92"
        stroke="#0f172a"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      <path d="M24 91 V101 M32 91 V101 M39 91 V101" stroke="#7c4a24" strokeWidth={2} />
      {/* 작은 까만 점눈 + 메이플 예티 특유 지그재그(wvv) 입 */}
      <g className="pet-eye">
        <circle cx={68} cy={34} r={3.2} fill="#0f172a" />
      </g>
      <path
        d="M52 43 L58 49 L64 44 L71 51 L78 46 L84 52"
        fill="none"
        stroke="#334155"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  ),
  // 모래토끼: 메이플스토리 원형 도트(57×51, 오른쪽 보기) — 둥글고 복슬복슬한 갈색 털뭉치·작은 둥근 귀·크림 배·분홍 테 점눈
  'sand-rabbit': (
    <g transform="translate(2.5 5.6) scale(0.55 0.56)">
      {/* 머리 위 작고 둥근 갈색 귀 둘 */}
      <ellipse cx={25} cy={10} rx={7} ry={8.5} fill="#8a6244" stroke="#000000" strokeWidth={1.8} />
      <ellipse cx={25} cy={11} rx={3.6} ry={4.5} fill="#c4957a" />
      <ellipse
        cx={40}
        cy={11}
        rx={6.8}
        ry={7.8}
        fill="#8a6244"
        stroke="#000000"
        strokeWidth={1.8}
      />
      <ellipse cx={40} cy={12} rx={3.4} ry={4} fill="#c4957a" />
      {/* 털이 삐죽삐죽 솟은 둥근 갈색 털뭉치 몸통 */}
      <path
        d="M11 45
           Q4 37 5.5 27 L3 25 L6.5 21.5
           Q7 12 16.5 8.5
           Q27 4.5 39 7.5
           Q49 11 52.5 21
           Q55.5 31 53.5 39 L56 41.5 L51.5 43.5
           Q46 49.5 31 49.8
           Q17 50 11 45 Z"
        fill="#9a7250"
        stroke="#000000"
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      {/* 왼쪽 갈색 털결 음영 */}
      <path d="M7.5 34 Q10 19 20 12 Q12 22 14.5 37 Q17 45 25 48 Q13 48 7.5 34 Z" fill="#6b4b32" />
      <path
        d="M12 22 l5 1 M10 29 l6 1 M13 36 l5 0.5 M45 20 l4 -1"
        stroke="#543824"
        strokeWidth={1.3}
        strokeLinecap="round"
      />
      {/* 둥글고 뽀얀 크림빛 배 털 */}
      <path
        d="M18 47.5 Q14.5 35 23.5 27.5 Q33 22 43.5 27.5 Q51.5 34 47.5 47.2 Q34 50 18 47.5 Z"
        fill="#f0e2d2"
      />
      <path d="M20 46 Q29 49.2 44 46.5 Q36 48.2 26 47.5 Z" fill="#d6c0ab" />
      {/* 작고 귀여운 분홍빛 테두리 점눈 + ^ 코 */}
      <g className="pet-eye">
        <circle cx={28} cy={19.5} r={2.8} fill="#b88278" />
        <circle cx={28.2} cy={19.4} r={1.65} fill="#000000" />
        <circle cx={28.8} cy={18.8} r={0.55} fill="#ffffff" />
      </g>
      <g className="pet-eye">
        <circle cx={43.5} cy={19.5} r={2.6} fill="#b88278" />
        <circle cx={43.7} cy={19.4} r={1.6} fill="#000000" />
        <circle cx={44.2} cy={18.8} r={0.55} fill="#ffffff" />
      </g>
      <path
        d="M36 21.8 L37.8 20 L39.6 21.8"
        fill="none"
        stroke="#3f2414"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  ),
  // 카투스: 메이플스토리 원형 도트(74×90, 오른쪽 보기) — 왼쪽 위 2단 선인장 혹·가시·허리 손·세로 초록 눈·하트 주머니 주황 앞치마
  cactus: (
    <g transform="translate(4 1.6) scale(0.375 0.37)">
      {/* 머리 왼쪽 위 2단으로 자란 작은 선인장 혹 */}
      <ellipse
        cx={21}
        cy={11}
        rx={6.5}
        ry={6.5}
        fill="#b4d648"
        stroke="#2c3e10"
        strokeWidth={2.2}
      />
      <ellipse
        cx={29}
        cy={22}
        rx={8.5}
        ry={7.8}
        fill="#b4d648"
        stroke="#2c3e10"
        strokeWidth={2.2}
      />
      {/* 양옆 허리에 얹은 작은 선인장 팔 */}
      <path
        d="M15 48 Q4 55 8 68 Q12 75 21 71"
        fill="#9ec238"
        stroke="#2c3e10"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      <path
        d="M59 48 Q70 55 66 68 Q62 75 53 71"
        fill="#9ec238"
        stroke="#2c3e10"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      {/* 통통한 타원 선인장 몸통 + 짧은 두 발 */}
      <path
        d="M19 77 L17 86 Q20 89 24 86 L26 80 H48 L50 86 Q54 89 57 86 L55 77
           Q64 68 64 53 Q64 26 39 25 Q14 26 14 53 Q14 68 19 77 Z"
        fill="#b8d94c"
        stroke="#2c3e10"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      {/* 왼쪽 초록 음영 + 세로 능선 줄무늬 */}
      <path d="M16 53 Q16 32 32 27 Q23 36 23 56 Q23 70 30 78 Q17 72 16 53 Z" fill="#8cb22e" />
      <path d="M27 29 V54 M39 26 V53 M51 29 V54" stroke="#6f901e" strokeWidth={1.8} fill="none" />
      {/* 뾰족한 가시들 */}
      <path
        d="M14 40 L7 36 M12 52 L5 52 M62 40 L69 36 M64 52 L71 52 M38 25 L38 19 M51 28 L55 22 M16 7 L12 3 M25 6 L29 2"
        stroke="#364a12"
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      {/* 주황색 앞치마 + 하얀 주머니 속 노란 하트 */}
      <path
        d="M16 51 Q39 56 62 51 L60 56 H57 V74 Q57 82 47 82 H35 Q25 82 25 74 V56 H18 Z"
        fill="#f98228"
        stroke="#5c2408"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path d="M26 57 H56 V74 Q56 80 48 80 H35 Q28 79 28 73 Z" fill="#ea6610" opacity={0.45} />
      <path
        d="M36 62 H53 V71 Q53 77 44.5 77 Q36 77 36 71 Z"
        fill="#ffffff"
        stroke="#5c2408"
        strokeWidth={1.7}
      />
      <path
        d="M44.5 74.2 Q39.5 70.5 39.8 68 Q40 65.5 42.3 65.8 Q43.8 66 44.5 67.5 Q45.2 66 46.7 65.8 Q49 65.5 49.2 68 Q49.5 70.5 44.5 74.2 Z"
        fill="#facc15"
        stroke="#a16207"
        strokeWidth={1.1}
      />
      {/* 세로로 길쭉한 진초록 눈 + 무표정 일자 입 */}
      <g className="pet-eye">
        <ellipse cx={33} cy={43} rx={2.5} ry={4.6} fill="#1f3d0c" />
        <circle cx={33.7} cy={41.4} r={1} fill="#dcfce7" />
      </g>
      <g className="pet-eye">
        <ellipse cx={51} cy={43} rx={2.5} ry={4.6} fill="#1f3d0c" />
        <circle cx={51.7} cy={41.4} r={1} fill="#dcfce7" />
      </g>
      <path d="M39.5 45.5 H46.5" stroke="#2c3e10" strokeWidth={2.1} strokeLinecap="round" />
    </g>
  ),
  // 팬더테니: 메이플스토리 원형 도트(55×49, 오른쪽 보기) — 바느질 자국 흰 판다 머리·등 큰 은색 태엽·빨간 나비넥타이·내민 빨간 혀
  'panda-teddy': (
    <g transform="translate(1.4 4.8) scale(0.6 0.61)">
      {/* 등(왼쪽)에 꽂힌 커다란 은색 태엽 손잡이 */}
      <path
        d="M21 29 L12 31 Q3 31 3 38 Q3 43 9 43 Q16 43 20 36 L22 33 Z"
        fill="#94a3b8"
        stroke="#000000"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <ellipse
        cx={10.5}
        cy={36.8}
        rx={4.5}
        ry={2.4}
        fill="#e2e8f0"
        stroke="#334155"
        strokeWidth={1.2}
        transform="rotate(-14 10.5 36.8)"
      />
      {/* 검은 곰 인형 몸통과 짧은 팔다리 */}
      <path
        d="M22 31 H42 L44 37 Q46 41 42 42 L39 40 L37 46 H31 L30 43 L26 47.5 H19.5 L20.5 41 L21 34 Z"
        fill="#1e242e"
        stroke="#000000"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      {/* 검은 판다 귀 (안쪽 노르스름한 테두리) */}
      <circle cx={19.5} cy={9} r={6.2} fill="#111827" stroke="#000000" strokeWidth={1.7} />
      <circle cx={20} cy={9.5} r={2.8} fill="#d6b478" />
      <circle cx={43.5} cy={9.5} r={5.4} fill="#111827" stroke="#000000" strokeWidth={1.7} />
      <circle cx={43.2} cy={10} r={2.2} fill="#d6b478" />
      {/* 둥글고 통통한 흰 판다 머리 + 가운데 봉제선(바느질) */}
      <path
        d="M17.5 18.5 Q17.5 7 32 7 Q46 7 47 19.5 Q47.5 30 34 31.5 Q20 31.5 17.5 18.5 Z"
        fill="#f1f5f9"
        stroke="#000000"
        strokeWidth={1.9}
      />
      <path d="M19 20 Q20 29 31 30.5 Q22 27 21 18 Z" fill="#cbd5e1" />
      <path
        d="M31.5 8 Q32.5 16 32.5 22"
        stroke="#94a3b8"
        strokeWidth={1.1}
        strokeDasharray="2 2"
        fill="none"
      />
      {/* 검은 눈 무늬 + 깜빡이는 눈 */}
      <g className="pet-eye">
        <ellipse
          cx={29.5}
          cy={20.5}
          rx={3.6}
          ry={4.6}
          fill="#0f172a"
          transform="rotate(8 29.5 20.5)"
        />
        <circle cx={30.4} cy={19.2} r={0.9} fill="#ffffff" opacity={0.65} />
      </g>
      <g className="pet-eye">
        <ellipse
          cx={42.2}
          cy={20.5}
          rx={3.2}
          ry={4.5}
          fill="#0f172a"
          transform="rotate(-6 42.2 20.5)"
        />
        <circle cx={43} cy={19.2} r={0.85} fill="#ffffff" opacity={0.65} />
      </g>
      {/* 작은 코와 빼꼼 내민 빨간 혀 */}
      <ellipse cx={36.5} cy={22.2} rx={1.6} ry={1.1} fill="#334155" />
      <path d="M36.5 23.3 V27.5" stroke="#ef4444" strokeWidth={2.1} strokeLinecap="round" />
      {/* 목 아래 커다란 빨간 나비넥타이 */}
      <path
        d="M36.5 34.5 L29.5 30.5 V39.5 Z M36.5 34.5 L43.5 30.5 V39.5 Z"
        fill="#ef4444"
        stroke="#000000"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <path
        d="M34.5 36.5 L32 42.5 M38.5 36.5 L41 42.5"
        stroke="#dc2626"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <circle cx={36.5} cy={34.8} r={2.2} fill="#b91c1c" stroke="#000000" strokeWidth={1.2} />
    </g>
  ),
  // 로보토이: 메이플스토리 원형 도트(73×86, 오른쪽 보기) — 투명 유리 돔 머리·파란 고리 눈·등 태엽·파란 집게손·회색 양철 로봇
  'robo-toy': (
    <g transform="translate(3.5 1.4) scale(0.39 0.39)">
      {/* 등(왼쪽) 황금 태엽과 옆 귀 다이얼 */}
      <path
        d="M22 44 H14 Q7 38 7 46 Q7 52 13 54 Q7 58 7 65 Q7 72 15 68 L22 62 Z"
        fill="#d4c08a"
        stroke="#0f172a"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <circle cx={10} cy={28} r={6} fill="#d4c08a" stroke="#0f172a" strokeWidth={2.1} />
      <circle cx={10} cy={28} r={2.3} fill="#f8fafc" />
      {/* 다리와 파란 바닥 발 */}
      <rect x={23} y={71} width={11} height={8} fill="#cbd5e1" stroke="#0f172a" strokeWidth={2.1} />
      <rect x={44} y={71} width={11} height={8} fill="#cbd5e1" stroke="#0f172a" strokeWidth={2.1} />
      <path
        d="M18 82 Q18 76 28 76 Q38 76 38 82 Z"
        fill="#e2e8f0"
        stroke="#0f172a"
        strokeWidth={2.1}
      />
      <path
        d="M40 82 Q40 76 50 76 Q60 76 60 82 Z"
        fill="#e2e8f0"
        stroke="#0f172a"
        strokeWidth={2.1}
      />
      <rect
        x={18}
        y={81}
        width={20}
        height={3.5}
        fill="#0284c7"
        stroke="#0f172a"
        strokeWidth={1.5}
      />
      <rect
        x={40}
        y={81}
        width={20}
        height={3.5}
        fill="#0284c7"
        stroke="#0f172a"
        strokeWidth={1.5}
      />
      {/* 몸통 (회색 양철 상자 + 가슴 파란 버튼) */}
      <rect
        x={20}
        y={47}
        width={38}
        height={25}
        rx={3}
        fill="#e2e8f0"
        stroke="#0f172a"
        strokeWidth={2.3}
      />
      <rect x={22} y={64} width={34} height={6} fill="#94a3b8" />
      <rect
        x={40}
        y={53}
        width={12}
        height={5}
        rx={1.5}
        fill="#38bdf8"
        stroke="#0369a1"
        strokeWidth={1.4}
      />
      {/* 오른쪽 집게손 */}
      <path
        d="M55 55 H61 Q68 55 68 62 Q68 69 60 69 H56 V64 H62 V60 H55 Z"
        fill="#38bdf8"
        stroke="#0f172a"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {/* 왼쪽 앞팔과 집게손 */}
      <circle cx={23} cy={55} r={5.5} fill="#38bdf8" stroke="#0f172a" strokeWidth={2} />
      <path
        d="M23 58 L28 65 H36 Q42 65 42 71 Q42 76 35 76 H30 V71 H36 V68 H26 Z"
        fill="#38bdf8"
        stroke="#0f172a"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {/* 머리 위 노란 투명 유리 돔 + 안쪽 톱니 부품 */}
      <path
        d="M22 16 V9 Q22 2 39 2 Q56 2 56 9 V16 Z"
        fill="#d4a74a"
        fillOpacity={0.78}
        stroke="#0f172a"
        strokeWidth={2.1}
      />
      <rect x={26} y={7} width={6} height={8} fill="#64748b" />
      <rect x={35} y={5} width={8} height={10} fill="#b45309" />
      <circle cx={48} cy={10} r={3.5} fill="#ef4444" />
      <rect
        x={20}
        y={14}
        width={38}
        height={4.5}
        rx={1.5}
        fill="#38bdf8"
        stroke="#0f172a"
        strokeWidth={1.8}
      />
      {/* 네모난 양철 머리 + 환풍구 입 */}
      <rect
        x={17}
        y={18.5}
        width={44}
        height={28.5}
        rx={4}
        fill="#e2e8f0"
        stroke="#0f172a"
        strokeWidth={2.3}
      />
      <rect x={20} y={19.5} width={8} height={26} fill="#cbd5e1" />
      <rect
        x={39}
        y={37}
        width={17}
        height={7}
        rx={1.5}
        fill="#f8fafc"
        stroke="#0f172a"
        strokeWidth={1.6}
      />
      <path d="M43 37 V44 M47 37 V44 M51 37 V44" stroke="#475569" strokeWidth={1.4} />
      {/* 파란 둥근 고리 눈 (메이플 로보토이 특징) */}
      <g className="pet-eye">
        <circle cx={36} cy={29.5} r={6.5} fill="#38bdf8" stroke="#0f172a" strokeWidth={2} />
        <ellipse cx={37} cy={29.5} rx={3.6} ry={2.4} fill="#0c4a6e" />
        <circle cx={35.8} cy={28.8} r={1.1} fill="#e0f2fe" />
      </g>
      <g className="pet-eye">
        <circle cx={55} cy={29.5} r={6.2} fill="#38bdf8" stroke="#0f172a" strokeWidth={2} />
        <ellipse cx={56} cy={29.5} rx={3.4} ry={2.3} fill="#0c4a6e" />
        <circle cx={54.8} cy={28.8} r={1.1} fill="#e0f2fe" />
      </g>
    </g>
  ),
  // 핑크빈: 메이플스토리 원형 도트(89×85, 오른쪽 보기) — 보라 줄무늬 뿔 귀·왼쪽 눈 하얀 별무늬·동그란 배·보라 구슬 꼬리·자주 발
  'pink-bean': (
    <g transform="translate(1.4 2.4) scale(0.38 0.385)">
      {/* 왼쪽 보라 구슬 달린 꼬리 */}
      <path
        d="M27 72 Q12 72 13 55 Q15 44 14 34"
        fill="none"
        stroke="#000000"
        strokeWidth={4.2}
        strokeLinecap="round"
      />
      <path
        d="M27 72 Q12 72 13 55 Q15 44 14 34"
        fill="none"
        stroke="#ff8a9e"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <circle cx={10.5} cy={31.5} r={7.2} fill="#7e4ab8" stroke="#000000" strokeWidth={2.1} />
      <circle cx={8.2} cy={29} r={2.4} fill="#e9d5ff" />
      {/* 납작한 짙은 자주색 발 */}
      <path
        d="M23 82 L27 76 H46 L48 82 Z M62 82 L66 76 H84 L86 82 Z"
        fill="#881337"
        stroke="#000000"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      {/* 통통한 분홍 콩 몸통 */}
      <path
        d="M24 78
           Q18 65 20 44
           Q22 18 39 14
           Q55 11 68 18
           Q81 26 80 52
           Q83 70 72 79
           Q52 84 24 78 Z"
        fill="#ff9eb0"
        stroke="#000000"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      {/* 왼쪽 짙은 분홍 그림자 */}
      <path d="M24 76 Q19 60 22 39 Q24 22 34 17 Q27 32 27 56 Q28 70 34 78 Z" fill="#e86f86" />
      {/* 커다란 둥근 하얀 배 */}
      <path d="M27 76 Q25 56 42 50 Q62 46 74 56 Q81 66 72 78 Q50 83 27 76 Z" fill="#ffffff" />
      {/* 양쪽 작은 팔 */}
      <path
        d="M36 53 Q40 60 44 59"
        fill="none"
        stroke="#881337"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      {/* 머리 위 보라 줄무늬 뿔 귀 둘 */}
      <path
        d="M24 22 Q20 11 22 3 Q33 5 41 15 Q34 21 24 22 Z"
        fill="#7c5cc4"
        stroke="#000000"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path
        d="M22.5 10 Q29 10 35 14 M23.5 16 Q30 16 38 18"
        stroke="#c4b5fd"
        strokeWidth={2}
        fill="none"
      />
      <path
        d="M57 14 Q67 6 75 4 Q78 13 73 22 Q65 20 57 14 Z"
        fill="#7c5cc4"
        stroke="#000000"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path
        d="M62 11 Q69 10 75 11 M60 16 Q67 16 74 17"
        stroke="#c4b5fd"
        strokeWidth={2}
        fill="none"
      />
      {/* 왼쪽 눈 위아래 하얀 4각 별 무늬 (핑크빈 트레이드마크!) */}
      <path d="M44 26 L47 35 L52 38 L47 41 L44 50 L41 41 L36 38 L41 35 Z" fill="#ffffff" />
      {/* 동그란 까만 눈 + 귀여운 :3 입 + 분홍 볼 */}
      <g className="pet-eye">
        <circle cx={44.5} cy={38} r={4.2} fill="#000000" />
        <circle cx={45.5} cy={36.8} r={1.6} fill="#ffffff" />
      </g>
      <g className="pet-eye">
        <circle cx={69} cy={38} r={4} fill="#000000" />
        <circle cx={70} cy={36.8} r={1.5} fill="#ffffff" />
      </g>
      <ellipse cx={37} cy={43.5} rx={3.5} ry={1.8} fill="#fb7185" opacity={0.7} />
      <ellipse cx={74.5} cy={43.5} rx={3} ry={1.8} fill="#fb7185" opacity={0.7} />
      <path
        d="M55 42.5 Q57.5 46 59.5 43.2 Q61.5 46 64 42.5"
        fill="none"
        stroke="#7f1d1d"
        strokeWidth={2}
        strokeLinecap="round"
      />
    </g>
  ),
  // 스쿠버 페페: 메이플스토리 원형 도트(44×52, 오른쪽 보기) — 파란 펭귄·연두 물안경·왼쪽 흰-노랑 스노클·주황 오리발
  'scuba-pepe': (
    <g transform="translate(3.8 2.2) scale(0.64 0.635)">
      {/* 노란 오리발 */}
      <ellipse
        cx={16}
        cy={47.5}
        rx={5.8}
        ry={3.2}
        fill="#f59e0b"
        stroke="#000000"
        strokeWidth={1.6}
      />
      <ellipse
        cx={33}
        cy={46}
        rx={5.2}
        ry={2.8}
        fill="#f59e0b"
        stroke="#000000"
        strokeWidth={1.6}
      />
      {/* 파란 펭귄 몸통 + 머리 위 삐죽 깃털 */}
      <path
        d="M5 38
           Q4 25 9.5 16
           Q14 8 24 7
           L29.5 2 L28.5 8.5
           Q38 11 40 21
           Q41 33 36.5 41.5
           Q31 47 20 47.5
           Q8.5 47 5 38 Z"
        fill="#2277ee"
        stroke="#000000"
        strokeWidth={1.7}
        strokeLinejoin="round"
      />
      <path d="M5.5 34 Q8 44 17 46 Q9 42 8 31 Z" fill="#154fb3" />
      {/* 둥근 하얀 배 */}
      <path d="M16 45.5 Q15.5 31 27 28 Q37 29.5 37.5 39.5 Q35 45.5 25 46 Z" fill="#ffffff" />
      {/* 양쪽 파란 날개 */}
      <path
        d="M8.5 28 Q3.5 33.5 6.5 39 Q10.5 39.5 12 35.5 Z"
        fill="#2277ee"
        stroke="#000000"
        strokeWidth={1.5}
      />
      <path
        d="M38.5 31 Q42 35 40 39 Q37.5 39 37 36 Z"
        fill="#154fb3"
        stroke="#000000"
        strokeWidth={1.4}
      />
      {/* 머리 뒤 물안경 끈 */}
      <path d="M6.5 19 H14" stroke="#84cc16" strokeWidth={3.5} />
      {/* 연두색 사각 스쿠버 물안경 + 하늘빛 유리 + 안쪽 큰 눈 */}
      <rect
        x={14.5}
        y={13}
        width={26}
        height={14.5}
        rx={4}
        fill="#a3e635"
        stroke="#000000"
        strokeWidth={1.7}
      />
      <path
        d="M17.2 15.8 H37.8 V24.5 Q34 25.5 29.5 22.8 Q26 25.5 17.2 24.5 Z"
        fill="#e0f2fe"
        stroke="#365314"
        strokeWidth={1.2}
      />
      <g className="pet-eye">
        <circle cx={23.5} cy={20.5} r={3.6} fill="#ffffff" stroke="#0f172a" strokeWidth={1.2} />
        <circle cx={24.5} cy={20.5} r={1.3} fill="#000000" />
      </g>
      <g className="pet-eye">
        <circle cx={34.5} cy={20.5} r={3.2} fill="#ffffff" stroke="#0f172a" strokeWidth={1.2} />
        <circle cx={35.3} cy={20.5} r={1.2} fill="#000000" />
      </g>
      {/* 작은 노란 부리 */}
      <path
        d="M27.5 26 Q31.5 24 34 26.8 Q31.5 29.5 27.5 28 Z"
        fill="#facc15"
        stroke="#000000"
        strokeWidth={1.4}
      />
      {/* 왼쪽 흰색-노랑 스노클 대롱 */}
      <path
        d="M12.5 10.5 V27 Q12.5 30 16 30"
        fill="none"
        stroke="#000000"
        strokeWidth={4.6}
        strokeLinecap="round"
      />
      <path
        d="M12.5 11 V26.5 Q12.5 30 15.8 30"
        fill="none"
        stroke="#ffffff"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <path
        d="M12.5 10.5 V14 M13.5 29.5 L16.2 30"
        stroke="#facc15"
        strokeWidth={2.6}
        strokeLinecap="round"
      />
    </g>
  ),
  // 버블피쉬: 메이플스토리 원형 도트(67×53, 오른쪽 보기) — 반짝이는 하늘-파랑 비눗방울 구슬 몸·분홍-보라 지느러미·큰 파란 동공·:3 입
  'bubble-fish': (
    <g transform="translate(1.4 5.4) scale(0.5 0.52)">
      {/* 등·배·꼬리 분홍-보라 지느러미 */}
      <path
        d="M27 12 L14 3 Q10 4 13 11 L20 18 Z"
        fill="#d946ef"
        stroke="#000000"
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      <path d="M15 5 L24 12 L19 14 Z" fill="#f5d0fe" />
      <path
        d="M27 42 L15 50 Q11 49 14 42 L20 36 Z"
        fill="#c026d3"
        stroke="#000000"
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      <path d="M15 47 L23 41 L19 39 Z" fill="#f5d0fe" />
      <path
        d="M16 26 L7 22 Q3 24 7 28 Q3 32 8 33 L16 30 Z"
        fill="#ec4899"
        stroke="#000000"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      {/* 반짝이는 투명 비눗방울 파란 구슬 몸통 */}
      <ellipse
        cx={39.5}
        cy={27.5}
        rx={24.5}
        ry={21}
        fill="#38bdf8"
        stroke="#000000"
        strokeWidth={2}
      />
      <ellipse cx={41} cy={29} rx={21} ry={17.5} fill="#0ea5e9" />
      <path d="M20 35 Q30 46.5 48 45.5 Q59 43 62 32 Q55 41 42 42 Q28 42.5 20 35 Z" fill="#1d4ed8" />
      {/* 물방울 특유 하얀 초승달 반사광 */}
      <path
        d="M22 25 Q22 36 33 42 M26 14 Q36 9 48 12"
        fill="none"
        stroke="#e0f2fe"
        strokeWidth={3.6}
        strokeLinecap="round"
      />
      <path
        d="M44 37 Q54 37 59 29"
        fill="none"
        stroke="#ffffff"
        strokeWidth={2.8}
        strokeLinecap="round"
      />
      <circle cx={26} cy={29} r={2.4} fill="#ffffff" />
      {/* 옆 작은 보라 가슴지느러미 */}
      <path
        d="M26 24 Q20 20 20 27 Q20 33 26 30 Z"
        fill="#a855f7"
        stroke="#000000"
        strokeWidth={1.6}
      />
      {/* 커다란 흰 눈알 + 파란 홍채·검정 동공 + 귀여운 :3 입 */}
      <g className="pet-eye">
        <ellipse
          cx={41}
          cy={21.5}
          rx={8.4}
          ry={9.2}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={1.9}
        />
        <ellipse cx={43.5} cy={21.5} rx={4.5} ry={5.4} fill="#1d4ed8" />
        <ellipse cx={44.5} cy={21.5} rx={2.5} ry={3.2} fill="#000000" />
        <circle cx={42} cy={18.8} r={1.8} fill="#ffffff" />
      </g>
      <g className="pet-eye">
        <ellipse
          cx={59}
          cy={20}
          rx={3.6}
          ry={5.6}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={1.7}
        />
        <ellipse cx={60} cy={20.2} rx={1.6} ry={2.8} fill="#000000" />
      </g>
      <path
        d="M52 24.5 Q54 27.8 56 25.5 Q58 27.8 60 24.8"
        fill="none"
        stroke="#000000"
        strokeWidth={1.7}
        strokeLinecap="round"
      />
    </g>
  ),
  // 피아누스: 메이플스토리 원형 도트(416×364, 오른쪽 보기) — 거대한 붉은 주황 심해어·이마 흉터·졸린 눈꺼풀·두툼한 살구 입술·황금 뾰족 지느러미
  pianus: (
    <g transform="translate(1.2 4.6) scale(0.35 0.36)">
      {/* 등 뾰족한 주황-노랑 지느러미 */}
      <path
        d="M28 24 L34 4 L44 16 L54 10 L58 24 Z"
        fill="#f97316"
        stroke="#451a03"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      <path
        d="M35 8 L40 20 M46 14 L49 22"
        stroke="#fde047"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      {/* 아래 황금 지느러미 */}
      <path
        d="M24 72 L38 84 L48 70 Z"
        fill="#f59e0b"
        stroke="#451a03"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      {/* 묵직한 붉은-주황 심해어 몸통 */}
      <path
        d="M4 72
           Q4 46 18 30
           Q32 14 54 16
           Q72 18 78 36
           Q82 52 86 60
           Q78 76 54 78
           Q28 80 4 72 Z"
        fill="#ea4b1c"
        stroke="#451a03"
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      {/* 등쪽 짙은 적갈색 음영 & 아랫배 황금빛 광택 */}
      <path d="M6 70 Q8 46 22 30 Q36 18 52 20 Q34 32 26 56 L22 72 Z" fill="#9a1f0b" />
      <path d="M34 74 Q56 78 78 68 Q68 62 50 64 Q40 66 34 74 Z" fill="#facc15" opacity={0.85} />
      {/* 이마·뺨의 하얀 흉터 자국 (피아누스 특징) */}
      <path
        d="M62 20 L69 30 L76 26 M69 30 L56 44"
        fill="none"
        stroke="#ffedd5"
        strokeWidth={2.2}
        strokeLinecap="round"
        opacity={0.75}
      />
      {/* 옆 주황-노랑 가슴지느러미 */}
      <path
        d="M36 44 L23 36 L25 56 L38 52 Z"
        fill="#facc15"
        stroke="#7c2d12"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {/* 피아누스의 상징: 큼직하게 튀어나온 두툼한 살구빛 입술 */}
      <path
        d="M68 54 Q76 48 89 51 Q95 54 91 59 L70 59 Z"
        fill="#eab376"
        stroke="#451a03"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path
        d="M69 59 H93 Q96 64 90 68 Q78 70 67 64 Z"
        fill="#d18d4e"
        stroke="#451a03"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path d="M72 54 H89" stroke="#fef3c7" strokeWidth={1.6} strokeLinecap="round" />
      {/* 무겁게 반쯤 감긴 졸린 눈꺼풀 + 눈 */}
      <g className="pet-eye">
        <ellipse
          cx={50}
          cy={53}
          rx={7.5}
          ry={6.5}
          fill="#b91c1c"
          stroke="#451a03"
          strokeWidth={1.9}
        />
        <path d="M44 54 Q50 57.5 56 53.5 Q54 58.5 48 58.5 Q45 57.5 44 54 Z" fill="#ffffff" />
        <circle cx={50.5} cy={55.8} r={2} fill="#1f2937" />
        <path
          d="M42 52 Q50 56 58 51.5"
          fill="none"
          stroke="#451a03"
          strokeWidth={2}
          strokeLinecap="round"
        />
      </g>
    </g>
  ),
  // 레드 와이번: 메이플스토리 원형 도트(161×157, 오른쪽 보기) — 찢어진 크림색 큰 박쥐날개·진빨강 용 몸·흰 가시·매서운 흰 눈과 턱 이빨
  'red-wyvern': (
    <g transform="translate(1 1.6) scale(0.35 0.355)">
      {/* 뒤쪽(오른쪽) 진빨강 날개 */}
      <path
        d="M52 38 L58 10 L76 16 L88 26 L75 34 L62 42 Z"
        fill="#b91c1c"
        stroke="#000000"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path d="M84 22 L93 26 L86 29 Z" fill="#fef3c7" stroke="#000000" strokeWidth={1.6} />
      {/* 왼쪽(앞쪽) 커다란 찢어진 크림색 박쥐 날개 */}
      <path
        d="M46 42 L48 12 L28 8 L4 8 L12 24 L6 42 L20 44 L22 56 L36 50 L46 48 Z"
        fill="#f5e6cc"
        stroke="#000000"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      {/* 날개 위 붉은 뼈대와 끝 뿔 */}
      <path
        d="M4 8 Q26 10 47 18 L46 44 M46 18 L18 43 M46 18 L34 49"
        fill="none"
        stroke="#991b1b"
        strokeWidth={3.4}
        strokeLinecap="round"
      />
      <path d="M48 16 L59 22 L47 24 Z" fill="#fef3c7" stroke="#000000" strokeWidth={1.6} />
      {/* 꼬불꼬불한 꼬리 + 붉은 용 몸통 + 발톱 두 발 */}
      <path
        d="M36 74 Q20 75 12 68 Q6 66 2 70 Q10 78 24 80 L36 80 Z"
        fill="#b91c1c"
        stroke="#000000"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path
        d="M35 84 L31 92 H42 L43 85 L47 80 L52 84 L49 91 H59 L58 82
           Q64 74 62 60 Q70 60 76 66 Q88 68 92 60 Q93 52 82 42 Q72 34 56 36
           Q42 42 36 58 Q33 70 35 84 Z"
        fill="#c82814"
        stroke="#000000"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      {/* 밝은 크림빛 배와 등 가시 */}
      <path d="M46 76 Q56 74 62 60 Q54 60 48 68 Z" fill="#f5e6cc" />
      <path
        d="M58 37 L62 31 L65 37 M69 40 L74 35 L76 42 M79 46 L84 42 L85 48"
        fill="#fef3c7"
        stroke="#000000"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      {/* 뾰족한 아래턱 이빨 & 사나운 흰 눈 */}
      <path
        d="M64 60 Q76 68 88 64 L85 60 H68 Z"
        fill="#f5e6cc"
        stroke="#000000"
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      <path
        d="M71 60 L73 64 L75 60 M79 60 L81 64 L83 60"
        fill="#ffffff"
        stroke="#000000"
        strokeWidth={1.2}
      />
      <g className="pet-eye">
        <path
          d="M68 50 L79 54 L76 58 L67 55 Z"
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
        <circle cx={74} cy={54.5} r={1.6} fill="#000000" />
      </g>
    </g>
  ),
  // 블루 켄타우로스: 메이플스토리 원형 도트(126×120, 오른쪽 보기) — 파란 깃털 은빛 투구·남색 말 몸통·긴 얼음 창
  'blue-centaur': (
    <g transform="translate(1.4 2.4) scale(0.35 0.35)">
      {/* 왼쪽 펄럭이는 파란 말꼬리 */}
      <path
        d="M21 66 Q10 62 6 72 Q9 74 12 72 Q8 82 14 88 Q18 82 22 74 Z"
        fill="#2563eb"
        stroke="#0f172a"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      {/* 4개의 남색 말 다리와 철제 발굽 보호대 */}
      <path
        d="M20 74 L14 94 H24 L27 80 L30 94 H39 L37 78 L46 78 L45 94 H55 L56 80 L59 94 H67 L64 74 Z"
        fill="#334155"
        stroke="#0f172a"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path d="M14 90 H24 M30 90 H39 M45 90 H55 M59 90 H67" stroke="#60a5fa" strokeWidth={2.4} />
      {/* 남색 말 몸통 */}
      <path
        d="M20 76 Q18 62 32 60 H54 Q66 62 65 76 Q44 82 20 76 Z"
        fill="#3e4c6b"
        stroke="#0f172a"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      {/* 상반신 (연하늘 피부 + 은빛·금빛 갑옷 띠) */}
      <path
        d="M36 62 Q35 46 42 42 H56 Q62 46 61 62 Z"
        fill="#cbd5e1"
        stroke="#0f172a"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path d="M40 46 L54 58 M54 46 L40 58" stroke="#ca8a04" strokeWidth={2.6} />
      {/* 대각선으로 쥔 뾰족한 얼음 수정 창 */}
      <path d="M27 84 L62 56" stroke="#475569" strokeWidth={3.6} strokeLinecap="round" />
      <path
        d="M58 58 L95 22 L70 54 L63 59 Z"
        fill="#7dd3fc"
        stroke="#0369a1"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <path d="M64 52 L90 27" stroke="#ffffff" strokeWidth={1.6} strokeLinecap="round" />
      {/* 머리 위 파란 투구 깃털 */}
      <path
        d="M42 14 Q36 5 46 6 Q52 2 58 10 Q56 16 48 18 Z"
        fill="#2563eb"
        stroke="#0f172a"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {/* 은빛 기사 투구 + 뾰족한 챙·T자 바이저·어두운 틈 속 눈 */}
      <path
        d="M28 36 Q26 17 48 13 Q68 16 67 35 Q62 41 58 43 L49 45 L36 42 Z"
        fill="#94a3b8"
        stroke="#0f172a"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      <path d="M32 34 Q30 22 46 16 Q38 22 36 34 Z" fill="#cbd5e1" />
      <path d="M27 32 L34 38 L31 44 L25 38 Z" fill="#64748b" stroke="#0f172a" strokeWidth={1.6} />
      <path
        d="M35 20 Q47 16 59 20"
        stroke="#e2e8f0"
        strokeWidth={2.4}
        fill="none"
        strokeLinecap="round"
      />
      <path d="M36 30 Q49 27 63 30 L61 38 H53 V43 H46 V38 H37 Z" fill="#1e293b" />
      <path d="M49.5 15 V44" stroke="#e2e8f0" strokeWidth={3} />
      <path d="M34 30 H64" stroke="#64748b" strokeWidth={1.6} />
      <g className="pet-eye">
        <circle cx={43} cy={33.5} r={2} fill="#e0f2fe" />
        <circle cx={56.5} cy={33.5} r={2} fill="#e0f2fe" />
      </g>
    </g>
  ),
  // 혼테일: 메이플스토리 원형 보스(8810018/9300749) — 3개의 갈색 용 머리·앞으로 말린 청회색 큰 뿔·은빛 뿔 가시·날카로운 흰 눈
  horntail: (
    <g transform="translate(1.2 2) scale(0.35 0.35)">
      {/* 뒤쪽 찢어진 암갈색 용 날개 */}
      <path
        d="M28 52 L6 24 L10 46 L18 52 L28 60 Z M68 52 L90 24 L86 46 L78 52 L68 60 Z"
        fill="#3b2622"
        stroke="#000000"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      {/* 갈색 비늘 몸통과 세 목 */}
      <path
        d="M24 90 L22 72 Q22 58 34 54 H62 Q74 58 74 72 L72 90 Z"
        fill="#4d3632"
        stroke="#000000"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      <path d="M34 88 Q35 66 48 64 Q61 66 62 88 Z" fill="#7c5a52" />
      <path d="M37 72 H59 M36 80 H60" stroke="#2c1d1b" strokeWidth={1.8} />
      {/* 왼쪽·오른쪽 작은 용 머리 둘 */}
      {[
        { cx: 19, cy: 43, dir: -1 },
        { cx: 77, cy: 43, dir: 1 }
      ].map(({ cx, cy, dir }) => (
        <g key={cx} transform={`translate(${cx} ${cy}) scale(${dir} 1)`}>
          <path
            d="M-2 -6 Q-12 -14 -8 -20 Q0 -14 4 -6 Z"
            fill="#52666e"
            stroke="#000000"
            strokeWidth={1.8}
          />
          <path
            d="M-10 4 Q-10 -8 2 -9 Q14 -7 16 4 Q10 10 -6 8 Z"
            fill="#4d3632"
            stroke="#000000"
            strokeWidth={2}
          />
          <path d="M4 -8 L8 -15 L10 -7 Z" fill="#cbd5e1" stroke="#000000" strokeWidth={1.5} />
          <g className="pet-eye">
            <path d="M4 -1 L11 -3 L10 2 L4 2 Z" fill="#ffffff" stroke="#000000" strokeWidth={1.2} />
          </g>
        </g>
      ))}
      {/* 중앙 큰 혼테일 머리 (메이플 9300749 원형: 은빛 머리 가시 + 앞으로 크게 말린 청회색 뿔 + 뾰족 이빨) */}
      <path d="M40 58 V36 H58 V58 Z" fill="#3a2724" stroke="#000000" strokeWidth={2.2} />
      {/* 양옆으로 크게 휘어진 청회색 숫양 뿔 */}
      <path
        d="M34 22 Q18 22 20 38 Q22 48 34 46 Q29 41 29 34 Q29 29 36 28 Z"
        fill="#4f646b"
        stroke="#000000"
        strokeWidth={2.1}
        strokeLinejoin="round"
      />
      <path
        d="M64 22 Q80 22 78 38 Q76 48 64 46 Q69 41 69 34 Q69 29 62 28 Z"
        fill="#4f646b"
        stroke="#000000"
        strokeWidth={2.1}
        strokeLinejoin="round"
      />
      <path
        d="M24 30 Q23 36 27 42 M74 30 Q75 36 71 42"
        stroke="#b8ccd2"
        strokeWidth={2}
        fill="none"
        strokeLinecap="round"
      />
      {/* 중앙 머리 위 3개 은빛 원뿔 가시 */}
      <path
        d="M36 18 L34 7 L42 15 Z M45 15 L49 2 L53 15 Z M56 15 L64 7 L62 18 Z"
        fill="#cbd5e1"
        stroke="#000000"
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      {/* 중앙 용 얼굴 + 콧등 가시 + 긴 주둥이·이빨 */}
      <path
        d="M32 27 Q32 14 49 14 Q66 14 66 27 Q66 38 59 44 L55 50 H43 L39 44 Q32 38 32 27 Z"
        fill="#4d3632"
        stroke="#000000"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path d="M38 22 Q49 18 60 22 Q54 28 49 30 Q44 28 38 22 Z" fill="#6b4e48" />
      <path d="M46 25 L49 18 L52 25 Z" fill="#cbd5e1" stroke="#000000" strokeWidth={1.5} />
      <path
        d="M40 42 L43 48 L46 43 M48 44 L49.5 49 L51 44 M54 43 L56.5 48 L59 42"
        fill="#e2e8f0"
        stroke="#000000"
        strokeWidth={1.3}
      />
      <g className="pet-eye">
        <path
          d="M37 28 L45 31.5 L42 35 L36 31.5 Z"
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={1.3}
        />
      </g>
      <g className="pet-eye">
        <path
          d="M61 28 L53 31.5 L56 35 L62 31.5 Z"
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={1.3}
        />
      </g>
    </g>
  ),
  // 도라지: 메이플스토리 원형 도트(61×88, 오른쪽 보기) — 통통한 상아색 뿌리·꼬불 팔·두 갈래 뿌리 다리·네모난 분홍 입·왼쪽 빨간 열매와 잎
  doraji: (
    <g transform="translate(5 1.4) scale(0.39 0.39)">
      {/* 머리 위 초록 줄기 + 4장의 잎사귀 + 왼쪽 아래로 매달린 빨간 열매 */}
      <path
        d="M34 26 Q34 14 38 9"
        stroke="#14532d"
        strokeWidth={3.2}
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M34 12 Q22 2 12 10 Q21 18 34 12 Z M36 10 Q48 2 58 10 Q48 16 36 10 Z M32 14 Q24 14 21 23 Q28 24 32 14 Z M38 14 Q45 14 50 22 Q43 24 38 14 Z"
        fill="#22c55e"
        stroke="#052e16"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <path
        d="M18 13 Q13 18 11 25"
        stroke="#14532d"
        strokeWidth={2.4}
        fill="none"
        strokeLinecap="round"
      />
      <circle cx={10.5} cy={27.5} r={5.4} fill="#ef4444" stroke="#450a0a" strokeWidth={2} />
      <circle cx={9} cy={25.8} r={1.8} fill="#fecaca" />
      {/* 양옆 꾸불꾸불한 작은 뿌리 팔 */}
      <path
        d="M16 58 Q9 59 6 55 Q8 52 13 55 M56 58 Q63 59 66 55 Q64 52 59 55"
        fill="#f0deb0"
        stroke="#000000"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* 통통한 상아색 도라지 뿌리 몸통 + 뾰족한 두 다리 */}
      <path
        d="M36 22
           Q55 22 57 42
           Q59 58 51 74
           L53 86
           Q46 82 42 74
           Q36 70 30 74
           L26 86
           Q22 80 21 72
           Q14 58 16 42
           Q18 22 36 22 Z"
        fill="#f5e6be"
        stroke="#000000"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      {/* 왼쪽 베이지 음영 + 뿌리 가로 주름 */}
      <path d="M17 44 Q19 28 31 24 Q24 36 25 56 Q26 70 29 80 Q21 72 17 44 Z" fill="#d8c088" />
      <path
        d="M21 50 q6 2 11 0 M42 62 q6 2 10 0"
        stroke="#b89d64"
        strokeWidth={1.6}
        fill="none"
        strokeLinecap="round"
      />
      {/* 놀란 동그란 흰 눈 + 네모난 분홍 입 */}
      <g className="pet-eye">
        <circle cx={33} cy={45} r={3.6} fill="#ffffff" stroke="#000000" strokeWidth={1.9} />
        <circle cx={33.6} cy={45} r={1.4} fill="#000000" />
      </g>
      <g className="pet-eye">
        <circle cx={52} cy={45} r={3.4} fill="#ffffff" stroke="#000000" strokeWidth={1.9} />
        <circle cx={52.6} cy={45} r={1.3} fill="#000000" />
      </g>
      <rect
        x={39}
        y={50.5}
        width={8.6}
        height={8.8}
        rx={1.4}
        fill="#fda4af"
        stroke="#7f1d1d"
        strokeWidth={1.9}
      />
      <rect x={40.6} y={52} width={5.4} height={2.2} fill="#ffffff" />
    </g>
  ),
  // 판다: 메이플스토리 원형 도트(78×85, 오른쪽 보기) — 무릉 흰 도복 판다곰·빨간 허리띠 매듭·검은 팔다리·처진 눈 무늬
  panda: (
    <g transform="translate(2.6 2) scale(0.39 0.385)">
      {/* 검은 두 발 */}
      <ellipse cx={25} cy={79} rx={8} ry={5} fill="#1f2937" stroke="#000000" strokeWidth={2} />
      <ellipse cx={58} cy={79} rx={8} ry={5} fill="#1f2937" stroke="#000000" strokeWidth={2} />
      {/* 둥글고 묵직한 흰 도복 몸통 */}
      <path
        d="M8 65
           Q6 34 18 17
           Q32 4 50 7
           Q67 11 71 31
           Q76 49 74 67
           Q62 78 40 78
           Q18 78 8 65 Z"
        fill="#f5f1e6"
        stroke="#000000"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      {/* 도복 깃 여밈과 주름 */}
      <path
        d="M21 28 L55 58 M64 46 L48 58 M16 40 Q28 46 39 54"
        fill="none"
        stroke="#9a9182"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <path d="M9 56 Q16 74 36 76 Q22 72 16 56 Z" fill="#d6cec0" />
      {/* 검은 굵은 양팔 */}
      <path
        d="M11 45 Q6 58 14 68 Q22 72 28 66 Q29 56 26 48 Z"
        fill="#1f2937"
        stroke="#000000"
        strokeWidth={2.1}
        strokeLinejoin="round"
      />
      <path
        d="M66 46 Q76 54 74 66 Q69 70 64 66 L63 52 Z"
        fill="#1f2937"
        stroke="#000000"
        strokeWidth={2.1}
        strokeLinejoin="round"
      />
      {/* 도복 허리의 두꺼운 빨간 띠와 매듭 */}
      <path
        d="M7 57 Q36 69 73 59 L73 67 Q36 77 7 64 Z"
        fill="#dc2626"
        stroke="#000000"
        strokeWidth={2.1}
        strokeLinejoin="round"
      />
      <path
        d="M52 66 L48 79 H54 L57 68 L61 78 H66 L62 65 Z"
        fill="#ef4444"
        stroke="#000000"
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      {/* 둥근 흰 판다 머리 + 검은 귀 */}
      <ellipse cx={27} cy={17} rx={6.5} ry={6.5} fill="#1f2937" stroke="#000000" strokeWidth={2} />
      <ellipse cx={66} cy={15} rx={5.2} ry={6} fill="#1f2937" stroke="#000000" strokeWidth={2} />
      <path
        d="M24 27 Q23 8 46 7 Q68 8 69 27 Q68 45 48 46 Q27 46 24 27 Z"
        fill="#f8f5ef"
        stroke="#000000"
        strokeWidth={2.2}
      />
      <path d="M26 30 Q29 44 45 45 Q34 40 31 28 Z" fill="#dbd3c6" />
      {/* 무심하게 처진 검은 눈 무늬 + 깜빡이는 눈 */}
      <g className="pet-eye">
        <ellipse cx={41} cy={32} rx={6.4} ry={5.4} fill="#1f2937" transform="rotate(-14 41 32)" />
        <circle cx={42} cy={31.2} r={1.3} fill="#9ca3af" />
      </g>
      <g className="pet-eye">
        <ellipse cx={64.5} cy={31} rx={4.2} ry={5} fill="#1f2937" transform="rotate(10 64.5 31)" />
        <circle cx={65} cy={30.5} r={1.1} fill="#9ca3af" />
      </g>
      {/* 작은 코와 뚱한 입 */}
      <ellipse cx={56} cy={36.5} rx={3.4} ry={2.2} fill="#1f2937" />
      <path
        d="M53.5 40.2 Q56 38.5 58.5 40.2"
        fill="none"
        stroke="#1f2937"
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </g>
  ),
  // 이블아이: 메이플스토리 원형 도트(97×50, 오른쪽 보기) — 외눈·커다란 흰 이빨·등 혹·처진 꼬리·세 발가락 다리
  'evil-eye': (
    <g transform="translate(0.4 14.6) scale(0.362 0.398)">
      {/* 앞쪽(오른쪽) 가늘게 꺾인 다리와 세 발가락 */}
      <path
        d="M75.5 34.5 L80 32.5 Q83.5 31.8 83.8 35.5 L84.2 44.2 L88 44 L91 45.8 L95.5 46.8 L95.5 48.5 L89.5 48.5 L86.5 46.8 L84.5 48.6 L80.5 48.6 L80 46.6 L76.8 48.5 L74 47.6 L77 45 L80.8 44 L80.8 36.2 L75.5 37.5 Z"
        fill="#ffaa00"
        stroke="#000000"
        strokeWidth={1.85}
        strokeLinejoin="round"
      />
      <path
        d="M81 45 L86 45 L89.5 47.2 L85 47.4 Z M89 45.8 L94 47.2 L91 47.8 Z M76 47 L80 45.5 L79.5 47.5 Z"
        fill="#ffdd00"
      />
      <path d="M75.2 47.4 L82.8 47.6 L82.2 48.5 L74.6 48 Z" fill="#664411" />
      <ellipse cx={82} cy={33.8} rx={2.1} ry={1.3} fill="#ffee88" />

      {/* 꼬리·등·몸통·머리 전체 실루엣 (밝은 노랑 바탕 + 선명한 검정 외곽선) */}
      <path
        d="M2.2 19.6
           Q6.8 15 8.8 8.4
           Q11.2 1.4 19.4 1.2
           Q26.2 1.5 29.5 9.2
           Q32.5 10 34.6 12.8
           Q36 16.4 38.2 19.6
           Q41.2 20.6 43.5 17.5
           L46 15.5 L45 11.4 L48.5 11
           Q50 8.5 52 7 L53 3.2 L55.5 5.2
           Q60 4.6 65.5 4.8 L67.8 2.2 L69.2 5.4
           Q72.2 6.4 74.5 6.8 L75.2 9.4
           Q77.5 10.4 78.8 12.2 L77.8 14.4
           Q79.2 16.4 79.2 18.8
           Q81.4 20 80.5 22.8
           Q79 25.8 77.5 29.5
           Q75.8 35.5 75.5 43.5
           Q75 47.6 70.6 48.2
           H63.4
           Q58.4 47.8 56.6 42.4
           Q53.6 43.8 46 43.8
           Q36 43.8 31 38
           Q25 32 22 25
           Q19.5 23.5 20 20.5
           Q19.5 15 17 11.4
           Q14.5 14.5 11.5 18
           Q8 21.4 2.8 21.2
           Z"
        fill="#ffdd00"
        stroke="#000000"
        strokeWidth={1.9}
        strokeLinejoin="round"
      />

      {/* 꼬리 끝 처진 부분 음영 (#bb7711 → #664411) + 안쪽 접힘 */}
      <path
        d="M3.2 20
           Q7.8 15 9.8 8.4
           Q11.8 4.6 17.2 5.4
           Q16.6 9 15.8 11
           Q13.4 15 10.4 18.5
           Q7 20.8 3.2 20 Z"
        fill="#bb7711"
      />
      <path d="M9.4 17.6 Q12.4 13 14.4 7.4 Q16.6 6.8 17 9.8 Q14.4 14 10.8 18 Z" fill="#664411" />
      <path
        d="M15.8 6.8 Q18.8 7.5 18.2 10.5 Q16.8 11.4 15.2 10.4"
        fill="#ffdd00"
        stroke="#000000"
        strokeWidth={1.45}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 몸통 중앙·옆구리 주황-황토 2단 음영 */}
      <path
        d="M21 21
           Q26 24 31.5 26
           Q38 27.5 43 21
           L46.5 16.5 L49.5 11.5
           Q53 10.5 55.5 14.5
           Q53 18.5 52.8 23
           Q55 32.5 57 42
           Q52 43 44 43
           Q35 42.8 30 37.4
           Q24.5 31.5 21 21 Z"
        fill="#ffaa00"
      />
      <path
        d="M23.5 27.5
           Q29 30.5 35.5 31
           Q44 31 50.5 27
           Q53.5 32.5 55.5 42
           Q50 43 43 43
           Q34.5 42.6 29.5 37
           Q26 33 23.5 27.5 Z"
        fill="#bb7711"
      />
      <path d="M32 39.5 Q40 42.6 53 42.4 L54.5 40.4 Q44 40 35 38 Z" fill="#664411" />

      {/* 등 주름·혹·볼 턱 주름 (이블아이 특유의 입꼬리 볼록한 볼선) */}
      <path
        d="M44.5 17.5 Q45.5 21.8 44.5 24.8 M52.4 20 Q50.8 22.8 53 25.5 M53.5 27.5 Q54.2 31 55.2 34.5"
        fill="none"
        stroke="#000000"
        strokeWidth={1.4}
        strokeLinecap="round"
      />
      <ellipse
        cx={32}
        cy={13.4}
        rx={3}
        ry={2.3}
        fill="#ffaa00"
        stroke="#bb7711"
        strokeWidth={0.9}
      />
      <path
        d="M31.6 12.2 Q33.2 13 32.2 14.6"
        fill="none"
        stroke="#000000"
        strokeWidth={1.25}
        strokeLinecap="round"
      />
      <path
        d="M21 20.6 Q22.8 21.8 21.6 23.6"
        fill="none"
        stroke="#000000"
        strokeWidth={1.35}
        strokeLinecap="round"
      />

      {/* 이마 주름 (찡그린 눈썹) */}
      <path
        d="M59.5 8.8 L61.5 6.8 L63.5 8.5 M71.5 8.8 L73.2 7.5"
        fill="none"
        stroke="#000000"
        strokeWidth={1.55}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* 상단 밝은 노랑 광택 (#ffee88) */}
      <path
        d="M19 3.6 Q24 4.5 28 11.2 M64 6.6 Q68 6.5 70.5 7.5 M74.2 10.6 Q76.2 12 77 14"
        fill="none"
        stroke="#ffee88"
        strokeWidth={2.3}
        strokeLinecap="round"
      />

      {/* 입꼬리 볼·턱 옆 주황 음영 */}
      <path
        d="M53.5 21.8 Q56 20 59.5 21.2 L57.5 24.2 Q58.5 33 60.2 44.2 Q62.5 46.8 71 46.8 Q73.8 46.4 74.4 43.8 L72 45.6 H63 Q60 45 58.6 38.8 L56.8 24.2 Q54.8 23.5 53.5 21.8 Z"
        fill="#ffaa00"
      />

      {/* 크게 벌린 입과 커다란 흰 이빨 + 혀 */}
      <path
        d="M55.2 21.4
           Q66.5 23.8 78.6 21.6
           Q76 28.5 74.8 35.5
           Q73.8 41.8 71.5 43.4
           Q66.5 44.4 62.2 43.2
           Q59.6 41 58.6 34
           Q57.4 27 55.2 21.4 Z"
        fill="#000000"
      />
      {/* 윗니 4개 (둥글고 큼직한 메이플 특유 앞니) */}
      <path d="M59.1 24.3 L62.1 24.8 L62.4 31.2 Q61.2 31.8 60.2 31 Z" fill="#ddddcc" />
      <rect x={63.1} y={24.8} width={5.4} height={8.2} rx={1.1} fill="#ffffff" />
      <path d="M63.1 24.8 H68.5 V26.4 H63.1 Z M63.2 31.4 H68.4 V32.8 H63.2 Z" fill="#ddddcc" />
      <rect x={69.4} y={24.8} width={4.2} height={8.1} rx={1} fill="#ffffff" />
      <path d="M69.4 24.8 H73.6 V26.4 H69.4 Z M69.5 31.4 H73.4 V32.8 H69.5 Z" fill="#ddddcc" />
      <path d="M74.4 24.4 L76 24 L75.2 29.4 L74.2 29.6 Z" fill="#aaaa99" />
      {/* 입 안쪽 갈색 혀 */}
      <rect x={61.8} y={34.1} width={9.8} height={2.1} rx={0.8} fill="#884400" />
      <rect x={63.2} y={34.9} width={7} height={1.1} fill="#442200" />
      {/* 아랫니 2개 */}
      <rect x={62.6} y={36.4} width={4.3} height={4.1} rx={0.9} fill="#ffffff" />
      <rect x={67.9} y={36.4} width={3.9} height={4.1} rx={0.9} fill="#ffffff" />
      <path d="M62.8 39.2 H66.9 V40.5 H62.8 Z M67.9 39.2 H71.6 V40.5 H67.9 Z" fill="#ddddcc" />

      {/* 아몬드형 외눈 (깜빡임은 .pet-eye) */}
      <g className="pet-eye">
        <path d="M59.8 16 Q68.6 9.8 77 16 Q68.6 22.2 59.8 16 Z" fill="#000000" />
        <ellipse
          cx={68.8}
          cy={16}
          rx={5.1}
          ry={3.7}
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={0.9}
        />
        <path
          d="M64.3 14.6 Q65.5 18.6 68.8 19.3 Q72 18.6 73.2 14.6 Q73.4 17.6 71 19 Q68.8 19.8 66.4 19 Q64 17.6 64.3 14.6 Z"
          fill="#aaaa99"
        />
        <circle cx={62.3} cy={16} r={0.95} fill="#ff7700" />
        <circle cx={69.5} cy={16} r={1.9} fill="#000000" />
        <circle cx={69.5} cy={16} r={0.6} fill="#374151" />
      </g>

      {/* 뒤쪽(왼쪽) 다리 — 몸통 앞쪽 골반에서 나와 꺾이는 세 발가락 다리 */}
      <path
        d="M44.5 31
           Q48.5 30 49.5 34
           Q48.8 37.5 44.5 37
           L43 35.8
           L35.2 35.8
           L32.8 43.8
           L36.5 43.8 L39.8 45.6 L44.2 46.8 L43.5 48.8 L39.2 48.8 L37.2 46.8
           L35.5 48.8 L31.2 48.6 L30.8 46.6 L28.4 48.8 L24.2 48.8 L24.8 46.8
           L18.4 48.2 L18.2 46.5 L22.8 44.8 L27.8 44
           L31.2 33.8
           Q31.8 30.2 35.8 30.5
           L44.5 31.8 Z"
        fill="#ffaa00"
        stroke="#000000"
        strokeWidth={1.85}
        strokeLinejoin="round"
      />
      {/* 뒤다리 밝은 무릎·발가락 노랑 & 어두운 발밑 음영 */}
      <path d="M33.5 31.8 H39.5 L38 33.5 H33.2 Z" fill="#ffee88" />
      <ellipse cx={46.8} cy={32.4} rx={2.1} ry={1.3} fill="#ffee88" />
      <path
        d="M23 45.4 L28.6 44.6 L28 47.6 L25 47.5 Z M34.2 44.8 L39.2 46 L38.5 47.8 L34.2 47.4 Z M39.8 46.4 L43.2 47.2 L42.5 48 L39.8 47.6 Z"
        fill="#ffdd00"
      />
      <path d="M19.2 47.2 L25.6 47.4 L25.2 48.5 L18.8 48.1 Z" fill="#664411" />
      <path d="M31.6 47.4 L36 47.6 L35.5 48.5 L31.4 48.3 Z" fill="#664411" />
      <path
        d="M44.5 32.8 Q42.5 34 44.5 36.2"
        fill="none"
        stroke="#000000"
        strokeWidth={1.5}
        strokeLinecap="round"
      />
    </g>
  ),
  // 와일드보어: 메이플스토리 원형 도트(71×47, 오른쪽 보기) — 회갈색 멧돼지·검은 갈기·날카로운 흰 눈·위로 솟은 흰 엄니·분홍 코
  'wild-boar': (
    <g transform="translate(0.6 10.6) scale(0.495 0.505)">
      {/* 짧은 꼬리 */}
      <path
        d="M11 33 Q4 32.5 2 28.5 L4.5 26.5 L6.5 29.5 Q9 30.5 11.5 30.5 Z"
        fill="#3b2f26"
        stroke="#000000"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      {/* 통통한 회갈색 멧돼지 몸통과 짧은 발굽 다리 */}
      <path
        d="M10.5 31
           Q11.5 18 24.5 12
           Q38 7.5 49 12
           Q55.5 16 57.5 22.5
           Q64.5 23.5 67 27.5
           Q68.5 32.5 64 37.5
           Q58 41 51.5 41.5
           L49.5 45.5 H44.5 L43.5 41.5
           H35.5 L34.5 44.5 H29.5 L29 40.5
           H22 L21 44.5 H16 L16.5 39
           Q11 37 10.5 31 Z"
        fill="#9a8878"
        stroke="#000000"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {/* 아래쪽 배·발굽 음영 */}
      <path d="M12 34 Q24 39.5 48 39.5 Q57 39 62.5 35.5 Q56 41 44 41 H16.5 Z" fill="#6e5e50" />
      <rect x={16.5} y={42.2} width={4.2} height={2.5} fill="#261c14" />
      <rect x={29.8} y={42.2} width={4.2} height={2.5} fill="#261c14" />
      <rect x={44.8} y={42.8} width={4.2} height={2.5} fill="#261c14" />
      {/* 등 위로 삐죽하게 눕혀진 검은 갈기 */}
      <path
        d="M14 16.5 L22.5 14 L20.5 9.5 L29.5 10.5 L30.5 5.5 L42.5 7.5 L51 11.5 L56.5 17.5 L53.5 20.5 Q45 14.5 33 13.5 Q22 14 14 16.5 Z"
        fill="#3a2a1e"
        stroke="#000000"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <path
        d="M28 9.5 Q39 8.8 49 12.5"
        stroke="#6b5240"
        strokeWidth={1.4}
        fill="none"
        strokeLinecap="round"
      />
      {/* 작은 뾰족 귀 */}
      <path
        d="M36 16.5 Q39.5 13 44.5 14.5 Q42.5 18 37.5 18 Z"
        fill="#827060"
        stroke="#000000"
        strokeWidth={1.5}
      />
      {/* 납작한 분홍빛 콧구멍 코 */}
      <path
        d="M60.5 25 Q67.5 21 68.8 27.5 Q69.5 34.5 63.5 37.2 Q58.8 36 59 31 Z"
        fill="#b8888a"
        stroke="#000000"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <circle cx={64.2} cy={29.2} r={1.3} fill="#361a1c" />
      <circle cx={66.8} cy={28.5} r={1.1} fill="#361a1c" />
      {/* 아래턱에서 위로 휘어져 올라온 큼직한 흰 엄니 */}
      <path
        d="M44.5 39.5 Q51.5 39.5 56 32.5 Q59 27.5 57.5 36 Q55.5 43.2 46.5 43 Z"
        fill="#fff8e0"
        stroke="#000000"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <path
        d="M56.5 30 Q60 27 61 32 Q59.5 35.5 56.5 35 Z"
        fill="#fff8e0"
        stroke="#000000"
        strokeWidth={1.5}
      />
      {/* 매섭게 치켜뜬 흰 눈 */}
      <g className="pet-eye">
        <path
          d="M41.5 25 L54.5 27.5 Q52.5 32.5 46 31.8 Q41.5 31 41.5 25 Z"
          fill="#ffffff"
          stroke="#000000"
          strokeWidth={1.7}
          strokeLinejoin="round"
        />
        <circle cx={49.2} cy={29.2} r={1.45} fill="#000000" />
      </g>
    </g>
  ),
  // 스티지: 메이플스토리 원형 도트(46×30, 오른쪽 보기) — 보라 박쥐·주황 톱니 날개막·검정 가면 속 하늘빛 큰 눈·외니 뻐드렁니
  stirge: (
    <g transform="translate(0.8 10) scale(0.75 0.78)">
      {/* 뒤쪽(오른쪽) 작은 날개 */}
      <path
        d="M36 12 L44 6 L42 13 L44 17 L37 16 Z"
        fill="#4c1d95"
        stroke="#000000"
        strokeWidth={1.3}
        strokeLinejoin="round"
      />
      {/* 왼쪽 큼직한 보라 뼈대 + 주황 날개막 */}
      <path
        d="M23 13 Q13 9 2 7 L6 12 L4 17 L10 17.5 L12 22 L17 20 L21 23 Z"
        fill="#5b21b6"
        stroke="#000000"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      <path d="M19 15 L6 10.5 L8 14.5 L7 16.5 L11.5 16.8 L13 20.5 L17 18.5 Z" fill="#f97316" />
      <path d="M18 14 L8 12.5 M17 16 L11 17.5" stroke="#2e1065" strokeWidth={1.1} />
      {/* 동글동글한 보라 박쥐 몸통·귀·짧은 다리 */}
      <path
        d="M20 26 L18 29.5 H22 L23.5 27.5 Q31 28 36 23.5 Q40.5 19.5 40 13.5 Q39 7.5 34.5 7 L34 2.5 L29.5 6.5 Q25 6.5 23 2.5 L20.5 8.5 Q18 14 20 26 Z"
        fill="#5b21b6"
        stroke="#000000"
        strokeWidth={1.45}
        strokeLinejoin="round"
      />
      <path d="M21.8 4.6 L23.5 8.5 L21.2 9.2 Z" fill="#f97316" />
      {/* 얼굴 검정 가면 + 하늘빛 큰 눈 + 외니 뻐드렁니 */}
      <path
        d="M24 14.5 Q31 11 40 13.5 Q41 19.5 37 22.5 Q31 23.5 25.5 20.5 Q22.5 18 24 14.5 Z"
        fill="#000000"
      />
      <g className="pet-eye">
        <ellipse cx={29.6} cy={16.6} rx={3.6} ry={3.4} fill="#cffafe" />
        <circle cx={30.8} cy={16.8} r={1.25} fill="#000000" />
      </g>
      <g className="pet-eye">
        <ellipse cx={37.8} cy={16.5} rx={2.5} ry={3.2} fill="#cffafe" />
        <circle cx={38.6} cy={16.7} r={1.1} fill="#000000" />
      </g>
      <rect
        x={33.2}
        y={22.2}
        width={3.1}
        height={3.4}
        rx={0.6}
        fill="#ffffff"
        stroke="#000000"
        strokeWidth={1.1}
      />
    </g>
  ),
  // 루나 픽시: 메이플스토리 원형 도트(55×52, 오른쪽 보기) — 통통한 하얀 유령 몸·왼쪽 유령 꼬리·노란 초승달 보라 마녀 모자·졸린 반눈
  'lunar-pixie': (
    <g transform="translate(1.2 2.4) scale(0.61 0.61)">
      {/* 하얀 유령 몸통과 왼쪽으로 끌리는 꼬리 */}
      <path
        d="M15 24
           H46
           Q48 34 47 41
           Q45 49 32 50
           Q20 50 15 47
           Q9 50 3 47
           Q8 43 13 38
           Q14 31 15 24 Z"
        fill="#f8fafc"
        stroke="#000000"
        strokeWidth={1.85}
        strokeLinejoin="round"
      />
      {/* 몸통 왼쪽·아래 연보라-하늘 음영 */}
      <path d="M5 47 Q13 46 18 41 Q19 47 33 48.5 Q18 49.5 5 47 Z" fill="#cbd5e1" />
      {/* 작은 양팔 */}
      <path
        d="M19 37 Q16 40 19 43 Q22 42 22 38"
        fill="#ffffff"
        stroke="#000000"
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <path
        d="M47 36 Q52 38 51 41 Q48 42 46 40"
        fill="#ffffff"
        stroke="#000000"
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      {/* 넓은 챙 보라색 마녀 모자 + 선명한 노란 초승달 */}
      <path
        d="M12 22 Q16 14 20 12 L10 14 L25 3 L34 6 L44 21 L53 23 Q30 27 3 23 Z"
        fill="#8b3fd6"
        stroke="#000000"
        strokeWidth={1.85}
        strokeLinejoin="round"
      />
      <path d="M18 19 Q28 7 35 12 Q30 16 26 20 Z" fill="#c084fc" opacity={0.65} />
      <path
        d="M36 7.5 Q27.5 10.5 31.5 18 Q36.5 21.5 42 16 Q35.5 16.8 34.5 12.8 Q34 10 36 7.5 Z"
        fill="#fde047"
        stroke="#713f12"
        strokeWidth={1.3}
        strokeLinejoin="round"
      />
      {/* 졸린 반쯤 감긴 붉은빛 눈 + 분홍 볼 + 작은 분홍 입 */}
      <g className="pet-eye">
        <path d="M23 30 H30" stroke="#000000" strokeWidth={1.7} strokeLinecap="round" />
        <rect x={24.5} y={30.4} width={4.2} height={4} rx={1.2} fill="#1f2937" />
        <circle cx={27.2} cy={31.6} r={1} fill="#ef4444" />
      </g>
      <g className="pet-eye">
        <path d="M39.5 30 H45.5" stroke="#000000" strokeWidth={1.7} strokeLinecap="round" />
        <rect x={40.5} y={30.4} width={4} height={4} rx={1.2} fill="#1f2937" />
        <circle cx={43.2} cy={31.6} r={1} fill="#ef4444" />
      </g>
      <ellipse cx={25.5} cy={36.8} rx={3.2} ry={1.6} fill="#f9a8d4" opacity={0.85} />
      <ellipse cx={43.5} cy={36.8} rx={2.8} ry={1.6} fill="#f9a8d4" opacity={0.85} />
      <ellipse cx={35.2} cy={36.2} rx={2.5} ry={1.3} fill="#fb7185" />
    </g>
  ),
  // 호문쿨루: 메이플스토리 원형 도트(80×104, 오른쪽 보기) — 물고기형 은회색 풍선 머리·기괴한 톱니 입·두 줄로 매달린 연금술 비커
  homunculus: (
    <g transform="translate(5.5 2) scale(0.32 0.32)">
      {/* 머리와 유리 비커를 잇는 두 가닥 줄 */}
      <path d="M36 46 V70 M64 46 V70" stroke="#334155" strokeWidth={2.6} />
      {/* 아래 매달린 유리 비커 + 안쪽 어두운 연금술 용액과 그림자 눈 */}
      <path
        d="M32 68 H68 L65 96 Q64 102 50 102 Q36 102 35 96 Z"
        fill="#cbd5e1"
        fillOpacity={0.75}
        stroke="#0f172a"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      <path d="M36 78 Q50 75 64 78 L62 94 Q61 99 50 99 Q39 99 38 94 Z" fill="#475569" />
      <circle cx={44} cy={88} r={2.4} fill="#94a3b8" />
      <circle cx={56} cy={88} r={2.4} fill="#94a3b8" />
      <path
        d="M30 68 H70 Q66 72 50 72 Q34 72 30 68 Z"
        fill="#94a3b8"
        stroke="#0f172a"
        strokeWidth={2.1}
      />
      {/* 왼쪽 작은 꼬리지느러미 + 은빛 풍선 머리 */}
      <path
        d="M26 24 L10 14 Q6 24 12 34 L26 28 Z"
        fill="#cbd5e1"
        stroke="#0f172a"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      <path
        d="M22 28
           Q22 8 48 8
           Q74 8 76 28
           Q76 46 52 47
           Q24 47 22 28 Z"
        fill="#e2e8f0"
        stroke="#0f172a"
        strokeWidth={2.4}
      />
      <path d="M25 32 Q32 45 54 45 Q69 44 74 33 Q64 40 46 40 Q32 40 25 32 Z" fill="#94a3b8" />
      <ellipse cx={42} cy={16} rx={12} ry={5} fill="#ffffff" opacity={0.75} />
      {/* 둥글고 멍한 하얀 눈알 + 톱니 모양 봉합 입 */}
      <g className="pet-eye">
        <circle cx={44} cy={30} r={5.4} fill="#ffffff" stroke="#0f172a" strokeWidth={2} />
        <circle cx={45.2} cy={30} r={1.8} fill="#334155" />
      </g>
      <g className="pet-eye">
        <circle cx={68} cy={30} r={4.8} fill="#ffffff" stroke="#0f172a" strokeWidth={2} />
        <circle cx={69} cy={30} r={1.6} fill="#334155" />
      </g>
      <path
        d="M36 42 L42 38 L47 43 L52 38 L58 43 L64 39 L69 42"
        fill="none"
        stroke="#1e293b"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  ),
  // 추억의 사제: 메이플스토리 원형 도트(오른쪽 보기) — 황금 덩굴 자수가 수놓인 긴 초록 고깔 두건·온화하게 웃는 하얀 가면·합장한 넓은 소매와 주름진 법의
  'memory-monk': (
    <g transform="translate(5.5 0.9) scale(0.295 0.328)">
      {/* 아래로 흐르는 주름진 초록 법의 자락 */}
      <path
        d="M30 74 Q33 88 26 96 L19 102 H65 Q59 95 58 87 Q60 79 56 74 Z"
        fill="#4a944e"
        stroke="#132a17"
        strokeWidth={2.8}
        strokeLinejoin="round"
      />
      {/* 법의 자락 명암과 세로 주름 */}
      <path d="M30 76 Q33 88 24 100 H38 Q42 88 40 76 Z" fill="#2d6b34" />
      <path
        d="M44 77 Q46 88 42 99 M52 77 Q54 88 53 98 M36 84 Q45 87 54 84"
        fill="none"
        stroke="#24562a"
        strokeWidth={2.2}
        strokeLinecap="round"
      />

      {/* 높고 뾰족한 초록 고깔 두건과 망토 (원형 특유의 날렵한 원뿔 실루엣) */}
      <path
        d="M36 1 Q50 18 63 41 Q71 55 68 67 Q44 76 19 64 Q17 50 23 34 Q29 15 36 1 Z"
        fill="#4f9b53"
        stroke="#132a17"
        strokeWidth={2.8}
        strokeLinejoin="round"
      />
      {/* 고깔 뒤쪽(좌측) 짙은 음영 */}
      <path
        d="M36 4 Q30 19 25 37 Q20 51 22 63 Q34 68 44 67 Q36 51 35 33 Q35 17 36 4 Z"
        fill="#2e6e36"
      />
      {/* 고깔 앞쪽(우측) 밝은 빛 */}
      <path d="M39 9 Q47 21 55 37 Q49 35 44 35 Q41 21 39 9 Z" fill="#6fc06f" opacity={0.7} />

      {/* 고깔과 망토 끝의 화려한 황금 덩굴 소용돌이 자수 */}
      <path
        d="M38 11 Q45 14 41 20 Q36 25 45 28 Q50 31 44 35 M33 21 Q27 27 33 32 Q39 36 30 41 M25 44 Q30 49 23 55 M23 59 Q31 65 40 64 Q47 66 54 64"
        fill="none"
        stroke="#e5c158"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <circle cx={48} cy={23} r={1.8} fill="#fde68a" />
      <circle cx={29} cy={35} r={1.6} fill="#e5c158" />
      <circle cx={38} cy={17} r={1.4} fill="#fef08a" />

      {/* 온화하게 웃는 하얀 도자기 가면 (오른쪽 보기) */}
      <path
        d="M41 42 Q49 46 58 44 Q64 43 68 40 Q71 49 68 58 Q62 66 53 66 Q43 65 39 57 Q37 49 41 42 Z"
        fill="#f8fafc"
        stroke="#132a17"
        strokeWidth={2.6}
        strokeLinejoin="round"
      />
      {/* 가면 왼쪽 부드러운 입체 그늘 & 연한 눈썹 곡선 */}
      <path d="M41 44 Q42 57 49 64 Q41 63 40 55 Q39 49 41 44 Z" fill="#cbd5e1" />
      <path
        d="M46 47 Q50 45 53 47 M59 47 Q63 45 66 47"
        fill="none"
        stroke="#cbd5e1"
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      {/* 가면의 웃는 반달 눈 (눈 깜빡임 그룹) */}
      <g className="pet-eye">
        <path
          d="M45 52 Q50 48 54 52"
          fill="none"
          stroke="#334155"
          strokeWidth={2.6}
          strokeLinecap="round"
        />
        <path
          d="M59 52 Q63 48 67 52"
          fill="none"
          stroke="#334155"
          strokeWidth={2.6}
          strokeLinecap="round"
        />
      </g>
      {/* 가면의 은은한 미소 */}
      <path
        d="M49 58 Q57 62 64 58 Q57 64 49 58 Z"
        fill="#475569"
        stroke="#334155"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />

      {/* 앞으로 모은 넓은 초록 소매 (오른쪽 앞소매 + 왼쪽 뒷소매) */}
      <path
        d="M57 61 Q74 61 76 74 Q76 85 63 86 Q55 84 55 73 Z"
        fill="#58a65a"
        stroke="#132a17"
        strokeWidth={2.6}
        strokeLinejoin="round"
      />
      <path
        d="M23 64 Q38 60 57 63 Q63 73 57 85 Q40 89 26 82 Q17 75 23 64 Z"
        fill="#4f9b53"
        stroke="#132a17"
        strokeWidth={2.8}
        strokeLinejoin="round"
      />
      <path d="M25 76 Q38 85 55 83 Q42 88 28 82 Z" fill="#2d6b34" />
      {/* 소매 끝 황금 세로 테두리 띠 둘 */}
      <path
        d="M55 64 Q60 74 55 84 M62 63 Q67 74 62 84"
        fill="none"
        stroke="#e5c158"
        strokeWidth={2.7}
        strokeLinecap="round"
      />
    </g>
  ),
  // 주니어 발록: 메이플스토리 원형 도트(160×156, 오른쪽 보기) — 거대한 갈색 박쥐날개·검은 황소 뿔·붉은 눈·송곳니 입·근육질 악마
  'jr-balrog': (
    <g transform="translate(1 1.6) scale(0.35 0.355)">
      {/* 뒤쪽 커다란 갈색 박쥐 날개 둘 */}
      <path
        d="M44 40 L26 6 L6 30 L8 60 L20 52 L32 58 L42 50 Z"
        fill="#6b442a"
        stroke="#000000"
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <path d="M26 6 L16 52 M26 6 L30 55" stroke="#2c1608" strokeWidth={2} />
      <path
        d="M64 38 L78 8 L90 28 L86 52 L74 48 L64 52 Z"
        fill="#54331d"
        stroke="#000000"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      {/* 두 다리와 검은 말발굽 */}
      <path
        d="M36 72 L30 88 H42 L46 78 L54 78 L58 88 H70 L64 72 Z"
        fill="#6b442a"
        stroke="#000000"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      <path
        d="M30 84 H42 V91 H28 Z M58 84 H70 V91 H58 Z"
        fill="#18181b"
        stroke="#000000"
        strokeWidth={2}
      />
      {/* 근육질 갈색 몸통과 굵은 발톱 팔 */}
      <path
        d="M30 58 Q26 42 40 36 H64 Q76 42 74 58 Q68 74 52 75 Q36 74 30 58 Z"
        fill="#8a6244"
        stroke="#000000"
        strokeWidth={2.4}
      />
      <path
        d="M36 52 Q52 58 66 52 M42 62 Q52 66 62 62"
        stroke="#4a2e1a"
        strokeWidth={2.1}
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M34 40 Q18 46 20 62 L28 69 L36 62 L32 54 M70 42 Q85 48 86 63 L76 69 L69 61 L72 54"
        fill="#8a6244"
        stroke="#000000"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      <path
        d="M21 65 L18 71 M26 67 L25 73 M83 65 L86 71 M78 67 L79 73"
        stroke="#e5e7eb"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      {/* 양옆으로 크게 굽은 검은 황소 뿔 */}
      <path
        d="M44 26 Q30 16 26 30 Q26 39 36 39 Q32 34 34 29 Q37 26 44 29 Z"
        fill="#1e242b"
        stroke="#000000"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path
        d="M68 26 Q82 16 84 30 Q84 39 74 39 Q78 34 76 29 Q73 26 68 29 Z"
        fill="#1e242b"
        stroke="#000000"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      {/* 악마 머리 + 돌출 주둥이 + 붉은 눈 + 송곳니 벌린 입 */}
      <path
        d="M42 35 Q42 21 57 21 Q71 21 73 34 Q78 40 73 48 Q64 52 52 50 Q42 46 42 35 Z"
        fill="#a37a58"
        stroke="#000000"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      <path d="M51 39 H72 L69 48 H53 Z" fill="#18181b" stroke="#000000" strokeWidth={1.6} />
      <path d="M54 39 L56.5 45 L59 39 M64 39 L66.5 45 L69 39 M58 48 L60 44 L62 48" fill="#fef08a" />
      <g className="pet-eye">
        <path
          d="M48 31 L56 33.5 L54 36.5 L47 34.5 Z"
          fill="#ef4444"
          stroke="#000000"
          strokeWidth={1.4}
        />
        <path
          d="M68 31 L60 33.5 L62 36.5 L69 34.5 Z"
          fill="#ef4444"
          stroke="#000000"
          strokeWidth={1.4}
        />
      </g>
    </g>
  ),
  // 자쿰: 메이플스토리 원형 보스(385×387) — 황금 태양 광배 머리장식·2단 아즈텍 돌 토템 얼굴·네모 이빨·석판을 쥔 돌팔·나무뿌리
  zakum: (
    <g transform="translate(1.4 1.2) scale(0.345 0.345)">
      {/* 부채꼴 황금 태양 광배 머리 장식 */}
      <path
        d="M14 40 A34 32 0 0 1 82 40 Z"
        fill="#f59e0b"
        stroke="#451a03"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      <path d="M22 40 A26 24 0 0 1 74 40" fill="none" stroke="#fde047" strokeWidth={4.5} />
      <path
        d="M48 40 L48 9 M48 40 L28 14 M48 40 L68 14 M48 40 L18 26 M48 40 L78 26"
        stroke="#92400e"
        strokeWidth={2.2}
      />
      <path d="M32 40 A16 14 0 0 1 64 40 Z" fill="#78350f" stroke="#451a03" strokeWidth={2} />
      {/* 아래 어두운 붉은 망토와 뿌리 받침 */}
      <path
        d="M8 94 L22 72 H74 L88 94 Z"
        fill="#5c2824"
        stroke="#000000"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <rect
        x={16}
        y={88}
        width={64}
        height={8}
        rx={2}
        fill="#d6c8a8"
        stroke="#451a03"
        strokeWidth={2}
      />
      {/* 돌 우상 본체 (위 작은 토템 얼굴 + 중앙 큰 돌 얼굴 + 몸통) */}
      <path
        d="M24 88 V34 H72 V88 Z"
        fill="#b8a07e"
        stroke="#362614"
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <path d="M24 34 H36 V88 H24 Z" fill="#8f7858" />
      {/* 꼭대기 작은 돌 얼굴 조각 */}
      <rect
        x={36}
        y={24}
        width={24}
        height={16}
        rx={2}
        fill="#c4ae8c"
        stroke="#362614"
        strokeWidth={2.1}
      />
      <rect x={41} y={28} width={4} height={4} fill="#362614" />
      <rect x={51} y={28} width={4} height={4} fill="#362614" />
      <path d="M40 36 H56" stroke="#362614" strokeWidth={2} />
      {/* 자쿰 특유 큼직한 둥근 돌 이빨 줄 */}
      <path d="M28 52 H68 V60 H28 Z" fill="#362614" />
      {[32, 40, 48, 56, 64].map((tx) => (
        <circle
          key={tx}
          cx={tx}
          cy={56}
          r={3.6}
          fill="#dfd2b8"
          stroke="#362614"
          strokeWidth={1.5}
        />
      ))}
      {/* 황금 팔찌를 찬 두 돌 팔 + 가운데 금 간 돌 석판 */}
      <rect
        x={20}
        y={66}
        width={16}
        height={14}
        rx={3}
        fill="#d97706"
        stroke="#451a03"
        strokeWidth={2.1}
      />
      <rect
        x={60}
        y={66}
        width={16}
        height={14}
        rx={3}
        fill="#d97706"
        stroke="#451a03"
        strokeWidth={2.1}
      />
      <path
        d="M36 90 V66 L44 60 H52 L60 66 V90 Z"
        fill="#c2b59b"
        stroke="#362614"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <path d="M42 68 H54 V86 H42 Z" fill="#8b8a6b" />
      <path d="M48 70 L45 77 L51 82" stroke="#362614" strokeWidth={1.6} fill="none" />
      {/* 돌 얼굴의 날카로운 눈 */}
      <g className="pet-eye">
        <rect x={34} y={42} width={9} height={6} rx={1.5} fill="#261608" />
        <circle cx={39.5} cy={45} r={2} fill="#fef08a" />
      </g>
      <g className="pet-eye">
        <rect x={55} y={42} width={9} height={6} rx={1.5} fill="#261608" />
        <circle cx={60.5} cy={45} r={2} fill="#fef08a" />
      </g>
    </g>
  )
}

/** 펫 그림. 모르는 id면 첫 펫(달팽이) */
export function PetArt({
  petId,
  className
}: {
  petId: string
  className?: string
}): React.JSX.Element {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      {ART[petId] ?? ART.snail}
    </svg>
  )
}
