const TEXT_UTILITY = /\.(?:[\w-]+\\:)*text-(?:\\\[|xs|sm|base|lg|xl|[2-9]xl)/

export default function textScale() {
  return {
    postcssPlugin: 'iris-text-scale',
    OnceExit(root) {
      root.walkRules(TEXT_UTILITY, (rule) => {
        rule.walkDecls(/^(font-size|line-height)$/, (decl) => {
          if (/^[\d.]+(px|rem)$/.test(decl.value)) decl.value = `calc(${decl.value} * var(--text-scale, 1))`
        })
      })
    },
  }
}
textScale.postcss = true
