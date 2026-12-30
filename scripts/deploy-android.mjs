import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const isWindows = process.platform === 'win32'
const rootDir = process.cwd()
const androidDir = path.join(rootDir, 'android')
const gradleCmd = isWindows ? '.\\gradlew.bat' : './gradlew'

function run(cmd, args, cwd = rootDir) {
  const result = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: isWindows,
  })
  if (result.error) {
    console.error(`Failed to run ${cmd}: ${result.error.message}`)
    process.exit(1)
  }
  if (typeof result.status === 'number' && result.status !== 0) {
    process.exit(result.status)
  }
}

const isRelease = process.argv.includes('--release')

if (isRelease) run(gradleCmd, [':app:checkReleaseKey', '-q'], androidDir)
run('npm', ['run', 'build'])
run('npx', ['cap', 'sync', 'android'])
run(gradleCmd, ['assembleRelease'], androidDir)

if (isRelease) {
  const { version } = JSON.parse(readFileSync(path.join(rootDir, 'package.json'), 'utf8'))
  const target = path.join(rootDir, 'release', `iris-v${version}.apk`)
  mkdirSync(path.dirname(target), { recursive: true })
  copyFileSync(path.join(androidDir, 'app/build/outputs/apk/release/app-release.apk'), target)
  console.log(`\nReady to upload: ${target}`)
}
