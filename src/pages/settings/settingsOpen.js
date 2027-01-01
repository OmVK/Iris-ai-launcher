import { createContext, useContext } from 'react'

export const SettingsOpen = createContext(true)

export const useSettingsOpen = () => useContext(SettingsOpen)
