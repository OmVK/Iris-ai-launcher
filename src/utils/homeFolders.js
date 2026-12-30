const cleanName = (name) => (name || '').trim().slice(0, 30) || 'Folder'

export function removeAppFromFolders(folders, packageId) {
  if (!folders.some(f => f.apps?.includes(packageId))) return folders
  return folders
    .map(f => f.apps?.includes(packageId) ? { ...f, apps: f.apps.filter(id => id !== packageId) } : f)
    .filter(f => f.apps?.length > 0)
}

export function addAppToFolder(folders, folderId, packageId) {
  if (!folders.some(f => f.id === folderId)) return folders
  return folders
    .map(f => {
      const apps = (f.apps || []).filter(id => id !== packageId)
      return { ...f, apps: f.id === folderId ? [...apps, packageId] : apps }
    })
    .filter(f => f.apps.length > 0)
}

export function createFolder(folders, name, packageId, id = `folder_${Date.now()}`) {
  return [...removeAppFromFolders(folders, packageId), { id, name: cleanName(name), apps: [packageId] }]
}

export function renameFolder(folders, folderId, name) {
  return folders.map(f => f.id === folderId ? { ...f, name: cleanName(name) } : f)
}
