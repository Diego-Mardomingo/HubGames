'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
    STATUS_LABELS,
    addToPending,
    playingLoad,
    removeFromPending,
    restoreGames,
    setGameGoal,
    setGameMark,
    setGameVerdict,
    setGamesStatus,
    setInBacklog,
    statusSnapshot,
    type GameMark,
    type GameStatus,
    type LibraryGame,
    type StatusSnapshot,
    type Verdict,
} from '@/lib/tracker'
import { canMarkBacklog, inBacklog } from '@/lib/library'
import { verdictNotice } from '@/lib/completion'
import type { GameGoal } from '@/lib/game-goal'
import { WISHLIST_CHANGED_EVENT } from '@/lib/nav-status'
import { addToWishlist, removeFromWishlist, restoreToWishlist } from '@/lib/wishlist'
import type { GameState } from './GameContext'

/** Aviso de abajo: «Ahora está en **Pausado**», con Deshacer. */
export interface Notice {
    id: number
    text: string
    strong?: string
    undo: () => void
}

export interface GameActions {
    /** Acción guardándose ("status:jugando", "mark:favorite", "goal:extras"…): su control enseña el spinner y el resto espera. */
    pending: string | null
    error: string
    /** Has pasado tu límite de juegos en Jugando. */
    warning: string
    notice: Notice | null
    dismissNotice: () => void
    changeStatus: (status: GameStatus) => void
    toggleMark: (mark: GameMark) => void
    /** «También en Pendientes» de un juego que tienes (#140). */
    toggleBacklog: () => void
    setGoal: (goal: GameGoal) => void
    /** Tu nota y tu reseña sin cambiarlo de lista. Devuelve si se guardó: si no, el editor sigue abierto y lo dice él. */
    setVerdict: (verdict: Verdict) => Promise<boolean>
    /** De un juego que no tienes: Pendientes sin comprar y wishlist de HubGames. */
    togglePending: () => void
    toggleWish: () => void
    /** Aviso tras el diálogo de completar: deshacer devuelve el juego a como estaba. */
    notifyRestorable: (message: { text: string; strong?: string }, before: StatusSnapshot) => void
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo guardar')
const wishlistChanged = () => window.dispatchEvent(new Event(WISHLIST_CHANGED_EVENT))

/**
 * Todo lo que se puede cambiar desde la ficha. Con el juego, se pinta al momento y si falla vuelve a como estaba; sin
 * él, se guarda y se vuelve a leer. Mientras se guarda algo, lo demás no hace nada (sin desactivarse: conserva el foco).
 */
export function useGameActions({
    appid,
    state,
    update,
    reload,
    openComplete,
}: {
    appid: number
    state: GameState
    update: (patch: Partial<LibraryGame>) => void
    reload: () => Promise<void>
    openComplete: () => void
}): GameActions {
    const [pending, setPending] = useState<string | null>(null)
    const [error, setError] = useState('')
    const [warning, setWarning] = useState('')
    const [notice, setNotice] = useState<Notice | null>(null)
    // Deshacer llega segundos después: lee el estado de ese momento, no el de cuando se creó el aviso.
    const latest = useRef(state)
    const saving = useRef(false)
    const lastNotice = useRef(0)
    useEffect(() => {
        latest.current = state
    }, [state])

    const notify = useCallback((text: string, strong: string | undefined, undo: () => void) => {
        setNotice({ id: ++lastNotice.current, text, strong, undo })
    }, [])
    const dismissNotice = useCallback(() => setNotice(null), [])

    /** Guarda `action`; con `patch`, lo enseña ya y lo deshace si falla. Devuelve si se guardó. */
    const save = useCallback(
        async (key: string, action: () => Promise<void>, patch?: Partial<LibraryGame>): Promise<boolean> => {
            if (saving.current) return false
            saving.current = true
            const now = latest.current
            const before =
                patch && now.kind === 'ok'
                    ? (Object.fromEntries(Object.keys(patch).map((k) => [k, now.game[k as keyof LibraryGame]])) as Partial<LibraryGame>)
                    : null
            setPending(key)
            setError('')
            setNotice(null)
            if (patch) update(patch)
            try {
                await action()
                if (!patch) await reload()
                return true
            } catch (e) {
                if (before) update(before)
                setError(message(e))
                return false
            } finally {
                saving.current = false
                setPending(null)
            }
        },
        [update, reload],
    )

    return useMemo<GameActions>(() => {
        const game = state.kind === 'ok' ? state.game : null
        const restore = (before: StatusSnapshot) => () => {
            setWarning('')
            void save('undo', () => restoreGames([before]), before)
        }

        return {
            pending,
            error,
            warning,
            notice,
            dismissNotice,
            notifyRestorable: ({ text, strong }, before) => notify(text, strong, restore(before)),

            changeStatus(status) {
                if (!game || status === game.status) return
                if (status === 'completado') {
                    openComplete()
                    return
                }
                const before = statusSnapshot(game)
                setWarning('')
                void save(`status:${status}`, () => setGamesStatus([appid], status), {
                    status,
                    status_source: 'manual',
                    suggestion: null,
                    ...(status === 'jugando' && !game.started_at && { started_at: new Date().toISOString() }),
                    // Como el trigger de la base de datos: en Pendiente, Jugando o Descartado sale de Pendientes (#140).
                    ...(game.in_backlog && !canMarkBacklog(status) && { in_backlog: false }),
                }).then(async (saved) => {
                    if (!saved) return
                    notify('Ahora está en', STATUS_LABELS[status], restore(before))
                    if (status !== 'jugando') return
                    const { count, limit } = await playingLoad(game.user_id)
                    if (count > limit) setWarning(`Ahora tienes ${count} juegos en Jugando y tu límite es ${limit}.`)
                })
            },

            toggleMark(mark) {
                // Sin comprar, solo si está en Pendientes: es ahí donde se guarda.
                const target = game ?? (state.kind === 'no_lo_tienes' ? state.pending : null)
                if (!target) return
                const value = !target[mark]
                void save(`mark:${mark}`, () => setGameMark(appid, mark, value), game ? { [mark]: value } : undefined)
            },

            toggleBacklog() {
                if (!game) return
                const set = (value: boolean) =>
                    save('backlog', () => setInBacklog(appid, value), value ? { in_backlog: true, backlog_position: null } : { in_backlog: false })
                const value = !game.in_backlog
                void set(value).then((saved) => saved && notify(value ? 'Añadido a' : 'Quitado de', 'Pendientes', () => void set(!value)))
            },

            setGoal(goal) {
                if (!game || goal === game.goal) return
                void save(`goal:${goal}`, () => setGameGoal(appid, goal), { goal })
            },

            async setVerdict(verdict) {
                if (!game || saving.current) return false
                const before: Verdict = { rating: game.rating, review: game.review }
                saving.current = true
                setPending('verdict')
                setError('')
                setNotice(null)
                try {
                    await setGameVerdict(appid, verdict)
                } catch {
                    return false
                } finally {
                    saving.current = false
                    setPending(null)
                }
                update(verdict)
                const { text, strong } = verdictNotice(before, verdict)
                notify(text, strong, () => void save('verdict', () => setGameVerdict(appid, before), before))
                return true
            },

            togglePending() {
                if (state.kind !== 'no_lo_tienes') return
                // Uno que sigues sin tenerlo (salió del grupo familiar) puede no estar en Pendientes: se añade con su
                // estado o, si está en Jugando o Descartado, que no lo admiten, se deja de seguir.
                const { pending: tracked } = state
                const queued = !!tracked && inBacklog(tracked)
                const add = async () => {
                    await addToPending(appid)
                    if (tracked?.favorite) await setGameMark(appid, 'favorite', true)
                }
                const remove = () => removeFromPending(appid)
                if (tracked && !queued && !canMarkBacklog(tracked.status)) {
                    void save('pending', remove)
                    return
                }
                void save('pending', queued ? remove : add).then(
                    (saved) => saved && notify(queued ? 'Quitado de' : 'Añadido a', 'Pendientes', () => void save('pending', queued ? add : remove)),
                )
            },

            toggleWish() {
                if (state.kind !== 'no_lo_tienes' || state.wish?.source === 'steam') return
                const wish = state.wish
                const add = () => (wish ? restoreToWishlist(appid, wish.date_added) : addToWishlist(appid))
                const remove = () => removeFromWishlist(appid)
                const run = (action: () => Promise<void>) =>
                    save('wish', async () => {
                        await action()
                        wishlistChanged()
                    })
                void run(wish ? remove : add).then(
                    (saved) => saved && notify(wish ? 'Quitado de' : 'Añadido a', 'tu wishlist', () => void run(wish ? add : remove)),
                )
            },
        }
    }, [appid, state, pending, error, warning, notice, dismissNotice, notify, save, update, openComplete])
}
