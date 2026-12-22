export const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/OmVK/Iris-ai-launcher/releases/latest'

function normalizeParts(ver) {
  return String(ver || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map(n => parseInt(n, 10) || 0)
}

export function compareSemver(a, b) {
  const pa = normalizeParts(a)
  const pb = normalizeParts(b)
  const len = Math.max(pa.length, pb.length, 3)
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0
    const vb = pb[i] || 0
    if (va > vb) return 1
    if (va < vb) return -1
  }
  return 0
}

export function parseGithubRelease(release, currentVersion) {
  if (!release || typeof release !== 'object') return null
  const tag = String(release.tag_name || '').trim()
  const latestVersion = tag.replace(/^v/i, '')
  if (!latestVersion) return null

  const assets = Array.isArray(release.assets) ? release.assets : []
  const apkAsset = assets.find(a =>
    typeof a?.name === 'string' &&
    a.name.toLowerCase().endsWith('.apk') &&
    typeof a.browser_download_url === 'string'
  ) || null

  const sizeBytes = Number(apkAsset?.size || 0)
  const apkSizeMb = sizeBytes > 0 ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB` : ''

  return {
    latestVersion,
    hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
    apkUrl: apkAsset?.browser_download_url || '',
    apkName: apkAsset?.name || '',
    apkSizeMb,
    releaseNotes: String(release.body || '').trim(),
    htmlUrl: String(release.html_url || '')
  }
}
