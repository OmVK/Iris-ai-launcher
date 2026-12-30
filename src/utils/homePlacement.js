import { useAppsStore } from '../stores/appsStore'
import { useThemeStore } from '../stores/themeStore'
import { addAppToFolder, createFolder, removeAppFromFolders } from './homeFolders'

const setOnHome = (packageIds, isHome) => useAppsStore.getState().setInstalledApps(apps =>
  apps.map(app => packageIds.includes(app.packageId) ? { ...app, isHome } : app))

const updateFolders = (updater) => useThemeStore.getState().setHomeScreenFolders(updater)

export function placeOnHome(packageId, isHome) {
  updateFolders(folders => removeAppFromFolders(folders, packageId))
  setOnHome([packageId], isHome)
}

export function placeInFolder(packageId, folderId) {
  updateFolders(folders => addAppToFolder(folders, folderId, packageId))
  setOnHome([packageId], false)
}

export function placeInNewFolder(packageId, name) {
  updateFolders(folders => createFolder(folders, name, packageId))
  setOnHome([packageId], false)
}

export function deleteFolder(folder) {
  updateFolders(folders => folders.filter(f => f.id !== folder.id))
  setOnHome(folder.apps || [], true)
}

export function combineOnHome(dragged, target) {
  if (target.folder) {
    placeInFolder(dragged.packageId, target.folder.id)
    return target.folder.id
  }
  const id = `folder_${Date.now()}`
  updateFolders(folders => addAppToFolder(createFolder(folders, 'Folder', target.packageId, id), id, dragged.packageId))
  setOnHome([target.packageId, dragged.packageId], false)
  return id
}
