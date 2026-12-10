'use client'

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { ratingLabel, ratingTier } from '@/lib/scores'
import { dotFill, newlyLitDots, ratingAtFraction, ratingForKey, ratingTap } from '@/lib/completion'
import './tracker.css'

/** Con su decimal siempre: al cambiarla, la cifra no baila de ancho. */
export const fmtRating = (r: number) => r.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const ratingClass = (r: number | null) => `sc-${r === null ? 'none' : ratingTier(r)}`

/**
 * Diez puntos con medios (role="slider"): con el ratón, la mitad izquierda de un punto es su ,5 y al pasar se ve la nota
 * que pondrías; en táctil se arrastra por la fila o se toca (otro toque en el mismo punto le quita medio). Teclas en
 * `ratingForKey`. La cifra, su palabra y los puntos toman el color de `ratingTier`.
 */
export default function RatingDots({
    value,
    labelledBy,
    onChange,
    onSubmit,
}: {
    value: number | null
    labelledBy: string
    onChange: (rating: number | null) => void
    onSubmit: () => void
}) {
    const ref = useRef<HTMLDivElement>(null)
    const drag = useRef<{ start: number | null; moved: boolean; touch: boolean } | null>(null)
    const [ghost, setGhost] = useState<number | null>(null)
    // Nota anterior: decide qué puntos se encienden en cadena y si la cifra entra desde abajo o desde arriba.
    const [change, setChange] = useState<{ from: number | null; to: number | null; n: number }>({ from: value, to: value, n: 0 })
    if (change.to !== value) setChange({ from: change.to, to: value, n: change.n + 1 })

    // Con el foco al abrir: se puede puntuar con el teclado sin tocar el ratón.
    useEffect(() => {
        ref.current?.focus({ preventScroll: true })
    }, [])

    const pops = change.n > 0 ? newlyLitDots(change.from, change.to) : new Map<number, number>()
    const dir = change.n > 0 && change.from !== null && change.to !== null ? (change.to > change.from ? 'up' : 'down') : ''

    function at(clientX: number): number {
        const r = ref.current!.getBoundingClientRect()
        return ratingAtFraction((clientX - r.left - 2) / (r.width - 4))
    }

    function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
        if (e.altKey || e.ctrlKey || e.metaKey) return
        const result = ratingForKey(value, e.key)
        if (!result) return
        e.preventDefault()
        if (result === 'submit') onSubmit()
        else onChange(result.rating)
    }

    function onPointerDown(e: PointerEvent<HTMLDivElement>) {
        if (e.button !== 0) return
        drag.current = { start: value, moved: false, touch: e.pointerType !== 'mouse' }
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.focus({ preventScroll: true })
    }

    function onPointerMove(e: PointerEvent<HTMLDivElement>) {
        const v = at(e.clientX)
        const d = drag.current
        if (d) {
            if (v !== value) d.moved = true
            if (d.moved && v !== value) onChange(v)
        } else if (e.pointerType === 'mouse') setGhost(v)
    }

    function onPointerUp(e: PointerEvent<HTMLDivElement>) {
        const d = drag.current
        if (!d) return
        drag.current = null
        if (!d.moved) {
            const v = at(e.clientX)
            onChange(d.touch ? ratingTap(d.start, v) : v)
        }
        setGhost(null)
    }

    const tier = ratingClass(value)
    return (
        <div className={`complete-rate ${tier}`}>
            <div className="complete-val" aria-hidden>
                <span className="complete-val__n">
                    <span key={change.n} className={dir}>
                        {value === null ? '—' : fmtRating(value)}
                    </span>
                </span>
                <span className="complete-val__w">{value === null ? 'Sin nota' : ratingLabel(value)}</span>
            </div>
            <div
                ref={ref}
                role="slider"
                tabIndex={0}
                aria-labelledby={labelledBy}
                aria-valuemin={0}
                aria-valuemax={10}
                aria-valuenow={value ?? undefined}
                aria-valuetext={value === null ? 'Sin nota' : `${fmtRating(value)} de 10, ${ratingLabel(value)}`}
                className={`complete-dots${value === null ? ' is-empty' : ''}`}
                onKeyDown={onKeyDown}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={() => {
                    drag.current = null
                    setGhost(null)
                }}
                onPointerLeave={() => !drag.current && setGhost(null)}
            >
                {Array.from({ length: 10 }, (_, i) => {
                    const p = i + 1
                    const fill = dotFill(value, p)
                    const g = fill === 'off' ? dotFill(ghost, p) : 'off'
                    const delay = pops.get(p)
                    const cls = [
                        'complete-dot',
                        fill === 'full' && 'is-on',
                        (fill === 'half' || g === 'half') && 'is-half',
                        g !== 'off' && 'is-ghost',
                        delay !== undefined && 'is-pop',
                    ]
                        .filter(Boolean)
                        .join(' ')
                    return (
                        <span key={p} className={cls} data-n={p} style={delay !== undefined ? ({ '--d': `${delay}ms` } as CSSProperties) : undefined}>
                            <span className="complete-dot__f" />
                        </span>
                    )
                })}
            </div>
        </div>
    )
}
