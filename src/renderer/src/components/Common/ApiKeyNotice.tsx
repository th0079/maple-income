import { KeyRound } from 'lucide-react'
import { Button, Callout } from '../../design-system'
import { requestApiKeyInput } from '../../utils/apiKeyInput'

/**
 * 넥슨 API가 필요한 페이지의 API 키 미입력 안내 — 모든 페이지가 같은 문구·단추를 쓴다.
 * [API 키 입력]은 상단 알약과 같이 설정의 API 키 입력란으로 이동한다. 보일지는 hooks/useApiKeyMissing으로 정한다
 */
export default function ApiKeyNotice({ className }: { className?: string }): React.JSX.Element {
  return (
    <Callout
      tone="info"
      icon={KeyRound}
      title="API 키가 필요합니다"
      aside={
        <Button size="sm" onClick={requestApiKeyInput}>
          API 키 입력
        </Button>
      }
      className={className}
      data-api-key-notice
    >
      설정 &gt; 계정에서 넥슨 Open API 키를 입력하세요.
    </Callout>
  )
}
