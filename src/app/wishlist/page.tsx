'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Bell, CalendarDays, Heart, LayoutGrid, List, Percent, Search, TrendingDown, Undo2, X } from 'lucide-react'
import { supabase, safeGetSession } from '@/lib/supabase/client'
import { loadSteamLinked } from '@/lib/steam-link'
import { formatPrice, removeFromWishlist, restoreToWishlist, type WishlistGame } from '@/lib/wishlist'
import {
    WISHLIST_FILTERS,
    WISHLIST_FILTER_LABELS,
    WISHLIST_SORTS,
    WISHLIST_SORT_LABELS,
    WISHLIST_VIEWS,
    WISHLIST_VIEW_LABELS,
    closestToLow,
    lowsStrip,
    matchesWishlistFilter,
    matchesWishlistQuery,
    parseWishlistView,
    restoreAt,
    sortWishlist,
    wishlistCounts,
    type WishlistFilter,
    type WishlistSort,
    type WishlistView,
} from '@/lib/wishlist-list'
import { priceRule } from '@/lib/scores'
import { WISHLIST_CHANGED_EVENT } from '@/lib/nav-status'
import type { AlertMode, PriceAlert } from '@/lib/price-alerts'
import type { GameStatus } from '@/lib/tracker'
import { Button } from '@/components/ui/button'
import { Skeleton, SkeletonZone } from '@/components/ui/skeleton'
import EmptyState from '@/components/EmptyState'
import SteamEmpty from '@/components/SteamEmpty'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import KeyboardList from '@/components/KeyboardList'
import Segmented from '@/components/Segmented'
import AnimatedCount from '@/components/AnimatedCount'
import { openGameSearch } from '@/components/tracker/GameSearch'
import SyncButton from '@/components/dashboard/SyncButton'
import Carousel from '@/components/dashboard/Carousel'
import WishlistRow, { LowCard, WishlistPoster, type LibraryEntry } from '@/components/wishlist/WishlistRow'
import '../biblioteca/biblioteca.css'
import '@/components/wishlist/wishlist.css'

const PAGE = 60
const VIEW_KEY = 'hubgames:wishlist-vista'
const DATE = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
const EASE_OUT = [0.22, 1, 0.36, 1] as const
/** Con más filas, al ordenar solo hay fundido (como en los logros de un juego). */
const LAYOUT_LIMIT = 150
/** Entrada de la página: lo que tarda la última animación (destello del mínimo de la 8.ª fila). */
const ENTRY_MS = 2200
/** Quitar: la fila se desliza y se apaga (200 ms) y luego se cierra el hueco (240 ms). */
const LEAVE_MS = 200
const COLLAPSE_MS = 250
const UNDO_MS = 5000

type CSSVars = React.CSSProperties & Record<`--${string}`, string | number>

const FILTER_ICONS: Partial<Record<WishlistFilter, React.ReactNode>> = {
    minimo: <TrendingDown className="wl-f-ic is-deal" aria-hidden />,
    oferta: <Percent className="wl-f-ic" aria-hidden />,
    aviso: <Bell className="wl-f-ic" aria-hidden />,
    pronto: <CalendarDays className="wl-f-ic" aria-hidden />,
}

const VIEW_ICONS: Record<WishlistView, React.ReactNode> = {
    portadas: <LayoutGrid aria-hidden />,
    lista: <List aria-hidden />,
}

async function loadWishlist(): Promise<WishlistGame[]> {
    const out: WishlistGame[] = []
    for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from('hubgames_wishlist').select('*').order('appid').range(from, from + 999)
        if (error) throw new Error(error.message)
        out.push(...(data as WishlistGame[]))
        if (data.length < 1000) return out
    }
}

/** Criterio de aviso de precio (#37) de cada juego que lo tiene; el resto avisa en el mínimo histórico. */
async function loadAlerts(): Promise<Map<number, PriceAlert>> {
    const { data, error } = await supabase.from('hubgames_price_alerts').select('appid, mode, target_price, target_discount, last_notified_price')
    if (error) throw new Error(error.message)
    return new Map(data.map((a) => [a.appid, { ...a, mode: a.mode as AlertMode }]))
}

/** Juegos de la wishlist que también están en tu Biblioteca (pendientes sin comprar): solo esos appid. */
async function loadLibrary(appids: number[]): Promise<Map<number, LibraryEntry>> {
    const out = new Map<number, LibraryEntry>()
    for (let i = 0; i < appids.length; i += 300) {
        const { data, error } = await supabase
            .from('hubgames_library')
            .select('appid, status, favorite, endless')
            .in('appid', appids.slice(i, i + 300))
        if (error) throw new Error(error.message)
        for (const r of data) {
            if (r.appid !== null && r.status) {
                out.set(r.appid, { status: r.status as GameStatus, favorite: !!r.favorite, endless: !!r.endless })
            }
        }
    }
    return out
}

interface Removal {
    id: number
    game: WishlistGame
    /** Posición en la lista completa, para devolverlo a su sitio. */
    index: number
    done: Promise<void>
}

/** Esqueleto con la forma de la vista: portadas o filas (cabecera, nombre y datos, precio). */
function SkeletonItems({ view }: { view: WishlistView }) {
    if (view === 'portadas') {
        return (
            <ul className="lib-posters wl-posters" aria-hidden>
                {Array.from({ length: 12 }, (_, i) => (
                    <li key={i} className="wl-skel-poster">
                        <Skeleton className="wl-skel-poster__art" />
                        <Skeleton h={13} w="80%" />
                    </li>
                ))}
            </ul>
        )
    }
    return (
        <ul className="wl-rows" aria-hidden>
            {Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="wl-skel-row">
                    <Skeleton className="wl-skel-row__cover" />
                    <span className="wl-skel-row__lines">
                        <Skeleton h={14} w="70%" />
                        <Skeleton h={11} w="45%" />
                    </span>
                    <span className="wl-skel-row__price">
                        <Skeleton h={14} w="60%" />
                        <Skeleton h={6} w="100%" />
                    </span>
                </li>
            ))}
        </ul>
    )
}

/** Wishlist (#35): juegos que aún no tienes, con su nota, su duración, el precio de Steam y lo cerca que está de su mínimo (#36). */
export default function WishlistPage() {
    const router = useRouter()
    const reduce = useReducedMotion() ?? false
    const [games, setGames] = useState<WishlistGame[] | null>(null)
    const [alerts, setAlerts] = useState<Map<number, PriceAlert>>(new Map())
    const [library, setLibrary] = useState<Map<number, LibraryEntry>>(new Map())
    const [sort, setSort] = useState<WishlistSort>('descuento')
    const [filter, setFilter] = useState<WishlistFilter>('todos')
    const [view, setView] = useState<WishlistView>('portadas')
    const [query, setQuery] = useState('')
    const searchRef = useRef<HTMLInputElement>(null)
    const allRef = useRef<HTMLElement>(null)
    const [visible, setVisible] = useState(PAGE)
    const [error, setError] = useState('')
    const [userId, setUserId] = useState<string | null>(null)
    // Solo para el vacío sin juegos: «Conectar con Steam» o la wishlist vacía de siempre.
    const [steamLinked, setSteamLinked] = useState<boolean | null>(null)
    // Entrada de la página (filas escalonadas, destello del mínimo, regla): solo al llegar, no al filtrar.
    const [entering, setEntering] = useState(false)
    // Quitar: la fila sale ('out') y se pliega ('collapse') antes de irse de la lista.
    const [leaving, setLeaving] = useState<Map<number, 'out' | 'collapse'>>(new Map())
    const [toast, setToast] = useState<Removal | null>(null)
    const [back, setBack] = useState<number | null>(null)
    const [freshAlert, setFreshAlert] = useState<number | null>(null)
    const timers = useRef(new Map<number, ReturnType<typeof setTimeout>[]>())
    const toastId = useRef(0)

    useEffect(() => {
        let cancelled = false
        safeGetSession().then(({ data: { session } }) => {
            if (!session) {
                router.push('/login')
                return
            }
            setUserId(session.user.id)
            loadSteamLinked(supabase).then((v) => !cancelled && setSteamLinked(v))
            loadAlerts()
                .then((a) => !cancelled && setAlerts(a))
                .catch(() => {})
            loadWishlist()
                .then((list) => {
                    if (cancelled) return
                    // Enlaces con filtro (?filtro=minimo, desde el Inicio): llega ya filtrada.
                    const f = new URLSearchParams(window.location.search).get('filtro')
                    if (f && (WISHLIST_FILTERS as readonly string[]).includes(f)) setFilter(f as WishlistFilter)
                    setView(parseWishlistView(localStorage.getItem(VIEW_KEY)))
                    setGames(list)
                    setEntering(true)
                    loadLibrary(list.map((g) => g.appid))
                        .then((l) => !cancelled && setLibrary(l))
                        .catch(() => {})
                })
                .catch((e: Error) => {
                    if (cancelled) return
                    setError(e.message)
                    setGames([])
                })
        })
        return () => {
            cancelled = true
        }
    }, [router])

    useEffect(() => {
        if (!entering) return
        const t = setTimeout(() => setEntering(false), ENTRY_MS)
        return () => clearTimeout(t)
    }, [entering])

    // El aviso de Deshacer dura 5 s.
    useEffect(() => {
        if (!toast) return
        const t = setTimeout(() => setToast((cur) => (cur?.id === toast.id ? null : cur)), UNDO_MS)
        return () => clearTimeout(t)
    }, [toast])

    // Lo devuelto con Deshacer: a la vista, con el cursor de selección que se apaga.
    useEffect(() => {
        if (back === null) return
        document.querySelector(`[data-appid="${back}"]`)?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
        const t = setTimeout(() => setBack(null), 1300)
        return () => clearTimeout(t)
    }, [back, reduce])

    useEffect(() => {
        if (freshAlert === null) return
        const t = setTimeout(() => setFreshAlert(null), 800)
        return () => clearTimeout(t)
    }, [freshAlert])

    // «/» lleva al buscador de la wishlist (si no estás escribiendo en otro sitio).
    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
            const el = document.activeElement
            if (el && el.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]')) return
            if (!searchRef.current) return
            e.preventDefault()
            searchRef.current.focus()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    useEffect(() => {
        const all = timers.current
        return () => all.forEach((ts) => ts.forEach(clearTimeout))
    }, [])

    const all = useMemo(() => games ?? [], [games])
    const counts = useMemo(() => wishlistCounts(all, alerts), [all, alerts])
    const list = useMemo(
        () =>
            sortWishlist(
                all.filter((g) => matchesWishlistFilter(g, filter, alerts.get(g.appid) ?? null) && matchesWishlistQuery(g, query)),
                sort,
            ),
        [all, alerts, filter, query, sort],
    )
    const strip = useMemo(() => lowsStrip(all), [all])
    const lastSync = useMemo(
        () => all.reduce<string | null>((max, g) => (g.price_synced_at && (!max || g.price_synced_at > max) ? g.price_synced_at : max), null),
        [all],
    )

    const dropTimers = useCallback((appid: number) => {
        timers.current.get(appid)?.forEach(clearTimeout)
        timers.current.delete(appid)
    }, [])

    function remove(game: WishlistGame) {
        const index = all.findIndex((g) => g.appid === game.appid)
        if (index < 0) return
        setError('')
        const done = removeFromWishlist(game.appid).then(
            () => {
                window.dispatchEvent(new Event(WISHLIST_CHANGED_EVENT))
            },
            (e: unknown) => {
                // No se ha quitado: vuelve a su sitio y se cierra el aviso.
                dropTimers(game.appid)
                setLeaving((m) => {
                    const next = new Map(m)
                    next.delete(game.appid)
                    return next
                })
                setGames((gs) => (gs ? restoreAt(gs, game, index) : gs))
                setToast((cur) => (cur?.game.appid === game.appid ? null : cur))
                setError(e instanceof Error ? e.message : 'No se pudo quitar')
                throw e
            },
        )
        done.catch(() => {})
        setToast({ id: ++toastId.current, game, index, done })

        const drop = () => {
            timers.current.delete(game.appid)
            setLeaving((m) => {
                const next = new Map(m)
                next.delete(game.appid)
                return next
            })
            setGames((gs) => gs?.filter((g) => g.appid !== game.appid) ?? gs)
        }
        if (reduce) return drop()
        dropTimers(game.appid)
        setLeaving((m) => new Map(m).set(game.appid, 'out'))
        timers.current.set(game.appid, [
            setTimeout(() => setLeaving((m) => new Map(m).set(game.appid, 'collapse')), LEAVE_MS),
            setTimeout(drop, LEAVE_MS + COLLAPSE_MS),
        ])
    }

    async function undo() {
        const action = toast
        if (!action) return
        setToast(null)
        try {
            await action.done
        } catch {
            return // No llegó a quitarse.
        }
        dropTimers(action.game.appid)
        setLeaving((m) => {
            const next = new Map(m)
            next.delete(action.game.appid)
            return next
        })
        setGames((gs) => (gs ? restoreAt(gs, action.game, action.index) : gs))
        setBack(action.game.appid)
        try {
            await restoreToWishlist(action.game.appid, action.game.date_added)
            window.dispatchEvent(new Event(WISHLIST_CHANGED_EVENT))
        } catch (e) {
            setGames((gs) => gs?.filter((g) => g.appid !== action.game.appid) ?? gs)
            setError(e instanceof Error ? e.message : 'No se pudo deshacer')
        }
    }

    function pickFilter(f: WishlistFilter) {
        setFilter(f)
        setVisible(PAGE)
    }

    function changeView(next: WishlistView) {
        setView(next)
        localStorage.setItem(VIEW_KEY, next)
    }

    /** «Ver solo estos» de la franja: filtra por el mínimo y baja a la lista. */
    function showLows() {
        pickFilter('minimo')
        setQuery('')
        allRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    }

    const loading = games === null
    const shown = list.slice(0, visible)
    const animateLayout = !reduce && !entering && shown.length <= LAYOUT_LIMIT
    const itemProps = (game: WishlistGame, i: number) => ({
        game,
        priority: i < 8,
        userId,
        alert: alerts.get(game.appid) ?? null,
        freshAlert: freshAlert === game.appid,
        onAlertSaved: (a: PriceAlert) => {
            setAlerts((m) => new Map(m).set(game.appid, a))
            setFreshAlert(game.appid)
        },
        onRemove: () => remove(game),
    })

    return (
        <div className={`biblioteca wl${entering ? ' is-entering' : ''}`}>
            <header className="page-head">
                <div>
                    <h1 className="page-title">Wishlist</h1>
                    <p className="page-subtitle">
                        {loading ? (
                            'Cargando tu wishlist…'
                        ) : counts.todos === 0 ? (
                            'Aún no hay juegos.'
                        ) : (
                            <>
                                {counts.todos} {counts.todos === 1 ? 'juego' : 'juegos'}
                                {counts.minimo > 0 && (
                                    <>
                                        {' · '}
                                        <b className="wl-hl">{counts.minimo} en su mínimo</b>
                                    </>
                                )}
                                {counts.oferta > 0 && ` · ${counts.oferta} en oferta`}.
                                {lastSync && ` Precios del ${DATE.format(new Date(lastSync)).replace('.', '')}.`}
                            </>
                        )}
                    </p>
                </div>
                <div className="lib-head-actions">
                    <Button onClick={openGameSearch}>
                        <Search aria-hidden /> Añadir un juego
                    </Button>
                </div>
            </header>

            {error && (
                <p className="alert alert--error" role="alert">
                    {error}
                </p>
            )}

            {!loading && strip.lows.length + strip.near.length > 0 && (
                <section className="wl-sec" aria-labelledby="wl-lows">
                    <Carousel
                        label="Juegos de tu wishlist en su mínimo histórico"
                        className="wl-lows"
                        head={
                            <>
                                <h2 id="wl-lows" className="home-head__title">
                                    Hoy en su mínimo
                                </h2>
                                <span className="home-head__count">
                                    {strip.lows.length === 0
                                        ? 'Ninguno hoy'
                                        : `${strip.lows.length} ${strip.lows.length === 1 ? 'juego' : 'juegos'}`}
                                    {strip.near.length > 0 && ` · y ${strip.near.length} a un paso`}
                                </span>
                                {strip.lows.length > 0 && (
                                    <button type="button" className="home-head__more wl-head-btn" onClick={showLows}>
                                        Ver solo estos
                                    </button>
                                )}
                            </>
                        }
                    >
                        {strip.lows.map((g, i) => (
                            <LowCard key={g.appid} game={g} alert={alerts.get(g.appid) ?? null} priority={i < 3} />
                        ))}
                        {strip.lows.length > 0 && strip.near.length > 0 && <span className="wl-lows__sep" aria-hidden />}
                        {strip.near.map((g) => (
                            <LowCard key={g.appid} game={g} alert={alerts.get(g.appid) ?? null} near />
                        ))}
                    </Carousel>
                </section>
            )}

            <section className="wl-sec" aria-labelledby="wl-all" ref={allRef}>
                {!loading && counts.todos > 0 && (
                    <div className="home-head wl-all-head">
                        <h2 id="wl-all" className="home-head__title">
                            Toda tu wishlist
                        </h2>
                        <label className="wl-find">
                            <Search aria-hidden />
                            <input
                                ref={searchRef}
                                type="search"
                                value={query}
                                placeholder="Buscar en tu wishlist"
                                aria-label="Buscar en tu wishlist"
                                autoComplete="off"
                                onChange={(e) => {
                                    setQuery(e.target.value)
                                    setVisible(PAGE)
                                }}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                        setQuery('')
                                        e.currentTarget.blur()
                                    }
                                }}
                            />
                            {query ? (
                                <button type="button" className="wl-find__clear" onClick={() => setQuery('')} aria-label="Borrar la búsqueda">
                                    <X aria-hidden />
                                </button>
                            ) : (
                                <kbd aria-hidden>/</kbd>
                            )}
                        </label>
                    </div>
                )}
                {loading ? (
                    <SkeletonZone label="Cargando tu wishlist" className="wl-loading">
                        <div className="lib-tools" aria-hidden>
                            <Skeleton className="wl-loading__bar" />
                        </div>
                        <SkeletonItems view={view} />
                    </SkeletonZone>
                ) : (
                    counts.todos > 0 && (
                        <>
                            <div className="lib-tools wl-tools">
                                <div className="wl-chips" role="group" aria-label="Filtrar">
                                    {WISHLIST_FILTERS.map((f) => (
                                        <button
                                            key={f}
                                            type="button"
                                            className={`lib-chip wl-chip${f === 'minimo' ? ' wl-chip--deal' : ''}${counts[f] ? '' : ' is-zero'}`}
                                            aria-pressed={filter === f}
                                            onClick={() => pickFilter(f)}
                                        >
                                            {FILTER_ICONS[f]}
                                            {WISHLIST_FILTER_LABELS[f]}
                                            <AnimatedCount value={counts[f]} className="wl-chip__n" />
                                        </button>
                                    ))}
                                </div>
                                <span className="lib-tools__sp" />
                                <Select value={sort} onValueChange={(v) => setSort(v as WishlistSort)}>
                                    <SelectTrigger className="lib-select wl-sort" aria-label="Ordenar">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent align="end">
                                        {WISHLIST_SORTS.map((s) => (
                                            <SelectItem key={s} value={s}>
                                                {WISHLIST_SORT_LABELS[s]}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <Segmented
                                    aria-label="Vista"
                                    className="lib-views"
                                    value={view}
                                    options={WISHLIST_VIEWS}
                                    labels={WISHLIST_VIEW_LABELS}
                                    icons={VIEW_ICONS}
                                    iconOnly
                                    onChange={changeView}
                                />
                            </div>
                            <p className="wl-note">
                                <span>
                                    <AnimatedCount value={list.length} /> {list.length === 1 ? 'juego' : 'juegos'}
                                </span>
                                <span className="wl-note__hint">↑ ↓ para moverte · Intro abre la ficha · / para buscar</span>
                            </p>
                        </>
                    )
                )}

                {!loading &&
                    (list.length === 0 ? (
                        <Empty
                            key={`${filter}:${query ? 'q' : ''}`}
                            filter={filter}
                            query={query}
                            games={all}
                            total={counts.todos}
                            steamLinked={steamLinked}
                            onAll={() => {
                                pickFilter('todos')
                                setQuery('')
                            }}
                            onSynced={() => void loadWishlist().then(setGames, () => {})}
                        />
                    ) : (
                        <KeyboardList
                            key={`${filter}:${view}`}
                            className={view === 'portadas' ? 'lib-posters wl-posters wl-swap' : 'wl-rows wl-swap'}
                            label="Juegos de tu wishlist"
                        >
                            {shown.map((game, i) => {
                                const state = leaving.get(game.appid)
                                return (
                                    <motion.li
                                        key={game.appid}
                                        data-appid={game.appid}
                                        layout={animateLayout && !state ? 'position' : false}
                                        transition={{ layout: { duration: 0.32, ease: EASE_OUT } }}
                                        className={[
                                            'wl-item',
                                            state === 'out' && 'is-leaving',
                                            state === 'collapse' && 'is-leaving is-collapsing',
                                            back === game.appid && 'is-back',
                                        ]
                                            .filter(Boolean)
                                            .join(' ')}
                                        style={{ '--i': i } as CSSVars}
                                    >
                                        {view === 'portadas' ? (
                                            <WishlistPoster {...itemProps(game, i)} />
                                        ) : (
                                            <WishlistRow {...itemProps(game, i)} library={library.get(game.appid) ?? null} />
                                        )}
                                    </motion.li>
                                )
                            })}
                        </KeyboardList>
                    ))}

                {list.length > visible && (
                    <div className="lib-more">
                        <Button variant="secondary" onClick={() => setVisible((v) => v + PAGE)}>
                            Mostrar más ({list.length - visible})
                        </Button>
                    </div>
                )}

                {!loading && counts.todos > 0 && (
                    <p className="wish-attribution">
                        Precios de la tienda de Steam (España), actualizados cada día. Mínimos históricos de{' '}
                        <a href="https://isthereanydeal.com/" target="_blank" rel="noreferrer">
                            IsThereAnyDeal
                        </a>
                        .
                    </p>
                )}
            </section>

            <div className="tray-float">
                <AnimatePresence>
                    {toast && (
                        <motion.div
                            key={toast.id}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0, transition: { duration: reduce ? 0 : 0.22, ease: EASE_OUT } }}
                            exit={{ opacity: 0, y: 8, transition: { duration: reduce ? 0 : 0.16, ease: 'easeIn' } }}
                        >
                            <div className="tray-toast" role="status">
                                <span className="tray-toast__text">
                                    Quitado de la wishlist: <b>{toast.game.name ?? `App ${toast.game.appid}`}</b>
                                </span>
                                <Button type="button" size="sm" variant="ghost" onClick={() => void undo()}>
                                    <Undo2 aria-hidden /> Deshacer
                                </Button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    )
}

/** Wishlist vacía (cómo se llena y dos acciones; sin Steam, conectarlo) o filtro sin resultados (neutro, qué pasa y «Ver todos»). */
function Empty({
    filter,
    query,
    games,
    total,
    steamLinked,
    onAll,
    onSynced,
}: {
    filter: WishlistFilter
    query: string
    games: WishlistGame[]
    total: number
    steamLinked: boolean | null
    onAll: () => void
    onSynced: () => void
}) {
    if (total === 0) {
        if (steamLinked === false) return <SteamEmpty linked={false} what="tu wishlist" search />
        return (
            <EmptyState
                size="page"
                tone="st-todos"
                icon={<Heart />}
                title="Tu wishlist está vacía"
                action={
                    <>
                        <Button variant="secondary" onClick={openGameSearch}>
                            <Search aria-hidden /> Buscar un juego
                        </Button>
                        <SyncButton label="Sincronizar con Steam" variant="secondary" onSynced={onSynced} />
                    </>
                }
            >
                Se importa de Steam cada día (con el perfil público). También puedes añadir juegos desde el buscador.
            </EmptyState>
        )
    }
    if (query.trim()) {
        return (
            <EmptyState
                tone="neutral"
                icon={<Search aria-hidden />}
                title="Nada con ese nombre"
                className="wl-swap"
                action={
                    <>
                        <Button variant="secondary" onClick={onAll}>
                            Ver todos (<AnimatedCount value={total} />)
                        </Button>
                        <Button variant="secondary" onClick={openGameSearch}>
                            <Search aria-hidden /> Buscarlo para añadirlo
                        </Button>
                    </>
                }
            >
                {filter === 'todos' ? 'Ningún juego de tu wishlist se llama así.' : `Ninguno de este filtro se llama así.`}
            </EmptyState>
        )
    }
    const near = filter === 'minimo' ? closestToLow(games) : null
    const nearRule = near ? priceRule(near) : null
    const msg: Record<Exclude<WishlistFilter, 'todos'>, [string, string]> = {
        minimo: [
            'Ninguno en su mínimo histórico hoy',
            near && nearRule
                ? `El más cerca es ${near.name ?? `App ${near.appid}`}: ${formatPrice(near.price_final)}, ha llegado a ${formatPrice(nearRule.floor)}. Te avisamos cuando alguno llegue.`
                : 'Te avisamos cuando alguno llegue.',
        ],
        oferta: ['Ninguno en oferta ahora mismo', 'Steam suele hacer rebajas grandes en otoño e invierno.'],
        aviso: [
            'Ningún juego con aviso propio',
            'Por defecto te avisamos cuando un juego llega a su mínimo histórico. Pulsa la campana de un juego para poner un precio o un descuento.',
        ],
        pronto: ['Ningún juego por salir', 'Aquí salen los que aún no tienen precio en Steam.'],
    }
    if (filter === 'todos') return null
    const [title, text] = msg[filter]
    return (
        <EmptyState
            tone={filter === 'minimo' ? 'is-deal' : 'neutral'}
            icon={FILTER_ICONS[filter]}
            title={title}
            className="wl-swap"
            action={
                <Button variant="secondary" onClick={onAll}>
                    Ver todos (<AnimatedCount value={total} />)
                </Button>
            }
        >
            {text}
        </EmptyState>
    )
}
