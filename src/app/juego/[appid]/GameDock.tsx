'use client'

import { useEffect, useRef, useState } from 'react'
import { Play, ShoppingCart } from 'lucide-react'
import GameCover from '@/components/tracker/GameCover'
import { formatPrice } from '@/lib/wishlist'
import { useGame } from './GameContext'
import StatusMenu from './StatusMenu'

const SECTIONS = ['partida', 'capturas', 'juego'] as const
type Section = (typeof SECTIONS)[number]

/**
 * Barra que acompaña al bajar: aparece cuando la cabecera de la ficha se va por arriba, con el nombre, las secciones y
 * la acción principal. Oculta es `inert`: ni foco ni lectores de pantalla.
 */
export default function GameDock({ headerImage, hasMedia }: { headerImage: string | null; hasMedia: boolean }) {
    const { appid, name, state, store, storeUrl } = useGame()
    const mark = useRef<HTMLDivElement>(null)
    const [on, setOn] = useState(false)
    const [current, setCurrent] = useState<Section | null>(null)
    const ready = state.kind !== 'cargando'

    useEffect(() => {
        if (!mark.current) return
        const passed = new IntersectionObserver(([e]) => setOn(!e.isIntersecting && e.boundingClientRect.top < 0))
        passed.observe(mark.current)
        return () => passed.disconnect()
    }, [])

    // Las horas se vuelven a montar al llegar tus datos (antes eran el esqueleto): se observan otra vez.
    useEffect(() => {
        const seen = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && setCurrent(e.target.id as Section)), {
            rootMargin: '-30% 0px -60% 0px',
        })
        for (const id of SECTIONS) {
            const el = document.getElementById(id)
            if (el) seen.observe(el)
        }
        return () => seen.disconnect()
    }, [ready])

    const price = state.kind === 'no_lo_tienes' && state.price ? state.price.price_final : (store?.final ?? null)
    const labels: Record<Section, string> = {
        partida: state.kind === 'ok' ? 'Partida y logros' : 'Duración y logros',
        capturas: 'Capturas',
        juego: 'De qué va',
    }
    return (
        <>
            <div ref={mark} className="ficha-dock-mark" aria-hidden />
            <div className={`ficha-dock${on ? ' is-on' : ''}`} inert={!on}>
                <div className="ficha-dock__in">
                    <span className="ficha-dock__cover">
                        <GameCover appid={appid} name={name} headerImage={headerImage} variant="vertical" sizes="28px" />
                    </span>
                    <span className="ficha-dock__name">{name}</span>
                    <nav aria-label="Secciones de la ficha">
                        {SECTIONS.filter((id) => hasMedia || id !== 'capturas').map((id) => (
                            <a key={id} href={`#${id}`} aria-current={current === id ? 'true' : undefined}>
                                {labels[id]}
                            </a>
                        ))}
                    </nav>
                    <div className="ficha-dock__acts">
                        {state.kind === 'ok' && (
                            <>
                                <StatusMenu game={state.game} />
                                <a className="ficha-btn ficha-btn--inv" href={`steam://run/${appid}`} aria-label="Jugar">
                                    <Play className="ficha-play" aria-hidden /> <span>Jugar</span>
                                </a>
                            </>
                        )}
                        {ready && state.kind !== 'ok' && (
                            <a className="ficha-btn ficha-btn--inv" href={storeUrl} target="_blank" rel="noreferrer" aria-label="Abrir en la tienda de Steam">
                                <ShoppingCart aria-hidden /> <span>{price ? `Comprar por ${formatPrice(price)}` : 'Ver en Steam'}</span>
                            </a>
                        )}
                    </div>
                </div>
            </div>
        </>
    )
}
