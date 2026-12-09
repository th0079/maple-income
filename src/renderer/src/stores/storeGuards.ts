/** 스토어가 저장 데이터를 불러오기 전에 저장하려 할 때 */
export class DataNotLoadedError extends Error {
  constructor() {
    super('데이터를 아직 불러오는 중입니다. 잠시 후 다시 시도해 주세요.')
    this.name = 'DataNotLoadedError'
  }
}

/**
 * 스토어가 저장 데이터를 불러온 뒤에만 저장한다. 불러오기 전 빈 목록으로 저장하면 기존 데이터를 덮어 지우므로,
 * 목록 전체를 저장하는 스토어 동작은 시작할 때 이 검사를 한다.
 */
export function assertLoaded(...loadedFlags: boolean[]): void {
  if (loadedFlags.some((loaded) => !loaded)) throw new DataNotLoadedError()
}
