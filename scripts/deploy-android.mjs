import { spawnSync } from 'node:child_process'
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

run('npm', ['run', 'build'])
run('npx', ['cap', 'sync', 'android'])
run(gradleCmd, ['assembleRelease'], androidDir)
