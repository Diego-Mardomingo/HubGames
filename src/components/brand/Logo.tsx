import type { CSSProperties } from 'react'

/**
 * Marca HubGames: «la balda». Cuatro juegos en una estantería y uno, en el color de acento, que sale de la fila: el que vas a
 * jugar hoy. La app ordena, tú eliges. Los lomos y la balda van en el color del texto (`currentColor`) y el elegido en
 * `--primary`. Las animaciones (entrada, el juego que sube un poco más al pasar el ratón y las de la 404 y el error) viven en
 * globals.css. Los iconos (favicon, app instalada, badge) y la imagen para compartir llevan el mismo dibujo sobre cobalto,
 * con los lomos al 50 %: los genera `scripts/brand-assets.mjs`.
 */
export const MARK_SPINES = [
    { x: 3, y: 10, h: 16.5 },
    { x: 10, y: 5, h: 21.5 },
    { x: 24, y: 12, h: 14.5 },
] as const
export const MARK_PICK = { x: 17, y: 2, h: 19.5 } as const
export const MARK_SHELF = { x: 2, y: 27.5, w: 28, h: 2.6 } as const
export const MARK_SPINE_W = 5
export const MARK_RX = 1.6

type LogoMarkProps = {
    /** Lado en px (el símbolo es cuadrado). */
    size?: number
    /** Los lomos suben a la balda y el elegido sale de la fila al montar. */
    animated?: boolean
    /**
     * Páginas de estado, una sola vez al montar: `lost` (404: el juego sale, duda y vuelve a su sitio) y
     * `broken` (error: el juego parpadea dos veces, se queda en rojo de error y cae a la balda).
     */
    variant?: 'lost' | 'broken'
    className?: string
    title?: string
}

export function LogoMark({ size = 24, animated = false, variant, className, title }: LogoMarkProps) {
    const mode = variant ? `hg-mark--${variant}` : animated && 'hg-mark--intro'
    const classes = ['hg-mark', mode, className].filter(Boolean).join(' ')
    return (
        <svg
            className={classes}
            width={size}
            height={size}
            viewBox="0 0 32 32"
            fill="currentColor"
            role={title ? 'img' : undefined}
            aria-label={title}
            aria-hidden={title ? undefined : true}
        >
            {MARK_SPINES.map((s, i) => (
                <rect
                    key={s.x}
                    className="hg-mark__spine"
                    style={{ '--i': i } as CSSProperties}
                    x={s.x}
                    y={s.y}
                    width={MARK_SPINE_W}
                    height={s.h}
                    rx={MARK_RX}
                />
            ))}
            <rect
                className="hg-mark__pick"
                x={MARK_PICK.x}
                y={MARK_PICK.y}
                width={MARK_SPINE_W}
                height={MARK_PICK.h}
                rx={MARK_RX}
                fill="var(--primary)"
            />
            <rect x={MARK_SHELF.x} y={MARK_SHELF.y} width={MARK_SHELF.w} height={MARK_SHELF.h} rx={MARK_SHELF.h / 2} />
        </svg>
    )
}

export function Wordmark({ className }: { className?: string }) {
    return (
        <span className={['hg-wordmark', className].filter(Boolean).join(' ')}>
            Hub<span className="hg-wordmark__accent">Games</span>
        </span>
    )
}

export function Logo({ size = 20, animated = true }: { size?: number; animated?: boolean }) {
    return (
        <span className="hg-logo">
            <LogoMark size={size} animated={animated} />
            <Wordmark />
        </span>
    )
}
