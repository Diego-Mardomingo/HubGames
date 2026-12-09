'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase, safeGetSession } from '@/lib/supabase/client'
import { statusSnapshot, type LibraryGame, type StatusSnapshot } from '@/lib/tracker'
import type { WishlistGame } from '@/lib/wishlist'
import type { GameDuration } from '@/lib/library'
import CompleteDialog from '@/components/tracker/CompleteDialog'
import type { PriceData } from '@/components/wishlist/PriceInfo'
import type { StorePrice } from '@/lib/store-price'
import { useGameActions, type GameActions } from './useGameActions'

/**
 * Lo tuyo de un juego en su ficha: lo tienes (`ok`), no lo tienes (`no_lo_tienes`: quizá en Pendientes sin comprar o en
 * la wishlist) o no hay sesión. Lo comparten la cabecera (acciones, tu nota o el precio), las horas y los logros.
 */
export type GameState =
    | { kind: 'cargando' }
    | { kind: 'sin_sesion' }
    | { kind: 'no_lo_tienes'; userId: string; pending: LibraryGame | null; wish: WishlistGame | null; price: PriceData | null }
    | { kind: 'ok'; userId: string; game: LibraryGame }

/** Lo que ya viene del servidor con la ficha. */
export interface GameInfo {
    appid: number
    name: string
    storeUrl: string
    /** Precio de la tienda guardado con la ficha: sin sesión o mientras no haya otro. */
    store: StorePrice | null
    isFree: boolean
    comingSoon: boolean
    /** Duraciones de HowLongToBeat o, si no hay, la mediana de SteamSpy (#23). */
    duration: GameDuration
    /** Logros según la tienda, para los que no tienes (null = no se sabe). */
    achievementsTotal: number | null
}

interface GameContextValue extends GameInfo {
    state: GameState
    actions: GameActions
    openComplete: () => void
    /**
     * Cuántas veces se ha completado el juego en esta visita. Sube al cerrarse el diálogo (no al guardar): es entonces
     * cuando la ficha «aterriza» (la píldora pasa a Completado y tu nota cuenta en la cabecera).
     */
    landed: number
}

const Ctx = createContext<GameContextValue | null>(null)

export function useGame(): GameContextValue {
    const value = useContext(Ctx)
    if (!value) throw new Error('useGame fuera de GameProvider')
    return value
}

const PRICE_COLUMNS =
    'price_initial, price_final, discount_percent, itad_id, steam_low, steam_low_at, all_low, all_low_shop, all_low_at'

/** Lo tuyo de un juego (la carga de la ficha). También lo usa el resultado de JUDI. */
export async function loadGameState(appid: number, store: StorePrice | null, isFree: boolean, comingSoon: boolean): Promise<GameState> {
    const {
        data: { session },
    } = await safeGetSession()
    if (!session) return { kind: 'sin_sesion' }
    const userId = session.user.id

    const { data: row } = await supabase.from('hubgames_library').select('*').eq('appid', appid).maybeSingle()
    const game = row as LibraryGame | null
    if (game?.owned) return { kind: 'ok', userId, game }

    const [{ data: wish }, { data: prices }] = await Promise.all([
        supabase.from('hubgames_wishlist').select('*').eq('appid', appid).maybeSingle(),
        game ? Promise.resolve({ data: null }) : supabase.from('hubgames_game_prices').select(PRICE_COLUMNS).eq('appid', appid).maybeSingle(),
    ])
    const base = { is_free: isFree, coming_soon: comingSoon }
    const price: PriceData | null = game
        ? game
        : wish
          ? (wish as WishlistGame)
          : prices
            ? { ...base, ...prices }
            : store
              ? {
                    ...base,
                    price_initial: store.initial,
                    price_final: store.final,
                    discount_percent: store.discount_percent,
                    itad_id: null,
                    steam_low: null,
                    steam_low_at: null,
                    all_low: null,
                    all_low_shop: null,
                    all_low_at: null,
                }
              : null
    return { kind: 'no_lo_tienes', userId, pending: game, wish: (wish as WishlistGame | null) ?? null, price }
}

export function GameProvider({ info, children }: { info: GameInfo; children: ReactNode }) {
    const { appid, name, store, isFree, comingSoon } = info
    const [state, setState] = useState<GameState>({ kind: 'cargando' })
    const [completing, setCompleting] = useState(false)
    const [landed, setLanded] = useState(0)
    // Lo guardado en el diálogo: se aplica a la ficha al cerrarse, tras la celebración (no debajo de ella).
    const landing = useRef<{ patch: Partial<LibraryGame>; before: StatusSnapshot } | null>(null)

    const reload = useCallback(async () => {
        setState(await loadGameState(appid, store, isFree, comingSoon))
    }, [appid, store, isFree, comingSoon])

    useEffect(() => {
        let cancelled = false
        loadGameState(appid, store, isFree, comingSoon).then((s) => !cancelled && setState(s))
        return () => {
            cancelled = true
        }
    }, [appid, store, isFree, comingSoon])

    const update = useCallback((patch: Partial<LibraryGame>) => {
        setState((s) => (s.kind === 'ok' ? { ...s, game: { ...s.game, ...patch } } : s))
    }, [])

    const openComplete = useCallback(() => setCompleting(true), [])
    const actions = useGameActions({ appid, state, update, reload, openComplete })

    const game = state.kind === 'ok' ? state.game : null
    const value = useMemo(() => ({ ...info, state, actions, openComplete, landed }), [info, state, actions, openComplete, landed])

    return (
        <Ctx.Provider value={value}>
            {children}
            <CompleteDialog
                games={completing && game ? [{ ...game, name }] : null}
                onClose={() => {
                    setCompleting(false)
                    const saved = landing.current
                    landing.current = null
                    if (!saved) return
                    update(saved.patch)
                    // Editar uno ya completado no aterriza: solo cambian sus datos.
                    const lands = saved.before.status !== 'completado'
                    if (lands) {
                        setLanded((n) => n + 1)
                        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
                        window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
                    }
                    actions.notifyRestorable(lands ? { text: 'Ahora está en', strong: 'Completado' } : { text: 'Cambios guardados' }, saved.before)
                }}
                onSaved={([{ completion }]) => {
                    if (!game) return
                    // Se aplica al cerrarse el diálogo, cuando ya se ve la ficha (al terminar o cortar la celebración).
                    landing.current = {
                        before: statusSnapshot(game),
                        patch: {
                            status: 'completado',
                            status_source: 'manual',
                            suggestion: null,
                            rating: completion.rating,
                            completed_at: completion.completedAt,
                            review: completion.review,
                            favorite: completion.favorite,
                            endless: completion.endless,
                        },
                    }
                }}
            />
        </Ctx.Provider>
    )
}
