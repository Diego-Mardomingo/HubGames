'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { ChevronDown } from 'lucide-react'
import { pointsOf, rarestUnlocked, type Achievement } from '@/lib/achievements'
import { easiestMissing, orderForShow, rarityColumns, type AchievementView } from '@/lib/game-achievements'
import { RARITY_TIER_LABELS, rarityColor, type RarityTier } from '@/lib/rarity'
import { useGame } from './GameContext'
import { useAchievements } from './useAchievements'
import AchievementRow from './AchievementRow'
import AchievementsFull from './AchievementsFull'
import { AchievementsSkeleton } from './GameSkeleton'

type CSSVars = CSSProperties & Record<`--${string}`, string>

/** Los más fáciles que se enseñan en la ficha. */
const TOP = 3
const HASH = '#logros'
const n = (v: number) => v.toLocaleString('es-ES')

function onHashChange(callback: () => void) {
    window.addEventListener('hashchange', callback)
    return () => window.removeEventListener('hashchange', callback)
}

/** Los logros en la ficha: cuántos, por rareza y los más fáciles que te faltan. La lista completa se abre debajo. */
export default function GameAchievements() {
    const data = useAchievements()
    if (data.kind === 'cargando') return <AchievementsSkeleton />
    if (data.kind === 'ok' && data.list.length > 0) return <Achievements list={data.list} mine={data.mine} />
    return (
        <section id="logros" className="ficha-sec ficha-in" aria-labelledby="ficha-achs">
            <div className="ficha-sec__head">
                <h2 id="ficha-achs">{data.kind === 'error' ? 'Logros' : 'Sin logros'}</h2>
            </div>
            {data.kind === 'error' ? (
                <div className="ficha-next" role="alert">
                    <p>No se han podido cargar: {data.message}.</p>
                    <button type="button" className="ficha-btn ficha-btn--sm" onClick={data.retry}>
                        Reintentar
                    </button>
                </div>
            ) : (
                <p className="ficha-say">Este juego no tiene logros en Steam o no los hace públicos.</p>
            )}
        </section>
    )
}

function Achievements({ list, mine }: { list: Achievement[]; mine: boolean }) {
    const { name } = useGame()
    const section = useRef<HTMLElement>(null)
    // #logros (los enlaces de toda la app y la antigua página de logros) llega con la lista completa abierta.
    const linked = useSyncExternalStore(
        onHashChange,
        () => window.location.hash === HASH,
        () => false,
    )
    const [toggled, setToggled] = useState<boolean | null>(null)
    const open = toggled ?? linked
    const [view, setView] = useState<AchievementView>({ show: mine ? 'faltan' : 'todos', rarity: null, query: '', order: 'facil' })

    // Al llegar con el ancla, la sección aún era un esqueleto (o no estaba): se coloca cuando ya mide lo que mide.
    useEffect(() => {
        if (linked) section.current?.scrollIntoView({ block: 'start' })
    }, [linked])

    const { unlocked, points, columns, top } = useMemo(() => {
        const easy = easiestMissing(list, TOP)
        return {
            unlocked: list.filter((a) => a.achieved).length,
            points: pointsOf(list),
            columns: rarityColumns(list),
            top: easy.length > 0 ? easy : rarestUnlocked(list, TOP),
        }
    }, [list])
    const total = list.length
    const missing = total - unlocked

    function toggle() {
        // Al cerrar no queda una rareza marcada que ya no filtra nada.
        if (open) setView((v) => ({ ...v, rarity: null }))
        setToggled(!open)
    }

    function pickRarity(tier: RarityTier) {
        const rarity = view.rarity === tier ? null : tier
        // Al abrir desde una rareza, todos los suyos: también los que ya tienes.
        setView((v) => ({ ...v, rarity, ...(rarity && !open && mine ? { show: 'todos' as const, order: orderForShow('todos', v.order) } : {}) }))
        if (rarity) setToggled(true)
    }

    return (
        <>
            <section id="logros" ref={section} className="ficha-sec ficha-in" aria-labelledby="ficha-achs">
                <div className="ficha-sec__head">
                    <h2 id="ficha-achs">
                        {mine ? (
                            <>
                                {n(unlocked)}{' '}
                                <small>
                                    de {n(total)} {total === 1 ? 'logro' : 'logros'}
                                </small>
                            </>
                        ) : (
                            <>
                                {n(total)} <small>{total === 1 ? 'logro' : 'logros'}</small>
                            </>
                        )}
                    </h2>
                    <p title="Cuanto más raro es un logro, más puntos vale">
                        {mine ? `${n(points.earned)} de ${n(points.possible)}` : n(points.possible)} puntos
                    </p>
                    <button type="button" className="ficha-btn ficha-btn--sm ficha-all" aria-expanded={open} aria-controls="ficha-full" onClick={toggle}>
                        {open ? 'Cerrar' : 'Ver todos'} <ChevronDown aria-hidden />
                    </button>
                </div>
                <div className={`ficha-pair${columns.length === 0 ? ' ficha-pair--one' : ''}`}>
                    {columns.length > 0 && (
                        <div>
                            <h3>Por rareza</h3>
                            <div className="ficha-tiers" role="group" aria-label="Filtrar por rareza">
                                {columns.map((c) => {
                                    const label = RARITY_TIER_LABELS[c.tier]
                                    const share = mine ? c.unlocked / c.total : c.total / total
                                    return (
                                        <button
                                            key={c.tier}
                                            type="button"
                                            aria-pressed={view.rarity === c.tier}
                                            title={view.rarity === c.tier ? 'Quitar el filtro de rareza' : `Ver solo los de rareza ${label.toLowerCase()}`}
                                            style={{ '--c': rarityColor(c.tier), '--w': `${share * 100}%` } as CSSVars}
                                            onClick={() => pickRarity(c.tier)}
                                        >
                                            <span>{label}</span>
                                            <i aria-hidden />
                                            <b>
                                                {mine ? c.unlocked : c.total}
                                                {mine && <small> de {c.total}</small>}
                                            </b>
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    )}
                    <div>
                        <h3>{missing === 0 ? 'Los más raros que tienes' : mine ? 'Los más fáciles que te faltan' : 'Los más fáciles'}</h3>
                        <ul className="ficha-achs">
                            {top.map((a) => (
                                <AchievementRow key={a.apiname} achievement={a} gameName={name} color={!mine} />
                            ))}
                        </ul>
                    </div>
                </div>
            </section>
            <div id="ficha-full" className="ficha-full">
                {open && <AchievementsFull list={list} mine={mine} view={view} onView={(patch) => setView((v) => ({ ...v, ...patch }))} />}
            </div>
        </>
    )
}
