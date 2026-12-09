const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const REPO = path.resolve(__dirname, '../..')
const OUTPUT = path.join(__dirname, '.output')
const APP_DIR = path.join(OUTPUT, 'app')
const CAPTURE_TIMEOUT_MS = Number.parseInt(process.env.CAPTURE_TIMEOUT_MS || '240000', 10)

const mainBundle = path.join(REPO, 'out/main/index.js')
if (!fs.existsSync(mainBundle)) {
  console.error(`Missing built main entry at ${mainBundle}. Run "npm run build" first.`)
  process.exit(1)
}

fs.rmSync(OUTPUT, { recursive: true, force: true })
fs.mkdirSync(APP_DIR, { recursive: true })

const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'))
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
  `require(${JSON.stringify(path.join(__dirname, 'capture-run.cjs'))})\n`
)
fs.copyFileSync(path.join(REPO, 'CHANGELOG.md'), path.join(APP_DIR, 'CHANGELOG.md'))

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
delete env.ELECTRON_RENDERER_URL
if (!env.CAPTURE_SHOTS_DIR) {
  env.CAPTURE_SHOTS_DIR = path.join(OUTPUT, 'screenshots')
}

const electronBinary = require(path.join(REPO, 'node_modules/electron'))
const extraArgs = env.ELECTRON_EXTRA_ARGS
  ? env.ELECTRON_EXTRA_ARGS.split(/\s+/).filter(Boolean)
  : []
const args = ['--force-device-scale-factor=1.25', ...extraArgs, APP_DIR]
const child = spawn(electronBinary, args, { stdio: 'inherit', env })

const timer = setTimeout(() => {
  console.error(`Screenshot capture timed out after ${CAPTURE_TIMEOUT_MS}ms`)
  try {
    child.kill('SIGKILL')
  } catch {
    // ignore cleanup error
  }
  process.exit(1)
}, CAPTURE_TIMEOUT_MS)

child.on('exit', (code, signal) => {
  clearTimeout(timer)
  process.exit(code ?? (signal ? 1 : 0))
})
