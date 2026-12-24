/**
 * 넥슨 캐릭터 이미지(300×300, 가운데에 작은 전신)를 얼굴만 보이게 확대하는 클래스.
 * overflow-hidden인 정사각형·원 칸 안의 img에 쓴다. 이동은 칸 크기에 비례(%)해 칸이 커져도 같은 자리를 보인다
 */
export const CHARACTER_FACE_CLASS =
  'h-full w-full origin-center translate-x-[8%] -translate-y-[6%] scale-[7] object-contain'

/** 두 이미지를 줄이는 비율(scale)과 각각의 가로 이동 (이미지 한 변을 1로 본 값) */
interface ZeroPairLayout {
  scale: number
  alpha: number
  beta: number
}

/**
 * 제로의 알파(왼쪽·뒤)와 베타(오른쪽·앞)를 한 칸에 겹쳐 세우는 자리 (화면과 저장 이미지가 함께 쓴다).
 * body는 한 명일 때와 같은 크기이고, face는 같은 모습에서 두 얼굴이 CHARACTER_FACE_CLASS로 확대한 칸에 들어오게 줄인다.
 * 얼굴이 이미지 가운데보다 조금 왼쪽이라 좌우 이동 값이 다르다
 */
export const ZERO_LAYOUT: Record<'face' | 'body', ZeroPairLayout> = {
  face: { scale: 0.6, alpha: -0.042, beta: 0.04 },
  body: { scale: 1, alpha: -0.06, beta: 0.076 }
}
