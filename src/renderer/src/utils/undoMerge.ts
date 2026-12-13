/**
 * [되돌리기] 공용: 어떤 동작이 바꾼 항목만 지금 목록에서 되돌린다 (순수 로직).
 * 그 뒤에 다른 항목이 바뀌었어도 그 변경은 그대로 두고, 되돌릴 항목 자체가 또 바뀌었으면 되돌리지 않는다.
 */

/** 값이 같은지 (다시 불러온 목록은 참조가 달라도 내용이 같다. 없는 칸과 undefined는 같다) */
export function isSameValue(left: unknown, right: unknown): boolean {
  return left === right || JSON.stringify(left) === JSON.stringify(right)
}

function indexByKey<T>(list: readonly T[], keyOf: (item: T) => string): Map<string, T> | null {
  const map = new Map(list.map((item) => [keyOf(item), item]))
  return map.size === list.length ? map : null
}

/**
 * before → after로 바뀐 항목만 current에서 before로 되돌린 목록.
 * 그 항목이 그 뒤에 또 바뀌었거나 키가 겹쳐 항목을 가릴 수 없으면 null
 */
export function revertListChange<T>(
  before: T[],
  after: T[],
  current: T[],
  keyOf: (item: T) => string
): T[] | null {
  if (isSameValue(before, after)) return current
  if (isSameValue(current, after)) return before

  const beforeByKey = indexByKey(before, keyOf)
  const afterByKey = indexByKey(after, keyOf)
  const currentByKey = indexByKey(current, keyOf)
  if (!beforeByKey || !afterByKey || !currentByKey) return null

  const changedKeys = [...new Set([...beforeByKey.keys(), ...afterByKey.keys()])].filter(
    (key) => !isSameValue(beforeByKey.get(key), afterByKey.get(key))
  )
  if (changedKeys.some((key) => !isSameValue(currentByKey.get(key), afterByKey.get(key)))) {
    return null
  }

  const changed = new Set(changedKeys)
  // 고친 항목은 그 자리에서 되돌리고, 새로 생긴 항목은 뺀다
  const result = current.flatMap((item) => {
    const key = keyOf(item)
    if (!changed.has(key)) return [item]
    const previous = beforeByKey.get(key)
    return previous === undefined ? [] : [previous]
  })
  // 지운 항목은 원래 앞에 있던 항목 바로 뒤에 (없으면 원래 뒤에 있던 항목 앞에) 다시 넣는다
  before.forEach((item, index) => {
    if (afterByKey.has(keyOf(item))) return
    const positions = new Map(result.map((entry, position) => [keyOf(entry), position]))
    const positionOf = (neighbor: T): number | undefined => positions.get(keyOf(neighbor))
    const previous = before
      .slice(0, index)
      .reverse()
      .find((neighbor) => positionOf(neighbor) !== undefined)
    const next = before.slice(index + 1).find((neighbor) => positionOf(neighbor) !== undefined)
    const position =
      previous !== undefined
        ? positionOf(previous)! + 1
        : next !== undefined
          ? positionOf(next)!
          : result.length
    result.splice(position, 0, item)
  })
  return result
}
