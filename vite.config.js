import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  define: {
    'process.env': {},
    'process.platform': JSON.stringify('browser'),
    'process.version': JSON.stringify(''),
    'process.browser': true,
    'global': 'globalThis',
    '__IRIS_BUILD_NUMBER__': JSON.stringify(readFileSync('android/app/build.gradle', 'utf8').match(/versionCode (\d+)/)[1]),
    '__IRIS_BUILD_TIME__': JSON.stringify(new Date().toISOString())
  },
  build: {
    target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
    sourcemap: false,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'zustand'],
          'vendor-capacitor': [
            '@capacitor/core',
            '@capacitor/app',
            '@capacitor/camera',
            '@capacitor/device',
            '@capacitor/filesystem',
            '@capacitor/geolocation',
            '@capacitor/local-notifications',
            '@capacitor/preferences',
            '@capgo/capacitor-native-biometric'
          ]
        }
      }
    }
  },
  esbuild: {
    drop: mode === 'production' ? ['debugger'] : [],
  },
  worker: {
    format: 'es'
  }
}))
