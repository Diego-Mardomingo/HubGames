'use client'

import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { DIFFICULTY_LABELS, estimateDifficulty, formatPercent, steamGuidesUrl, type Achievement } from '@/lib/achievements'
import {
    ACHIEVEMENT_ORDERS,
    ACHIEVEMENT_ORDER_LABELS,
    ACHIEVEMENT_SHOWS,
    ACHIEVEMENT_SHOW_LABELS,
    achievementsIn,
    lastUnlock,
    orderForShow,
    showCounts,
    type AchievementOrder,
    type AchievementView,
} from '@/lib/game-achievements'
import { madridToday, shortDate } from '@/lib/game-page'
import Segmented from '@/components/Segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useGame } from './GameContext'
import AchievementRow from './AchievementRow'

/** Los que salen de entrada: en juegos con cientos de logros, el resto se pide. */
const STEP = 30

/** La lista completa, a todo el ancho: pestañas, búsqueda, orden, guías y la rareza elegida en el resumen. */
export default function AchievementsFull({
    list,
    mine,
    view,
    onView,
}: {
    list: Achievement[]
    mine: boolean
    view: AchievementView
    onView: (patch: Partial<AchievementView>) => void
}) {
    const { appid, name } = useGame()
    // «Ver los otros» vale para el filtro con el que se pulsa: al cambiarlo, se vuelve a empezar por arriba.
    const key = JSON.stringify(view)
    const [expanded, setExpanded] = useState<string | null>(null)

    const counts = useMemo(() => showCounts(list, view.rarity), [list, view.rarity])
    const found = useMemo(() => achievementsIn(list, view), [list, view])
    const shown = expanded === key ? found : found.slice(0, STEP)
    const rest = found.length - shown.length
    const orders = mine ? ACHIEVEMENT_ORDERS : ACHIEVEMENT_ORDERS.filter((o) => o !== 'fecha')

    return (
        <div className="ficha-in">
            <p className="ficha-say">
                <Difficulty list={list} mine={mine} />
            </p>
            <div className="ficha-tools">
                {mine && (
                    <Segmented
                        aria-label="Filtrar logros"
                        className="ficha-seg"
                        value={view.show}
                        options={ACHIEVEMENT_SHOWS}
                        labels={ACHIEVEMENT_SHOW_LABELS}
                        counts={counts}
                        onChange={(show) => onView({ show, order: orderForShow(show, view.order) })}
                    />
                )}
                <a className="ficha-link ficha-tools__guides" href={steamGuidesUrl(appid)} target="_blank" rel="noreferrer">
                    Guías en Steam
                </a>
                <label className="ficha-find">
                    <Search aria-hidden />
                    <span className="sr-only">Buscar logro</span>
                    <input type="search" placeholder="Buscar logro" value={view.query} onChange={(e) => onView({ query: e.target.value })} />
                </label>
                <Select value={view.order} onValueChange={(v) => onView({ order: v as AchievementOrder })}>
                    <SelectTrigger className="ficha-sort" aria-label="Ordenar">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {orders.map((o) => (
                            <SelectItem key={o} value={o}>
                                {ACHIEVEMENT_ORDER_LABELS[o]}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            <p className="sr-only" role="status">
                {found.length === 1 ? '1 logro' : `${found.length} logros`}
            </p>
            {found.length > 0 ? (
                <ul className="ficha-achs ficha-achs--all" aria-label="Logros">
                    {shown.map((a) => (
                        <AchievementRow key={a.apiname} achievement={a} gameName={name} color={!mine} />
                    ))}
                </ul>
            ) : (
                <p className="ficha-none">
                    Ningún logro con estos filtros.{' '}
                    <button type="button" className="ficha-link" onClick={() => onView({ show: 'todos', rarity: null, query: '' })}>
                        Quitar filtros
                    </button>
                </p>
            )}
            {rest > 0 && (
                <div className="ficha-more">
                    <button type="button" className="ficha-btn" onClick={() => setExpanded(key)}>
                        Ver {rest === 1 ? 'el que queda' : `los otros ${rest}`}
                    </button>
                </div>
            )}
        </div>
    )
}

/** Lo que cuesta el 100 %, en una frase; con todos, cuándo cayó el último. */
function Difficulty({ list, mine }: { list: Achievement[]; mine: boolean }) {
    const difficulty = useMemo(() => estimateDifficulty(list), [list])
    if (!difficulty) {
        const last = lastUnlock(list)
        return (
            <>
                <b>Los tienes todos.</b>
                {last && ` El último, el ${shortDate(madridToday(new Date(last)))}.`}
            </>
        )
    }
    const { level, remaining, rarest, hard } = difficulty
    return (
        <>
            <b>{DIFFICULTY_LABELS[level]} para el 100 %.</b>
            {mine && (remaining === 1 ? ' Te falta 1' : ` Te faltan ${remaining}`)}
            {rarest !== null && `${mine ? ' y el' : ' El'} más raro lo tiene el ${formatPercent(rarest)} de los jugadores`}
            {(mine || rarest !== null) && '.'}
            {hard > 1 && ` ${hard} son raros, épicos o legendarios.`}
        </>
    )
}
