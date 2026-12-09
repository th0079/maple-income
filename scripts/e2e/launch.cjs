// `npm run test:e2e`가 부르는 실행기 (Node). 빌드된 앱(out/)을 E2E 실행기(run.cjs)와 함께 Electron으로 띄운다.
// 앱 경로·버전이 실제 앱과 같도록 저장소 package.json의 이름·버전을 쓴 임시 앱 폴더를 만들어 그 폴더로 실행한다.
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const OUTPUT = path.join(__dirname, '.output')
const APP_DIR = path.join(OUTPUT, 'app')

if (!fs.existsSync(path.join(ROOT, 'out', 'main', 'index.js'))) {
  console.error(
    '[e2e] 빌드된 앱(out/main/index.js)이 없습니다. `npm run test:e2e`로 실행하면 먼저 빌드합니다.'
  )
  process.exit(1)
}

// 매번 빈 데이터로 시작한다 (이전 실행의 DB·가상 시각이 남으면 결과가 달라진다)
fs.rmSync(OUTPUT, { recursive: true, force: true })
fs.mkdirSync(APP_DIR, { recursive: true })

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
fs.writeFileSync(
  path.join(APP_DIR, 'package.json'),
  JSON.stringify(
    {
      name: pkg.name,
      productName: pkg.productName ?? pkg.build?.productName,
      version: pkg.version,
      main: 'index.cjs'
    },
    null,
    2
  )
)
fs.writeFileSync(
  path.join(APP_DIR, 'index.cjs'),
  `require(${JSON.stringify(path.join(__dirname, 'run.cjs'))})\n`
)
fs.copyFileSync(path.join(ROOT, 'CHANGELOG.md'), path.join(APP_DIR, 'CHANGELOG.md'))

const env = { ...process.env, E2E_OUTPUT_DIR: OUTPUT }
// VS Code 터미널 등에서 물려받으면 Electron이 Node처럼 실행되거나 개발 서버 주소를 읽는다
delete env.ELECTRON_RUN_AS_NODE
delete env.ELECTRON_RENDERER_URL

const electronBinary = require('electron')
const child = spawn(electronBinary, [APP_DIR], { stdio: 'inherit', env })
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)))
