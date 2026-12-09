'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { supabase } from '@/lib/supabase/client'
import { exactHours, madridToday, playedDay, shortDate } from '@/lib/game-page'
import { useGame } from './GameContext'

type CSSVars = CSSProperties & Record<`--${string}`, string>
type Day = { date: string; minutes: number }

const SHOWN = 5
const SINCE = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' })
const SINCE_YEAR = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })

/** Tus últimos días con el juego (hubgames_playtime_daily). Terminado, ya no vienen a cuento. */
export function LastDays() {
    const { appid, state } = useGame()
    const game = state.kind === 'ok' && state.game.status !== 'completado' ? state.game : null
    const userId = game?.user_id
    const [days, setDays] = useState<Day[]>([])

    useEffect(() => {
        if (!userId) return
        let cancelled = false
        supabase
            .from('hubgames_playtime_daily')
            .select('date, minutes')
            .eq('user_id', userId)
            .eq('appid', appid)
            .gt('minutes', 0)
            .order('date', { ascending: false })
            .limit(SHOWN)
            .then(({ data }) => !cancelled && setDays((data ?? []) as Day[]))
        return () => {
            cancelled = true
        }
    }, [appid, userId])

    if (!game || days.length === 0) return null
    const today = madridToday()
    const max = Math.max(...days.map((d) => d.minutes))
    const started = game.status === 'jugando' && game.started_at ? new Date(game.started_at) : null
    return (
        <div className="ficha-days ficha-in">
            <h3>Últimas partidas</h3>
            <ul>
                {days.map((d) => (
                    <li key={d.date}>
                        <span>{playedDay(d.date, today)}</span>
                        <i style={{ '--w': `${(d.minutes / max) * 100}%` } as CSSVars} aria-hidden />
                        <b>{exactHours(d.minutes)}</b>
                    </li>
                ))}
            </ul>
            {started && <p>Jugando desde el {(String(started.getFullYear()) === today.slice(0, 4) ? SINCE : SINCE_YEAR).format(started)}.</p>}
        </div>
    )
}

/** Fila de los datos del juego: desde cuándo lo quieres. */
export function WishlistSince() {
    const { state } = useGame()
    if (state.kind !== 'no_lo_tienes' || !state.wish) return null
    return (
        <div>
            <dt>En tu wishlist</dt>
            <dd>Desde el {shortDate(state.wish.date_added)}</dd>
        </div>
    )
}
