'use client'

import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Dices, ExternalLink, Heart, Hourglass, Infinity as InfinityIcon, Play, RefreshCw, ShoppingCart, ThumbsUp } from 'lucide-react'
import { MOOD_LABELS, SESSION_LABELS, recommend, type Mood, type SessionLength } from '@/lib/recommend'
import { steamRunUrl } from '@/lib/dashboard'
import { gameDuration } from '@/lib/library'
import { formatHours } from '@/lib/format'
import { metacriticScore, steamReviewScore } from '@/lib/scores'
import { STATUS_LABELS, type LibraryGame } from '@/lib/tracker'
import GameCover from '@/components/tracker/GameCover'
import { PriceTag } from '@/components/wishlist/PriceInfo'

const SHOWN = 3
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

/** Cómo cambian las propuestas: barajar (se recogen en un mazo y se reparten), fundido (filtros) u «Otra» (una fila). */
type Change = { kind: 'deal' } | { kind: 'fade' } | { kind: 'one'; slot: number }

/** Barajar: cada ficha va al centro de la lista, algo girada, como un mazo (en fila o en columna, da igual). */
function stacked(ul: HTMLElement, li: HTMLElement, i: number, n: number): string {
    const u = ul.getBoundingClientRect()
    const r = li.getBoundingClientRect()
    const x = u.left + u.width / 2 - (r.left + r.width / 2)
    const y = u.top + u.height / 2 - (r.top + r.height / 2)
    return `translate(${x}px, ${y}px) rotate(${(i - (n - 1) / 2) * 4}deg) scale(0.92)`
}

function reducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Control segmentado del Inicio: píldora con el fondo activo que se desliza (`layoutId`). */
function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Record<T, string>; onChange: (v: T) => void }) {
    const id = useId()
    return (
        <div className="home-wtp__filter">
            <span id={`${id}-label`}>{label}</span>
            <div className="home-seg" role="radiogroup" aria-labelledby={`${id}-label`}>
                {(Object.keys(options) as T[]).map((key) => (
                    <button key={key} type="button" role="radio" aria-checked={value === key} onClick={() => onChange(key)}>
                        {value === key && <motion.span layoutId={`${id}-thumb`} className="home-seg__thumb" transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} />}
                        <span className="home-seg__text">{options[key]}</span>
                    </button>
                ))}
            </div>
        </div>
    )
}

function Facts({ game }: { game: LibraryGame }) {
    const main = gameDuration(game).main
    const mc = game.metacritic_score !== null ? metacriticScore(game.metacritic_score) : null
    const rev = game.steamspy_userscore ? steamReviewScore(game.steamspy_userscore) : null
    return (
        <span className="home-pick__facts">
            {game.endless ? (
                <span className="home-pick__fact">
                    <InfinityIcon aria-hidden /> Sin final
                </span>
            ) : (
                // Un rejugable no tiene historia que acabar: su duración no dice nada.
                main !== null &&
                game.status !== 'rejugable' && (
                    <span className="home-pick__fact" title="Duración de la historia">
                        <Hourglass aria-hidden /> {formatHours(main)}
                    </span>
                )
            )}
            {mc && (
                <span className={`hg-score hg-tint sc-${mc.tier}`} title={`Metacritic: ${mc.label}`}>
                    {game.metacritic_score}
                </span>
            )}
            {rev && (
                <span className={`hg-score hg-tint sc-${rev.tier}`} title={`Reseñas de Steam: ${rev.label}`}>
                    <ThumbsUp aria-hidden /> {Math.round(game.steamspy_userscore!)} %<span className="sr-only"> ({rev.label})</span>
                </span>
            )}
        </span>
    )
}

/** Cuánto llevas de la historia (solo con «Terminar algo»): «9,2 de 11 h» y una barra. */
function StoryProgress({ game }: { game: LibraryGame }) {
    const main = gameDuration(game).main
    if (game.endless || game.status === 'rejugable' || !main || !game.playtime_forever) return null
    const played = Math.min(game.playtime_forever, main)
    return (
        <span className="home-pick__prog">
            <span>
                {formatHours(played).replace(/\s*h$/, '')} de {formatHours(main)}
            </span>
            <span className="home-pick__bar" aria-hidden>
                <span style={{ width: `${Math.round((played / main) * 100)}%` }} />
            </span>
        </span>
    )
}

/**
 * "¿Qué juego hoy?" (#30): 3 propuestas de tus Jugando y Pendientes según el tiempo y las ganas (con menos de 1 h, también
 * de tus Rejugables, como partida rápida). Los pendientes sin comprar (`unowned`) solo entran en «Empezar algo nuevo»,
 * con su precio y «Ver en Steam».
 * `now` y `initialSeed` vienen del servidor para que el primer render coincida al hidratar.
 */
export default function WhatToPlay({ games, unowned = [], now, initialSeed }: { games: LibraryGame[]; unowned?: LibraryGame[]; now: number; initialSeed: number }) {
    const [session, setSession] = useState<SessionLength>('media')
    const [mood, setMood] = useState<Mood>('terminar')
    const [seed, setSeed] = useState(initialSeed)
    // Posición en la lista de propuestas que enseña cada hueco; "Otra" lo mueve a la siguiente que no esté a la vista.
    const [slots, setSlots] = useState<number[]>([0, 1, 2])
    const listRef = useRef<HTMLUListElement>(null)
    const change = useRef<Change | null>(null)
    const busy = useRef(false)
    // El dado gira cada vez que barajas.
    const [rolling, setRolling] = useState(0)

    const pool = useMemo(() => (unowned.length ? [...games, ...unowned] : games), [games, unowned])
    const list = useMemo(() => recommend(pool, session, mood, now, seed), [pool, session, mood, now, seed])
    const visible = slots.filter((i) => i < list.length)
    const shownKey = visible.map((i) => list[i]?.game.appid).join(',')

    /** Saca las filas actuales con su animación y, al terminar, aplica el cambio. */
    async function animate(next: Change, apply: () => void) {
        const ul = listRef.current
        if (busy.current) return
        if (!ul || reducedMotion()) {
            apply()
            return
        }
        busy.current = true
        const rows = [...ul.children] as HTMLElement[]
        try {
            if (next.kind === 'deal') {
                await Promise.all(
                    rows.map(
                        (li, i) =>
                            li.animate([{ transform: 'none', opacity: 1 }, { transform: stacked(ul, li, i, rows.length), opacity: 0.6 }], {
                                duration: 200,
                                easing: 'ease-in',
                                fill: 'forwards',
                            }).finished,
                    ),
                )
            } else if (next.kind === 'one') {
                const li = rows.find((r) => r.dataset.slot === String(next.slot))
                await li?.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(-24px)', opacity: 0 }], { duration: 160, easing: 'ease-in', fill: 'forwards' }).finished
            } else {
                await ul.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }).finished
            }
        } catch {
            // Animación cancelada: se aplica igual.
        }
        change.current = next
        apply()
    }

    // Entrada de las filas nuevas (después de pintarlas, antes de que se vean).
    useLayoutEffect(() => {
        const ul = listRef.current
        const next = change.current
        change.current = null
        busy.current = false
        if (!ul || !next) return
        ul.getAnimations().forEach((a) => a.cancel())
        const rows = [...ul.children] as HTMLElement[]
        rows.forEach((li) => li.getAnimations().forEach((a) => a.cancel()))
        if (next.kind === 'deal') {
            rows.forEach((li, i) =>
                li.animate([{ transform: stacked(ul, li, i, rows.length), opacity: 0.6 }, { transform: 'none', opacity: 1 }], {
                    duration: 340,
                    delay: i * 50,
                    easing: EASE,
                    fill: 'backwards',
                }),
            )
        } else if (next.kind === 'one') {
            rows.find((r) => r.dataset.slot === String(next.slot))?.animate([{ transform: 'translateX(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: EASE })
        } else {
            ul.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: EASE })
        }
    }, [shownKey, slots, session, mood, seed])

    function choose(next: () => void, kind: Change['kind'] = 'fade') {
        animate(kind === 'deal' ? { kind: 'deal' } : { kind: 'fade' }, () => {
            next()
            setSlots([0, 1, 2])
        })
    }

    /** Cambia una propuesta por la siguiente que no esté a la vista; al acabarse la lista, vuelve a las mejores. */
    function another(slot: number) {
        animate({ kind: 'one', slot }, () =>
            setSlots((current) => {
                const start = Math.max(...current) + 1
                for (let k = 0; k < list.length; k++) {
                    const next = (start + k) % list.length
                    if (!current.includes(next)) return current.map((s, i) => (i === slot ? next : s))
                }
                return current
            }),
        )
    }

    return (
        <section className="home-panel home-wtp" id="dash-wtp" aria-labelledby="dash-wtp-title">
            <div className="home-head">
                <h2 id="dash-wtp-title" className="home-head__title">
                    ¿Qué juego hoy?
                </h2>
                <span className="home-head__count">{session === 'corta' ? 'De tus Jugando, Pendientes y Rejugables' : 'De tus Jugando y Pendientes'}</span>
                {list.length > SHOWN && (
                    <span className="home-head__end">
                        <button
                            type="button"
                            className={`home-btn home-btn--ghost${rolling ? ' is-rolling' : ''}`}
                            onClick={() => {
                                setRolling((r) => r + 1)
                                choose(() => setSeed((s) => s + 1), 'deal')
                            }}
                            title="Otras propuestas"
                        >
                            <Dices aria-hidden key={rolling} className="home-wtp__dice" /> Barajar
                        </button>
                    </span>
                )}
            </div>
            <div className="home-wtp__filters">
                <Segmented label="Tiempo" value={session} options={SESSION_LABELS} onChange={(v) => choose(() => setSession(v))} />
                <Segmented label="Ganas" value={mood} options={MOOD_LABELS} onChange={(v) => choose(() => setMood(v), v === 'sorpresa' ? 'deal' : 'fade')} />
            </div>
            {visible.length === 0 ? (
                <p className="home-empty">
                    {mood === 'nuevo'
                        ? 'No hay pendientes sin empezar. Pasa juegos a Pendientes desde la bandeja o la biblioteca.'
                        : mood === 'logros'
                          ? 'Ningún juego en Jugando o Pendientes tiene logros por desbloquear.'
                          : 'No hay juegos en Jugando ni en Pendientes que encajen.'}
                </p>
            ) : (
                <ul className="home-picks" ref={listRef}>
                    {visible.map((index, slot) => {
                        const { game, reasons } = list[index]
                        const name = game.name ?? `App ${game.appid}`
                        const [why, ...more] = reasons.length ? reasons : ['Una buena opción para hoy']
                        return (
                            <li key={`${slot}-${game.appid}`} data-slot={slot} className={`home-pick st-${game.status}${game.owned ? '' : ' is-unowned'}`}>
                                <span className="home-pick__art">
                                    <GameCover appid={game.appid} name={game.name} headerImage={game.header_image} variant="header" sizes="(max-width: 640px) 112px, 400px" />
                                    <span className="home-pick__st">
                                        {game.owned ? (
                                            STATUS_LABELS[game.status]
                                        ) : (
                                            <>
                                                <ShoppingCart aria-hidden /> Sin comprar
                                            </>
                                        )}
                                    </span>
                                    {game.favorite && (
                                        <span className="home-pick__fav" title="Favorito">
                                            <Heart aria-hidden />
                                            <span className="sr-only">Favorito</span>
                                        </span>
                                    )}
                                </span>
                                <span className="home-pick__body">
                                    <Link href={`/juego/${game.appid}`} className="home-pick__name">
                                        {name}
                                    </Link>
                                    <span className="home-pick__why">
                                        <b>{why}</b>
                                        {more.slice(0, 2).join(' · ')}
                                    </span>
                                    {mood === 'terminar' && <StoryProgress game={game} />}
                                    <Facts game={game} />
                                    {!game.owned && <PriceTag game={game} />}
                                    <span className="home-pick__acts">
                                        {game.owned ? (
                                            <a href={steamRunUrl(game.appid)} className="home-btn home-btn--inv" aria-label={`Jugar a ${name}`}>
                                                <Play aria-hidden className="home-btn__play" /> Jugar
                                            </a>
                                        ) : (
                                            <a
                                                href={`https://store.steampowered.com/app/${game.appid}/`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="home-btn home-btn--inv"
                                                aria-label={`${name} en la tienda de Steam`}
                                            >
                                                <ExternalLink aria-hidden /> Ver en Steam
                                            </a>
                                        )}
                                        {list.length > visible.length && (
                                            <button type="button" className="home-btn home-pick__other" onClick={() => another(slot)} aria-label="Otra propuesta" title="Otra">
                                                <RefreshCw aria-hidden />
                                            </button>
                                        )}
                                    </span>
                                </span>
                            </li>
                        )
                    })}
                </ul>
            )}
        </section>
    )
}
