#!/usr/bin/env node

const { spawnSync } = require('child_process')

const mode = process.argv.includes('--full') ? 'full' : 'default'

function run(command, args, options = {}) {
  const label = [command, ...args].join(' ')
  console.log(`\n> ${label}`)
  const isWindowsNpm = process.platform === 'win32' && command === 'npm'
  const result = isWindowsNpm
    ? spawnSync(`npm.cmd ${args.join(' ')}`, {
        stdio: 'inherit',
        shell: true,
        ...options
      })
    : spawnSync(command, args, {
        stdio: 'inherit',
        ...options
      })

  if (result.status !== 0) {
    if (result.error) {
      console.error(result.error.message)
    }
    process.exit(result.status ?? 1)
  }
}

function capture(command, args) {
  const result = spawnSync(command, args, {
    encoding: 'utf8'
  })

  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || `${command} ${args.join(' ')} failed\n`)
    process.exit(result.status ?? 1)
  }

  return result.stdout.replace(/\s+$/u, '')
}

function getChangedFiles() {
  const status = capture('git', ['status', '--short'])
  if (!status) return []

  return status
    .split(/\r?\n/)
    .map((line) => line.slice(3).trim())
    .filter(Boolean)
    .map((file) => file.replace(/^"|"$/g, ''))
}

function requiresChangelog(file) {
  if (file === 'CHANGELOG.md') return false
  if (file.startsWith('src/')) return true
  if (file === 'package.json' || file === 'package-lock.json') return true
  if (file.endsWith('.config.ts') || file.endsWith('.config.js') || file.endsWith('.config.mjs')) {
    return true
  }
  return false
}

const changedFiles = getChangedFiles()

console.log('GSD check')
console.log(`Mode: ${mode}`)

if (changedFiles.length === 0) {
  console.log('Changed files: none')
} else {
  console.log('Changed files:')
  for (const file of changedFiles) {
    console.log(`- ${file}`)
  }
}

const hasChangelog = changedFiles.includes('CHANGELOG.md')
const needsChangelog = changedFiles.some(requiresChangelog)

if (needsChangelog && !hasChangelog) {
  console.error('\nGSD failed: user-visible or release-relevant changes require CHANGELOG.md.')
  process.exit(1)
}

run('npm', ['run', 'typecheck'])
run('npm', ['run', 'lint:app'])
run('npm', ['run', 'test'])

if (mode === 'full') {
  run('npm', ['run', 'build'])
}

console.log('\nGSD check passed.')
