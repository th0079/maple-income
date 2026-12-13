/**
 * 넥슨 캐릭터 이미지(300×300, 가운데에 작은 전신)를 얼굴만 보이게 확대하는 클래스.
 * overflow-hidden인 정사각형·원 칸 안의 img에 쓴다. 이동은 칸 크기에 비례(%)해 칸이 커져도 같은 자리를 보인다
 */
export const CHARACTER_FACE_CLASS =
  'h-full w-full origin-center translate-x-[8%] -translate-y-[6%] scale-[7] object-contain'
