import textScale from './scripts/postcss-text-scale.js'

export default {
  plugins: [
    (await import('tailwindcss')).default,
    (await import('autoprefixer')).default,
    textScale,
  ],
}
