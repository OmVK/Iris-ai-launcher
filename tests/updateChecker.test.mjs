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
  assert.equal(same.isPatch, false)
})

test('parseGithubRelease detects same-version patch update via asset updated_at', () => {
  const release = {
    tag_name: 'v6.9.3',
    assets: [
      {
        name: 'iris-v6.9.3.apk',
        browser_download_url: 'https://github.com/OmVK/Iris-ai-launcher/releases/download/v6.9.3/iris-v6.9.3.apk',
        size: 17 * 1024 * 1024,
        updated_at: '2026-12-29T02:40:00Z'
      }
    ]
  }

  const patch = parseGithubRelease(release, '6.9.3', '2026-12-29T02:00:00Z')
  assert.equal(patch.hasUpdate, true)
  assert.equal(patch.isPatch, true)

  const fresh = parseGithubRelease(release, '6.9.3', '2026-12-29T02:39:00Z')
  assert.equal(fresh.hasUpdate, false)
  assert.equal(fresh.isPatch, false)
})

test('the APK that is already installed is not offered again', () => {
  const release = {
    tag_name: 'v6.9.4',
    assets: [{
      name: 'iris-v6.9.4.apk',
      browser_download_url: 'https://github.com/OmVK/Iris-ai-launcher/releases/download/v6.9.4/iris-v6.9.4.apk',
      updated_at: '2026-12-31T12:00:00Z',
      digest: 'sha256:abc'
    }]
  }
  const built = '2026-12-31T08:00:00Z'
  assert.equal(parseGithubRelease(release, '6.9.4', built, 'abc').hasUpdate, false)
  assert.equal(parseGithubRelease(release, '6.9.4', built, 'def').isPatch, true)
  assert.equal(parseGithubRelease(release, '6.9.4', built, 'def').apkSha256, 'abc')
  assert.equal(parseGithubRelease(release, '6.9.3', built, 'def').hasUpdate, true)
})

test('1.0.0 is offered later 1.x releases but not itself', () => {
  const release = tag => ({
    tag_name: tag,
    assets: [{ name: `iris-${tag}.apk`, browser_download_url: `https://github.com/OmVK/Iris-ai-launcher/releases/download/${tag}/iris-${tag}.apk` }]
  })
  assert.equal(parseGithubRelease(release('v1.0.1'), '1.0.0').hasUpdate, true)
  assert.equal(parseGithubRelease(release('v1.1.0'), '1.0.0').hasUpdate, true)
  assert.equal(parseGithubRelease(release('v1.0.0'), '1.0.0').hasUpdate, false)
})
