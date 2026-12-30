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

export function isCheckDue(lastCheck, now, waitMs) {
  const last = Number(lastCheck) || 0
  return last === 0 || last > now || now - last >= waitMs
}

const PATCH_GRACE_MS = 2 * 60 * 1000

export function parseGithubRelease(release, currentVersion, buildTimeIso = '', installedSha256 = '') {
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
  const cmp = compareSemver(latestVersion, currentVersion)
  const assetUpdatedAt = String(apkAsset?.updated_at || '')
  const assetMs = assetUpdatedAt ? Date.parse(assetUpdatedAt) : NaN
  const buildMs = buildTimeIso ? Date.parse(buildTimeIso) : NaN
  const isInstalled = Boolean(installedSha256) && apkAsset?.digest === `sha256:${installedSha256}`
  const isPatch = cmp === 0 && !isInstalled && Number.isFinite(assetMs) && Number.isFinite(buildMs) && (assetMs - buildMs > PATCH_GRACE_MS)

  return {
    latestVersion,
    hasUpdate: cmp > 0 || isPatch,
    isPatch,
    assetUpdatedAt,
    apkUrl: apkAsset?.browser_download_url || '',
    apkName: apkAsset?.name || '',
    apkSizeMb,
    apkSha256: String(apkAsset?.digest || '').startsWith('sha256:') ? apkAsset.digest.slice(7) : '',
    releaseNotes: String(release.body || '').trim(),
    htmlUrl: String(release.html_url || '')
  }
}
