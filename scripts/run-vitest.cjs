// Windows에서 작업 폴더가 소문자 드라이브(c:\ — VS Code가 폴더를 이렇게 여는 경우가 많다)면 vitest가 같은 모듈을
// C:/와 c:/로 두 번 불러와 모든 테스트가 "Cannot read properties of undefined (reading 'config')"로 실패한다.
// 드라이브 문자를 대문자로 맞춘 경로에서 vitest를 실행한다
const { spawn } = require('node:child_process')
const path = require('node:path')

function upperDrive(p) {
  return process.platform === 'win32' && /^[a-z]:/.test(p) ? p[0].toUpperCase() + p.slice(1) : p
}

const root = upperDrive(path.resolve(__dirname, '..'))
const vitestBin = path.join(root, 'node_modules', 'vitest', 'vitest.mjs')

const child = spawn(process.execPath, [vitestBin, ...process.argv.slice(2)], {
  cwd: upperDrive(process.cwd()),
  stdio: 'inherit'
})

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }

  process.exit(code ?? 0)
})
