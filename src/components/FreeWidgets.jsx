import HomeWidget from './HomeWidget'

const EDGE_ZONE = 34

const boxStyle = (box) => ({ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h })

export default function FreeWidgets({ free, page = 0, margin = 0 }) {
  const { widgets, area, boxes, preview, selected, select, resize, commit } = free
  const target = preview && preview.mode !== 'resize' && preview.box.p === page ? preview : null

  return (
    <div className="absolute inset-0 pointer-events-none">
      {target && (
        <div style={boxStyle(target.box)} className={`rounded-3xl border border-dashed ${target.mode === 'blocked' ? 'border-error/70 bg-error/10' : 'border-primary-fixed-dim/70 bg-primary-fixed-dim/10'}`} />
      )}
      {widgets.map(widget => {
        const resizing = preview?.id === widget.id && preview.mode === 'resize'
        const box = resizing ? preview.box : boxes[widget.id]
        if (!box || box.p !== page) return null
        return (
          <HomeWidget
            key={widget.id}
            widget={widget}
            style={{ ...boxStyle(box), ...(preview?.id === widget.id && !resizing && { opacity: 0.2 }) }}
            isSelected={selected?.id === widget.id}
            insetLeft={Math.max(0, EDGE_ZONE - margin - box.x)}
            insetRight={Math.max(0, EDGE_ZONE - margin - (area.width - box.x - box.w))}
            onSelect={select}
            onResize={resize}
            onResizeEnd={commit}
          />
        )
      })}
    </div>
  )
}
