import test from 'node:test'
import assert from 'node:assert/strict'
import { compareSemver, parseGithubRelease, GITHUB_LATEST_RELEASE_API } from '../src/utils/updateChecker.js'

test('compareSemver accurately orders versions with or without v prefix', () => {
  assert.equal(compareSemver('v6.10.0', '6.9.0'), 1)
  assert.equal(compareSemver('6.9.1', 'v6.9.0'), 1)
  assert.equal(compareSemver('v6.9.0', '6.9.0'), 0)
  assert.equal(compareSemver('6.8.9', '6.9.0'), -1)
  assert.equal(compareSemver('7.0.0', '6.99.99'), 1)
})

test('parseGithubRelease extracts APK asset, size, and update availability', () => {
  assert.ok(GITHUB_LATEST_RELEASE_API.includes('OmVK/Iris-ai-launcher/releases/latest'))

  const release = {
    tag_name: 'v6.10.0',
    html_url: 'https://github.com/OmVK/Iris-ai-launcher/releases/tag/v6.10.0',
    body: '- Added In-App Update Checker\n- Bug fixes',
    assets: [
      {
        name: 'IRIS-AI-Launcher-v6.10.0.apk',
        browser_download_url: 'https://github.com/OmVK/Iris-ai-launcher/releases/download/v6.10.0/IRIS-AI-Launcher-v6.10.0.apk',
        size: 20 * 1024 * 1024
      }
    ]
  }

  const newer = parseGithubRelease(release, '6.9.0')
  assert.equal(newer.hasUpdate, true)
  assert.equal(newer.latestVersion, '6.10.0')
  assert.equal(newer.apkName, 'IRIS-AI-Launcher-v6.10.0.apk')
  assert.equal(newer.apkSizeMb, '20.0 MB')
  assert.ok(newer.apkUrl.endsWith('.apk'))

  const same = parseGithubRelease(release, '6.10.0')
  assert.equal(same.hasUpdate, false)
})
