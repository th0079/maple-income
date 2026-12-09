export type SqliteDebugTable = 'app_state' | 'app_meta'
export type SqliteDebugTableFilter = SqliteDebugTable | 'all'

export interface SqliteDebugSearchParams {
  query: string
  table?: SqliteDebugTableFilter
  limit?: number
}

export interface SqliteDebugRecord {
  table: SqliteDebugTable
  key: string
  updatedAt: string
  value: string
  valuePreview: string
  valueType: 'array' | 'object' | 'string' | 'number' | 'boolean' | 'null' | 'unknown'
  itemCount: number | null
}

export interface SqliteDebugSearchResult {
  databasePath: string
  query: string
  table: SqliteDebugTableFilter
  total: number
  truncated: boolean
  records: SqliteDebugRecord[]
}
