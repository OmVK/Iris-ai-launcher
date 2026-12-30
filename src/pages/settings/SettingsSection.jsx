export default function SettingsSection({ title, icon, sectionKey, expandedSections, toggleSection, children, badge }) {
  const isExpanded = !!expandedSections[sectionKey]
  return (
    <section data-section={sectionKey} className="iris-card border border-outline-variant/30 glass-border rounded-xl p-4 font-mono-data text-xs">
      <button
        type="button"
        onClick={() => toggleSection(sectionKey)}
        aria-expanded={isExpanded}
        className="tap-target w-full flex items-center justify-between font-label-caps text-xs text-on-surface-variant tracking-wider py-1 focus:outline-none spring-press"
      >
        <span className="flex items-center gap-1.5 min-w-0 text-left font-semibold text-primary-fixed-dim">
          <span className="material-symbols-outlined text-sm">{icon}</span>
          {title}
        </span>
        <div className="flex items-center gap-2 pl-2">
          {badge}
          <span
            className="material-symbols-outlined text-sm text-primary-fixed-dim transition-transform duration-300"
            style={{
              transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
              transitionTimingFunction: 'cubic-bezier(0.32, 1.28, 0.42, 1)',
            }}
          >
            expand_more
          </span>
        </div>
      </button>
      <div className={`iris-accordion-grid ${isExpanded ? 'is-open' : ''}`}>
        <div>
          {isExpanded && (
            <div className="pt-4 pb-1 mt-2 border-t border-white/5 space-y-4">
              {children}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
