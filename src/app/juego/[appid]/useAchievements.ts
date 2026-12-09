'use client'

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { ACHIEVEMENT_COLUMNS, type Achievement } from '@/lib/achievements'
import { fetchSteamAchievements } from '@/lib/steam-achievements'
import { useGame } from './GameContext'

export type AchievementsData =
    | { kind: 'cargando' }
    | { kind: 'error'; message: string; retry: () => void }
    /** `mine`: con tu progreso. Si no (no lo tienes, sin sesión o sin sincronizar), los de Steam en modo consulta (#104). */
    | { kind: 'ok'; list: Achievement[]; mine: boolean }

type Loaded = { list: Achievement[]; mine: boolean } | { error: string }

const NO_ACHIEVEMENTS: AchievementsData = { kind: 'ok', list: [], mine: false }

async function load(appid: number, mine: boolean): Promise<Loaded> {
    if (mine) {
        const { data, error } = await supabase.from('hubgames_achievements').select(ACHIEVEMENT_COLUMNS).eq('appid', appid)
        if (error) return { error: error.message }
        if (data.length > 0) return { list: data as Achievement[], mine: true }
    }
    try {
        return { list: await fetchSteamAchievements(appid), mine: false }
    } catch (e) {
        return { error: e instanceof Error ? e.message : 'Steam no responde' }
    }
}

/** Los logros del juego: los tuyos o, si no hay, los de Steam pedidos en el momento. */
export function useAchievements(): AchievementsData {
    const { appid, state, achievementsTotal } = useGame()
    const [loaded, setLoaded] = useState<Loaded | null>(null)
    const [attempt, setAttempt] = useState(0)

    const ready = state.kind !== 'cargando'
    const mine = state.kind === 'ok' && (state.game.achievements_total ?? 0) > 0
    // La tienda dice 0 logros: no merece la pena preguntar a Steam (null = no se sabe, se pregunta).
    const none = !mine && achievementsTotal === 0

    useEffect(() => {
        if (!ready || none) return
        let cancelled = false
        load(appid, mine).then((l) => !cancelled && setLoaded(l))
        return () => {
            cancelled = true
        }
    }, [appid, ready, mine, none, attempt])

    const retry = useCallback(() => {
        setLoaded(null)
        setAttempt((n) => n + 1)
    }, [])

    if (!ready) return { kind: 'cargando' }
    if (none) return NO_ACHIEVEMENTS
    if (!loaded) return { kind: 'cargando' }
    return 'error' in loaded ? { kind: 'error', message: loaded.error, retry } : { kind: 'ok', ...loaded }
}
