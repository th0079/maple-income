// GitHub Actions 워크플로 YAML 문법 및 기본 스키마 검사
import yaml from 'js-yaml'
import { fail, pass, skip } from '../lib.mjs'

const WORKFLOW_PATH = /^\.github\/workflows\/[^/]+\.ya?ml$/i
const RUNS_ON_OBJECT_KEYS = new Set(['group', 'labels'])

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function isNonEmptyStringArray(value) {
  return Array.isArray(value) && value.length > 0 && value.every(isNonEmptyString)
}

function isValidOn(value) {
  if (isNonEmptyString(value)) return true
  if (isNonEmptyStringArray(value)) return true
  if (isPlainObject(value)) return Object.keys(value).length > 0
  return false
}

function isValidRunsOn(value) {
  if (isNonEmptyString(value)) return true
  if (isNonEmptyStringArray(value)) return true
  if (!isPlainObject(value)) return false

  const keys = Object.keys(value)
  if (keys.length === 0) return false
  if (keys.some((key) => !RUNS_ON_OBJECT_KEYS.has(key))) return false

  const hasValidGroup = value.group !== undefined && isNonEmptyString(value.group)
  const hasValidLabels =
    value.labels !== undefined &&
    (isNonEmptyString(value.labels) || isNonEmptyStringArray(value.labels))

  if (value.group !== undefined && !hasValidGroup) return false
  if (value.labels !== undefined && !hasValidLabels) return false
  return hasValidGroup || hasValidLabels
}

function validateWorkflowDoc(filePath, parsed) {
  const issues = []
  if (!isPlainObject(parsed)) {
    issues.push(`${filePath}: 최상위가 YAML 매핑이 아님`)
    return issues
  }

  if (!isValidOn(parsed.on)) {
    issues.push(`${filePath}: 필수 키 'on' 누락 또는 잘못된 형식`)
  }

  if (!isPlainObject(parsed.jobs) || Object.keys(parsed.jobs).length === 0) {
    issues.push(`${filePath}: 필수 키 'jobs'가 비어 있거나 매핑이 아님`)
    return issues
  }

  for (const [jobId, job] of Object.entries(parsed.jobs)) {
    if (!isPlainObject(job)) {
      issues.push(`${filePath}: jobs.${jobId}가 매핑이 아님`)
      continue
    }

    const hasUsesProp = job.uses !== undefined
    const hasRunsOnProp = job['runs-on'] !== undefined
    const hasStepsProp = job.steps !== undefined

    if (hasUsesProp) {
      if (!isNonEmptyString(job.uses)) {
        issues.push(`${filePath}: jobs.${jobId}.uses는 비어 있지 않은 문자열이어야 함`)
      }
      if (hasRunsOnProp) {
        issues.push(`${filePath}: jobs.${jobId}는 'uses'와 'runs-on'을 함께 쓸 수 없음`)
      }
      if (hasStepsProp) {
        issues.push(`${filePath}: jobs.${jobId}는 'uses'와 'steps'를 함께 쓸 수 없음`)
      }
      continue
    }

    if (!isValidRunsOn(job['runs-on'])) {
      issues.push(`${filePath}: jobs.${jobId}에 유효한 'runs-on' 또는 'uses' 필요`)
    }

    if (hasStepsProp) {
      if (!Array.isArray(job.steps)) {
        issues.push(`${filePath}: jobs.${jobId}.steps는 배열이어야 함`)
      } else {
        job.steps.forEach((step, idx) => {
          if (!isPlainObject(step)) {
            issues.push(`${filePath}: jobs.${jobId}.steps[${idx}]가 매핑이 아님`)
            return
          }
          const hasRunProp = step.run !== undefined
          const hasStepUsesProp = step.uses !== undefined
          if (hasRunProp && hasStepUsesProp) {
            issues.push(
              `${filePath}: jobs.${jobId}.steps[${idx}]는 'run'과 'uses'를 함께 쓸 수 없음`
            )
            return
          }
          const hasRun = isNonEmptyString(step.run)
          const hasStepUses = isNonEmptyString(step.uses)
          if (!hasRun && !hasStepUses) {
            issues.push(`${filePath}: jobs.${jobId}.steps[${idx}]에 유효한 'run' 또는 'uses' 필요`)
          }
        })
      }
    }
  }

  return issues
}

export default {
  id: 'workflow-yaml',
  title: '워크플로 YAML 문법',
  severity: 'error',
  check(ctx) {
    const targets = ctx.files.filter((f) => f.status !== 'D' && WORKFLOW_PATH.test(f.path))
    if (targets.length === 0) return skip('바뀐 워크플로 없음')

    const problems = []
    for (const { path: filePath } of targets) {
      const content = ctx.readHead(filePath)
      if (!content) {
        problems.push(`${filePath}: 파일을 읽지 못함`)
        continue
      }
      let parsed
      try {
        parsed = yaml.load(content.toString('utf8'), {
          filename: filePath,
          schema: yaml.CORE_SCHEMA
        })
      } catch (err) {
        const line = err?.mark?.line !== undefined ? ` (line ${err.mark.line + 1})` : ''
        const reason = err?.reason || err?.message || String(err)
        problems.push(`${filePath}${line}: ${reason}`)
        continue
      }
      problems.push(...validateWorkflowDoc(filePath, parsed))
    }

    if (problems.length === 0) return pass(`워크플로 ${targets.length}개`)
    return fail(`${problems.length}건 오류`, problems)
  }
}
