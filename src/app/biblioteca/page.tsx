'use client'

import {
    Suspense,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
    type DragEvent as ReactDragEvent,
    type PointerEvent as ReactPointerEvent,
    type ReactNode,
} from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
    DndContext,
    KeyboardSensor,
    PointerSensor,
    closestCenter,
    useSensor,
    useSensors,
    type DragEndEvent,
} from '@dnd-kit/core'
import {
    SortableContext,
    rectSortingStrategy,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
    AlertTriangle,
    ArrowRight,
    Check,
    Clock,
    FilterX,
    GripVertical,
    Heart,
    Hourglass,
    Inbox,
    LayoutGrid,
    Library,
    List,
    Minus,
    Pin,
    Plus,
    Rows2,
    Search,
    ShoppingCart,
    SlidersHorizontal,
    Star,
    Undo2,
    Users,
    X,
} from 'lucide-react'
import { safeGetSession, supabase } from '@/lib/supabase/client'
import { loadSteamLinked } from '@/lib/steam-link'
import { libraryEmpty, type LibraryEmpty } from '@/lib/empty-states'
import EmptyState from '@/components/EmptyState'
import SteamEmpty from '@/components/SteamEmpty'
import {
    DEFAULT_PLAYING_LIMIT,
    STATUS_LABELS,
    completeGames,
    formatHours,
    getLibraryHome,
    getPlayingLimit,
    loadLibrary,
    reorderBacklog,
    restoreGames,
    setGameMark,
    setGamesStatus,
    setInBacklog,
    setLibraryHome,
    setPlayingLimit,
    statusSnapshot,
    suggestedCompletionDate,
    type GameMark,
    type GameStatus,
    type LibraryGame,
    type StatusSnapshot,
} from '@/lib/tracker'
import { rowChange, statusPatch } from '@/lib/library-motion'
import {
    ACHIEVEMENT_FILTER_LABELS,
    DURATION_FILTER_LABELS,
    LIBRARY_TABS,
    LIBRARY_VIEWS,
    MARK_FILTER_LABELS,
    NO_FILTERS,
    OWN_FILTER_LABELS,
    SORT_LABELS,
    achievementPercent,
    estimatedMinutes,
    filterOptions,
    hasFilters,
    inBacklog,
    inTab,
    matchesFilters,
    moveInOrder,
    sameHome,
    sortGames,
    sortsFor,
    type AchievementFilter,
    type DurationFilter,
    type LibraryFilters,
    type LibraryHome,
    type LibraryTab,
    type LibraryView,
    type MarkFilter,
    type OwnFilter,
    type SortKey,
} from '@/lib/library'
import { metacriticScore, ratingTier } from '@/lib/scores'
import { isPerfect } from '@/lib/tracker-rules'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import SkeletonSwap from '@/components/SkeletonSwap'
import { Skeleton, SkeletonZone } from '@/components/ui/skeleton'
import { RowSkeleton } from '@/components/skeletons'
import KeyboardList from '@/components/KeyboardList'
import GameCover from '@/components/tracker/GameCover'
import GameMenu, { type GameMenuAct } from '@/components/tracker/GameMenu'
import AnimatedCount from '@/components/AnimatedCount'
import Segmented from '@/components/Segmented'
import { TrayFly, type TrayFlight } from './bandeja/TrayParts'
import { openGameSearch } from '@/components/tracker/GameSearch'
import SearchShortcut from '@/components/tracker/SearchShortcut'
import { BacklogBadge, LIST_ICONS, MarkFlags, StatusChip, listClass } from '@/components/tracker/status'
import { PriceTag } from '@/components/wishlist/PriceInfo'
import { formatPrice, isAtHistoricalLow } from '@/lib/wishlist'
import ListTiles, { type ListTileCover } from '@/components/tracker/ListTiles'
import Carousel from '@/components/dashboard/Carousel'
import '@/components/wishlist/wishlist.css'
import './biblioteca.css'

const PAGE = 60
const VIEW_KEY = 'hubgames:biblioteca-vista'
/** «Todos»: por listas (un carrusel por lista) o todo junto. */
const TODOS_KEY = 'hubgames:biblioteca-todos'
const ALL = 'all'
/** Tinte de la fila antes de salir, aviso de Deshacer, vuelo al raíl y lo que dura la salida (deslizar + plegar). */
const TINT_MS = 200
const TOAST_MS = 5000
const FLY_MS = 440
const LEAVE_MS = { lista: 460, cuadricula: 200, compacta: 200 } as const
const EASE_OUT = [0.22, 1, 0.36, 1] as const

/** Donde se escribe o hay un diálogo abierto, Ctrl + Z es de ese sitio. */
function ownsKeys(el: Element | null): boolean {
    return !!el?.closest('input:not([type="checkbox"]), textarea, select, [contenteditable="true"], [role="dialog"]')
}

type Mark = GameMark

/** Lo que acaba de cambiar en una fila: su chip, una marca que se enciende o se quita, o que vuelve (Deshacer o error). */
interface Fresh {
    status?: boolean
    lit?: Mark
    leaving?: Mark
    back?: boolean
}

/** Fila que ya no está en la lista pero se sigue pintando mientras sale y se pliega (o se funde, en la rejilla). */
interface Ghost {
    key: number
    game: LibraryGame
    /** Fila tras la que iba (null = la primera). */
    anchor: number | null
    height: number
}

/** Un cambio guardado al momento: lo necesario para deshacerlo o devolverlo si falla. */
interface LibAction {
    id: number
    game: LibraryGame
    snapshot: StatusSnapshot
    write: Promise<void>
    undone: boolean
}

interface LibToastData {
    id: number
    name: string
    status: GameStatus | null
    /** Sin estado: la marca que se ha quitado y ha sacado al juego de su lista. */
    left: 'favorito' | 'sin_final' | 'pendiente' | null
}

const MARK_LIST: Record<Mark, 'favorito' | 'sin_final'> = { favorite: 'favorito', endless: 'sin_final' }

const TAB_LABELS: Record<LibraryTab, string> = {
    todos: 'Todos',
    jugando: 'Jugando',
    pendiente: 'Pendientes',
    pausado: 'Pausados',
    rejugable: 'Rejugables',
    completado: 'Completados',
    abandonado: 'Abandonados',
    ya_jugado: 'Ya jugados',
    descartado: 'Descartados',
    otros: 'Otros',
    favorito: 'Favoritos',
    sin_final: 'Sin final',
    bandeja: 'Bandeja',
}

const TAB_HINTS: Record<LibraryTab, string> = {
    todos: 'Todos tus juegos clasificados, menos los descartados y los de «Otros»',
    jugando: 'Lo que juegas ahora',
    pendiente: 'Para jugar más adelante, comprados o no',
    pausado: 'En pausa por un tiempo',
    rejugable: 'Juegos vivos a los que vuelves de vez en cuando a echar una partida, sin un final que perseguir',
    completado: 'Terminados',
    abandonado: 'Empezados y dejados',
    ya_jugado: 'Jugados antes o sin seguimiento: ni completados ni abandonados',
    descartado: 'Los tienes, pero no te interesan',
    otros: 'Lo que no encaja en ninguna lista: software, demos, betas, bandas sonoras...',
    favorito: 'Tus favoritos, estén en la lista que estén',
    sin_final: 'Juegos que no se terminan: se juegan. Estén en la lista que estén',
    bandeja: 'Sin clasificar: decide a qué lista va cada uno',
}

/** Las fichas de listas, en el orden de la rejilla (6 × 2). La bandeja va aparte, en la cabecera. */
const TILES: LibraryTab[] = ['todos', 'jugando', 'pendiente', 'pausado', 'rejugable', 'completado', 'abandonado', 'ya_jugado', 'descartado', 'otros', 'favorito', 'sin_final']

/** «Todos» por listas: un carrusel por cada una, en este orden (las vacías no salen). */
const SHELVES: LibraryTab[] = ['jugando', 'pendiente', 'pausado', 'rejugable', 'completado', 'favorito', 'abandonado', 'ya_jugado']
/** Juegos por carrusel; el resto, en «Ver todos». */
const SHELF_MAX = 30

const VIEW_LABELS: Record<LibraryView, string> = { cuadricula: 'Portadas', compacta: 'Compacta', lista: 'Lista' }
const VIEW_ICONS: Record<LibraryView, ReactNode> = { cuadricula: <LayoutGrid aria-hidden />, compacta: <Rows2 aria-hidden />, lista: <List aria-hidden /> }
const TODOS_MODES = ['listas', 'junto'] as const
type TodosMode = (typeof TODOS_MODES)[number]
const TODOS_LABELS: Record<TodosMode, string> = { listas: 'Por listas', junto: 'Todo junto' }
const OWN_FILTERS = Object.keys(OWN_FILTER_LABELS) as OwnFilter[]

function parseTab(value: string | null): LibraryTab | null {
    return LIBRARY_TABS.includes(value as LibraryTab) ? (value as LibraryTab) : null
}

function storedView(): LibraryView {
    const v = typeof window !== 'undefined' ? localStorage.getItem(VIEW_KEY) : null
    return LIBRARY_VIEWS.includes(v as LibraryView) ? (v as LibraryView) : 'cuadricula'
}

/** «hoy», «ayer», «hace 3 días», «hace 2 meses»… */
function lastPlayed(iso: string | null, now: number = Date.now()): string {
    if (!iso) return 'Sin jugar'
    const days = Math.max(0, Math.floor((now - Date.parse(iso)) / 86_400_000))
    if (days === 0) return 'Hoy'
    if (days === 1) return 'Ayer'
    if (days < 30) return `Hace ${days} días`
    const months = Math.round(days / 30)
    if (months < 12) return `Hace ${months} ${months === 1 ? 'mes' : 'meses'}`
    const years = Math.round(days / 365)
    return `Hace ${years} ${years === 1 ? 'año' : 'años'}`
}

/** Lo que cuenta cada carrusel de «Todos» junto a su nombre. */
function shelfNote(tab: LibraryTab, list: LibraryGame[], limit: number): string | null {
    const sum = (f: (g: LibraryGame) => number | null) => list.reduce((a, g) => a + (f(g) ?? 0), 0)
    switch (tab) {
        case 'jugando':
            return `${list.length} de ${limit} a la vez`
        case 'pendiente': {
            const minutes = sum((g) => (g.endless ? null : estimatedMinutes(g)))
            return minutes > 0 ? `en tu orden · ${formatHours(minutes)} de historia por delante` : 'en tu orden'
        }
        case 'pausado': {
            const oldest = list.reduce<string | null>((a, g) => (g.rtime_last_played && (!a || g.rtime_last_played < a) ? g.rtime_last_played : a), null)
            return oldest ? `el más olvidado, ${lastPlayed(oldest).toLowerCase()}` : null
        }
        case 'rejugable':
            return `${formatHours(sum((g) => g.playtime_forever))} entre todos`
        case 'completado': {
            const year = String(new Date().getFullYear())
            const n = list.filter((g) => g.completed_at?.startsWith(year)).length
            return n > 0 ? `${n} este año` : null
        }
        case 'favorito':
            return 'estén en la lista que estén'
        default:
            return null
    }
}

/** Un filtro puesto, como ficha que se quita con un clic. */
function activeFilters(f: LibraryFilters): { key: keyof LibraryFilters; label: string }[] {
    const out: { key: keyof LibraryFilters; label: string }[] = []
    if (f.own !== 'todos') out.push({ key: 'own', label: OWN_FILTER_LABELS[f.own] })
    if (f.genre) out.push({ key: 'genre', label: f.genre })
    if (f.completedYear !== null) out.push({ key: 'completedYear', label: `Completados en ${f.completedYear}` })
    if (f.minRating !== null) out.push({ key: 'minRating', label: `Nota ${f.minRating} o más` })
    if (f.achievements !== 'todos') out.push({ key: 'achievements', label: ACHIEVEMENT_FILTER_LABELS[f.achievements] })
    if (f.duration !== 'todas') out.push({ key: 'duration', label: DURATION_FILTER_LABELS[f.duration] })
    if (f.marks !== 'todas') out.push({ key: 'marks', label: MARK_FILTER_LABELS[f.marks] })
    return out
}

/**
 * Esqueleto de la biblioteca: cabecera, raíl con sus listas (fijas: solo faltan los contadores), cabecera de la lista
 * (de verdad si viene en la URL), filtros y filas. Lo usan el `Suspense` de `useSearchParams` y la carga de datos.
 */
function LibrarySkeleton({ tab }: { tab?: LibraryTab | null }) {
    return (
        <SkeletonZone label="Cargando la biblioteca">
            <div className="biblioteca">
                <header className="page-head">
                    <div>
                        <h1 className="page-title">Biblioteca</h1>
                        <p className="page-subtitle">
                            <Skeleton shape="text" w="34ch" />
                        </p>
                    </div>
                    <div className="lib-head-actions">
                        <Skeleton w={190} h={40} style={{ borderRadius: 'var(--radius-sm)' }} />
                        <Skeleton w={118} h={40} style={{ borderRadius: 'var(--radius-sm)' }} />
                    </div>
                </header>
                <div className="list-tiles lib-tiles" aria-hidden>
                    <ul className="list-tiles__grid">
                        {TILES.map((t) => (
                            <li key={t}>
                                <Skeleton className="lib-tiles__skeleton" />
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="lib-layout">
                    <section className={`lib-main${tab ? ` ${listClass(tab)}` : ''}`}>
                        <div className="lib-listhead">
                            <div className="lib-listhead__text">
                                <h2>
                                    <span className="lib-listhead__dot" aria-hidden />
                                    {tab ? TAB_LABELS[tab] : <Skeleton shape="text" w="9ch" />}
                                </h2>
                                <p>{tab ? TAB_HINTS[tab] : <Skeleton shape="text" w="30ch" />}</p>
                            </div>
                        </div>
                        <div className="lib-tools" aria-hidden>
                            <Skeleton w={96} h={34} style={{ borderRadius: 999 }} />
                            <span className="lib-tools__sp" />
                            <Skeleton w={150} h={34} style={{ borderRadius: 999 }} />
                            <Skeleton w={260} h={34} style={{ borderRadius: 999 }} />
                        </div>
                        <ul className="hg-rows lib-list">
                            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                                <RowSkeleton key={i} i={i} className="lib-row" />
                            ))}
                        </ul>
                    </section>
                </div>
            </div>
        </SkeletonZone>
    )
}

export default function BibliotecaPage() {
    return (
        <Suspense fallback={<SkeletonSwap skeleton={<LibrarySkeleton />} />}>
            <Biblioteca />
        </Suspense>
    )
}

function Biblioteca() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const param = parseTab(searchParams.get('estado'))

    const [userId, setUserId] = useState<string | null>(null)
    const [games, setGames] = useState<LibraryGame[] | null>(null)
    // undefined = cargando; null = sin lista de inicio.
    const [home, setHome] = useState<LibraryHome | null | undefined>(undefined)
    const [limit, setLimit] = useState(DEFAULT_PLAYING_LIMIT)
    // Solo se pinta en el cliente (antes sale el esqueleto), así que se puede leer localStorage al iniciar.
    const [view, setView] = useState<LibraryView>(storedView)
    // «Todos»: por listas (un carrusel por lista, por defecto) o todo junto, con filtros y orden.
    const [todosMode, setTodosMode] = useState<TodosMode>(() =>
        typeof window !== 'undefined' && localStorage.getItem(TODOS_KEY) === 'junto' ? 'junto' : 'listas',
    )
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [appliedTab, setAppliedTab] = useState<LibraryTab | null>(null)
    const [sort, setSort] = useState<SortKey>('nombre')
    const [filters, setFilters] = useState<LibraryFilters>(NO_FILTERS)
    const [visible, setVisible] = useState(PAGE)
    const [error, setError] = useState('')
    const [savingHome, setSavingHome] = useState(false)
    // Solo para el vacío sin juegos: «Conectar con Steam» o «Sincronizar».
    const [steamLinked, setSteamLinked] = useState<boolean | null>(null)
    // Movimiento: filas que salen, tinte antes de salir, lo recién cambiado, contadores que esperan al vuelo, vuelos,
    // aviso de Deshacer, anuncio para lectores de pantalla y tarjetas que se mueven en la rejilla.
    const reduce = useReducedMotion()
    const [ghosts, setGhosts] = useState<Ghost[]>([])
    const [tint, setTint] = useState<Record<number, GameStatus>>({})
    const [fresh, setFresh] = useState<Record<number, Fresh>>({})
    const [held, setHeld] = useState<Partial<Record<LibraryTab, number>>>({})
    const [flights, setFlights] = useState<TrayFlight[]>([])
    const [toast, setToast] = useState<LibToastData | null>(null)
    const [announce, setAnnounce] = useState('')
    const [shift, setShift] = useState<number | null>(null)
    const [focusIndex, setFocusIndex] = useState<number | null>(null)
    // Tras cambiar de lista o de vista, el contenido entra con un fundido (al llegar, viene del esqueleto: sin él).
    const [switched, setSwitched] = useState(false)
    const lastAction = useRef<LibAction | null>(null)
    const seq = useRef(0)
    const railRef = useRef<HTMLDivElement>(null)
    // Tras arrastrar un pendiente, el clic que llega al soltar no abre su ficha.
    const dragged = useRef(false)

    useEffect(() => {
        safeGetSession().then(({ data: { session } }) => {
            if (!session) {
                router.push('/login')
                return
            }
            setUserId(session.user.id)
            getPlayingLimit(session.user.id).then(setLimit)
            getLibraryHome(session.user.id)
                .then(setHome)
                .catch(() => setHome(null))
            loadLibrary()
                .then(setGames)
                .catch((e: Error) => {
                    setError(e.message)
                    setGames([])
                })
            loadSteamLinked(supabase).then(setSteamLinked)
        })
    }, [router])

    const reload = () => {
        loadLibrary()
            .then(setGames)
            .catch(() => {})
    }

    // La bandeja tiene su propia página (/biblioteca/bandeja): ?estado=bandeja lleva allí.
    useEffect(() => {
        if (param === 'bandeja') router.replace('/biblioteca/bandeja')
    }, [param, router])

    // Sin ?estado= se abre la lista de inicio (📌) o, si no hay, "Todos". La bandeja no puede ser lista de inicio.
    const homeTab = home?.tab === 'bandeja' ? null : home?.tab
    const tab: LibraryTab = (param === 'bandeja' ? null : param) ?? homeTab ?? 'todos'

    // Al cambiar de lista (también con atrás/adelante): la de inicio abre con su orden, filtros y vista; el resto, con
    // su orden por defecto y sin filtros.
    if (home !== undefined && appliedTab !== tab) {
        if (appliedTab !== null) setSwitched(true)
        setAppliedTab(tab)
        setVisible(PAGE)
        if (home && home.tab === tab) {
            setSort(home.sort)
            setFilters(home.filters)
            if (home.view === 'listas') setTodosMode('listas')
            else {
                setView(home.view)
                if (tab === 'todos') setTodosMode('junto')
            }
        } else {
            setSort(sortsFor(tab)[0])
            setFilters(NO_FILTERS)
        }
    }

    const counts = useMemo(() => {
        const out = Object.fromEntries(LIBRARY_TABS.map((t) => [t, 0])) as Record<LibraryTab, number>
        let unowned = 0
        for (const g of games ?? []) {
            for (const t of LIBRARY_TABS) if (inTab(g, t)) out[t]++
            if (!g.owned) unowned++
        }
        // "Todos" no enseña los descartados ni "Otros", pero también están clasificados.
        return { ...out, unowned, classified: out.todos + out.descartado + out.otros }
    }, [games])

    const inList = useMemo(() => (games ?? []).filter((g) => inTab(g, tab)), [games, tab])
    const options = useMemo(() => filterOptions(inList), [inList])
    const mixedOwnership = inList.some((g) => !g.owned || g.steam_source === 'family')
    const list = useMemo(() => sortGames(inList.filter((g) => matchesFilters(g, filters)), sort), [inList, filters, sort])
    const shown = list.slice(0, visible)
    const canDrag = tab === 'pendiente' && sort === 'manual' && !hasFilters(filters)
    // En Pendientes, el chip distingue los añadidos con su estado (#140) de los que están en estado Pendiente.
    const showStatus = tab === 'todos' || tab === 'favorito' || tab === 'sin_final' || (tab === 'pendiente' && inList.some((g) => g.status !== 'pendiente'))

    // «Todos» por listas: carruseles en vez de la lista, sin filtros ni orden.
    const overview = tab === 'todos' && todosMode === 'listas'
    const current: LibraryHome = { tab, sort, filters, view: overview ? 'listas' : view }

    // Las tres primeras portadas de cada lista (en su orden por defecto) para el abanico de su ficha.
    const covers = useMemo(() => {
        const out = {} as Record<LibraryTab, ListTileCover[]>
        for (const t of TILES) {
            out[t] = sortGames(
                (games ?? []).filter((g) => inTab(g, t)),
                sortsFor(t)[0],
            )
                .slice(0, 3)
                .map((g) => ({ appid: g.appid, name: g.name, headerImage: g.header_image }))
        }
        return out
    }, [games])
    const isHomeTab = home?.tab === tab
    const homeChanged = isHomeTab && home ? !sameHome(home, current) : false

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    )

    function changeTab(next: LibraryTab) {
        router.replace(`/biblioteca?estado=${next}`, { scroll: false })
    }

    function changeView(next: LibraryView) {
        if (next !== view) setSwitched(true)
        setView(next)
        localStorage.setItem(VIEW_KEY, next)
    }

    function changeTodosMode(next: TodosMode) {
        if (next !== todosMode) setSwitched(true)
        setTodosMode(next)
        localStorage.setItem(TODOS_KEY, next)
    }

    /** Desde un carrusel de «Todos»: abre esa lista y sube a su cabecera. */
    function openShelf(next: LibraryTab) {
        changeTab(next)
        railRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    }

    async function saveHome() {
        if (!userId) return
        setSavingHome(true)
        setError('')
        try {
            await setLibraryHome(userId, current)
            setHome(current)
        } catch (e) {
            setError(e instanceof Error ? e.message : 'No se pudo guardar la lista de inicio')
        } finally {
            setSavingHome(false)
        }
    }

    function patchGame(appid: number, patch: Partial<LibraryGame> | null) {
        setGames((list) =>
            (list ?? []).flatMap((g) => (g.appid !== appid ? [g] : patch === null ? [] : [{ ...g, ...patch }])),
        )
    }

    /** Ids de la lista visible para un conjunto de juegos (la de ahora o la de después de un cambio). */
    function visibleIds(list: LibraryGame[]): number[] {
        return sortGames(
            list.filter((g) => inTab(g, tab) && matchesFilters(g, filters)),
            sort,
        )
            .slice(0, visible)
            .map((g) => g.appid)
    }

    const countIn = (list: LibraryGame[], t: LibraryTab) => list.filter((g) => inTab(g, t)).length

    function markFresh(appid: number, f: Fresh) {
        setFresh((m) => ({ ...m, [appid]: { ...m[appid], ...f } }))
        setTimeout(
            () =>
                setFresh((m) => {
                    const next = { ...m }
                    delete next[appid]
                    return next
                }),
            1300,
        )
    }

    function untint(appid: number) {
        setTint((t) => {
            const rest = { ...t }
            delete rest[appid]
            return rest
        })
    }

    /** Ficha con el icono de la lista que vuela de la fila a su ficha de lista (o a la bandeja). En móvil, solo si se ve. */
    function launchFlight(row: Element, dest: GameStatus): boolean {
        const rail = railRef.current?.querySelector('.list-tiles__grid')
        const target =
            dest === 'bandeja'
                ? document.querySelector('.lib-tray[data-list="bandeja"] b')
                : rail?.querySelector(`[data-list="${dest}"] .list-tile__n`)
        if (reduce || !rail || !target) return false
        const a = row.getBoundingClientRect()
        const b = target.getBoundingClientRect()
        const r = dest === 'bandeja' ? b : rail.getBoundingClientRect()
        const seen = b.width > 0 && b.left >= r.left - 1 && b.right <= r.right + 1 && b.top >= 0 && b.bottom <= window.innerHeight
        if (!seen) return false
        const flight: TrayFlight = {
            id: ++seq.current,
            status: dest,
            count: 1,
            from: { x: a.left + 10, y: a.top + a.height / 2 - 14 },
            to: { x: b.left + b.width / 2 - 14, y: b.top + b.height / 2 - 14 },
        }
        setFlights((f) => [...f, flight])
        return true
    }

    const endFlight = useCallback((id: number) => setFlights((f) => f.filter((x) => x.id !== id)), [])

    /**
     * Aplica un cambio con movimiento: si la fila sale de la lista, se tiñe de su destino (al cambiar de estado), sale, se
     * pliega y una ficha vuela al raíl; si cambia de puesto, se pliega en el viejo y vuelve a entrar en el nuevo; si se
     * queda, su chip o su marca reaccionan. `next = null`: el juego sale de la biblioteca (quitar de Pendientes).
     */
    function applyChange(game: LibraryGame, next: LibraryGame | null, opts: { action?: LibAction; dest?: GameStatus; mark?: { mark: Mark; on: boolean } } = {}) {
        if (!games) return
        const all = games
        const appid = game.appid
        const swapIn = (list: LibraryGame[]) => list.flatMap((g) => (g.appid !== appid ? [g] : next ? [next] : []))
        const before = visibleIds(all)
        const change = rowChange(before, visibleIds(swapIn(all)), appid)
        const commit = () => setGames((list) => swapIn(list ?? []))
        const react = () => {
            if (opts.dest) markFresh(appid, { status: true })
            if (opts.mark) markFresh(appid, opts.mark.on ? { lit: opts.mark.mark } : { leaving: opts.mark.mark })
        }
        if (reduce || change.kind === 'stay' || change.kind === 'none') {
            commit()
            if (change.kind === 'leave') setFocusIndex(change.index)
            else if (!reduce) react()
            return
        }
        const rowEl = () => document.querySelector(`.lib-list > li[data-appid="${appid}"]:not(.lib-ghost)`)
        const leaveFrom = (from: number, shown: LibraryGame) => {
            const ghost: Ghost = { key: ++seq.current, game: shown, anchor: from > 0 ? before[from - 1] : null, height: rowEl()?.getBoundingClientRect().height ?? 68 }
            const grid = view === 'cuadricula'
            setGhosts((list) => [...list, ghost])
            setTimeout(() => {
                setGhosts((list) => list.filter((x) => x.key !== ghost.key))
                if (grid) {
                    setShift(from)
                    setTimeout(() => setShift(null), 200)
                }
            }, LEAVE_MS[view])
        }
        if (change.kind === 'move') {
            leaveFrom(change.from, game)
            commit()
            react()
            markFresh(appid, { back: true })
            return
        }
        const dest = opts.dest
        const go = () => {
            untint(appid)
            if (opts.action?.undone) return
            const el = rowEl()
            const active = document.activeElement
            const hadFocus = !active || active === document.body || !!el?.contains(active) || !!active.closest('.game-menu')
            if (dest && el && launchFlight(el, dest)) {
                setHeld({ [dest]: countIn(all, dest) })
                setTimeout(() => setHeld({}), FLY_MS)
            }
            leaveFrom(change.index, next ?? game)
            commit()
            if (hadFocus) setFocusIndex(change.index)
        }
        if (dest) {
            setTint((t) => ({ ...t, [appid]: dest }))
            setTimeout(go, TINT_MS)
        } else go()
    }

    /** Estado o marca desde el menú: se guarda al momento, con «Deshacer» 5 s; si falla, el juego vuelve. */
    function act(game: LibraryGame, a: GameMenuAct) {
        if (!games) return
        const name = game.name ?? `App ${game.appid}`
        const patch: Partial<LibraryGame> =
            a.kind === 'status'
                ? statusPatch(game, a.status, new Date().toISOString(), suggestedCompletionDate(game)?.date ?? null)
                : a.kind === 'backlog'
                  ? { in_backlog: a.on, ...(a.on && { backlog_position: null, in_backlog_at: new Date().toISOString() }) }
                  : { [a.mark]: a.on }
        const write =
            a.kind === 'status'
                ? a.status === 'completado'
                    ? completeGames([game])
                    : setGamesStatus([game.appid], a.status)
                : a.kind === 'backlog'
                  ? setInBacklog(game.appid, a.on)
                  : setGameMark(game.appid, a.mark, a.on)
        const action: LibAction = { id: ++seq.current, game, snapshot: statusSnapshot(game), write, undone: false }
        const next = { ...game, ...patch }
        lastAction.current = action
        setError('')
        if (a.kind === 'status') {
            setAnnounce(`${name} pasa a ${TAB_LABELS[a.status]}`)
            setToast({ id: action.id, name, status: a.status, left: null })
        } else {
            const list = a.kind === 'backlog' ? 'pendiente' : MARK_LIST[a.mark]
            const leaves = visibleIds(games).includes(game.appid) && !visibleIds(games.map((g) => (g.appid === game.appid ? next : g))).includes(game.appid)
            setAnnounce(`${name}: ${a.on ? 'añadido a' : 'quitado de'} ${TAB_LABELS[list]}`)
            setToast(leaves ? { id: action.id, name, status: null, left: list } : null)
            if (!leaves) lastAction.current = null
        }
        write.catch((e: unknown) => {
            if (action.undone) return
            action.undone = true
            bringBack(action)
            setError(e instanceof Error ? e.message : 'No se pudo guardar')
            if (lastAction.current === action) {
                lastAction.current = null
                setToast(null)
            }
        })
        applyChange(
            game,
            next,
            a.kind === 'status' ? { action, dest: a.status } : a.kind === 'backlog' ? { action } : { action, mark: { mark: a.mark, on: a.on } },
        )
    }

    /** Devuelve el juego como estaba (Deshacer o error): vuelve a su sitio con el cursor encendido un instante. */
    function bringBack(action: LibAction) {
        const appid = action.game.appid
        untint(appid)
        setGames((list) => (list ?? []).map((g) => (g.appid === appid ? action.game : g)))
        if (!reduce) markFresh(appid, { back: true })
        setAnnounce(`${action.game.name ?? 'El juego'} vuelve a ${TAB_LABELS[action.game.status]}`)
    }

    async function undo() {
        const action = lastAction.current
        if (!action || action.undone) return
        action.undone = true
        lastAction.current = null
        setToast(null)
        bringBack(action)
        try {
            await action.write.catch(() => undefined)
            await restoreGames([action.snapshot])
        } catch (e) {
            setError(`No se pudo deshacer: ${e instanceof Error ? e.message : 'error al guardar'}`)
        }
    }

    // El aviso de Deshacer dura 5 s; al irse, ya no se puede deshacer.
    useEffect(() => {
        if (!toast) return
        const t = setTimeout(() => {
            setToast(null)
            if (lastAction.current?.id === toast.id) lastAction.current = null
        }, TOAST_MS)
        return () => clearTimeout(t)
    }, [toast])

    // Ctrl + Z deshace el último cambio (salvo donde se escribe o con un diálogo abierto).
    const undoRef = useRef(undo)
    useEffect(() => {
        undoRef.current = undo
    })
    useEffect(() => {
        function onKey(e: globalThis.KeyboardEvent) {
            if (e.defaultPrevented || ownsKeys(document.activeElement)) return
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && lastAction.current) {
                e.preventDefault()
                void undoRef.current()
            }
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
    }, [])

    // Si la fila que tenía el foco sale de la lista, el foco pasa a la que ocupa su sitio (o a la última).
    useEffect(() => {
        if (focusIndex === null) return
        const links = document.querySelectorAll<HTMLElement>('.lib-list > li:not(.lib-ghost) [data-row-link]')
        links[Math.min(focusIndex, links.length - 1)]?.focus({ preventScroll: true })
        setFocusIndex(null)
    }, [focusIndex, games])

    // En la tira de fichas del móvil (se desliza en horizontal), la lista abierta siempre a la vista.
    const ready = games !== null
    useEffect(() => {
        const rail = railRef.current?.querySelector<HTMLElement>('.list-tiles__grid')
        if (!rail || rail.scrollWidth <= rail.clientWidth + 1) return
        const item = rail.querySelector<HTMLElement>('[aria-current="page"]')?.parentElement
        if (!item) return
        const left = item.offsetLeft - rail.offsetLeft
        const right = left + item.offsetWidth
        if (left < rail.scrollLeft || right > rail.scrollLeft + rail.clientWidth) {
            rail.scrollTo({ left: Math.max(0, left - 16), behavior: reduce ? 'auto' : 'smooth' })
        }
    }, [tab, reduce, ready])

    /** Guarda el orden completo de pendientes; si falla, vuelve al anterior. */
    async function onDragEnd({ active, over }: DragEndEvent) {
        setTimeout(() => {
            dragged.current = false
        }, 0)
        if (!games || !over || active.id === over.id) return
        const order = moveInOrder(list.map((g) => g.appid), Number(active.id), Number(over.id))
        const position = new Map(order.map((appid, i) => [appid, i + 1]))
        const previous = games
        setGames(games.map((g) => (position.has(g.appid) ? { ...g, backlog_position: position.get(g.appid)! } : g)))
        setError('')
        try {
            await reorderBacklog(order)
        } catch (e) {
            setGames(previous)
            setError(e instanceof Error ? e.message : 'No se pudo guardar el orden')
        }
    }

    async function changeLimit(next: number) {
        if (!userId || next < 1 || next > 20) return
        const previous = limit
        setLimit(next)
        try {
            await setPlayingLimit(userId, next)
        } catch (e) {
            setLimit(previous)
            setError(e instanceof Error ? e.message : 'No se pudo guardar el límite')
        }
    }

    const skeleton = <LibrarySkeleton tab={param} />
    if (!games || home === undefined) return <SkeletonSwap skeleton={skeleton} />

    const overLimit = counts.jugando > limit
    const chips = activeFilters(filters)
    const clearFilter = (key: keyof LibraryFilters) => setFilters((f) => ({ ...f, [key]: NO_FILTERS[key] }))
    const MarkIcon = (t: 'favorito' | 'sin_final') => {
        const Icon = LIST_ICONS[t]
        return <Icon aria-hidden />
    }

    return (
        <SkeletonSwap skeleton={skeleton}>
            <div className="biblioteca">
                <header className="page-head">
                    <div>
                        <h1 className="page-title">Biblioteca</h1>
                        <p className="page-subtitle">
                            <AnimatedCount value={counts.classified} /> {counts.classified === 1 ? 'juego clasificado' : 'juegos clasificados'}
                            {counts.jugando > 0 && (
                                <>
                                    {' · '}
                                    <AnimatedCount value={counts.jugando} /> en curso
                                </>
                            )}
                            {counts.unowned > 0 && (
                                <>
                                    {' · '}
                                    <AnimatedCount value={counts.unowned} /> {counts.unowned === 1 ? 'pendiente' : 'pendientes'} sin comprar
                                </>
                            )}
                        </p>
                    </div>
                    <div className="lib-head-actions">
                        <Button variant="secondary" className="lib-search" onClick={openGameSearch} aria-keyshortcuts="Control+K">
                            <Search aria-hidden /> <span className="lib-search__label">Buscar juego</span> <SearchShortcut className="hg-kbd lib-kbd" />
                        </Button>
                        {counts.bandeja > 0 && (
                            <Link href="/biblioteca/bandeja" className="lib-tray" data-list="bandeja">
                                <Inbox aria-hidden />
                                <span>
                                    <b>
                                        <AnimatedCount value={held.bandeja ?? counts.bandeja} />
                                    </b>{' '}
                                    en la bandeja
                                </span>
                                <span className="lib-tray__go">Clasificar</span>
                            </Link>
                        )}
                        <Button variant="secondary" asChild>
                            <Link href="/wishlist" aria-label="Wishlist">
                                <Heart aria-hidden /> <span className="lib-wish__label">Wishlist</span>
                            </Link>
                        </Button>
                    </div>
                </header>

                {error && (
                    <p className="alert alert--error" role="alert">
                        {error}
                    </p>
                )}

                <div ref={railRef} className="lib-lists">
                    <ListTiles
                        label="Listas"
                        className="lib-tiles"
                        items={TILES.map((t) => ({
                            key: t,
                            label: TAB_LABELS[t],
                            count: <AnimatedCount value={held[t] ?? counts[t]} />,
                            suffix: t === 'jugando' ? `/${limit}` : undefined,
                            icon: t === 'favorito' || t === 'sin_final' ? MarkIcon(t) : undefined,
                            covers: covers[t],
                            current: tab === t,
                            pinned: home?.tab === t,
                            over: t === 'jugando' && overLimit,
                            onSelect: () => changeTab(t),
                        }))}
                    />
                </div>

                <div className="lib-layout">
                    <section className={`lib-main ${listClass(tab)}`} aria-labelledby="lib-list-title">
                        <div className="lib-listhead">
                            <div key={`t-${tab}`} className={`lib-listhead__text${switched ? ' hg-swap-in' : ''}`}>
                                <h2 id="lib-list-title">
                                    {tab === 'favorito' || tab === 'sin_final' ? (
                                        <span className="lib-listhead__mark">{MarkIcon(tab)}</span>
                                    ) : (
                                        <span className="lib-listhead__dot" aria-hidden />
                                    )}
                                    {TAB_LABELS[tab]}
                                    <AnimatedCount value={counts[tab]} className="lib-listhead__count" />
                                </h2>
                                <p>
                                    {overview
                                        ? 'Toda tu biblioteca, lista a lista. Entra en una para ver todos sus juegos, filtrarlos y ordenarlos.'
                                        : TAB_HINTS[tab]}
                                </p>
                            </div>
                            <div className="lib-listhead__actions">
                                {tab === 'todos' && (
                                    <Segmented
                                        aria-label="Cómo ver todos tus juegos"
                                        value={todosMode}
                                        options={TODOS_MODES}
                                        labels={TODOS_LABELS}
                                        onChange={changeTodosMode}
                                    />
                                )}
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className={`lib-pin${isHomeTab ? ' is-pinned' : ''}`}
                                    onClick={saveHome}
                                    loading={savingHome}
                                    disabled={isHomeTab && !homeChanged}
                                    title="La biblioteca se abrirá aquí, con este orden, filtros y vista"
                                >
                                    <Pin aria-hidden />
                                    {isHomeTab ? (homeChanged ? 'Guardar en la de inicio' : 'Lista de inicio') : 'Fijar como inicio'}
                                </Button>
                            </div>
                        </div>

                        {tab === 'jugando' && (
                            <div className={`lib-limit ${overLimit ? 'is-over' : ''}`}>
                                {overLimit ? (
                                    <p>
                                        <AlertTriangle size={15} aria-hidden /> Tienes <AnimatedCount value={counts.jugando} /> juegos a la vez y tu límite es {limit}.
                                        ¿Pausas alguno?
                                    </p>
                                ) : (
                                    <p>
                                        <AnimatedCount value={counts.jugando} /> de {limit} juegos a la vez.
                                    </p>
                                )}
                                <div className="lib-limit__stepper" role="group" aria-label="Límite de juegos en Jugando">
                                    <Button type="button" size="icon" variant="ghost" onClick={() => changeLimit(limit - 1)} disabled={limit <= 1} aria-label="Bajar el límite">
                                        <Minus aria-hidden />
                                    </Button>
                                    <span aria-live="polite">Límite: {limit}</span>
                                    <Button type="button" size="icon" variant="ghost" onClick={() => changeLimit(limit + 1)} disabled={limit >= 20} aria-label="Subir el límite">
                                        <Plus aria-hidden />
                                    </Button>
                                </div>
                            </div>
                        )}

                        {!overview && (
                            <>
                                <div className="lib-tools">
                                    <button
                                        type="button"
                                        className={`lib-chip${filtersOpen ? ' is-on' : ''}`}
                                        aria-expanded={filtersOpen}
                                        aria-controls="lib-filters"
                                        onClick={() => setFiltersOpen((o) => !o)}
                                    >
                                        <SlidersHorizontal aria-hidden /> Filtros
                                        {chips.length > 0 && <span className="lib-chip__n">{chips.length}</span>}
                                    </button>
                                    {chips.map((c) => (
                                        <button
                                            key={c.key}
                                            type="button"
                                            className="lib-chip lib-chip--set"
                                            onClick={() => clearFilter(c.key)}
                                            aria-label={`Quitar el filtro ${c.label}`}
                                        >
                                            {c.label}
                                            <X aria-hidden />
                                        </button>
                                    ))}
                                    <span className="lib-tools__sp" />
                                    <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
                                        <SelectTrigger className="lib-select" aria-label="Ordenar">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {sortsFor(tab).map((s) => (
                                                <SelectItem key={s} value={s}>
                                                    {SORT_LABELS[s]}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <Segmented
                                        aria-label="Vista"
                                        className="lib-views"
                                        value={view}
                                        options={LIBRARY_VIEWS}
                                        labels={VIEW_LABELS}
                                        icons={VIEW_ICONS}
                                        onChange={changeView}
                                    />
                                </div>

                                <div id="lib-filters" className={`lib-filters${filtersOpen ? ' is-open' : ''}`} inert={!filtersOpen}>
                                    <div>
                                        <div className="lib-filters__in">
                                            {(mixedOwnership || filters.own !== 'todos') && (
                                                <FilterGroup
                                                    title="Compra"
                                                    value={filters.own}
                                                    options={OWN_FILTERS.map((k) => [k, OWN_FILTER_LABELS[k]])}
                                                    onChange={(own) => setFilters((f) => ({ ...f, own }))}
                                                />
                                            )}
                                            {options.genres.length > 0 && (
                                                <FilterGroup
                                                    title="Género"
                                                    value={filters.genre ?? ALL}
                                                    options={[[ALL, 'Todos'], ...options.genres.map((g): [string, string] => [g, g])]}
                                                    onChange={(v) => setFilters((f) => ({ ...f, genre: v === ALL ? null : v }))}
                                                />
                                            )}
                                            {options.years.length > 0 && (
                                                <FilterGroup
                                                    title="Completados en"
                                                    value={filters.completedYear === null ? ALL : String(filters.completedYear)}
                                                    options={[[ALL, 'Cualquier año'], ...options.years.map((y): [string, string] => [String(y), String(y)])]}
                                                    onChange={(v) => setFilters((f) => ({ ...f, completedYear: v === ALL ? null : Number(v) }))}
                                                />
                                            )}
                                            {(tab === 'completado' || tab === 'todos' || tab === 'abandonado' || tab === 'ya_jugado' || tab === 'favorito' || tab === 'sin_final') && (
                                                <FilterGroup
                                                    title="Tu nota"
                                                    value={filters.minRating === null ? ALL : String(filters.minRating)}
                                                    options={[[ALL, 'Cualquiera'], ...[9, 8, 7, 5].map((n): [string, string] => [String(n), `${n} o más`])]}
                                                    onChange={(v) => setFilters((f) => ({ ...f, minRating: v === ALL ? null : Number(v) }))}
                                                />
                                            )}
                                            <FilterGroup
                                                title="Duración"
                                                value={filters.duration}
                                                options={(Object.keys(DURATION_FILTER_LABELS) as DurationFilter[]).map((k) => [k, k === 'todas' ? 'Cualquiera' : DURATION_FILTER_LABELS[k]])}
                                                onChange={(duration) => setFilters((f) => ({ ...f, duration }))}
                                                hint="Duración de la historia según HowLongToBeat (o la mediana de SteamSpy si no hay dato)"
                                            />
                                            <FilterGroup
                                                title="Logros"
                                                value={filters.achievements}
                                                options={(Object.keys(ACHIEVEMENT_FILTER_LABELS) as AchievementFilter[]).map((k) => [
                                                    k,
                                                    k === 'todos' ? 'Cualquier %' : ACHIEVEMENT_FILTER_LABELS[k],
                                                ])}
                                                onChange={(achievements) => setFilters((f) => ({ ...f, achievements }))}
                                            />
                                            <FilterGroup
                                                title="Marcas"
                                                value={filters.marks}
                                                options={(Object.keys(MARK_FILTER_LABELS) as MarkFilter[]).map((k) => [k, k === 'todas' ? 'Todas' : MARK_FILTER_LABELS[k]])}
                                                onChange={(marks) => setFilters((f) => ({ ...f, marks }))}
                                            />
                                            <div className="lib-filters__foot">
                                                <span>
                                                    {list.length} de {inList.length} {inList.length === 1 ? 'juego' : 'juegos'}
                                                </span>
                                                {hasFilters(filters) && (
                                                    <Button type="button" size="sm" variant="ghost" onClick={() => setFilters(NO_FILTERS)}>
                                                        <X aria-hidden /> Quitar filtros
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}

                        {isHomeTab && (
                            <p className="lib-home-note">
                                <Pin size={14} aria-hidden />
                                {homeChanged
                                    ? 'Has cambiado el orden, los filtros o la vista de tu lista de inicio: guárdalos para que se abra así.'
                                    : 'La biblioteca se abre siempre aquí, con este orden, filtros y vista.'}
                            </p>
                        )}

                        {!overview && list.length > 0 && (
                            <p className="lib-note">
                                {tab === 'pendiente' && list.length > 1 && (
                                    <span>
                                        {canDrag
                                            ? 'Arrastra un juego para ordenar tus pendientes (en el móvil, desde su número): el primero es el siguiente al que jugarás.'
                                            : 'Para ordenar arrastrando, elige "Mi orden" y quita los filtros.'}
                                    </span>
                                )}
                                <span className="hg-keyhint">
                                    <kbd>↑</kbd> <kbd>↓</kbd> o <kbd>j</kbd> <kbd>k</kbd> para moverte · <kbd>Enter</kbd> abre la ficha
                                </span>
                            </p>
                        )}

                        {overview ? (
                            <div key="listas" className={`lib-swap${switched ? ' hg-swap-in' : ''}`}>
                                {counts.todos === 0 ? (
                                    <LibraryEmptyView
                                        empty={libraryEmpty('todos', counts, false)}
                                        linked={steamLinked}
                                        onTab={changeTab}
                                        onClear={() => setFilters(NO_FILTERS)}
                                        onSynced={reload}
                                    />
                                ) : (
                                    <LibraryShelves
                                        games={games}
                                        limit={limit}
                                        tint={tint}
                                        fresh={fresh}
                                        onTab={openShelf}
                                        onAct={act}
                                        onChange={(game, patch) => (patch === null ? applyChange(game, null) : patchGame(game.appid, patch))}
                                        onError={setError}
                                    />
                                )}
                            </div>
                        ) : (
                        <div
                            key={`${tab}-${view}`}
                            className={`lib-swap${switched ? ' hg-swap-in' : ''}`}
                            onClickCapture={(e) => {
                                if (!dragged.current) return
                                e.preventDefault()
                                e.stopPropagation()
                            }}
                        >
                        {list.length === 0 && ghosts.length === 0 ? (
                            <LibraryEmptyView
                                key={`${tab}-${hasFilters(filters) ? 'f' : ''}`}
                                empty={libraryEmpty(tab, counts, hasFilters(filters))}
                                linked={steamLinked}
                                onTab={changeTab}
                                onClear={() => setFilters(NO_FILTERS)}
                                onSynced={reload}
                            />
                        ) : (
                            <DndContext
                                sensors={sensors}
                                collisionDetection={closestCenter}
                                onDragStart={() => {
                                    dragged.current = true
                                }}
                                onDragEnd={onDragEnd}
                                onDragCancel={() => {
                                    setTimeout(() => {
                                        dragged.current = false
                                    }, 0)
                                }}
                            >
                                <SortableContext
                                    items={shown.map((g) => g.appid)}
                                    strategy={view === 'lista' ? verticalListSortingStrategy : rectSortingStrategy}
                                    disabled={!canDrag}
                                >
                                    <KeyboardList
                                        className={
                                            (view === 'cuadricula'
                                                ? 'lib-list lib-posters'
                                                : view === 'compacta'
                                                  ? 'lib-list lib-compact'
                                                  : `hg-rows lib-list lib-rows${showStatus ? ' has-status' : ''}`) + (canDrag ? ' can-drag' : '')
                                        }
                                        label={`Juegos: ${TAB_LABELS[tab]}`}
                                    >
                                        {withGhosts(shown, ghosts).map((item, i) =>
                                            item.ghost ? (
                                                <LibraryItemView
                                                    key={`ghost-${item.ghost.key}`}
                                                    game={item.ghost.game}
                                                    view={view}
                                                    metaTab={tab}
                                                    showStatus={showStatus}
                                                    showOwnership={tab === 'pendiente' || !item.ghost.game.owned}
                                                    backlogTab={tab === 'pendiente'}
                                                    ghostHeight={item.ghost.height}
                                                />
                                            ) : (
                                                <LibraryItem
                                                    key={item.game.appid}
                                                    game={item.game}
                                                    view={view}
                                                    metaTab={tab}
                                                    draggable={canDrag}
                                                    position={canDrag ? item.index + 1 : null}
                                                    showStatus={showStatus}
                                                    showOwnership={tab === 'pendiente' || !item.game.owned}
                                                    backlogTab={tab === 'pendiente'}
                                                    priority={item.index < 6}
                                                    tone={tint[item.game.appid] ?? null}
                                                    fresh={fresh[item.game.appid]}
                                                    shifted={shift !== null && i >= shift}
                                                    onAct={(a) => act(item.game, a)}
                                                    onChange={(patch) => (patch === null ? applyChange(item.game, null) : patchGame(item.game.appid, patch))}
                                                    onError={setError}
                                                />
                                            ),
                                        )}
                                    </KeyboardList>
                                </SortableContext>
                            </DndContext>
                        )}

                        </div>
                        )}

                        {!overview && list.length > visible && (
                            <div className="lib-more">
                                <Button variant="secondary" onClick={() => setVisible((v) => v + PAGE)}>
                                    Mostrar más ({list.length - visible})
                                </Button>
                            </div>
                        )}
                    </section>
                </div>

                <div className="tray-float">
                    <AnimatePresence>
                        {toast && (
                            <motion.div
                                key={toast.id}
                                className="tray-float__toast"
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0, transition: reduce ? { duration: 0 } : { duration: 0.2, ease: EASE_OUT } }}
                                exit={{ opacity: 0, y: 8, transition: reduce ? { duration: 0 } : { duration: 0.16, ease: 'easeIn' } }}
                            >
                                <LibToast toast={toast} onUndo={() => void undo()} />
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
                {flights.map((f) => (
                    <TrayFly key={f.id} flight={f} onDone={endFlight} />
                ))}
                <p className="sr-only" aria-live="polite">
                    {announce}
                </p>
            </div>
        </SkeletonSwap>
    )
}

type ListItem = { ghost: null; game: LibraryGame; index: number } | { ghost: Ghost; game: null; index: number }

/** La lista visible con las filas que están saliendo en su sitio (tras la fila que tenían encima). */
function withGhosts(shown: LibraryGame[], ghosts: Ghost[]): ListItem[] {
    if (ghosts.length === 0) return shown.map((game, index) => ({ ghost: null, game, index }))
    const ids = new Set(shown.map((g) => g.appid))
    const out: ListItem[] = []
    // La primera fila, o una cuya vecina también se ha ido: al principio.
    for (const ghost of ghosts) if (ghost.anchor === null || !ids.has(ghost.anchor)) out.push({ ghost, game: null, index: -1 })
    shown.forEach((game, index) => {
        out.push({ ghost: null, game, index })
        for (const ghost of ghosts) if (ghost.anchor === game.appid) out.push({ ghost, game: null, index: -1 })
    })
    return out
}

/** Aviso con «Deshacer» (y Ctrl + Z) durante 5 s, con el mismo aspecto que el de la bandeja. */
function LibToast({ toast, onUndo }: { toast: LibToastData; onUndo: () => void }) {
    return (
        <div className="tray-toast" role="status">
            <span className="tray-toast__text">
                <b>{toast.name}</b>
                {toast.status ? (
                    <>
                        <ArrowRight aria-hidden />
                        <StatusChip status={toast.status} />
                    </>
                ) : (
                    toast.left && <span>fuera de {TAB_LABELS[toast.left]}</span>
                )}
            </span>
            <Button type="button" size="sm" variant="ghost" className="tray-toast__undo" onClick={onUndo}>
                <Undo2 aria-hidden /> Deshacer <kbd className="hg-kbd">Ctrl + Z</kbd>
            </Button>
        </div>
    )
}

/** Vacío de la biblioteca: el de la lista (su icono y su color), el de los filtros (neutro), el de todo en la bandeja o el de Steam. */
function LibraryEmptyView({
    empty,
    linked,
    onTab,
    onClear,
    onSynced,
}: {
    empty: LibraryEmpty
    linked: boolean | null
    onTab: (tab: LibraryTab) => void
    onClear: () => void
    onSynced: () => void
}) {
    if (empty.kind === 'steam') return <SteamEmpty linked={linked} search onSynced={onSynced} />
    if (empty.kind === 'filters')
        return (
            <EmptyState
                tone="neutral"
                icon={<FilterX />}
                title="Ningún juego cumple los filtros"
                action={
                    <Button variant="secondary" size="sm" onClick={onClear}>
                        <X aria-hidden /> Quitar filtros
                    </Button>
                }
            >
                Sin filtros hay {empty.total} en esta lista.
            </EmptyState>
        )
    if (empty.kind === 'unclassified')
        return (
            <EmptyState
                size="page"
                tone={listClass('bandeja')}
                icon={<Inbox />}
                title="Aún no has clasificado ningún juego"
                action={
                    <Button asChild>
                        <Link href="/biblioteca/bandeja">
                            <Inbox aria-hidden /> Clasificar la bandeja
                        </Link>
                    </Button>
                }
            >
                Tienes {empty.tray} {empty.tray === 1 ? 'juego' : 'juegos'} en la bandeja. Un clic, o una tecla, y cada uno a su lista.
            </EmptyState>
        )
    const Icon = empty.tab === 'todos' ? Library : LIST_ICONS[empty.tab]
    const a = empty.action
    const action =
        a?.kind === 'tab' ? (
            <Button variant="secondary" size="sm" onClick={() => onTab(a.tab)}>
                Ver {TAB_LABELS[a.tab]} ({a.count})
            </Button>
        ) : a?.kind === 'tray' ? (
            <Button variant="secondary" size="sm" asChild>
                <Link href="/biblioteca/bandeja">
                    <Inbox aria-hidden /> Clasificar la bandeja ({a.count})
                </Link>
            </Button>
        ) : a?.kind === 'search' ? (
            <Button variant="secondary" size="sm" onClick={openGameSearch}>
                <Search aria-hidden /> Buscar un juego
            </Button>
        ) : undefined
    return (
        <EmptyState tone={listClass(empty.tab)} icon={<Icon />} title={`Nada en ${TAB_LABELS[empty.tab]}`} action={action}>
            {empty.text}
        </EmptyState>
    )
}

/** Un grupo del panel de filtros: su nombre y una ficha por opción (la elegida, invertida). */
function FilterGroup<T extends string>({
    title,
    value,
    options,
    onChange,
    hint,
}: {
    title: string
    value: T
    options: [T, string][]
    onChange: (v: T) => void
    hint?: string
}) {
    return (
        <div className="lib-fgroup" role="group" aria-label={title} title={hint}>
            <span className="lib-fgroup__title">{title}</span>
            <div className="lib-fgroup__opts">
                {options.map(([v, label]) => (
                    <button key={v} type="button" className="lib-chip" aria-pressed={v === value} onClick={() => onChange(v)}>
                        {label}
                    </button>
                ))}
            </div>
        </div>
    )
}

/**
 * «Todos» por listas: un carrusel por lista (el del Inicio: se agarra, sigue con inercia y se posa en una portada),
 * con su nombre, su número y un dato. El nombre o «Ver todos» abren la lista con sus filtros, orden y vistas.
 */
function LibraryShelves({
    games,
    limit,
    tint,
    fresh,
    onTab,
    onAct,
    onChange,
    onError,
}: {
    games: LibraryGame[]
    limit: number
    tint: Record<number, GameStatus>
    fresh: Record<number, Fresh>
    onTab: (tab: LibraryTab) => void
    onAct: (game: LibraryGame, act: GameMenuAct) => void
    onChange: (game: LibraryGame, patch: Partial<LibraryGame> | null) => void
    onError: (message: string) => void
}) {
    const shelves = SHELVES.map((tab) => ({ tab, list: sortGames(games.filter((g) => inTab(g, tab)), sortsFor(tab)[0]) })).filter((s) => s.list.length > 0)
    return (
        <div className="lib-shelves">
            {shelves.map(({ tab, list }) => {
                const note = shelfNote(tab, list, limit)
                const Mark = tab === 'favorito' || tab === 'sin_final' ? LIST_ICONS[tab] : null
                return (
                    <section key={tab} className={`lib-shelf ${listClass(tab)}`} aria-labelledby={`lib-shelf-${tab}`}>
                        <Carousel
                            label={`Juegos: ${TAB_LABELS[tab]}`}
                            className="lib-shelf__rail"
                            head={
                                <>
                                    <h3 id={`lib-shelf-${tab}`} className="lib-shelf__title">
                                        <button type="button" onClick={() => onTab(tab)}>
                                            {Mark ? <Mark className="lib-shelf__mark" aria-hidden /> : <span className="lib-shelf__dot" aria-hidden />}
                                            {TAB_LABELS[tab]}
                                            <ArrowRight className="lib-shelf__go" aria-hidden />
                                        </button>
                                    </h3>
                                    <span className="home-head__count">
                                        {tab === 'jugando' ? note : note ? `${list.length} · ${note}` : list.length}
                                    </span>
                                    <button type="button" className="home-head__more lib-shelf__more" onClick={() => onTab(tab)}>
                                        Ver todos
                                    </button>
                                </>
                            }
                        >
                            {list.slice(0, SHELF_MAX).map((g, i) => (
                                <LibraryItemView
                                    key={g.appid}
                                    tag="div"
                                    game={g}
                                    view="cuadricula"
                                    metaTab={tab}
                                    showStatus={tab === 'favorito' || tab === 'sin_final'}
                                    showOwnership={false}
                                    position={tab === 'pendiente' ? i + 1 : null}
                                    tone={tint[g.appid] ?? null}
                                    fresh={fresh[g.appid]}
                                    menu={<GameMenu game={g} onAct={(a) => onAct(g, a)} onChange={(patch) => onChange(g, patch)} onError={onError} />}
                                />
                            ))}
                        </Carousel>
                    </section>
                )
            })}
        </div>
    )
}

function LibraryItem({
    game,
    view,
    metaTab,
    draggable,
    position,
    showStatus,
    showOwnership,
    priority,
    tone,
    fresh,
    shifted,
    onAct,
    onChange,
    onError,
    backlogTab,
}: {
    game: LibraryGame
    view: LibraryView
    metaTab: LibraryTab
    draggable: boolean
    position: number | null
    showStatus: boolean
    showOwnership: boolean
    priority: boolean
    /** Lista de destino mientras la fila se tiñe antes de salir. */
    tone: GameStatus | null
    fresh: Fresh | undefined
    /** Tarjeta que se mueve a otro hueco de la rejilla (se funde). */
    shifted: boolean
    onAct: (act: GameMenuAct) => void
    onChange: (patch: Partial<LibraryGame> | null) => void
    onError: (message: string) => void
    backlogTab: boolean
}) {
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
        id: game.appid,
        disabled: !draggable,
    })
    const style: CSSProperties = { transform: CSS.Translate.toString(transform) ?? '', transition: transition ?? '' }

    return (
        <LibraryItemView
            game={game}
            view={view}
            metaTab={metaTab}
            showStatus={showStatus}
            showOwnership={showOwnership}
            priority={priority}
            nodeRef={setNodeRef}
            style={style}
            position={position}
            // Con ratón se agarra el juego entero; con el dedo, desde su número (el asa, sin desplazar la página).
            // El teclado (Espacio y flechas) va al asa: así Enter en el nombre sigue abriendo la ficha.
            onPointerDown={draggable ? (listeners?.onPointerDown as ((e: ReactPointerEvent<HTMLElement>) => void) | undefined) : undefined}
            handle={draggable ? { ref: setActivatorNodeRef, ...attributes, onKeyDown: listeners?.onKeyDown } : null}
            dragging={isDragging}
            tone={tone}
            fresh={fresh}
            shifted={shifted}
            backlogTab={backlogTab}
            menu={<GameMenu game={game} onAct={onAct} onChange={onChange} onError={onError} />}
        />
    )
}

type HandleProps = Record<string, unknown> & { ref: (el: HTMLElement | null) => void }

/** Lo que dice una portada bajo el nombre: depende de la lista (horas, cuándo jugaste, la historia, el año en que lo acabaste). */
function posterMeta(game: LibraryGame, tab: LibraryTab, showStatus: boolean): ReactNode {
    if (statusShown(game, tab, showStatus)) return <span className={`lib-st ${listClass(game.status)}`}>{STATUS_LABELS[game.status]}</span>
    const minutes = estimatedMinutes(game)
    if (!game.owned && !game.family_gone_at) return minutes !== null && !game.endless ? `${formatHours(minutes)} de historia` : 'Sin comprar'
    if (tab === 'jugando' || tab === 'pausado') return lastPlayed(game.rtime_last_played)
    if (tab === 'completado' && game.completed_at) return `En ${game.completed_at.slice(0, 4)}`
    if (tab === 'pendiente' && minutes !== null && !game.endless) return `${formatHours(minutes)} de historia`
    return game.playtime_forever ? `${formatHours(game.playtime_forever)} jugadas` : 'Sin jugar'
}

/** En Pendientes, el estado solo se ve en los añadidos con otro estado (#140); en el resto de listas con estado, siempre. */
function statusShown(game: LibraryGame, tab: LibraryTab, showStatus: boolean): boolean {
    return showStatus && !(tab === 'pendiente' && game.status === 'pendiente')
}

/** Tu nota o, si no hay, la de Metacritic. */
function Score({ game }: { game: LibraryGame }) {
    if (game.rating !== null)
        return (
            <span className={`hg-score hg-tint sc-${ratingTier(game.rating)}`} title="Tu nota">
                <Star aria-hidden /> {String(game.rating).replace('.', ',')}
            </span>
        )
    if (game.metacritic_score !== null) {
        const mc = metacriticScore(game.metacritic_score)
        return (
            <span className={`lib-mc sc-${mc.tier}`} title={`Metacritic: ${mc.label}`}>
                {game.metacritic_score}
            </span>
        )
    }
    return null
}

/** Precio sobre la portada de un pendiente sin comprar: con descuento, en amarillo (y el mínimo histórico debajo). */
function PosterPrice({ game }: { game: LibraryGame }) {
    if (game.price_final === null) return <span className="lib-poster__price">{game.is_free ? 'Gratis' : game.coming_soon ? 'Próximamente' : 'Sin comprar'}</span>
    if ((game.discount_percent ?? 0) > 0)
        return (
            <span className="lib-deal">
                <span className="lib-deal__top">
                    <span>-{game.discount_percent} %</span>
                    <b>{formatPrice(game.price_final)}</b>
                </span>
                {isAtHistoricalLow(game) && <span className="lib-deal__low">Mínimo histórico</span>}
            </span>
        )
    return <span className="lib-poster__price">{formatPrice(game.price_final)}</span>
}

/**
 * Un juego de la lista en cualquiera de sus vistas (portadas, compacta, lista), sin arrastre: la usan `LibraryItem`,
 * los carruseles de «Todos» y los que están saliendo (`ghostHeight`: en la lista salen, se apagan y se pliegan desde
 * esa altura; en portadas y compacta, solo se funden).
 */
function LibraryItemView({
    game,
    view,
    metaTab,
    showStatus,
    showOwnership,
    priority = false,
    nodeRef,
    style,
    position = null,
    handle = null,
    onPointerDown,
    dragging = false,
    tone = null,
    fresh,
    shifted = false,
    menu,
    ghostHeight,
    backlogTab = false,
    tag = 'li',
}: {
    game: LibraryGame
    view: LibraryView
    /** La lista en la que se ve (cambia lo que dice bajo el nombre). */
    metaTab: LibraryTab
    showStatus: boolean
    showOwnership: boolean
    /** En la lista Pendientes: el chip de estado ya distingue a los añadidos con su estado (#140). */
    backlogTab?: boolean
    priority?: boolean
    nodeRef?: (el: HTMLElement | null) => void
    style?: CSSProperties
    /** Puesto en tus pendientes (con «Mi orden»). */
    position?: number | null
    /** El asa de arrastre (el número del puesto): teclado y dedo. */
    handle?: HandleProps | null
    onPointerDown?: (e: ReactPointerEvent<HTMLElement>) => void
    dragging?: boolean
    tone?: GameStatus | null
    fresh?: Fresh
    shifted?: boolean
    menu?: ReactNode
    ghostHeight?: number
    /** `div` dentro de un carrusel (que ya es la lista). */
    tag?: 'li' | 'div'
}) {
    const pct = achievementPercent(game)
    const name = game.name ?? `App ${game.appid}`
    const perfect = isPerfect(game)
    const minutes = estimatedMinutes(game)
    const ghost = ghostHeight !== undefined
    // Prestado por el grupo familiar que ya no está: se ve como uno tuyo pero en gris (#86).
    const gone = !!game.family_gone_at
    const unowned = !game.owned && !gone
    // El color sale de la clase st-<estado> (lists.css); mientras se tiñe antes de salir, el del destino.
    const status = tone ?? game.status
    const motionClass = [tone && 'is-going', fresh?.back && 'is-back', shifted && 'is-shift', ghost && 'lib-ghost', dragging && 'is-dragging', handle && 'has-drag']
        .filter(Boolean)
        .join(' ')
    const ownClass = game.owned ? '' : gone ? ' is-gone' : ' is-unowned'
    const itemStyle: CSSProperties = ghost ? ({ '--h': `${ghostHeight}px` } as CSSProperties) : (style ?? {})
    const chip = showStatus ? <StatusChip status={status} changed={!!fresh?.status || !!tone} /> : null
    // Añadido a Pendientes con su estado (#140): distintivo junto a las marcas, salvo en la propia lista Pendientes.
    const backlogFlag = game.in_backlog && game.status !== 'pendiente' && !backlogTab
    const flags = (
        <>
            <MarkFlags favorite={game.favorite} endless={game.endless} lit={fresh?.lit} leaving={fresh?.leaving} />
            {backlogFlag && <BacklogBadge compact />}
        </>
    )
    const menuNode = ghost ? <span className="hg-icon-btn" aria-hidden /> : menu
    const Tag = tag
    const common = {
        ref: nodeRef,
        style: itemStyle,
        'data-appid': ghost ? undefined : game.appid,
        'aria-hidden': ghost || undefined,
        role: tag === 'div' ? 'listitem' : undefined,
        onPointerDown,
        // Sin el arrastre nativo de enlaces e imágenes, que cortaría el de la lista.
        onDragStart: onPointerDown ? (e: ReactDragEvent) => e.preventDefault() : undefined,
    }

    // El puesto en tus pendientes: en las portadas, una píldora sobre la imagen («Siguiente» el primero); en las demás, el número.
    const badge =
        position === null ? null : handle ? (
            <button type="button" className={`lib-pos${position === 1 ? ' is-next' : ''}`} aria-label={`Mover ${name} (puesto ${position})`} {...handle}>
                {view === 'cuadricula' && position === 1 ? 'Siguiente' : position}
            </button>
        ) : (
            <span className={`lib-pos${position === 1 ? ' is-next' : ''}`}>{view === 'cuadricula' && position === 1 ? 'Siguiente' : position}</span>
        )

    const link = (cls: string) =>
        ghost ? (
            <span className={cls}>{name}</span>
        ) : (
            <Link href={`/juego/${game.appid}`} className={cls} title={view === 'lista' ? undefined : name} data-row-link draggable={false}>
                {name}
            </Link>
        )

    if (view === 'cuadricula') {
        return (
            <Tag {...common} className={`lib-card lib-poster st-${status}${ownClass}${motionClass ? ` ${motionClass}` : ''}`}>
                <span className="lib-poster__art lib-cover">
                    <GameCover appid={game.appid} name={game.name} headerImage={game.header_image} variant="vertical" sizes="(max-width: 640px) 32vw, 180px" priority={priority} />
                    {badge}
                    {unowned ? (
                        <PosterPrice game={game} />
                    ) : game.steam_source === 'family' ? (
                        <span className="lib-poster__tag" title={gone ? 'Ya no está en tu grupo familiar' : 'Te lo presta tu grupo familiar de Steam'}>
                            <Users aria-hidden /> {gone ? 'Fuera del grupo' : 'Del grupo'}
                        </span>
                    ) : null}
                    {!unowned && pct !== null && pct > 0 && (
                        <span className={`lib-poster__bar${perfect ? ' is-done' : ''}`} title={`${game.achievements_unlocked ?? 0} de ${game.achievements_total} logros`}>
                            <span style={{ width: `${pct}%` }} />
                        </span>
                    )}
                </span>
                <span className="lib-poster__menu">{menuNode}</span>
                <span className="lib-poster__name lib-row__name">
                    {link('lib-poster__link')}
                    {flags}
                </span>
                <span className="lib-poster__meta">
                    <span>{posterMeta(game, metaTab, showStatus)}</span>
                    <Score game={game} />
                </span>
            </Tag>
        )
    }

    if (view === 'compacta') {
        const parts: ReactNode[] = unowned
            ? [
                  game.price_final !== null ? (
                      <span key="p" className="lib-compact__price">
                          {(game.discount_percent ?? 0) > 0 && <span className="lib-compact__off">-{game.discount_percent} %</span>} <b>{formatPrice(game.price_final)}</b>
                      </span>
                  ) : (
                      'Sin comprar'
                  ),
                  minutes !== null && !game.endless ? `${formatHours(minutes)} de historia` : null,
              ]
            : [
                  game.steam_source === 'family' ? (gone ? 'Fuera del grupo' : 'Del grupo') : null,
                  game.playtime_forever ? <b key="h">{formatHours(game.playtime_forever)}</b> : 'Sin jugar',
                  pct ? `${pct} % logros` : null,
                  metaTab === 'pendiente' && minutes !== null && !game.endless ? `${formatHours(minutes)} de historia` : game.playtime_forever ? lastPlayed(game.rtime_last_played) : null,
              ]
        const shownParts = parts.filter((x) => x !== null)
        return (
            <Tag {...common} className={`lib-card lib-compact-item st-${status}${ownClass}${motionClass ? ` ${motionClass}` : ''}`}>
                {position !== null && <span className="lib-compact__lead">{badge}</span>}
                <span className="lib-compact__cover lib-cover">
                    <GameCover appid={game.appid} name={game.name} headerImage={game.header_image} variant="header" sizes="96px" priority={priority} />
                </span>
                <span className="lib-compact__main">
                    <span className="lib-compact__name lib-row__name">
                        {link('lib-compact__link')}
                        {flags}
                    </span>
                    <span className="lib-compact__meta">
                        {shownParts.map((part, i) => (
                            <span key={i}>
                                {i > 0 && ' · '}
                                {part}
                            </span>
                        ))}
                    </span>
                </span>
                <span className="lib-compact__end">{statusShown(game, metaTab, showStatus) ? <span className={`lib-st ${listClass(status)}`}>{STATUS_LABELS[status]}</span> : <Score game={game} />}</span>
                {menuNode}
                {!unowned && pct !== null && pct > 0 && <span className={`lib-compact__bar${perfect ? ' is-done' : ''}`} style={{ width: `${pct}%` }} aria-hidden />}
            </Tag>
        )
    }

    const meta = (
        <>
            {game.steam_source === 'family' ? (
                <FamilyTag game={game} />
            ) : (
                showOwnership &&
                (game.owned ? (
                    <span className="lib-own">
                        <Check aria-hidden /> Comprado
                    </span>
                ) : (
                    <span className="lib-own lib-own--no">
                        <ShoppingCart aria-hidden /> Sin comprar
                    </span>
                ))
            )}
            {(game.owned || gone) && (
                <span className="lib-meta">
                    <Clock aria-hidden /> {formatHours(game.playtime_forever)}
                </span>
            )}
            {(inBacklog(game) || !game.owned) && minutes !== null && !game.endless && (
                <span className="lib-meta" title="Duración de la historia">
                    <Hourglass aria-hidden /> {formatHours(minutes)}
                </span>
            )}
            {game.rating !== null && (
                <span className={`hg-score hg-tint sc-${ratingTier(game.rating)}`} title="Tu nota">
                    <Star aria-hidden /> {String(game.rating).replace('.', ',')}
                </span>
            )}
            {game.metacritic_score !== null && (
                <span className={`hg-score hg-tint sc-${metacriticScore(game.metacritic_score).tier}`} title={`Metacritic: ${metacriticScore(game.metacritic_score).label}`}>
                    {game.metacritic_score}
                </span>
            )}
        </>
    )

    const progress = unowned ? (
        <PriceTag game={game} />
    ) : pct !== null ? (
        <span className="hg-row__prog" title={`${game.achievements_unlocked ?? 0} de ${game.achievements_total} logros`}>
            <span className="hg-row__prog-label">
                <span>
                    <b>{game.achievements_unlocked ?? 0}</b> / {game.achievements_total} logros
                </span>
                <span className={perfect ? 'lib-perfect' : undefined}>{pct} %</span>
            </span>
            <span className={`hg-bar${perfect ? ' is-done' : ''}`} aria-hidden>
                <span style={{ width: `${pct}%` }} />
            </span>
        </span>
    ) : (
        <span className="hg-row__prog hg-row__prog--none">Sin logros</span>
    )

    return (
        <Tag {...common} className={`hg-row lib-row st-${status}${position !== null ? ' has-pos' : ''}${ownClass}${motionClass ? ` ${motionClass}` : ''}`}>
            {position !== null && (
                <span className="lib-drag">
                    {handle && <GripVertical className="lib-drag__grip" aria-hidden />}
                    {badge}
                </span>
            )}
            <span className="hg-row__cover lib-cover">
                <GameCover appid={game.appid} name={game.name} headerImage={game.header_image} variant="header" sizes="112px" priority={priority} />
                {unowned && (
                    <span className="lib-cover-tag">
                        <ShoppingCart aria-hidden /> Sin comprar
                    </span>
                )}
            </span>
            <span className="hg-row__main">
                <span className="lib-row__name">
                    {link('hg-row__link')}
                    {flags}
                </span>
                <span className="hg-row__meta lib-row__meta">{meta}</span>
            </span>
            {progress}
            <span className="lib-row__end">
                {chip}
                {menuNode}
            </span>
        </Tag>
    )
}

/** Prestado por el grupo familiar de Steam (#86): «Del grupo · laura_g», o «Ya no está en el grupo» si dejó de compartirse. */
function FamilyTag({ game }: { game: Pick<LibraryGame, 'family_owners' | 'family_gone_at'> }) {
    const owners = game.family_owners ?? []
    const who = owners.length > 1 ? `${owners[0]} +${owners.length - 1}` : owners[0]
    if (game.family_gone_at) {
        return (
            <span className="lib-own lib-own--gone" title={`${owners.join(', ') || 'Quien lo prestaba'} ya no lo comparte en tu grupo familiar`}>
                <Users aria-hidden /> Ya no está en el grupo
            </span>
        )
    }
    return (
        <span className="lib-own lib-own--fam" title={who ? `Te lo presta ${owners.join(', ')} en tu grupo familiar de Steam` : 'Te lo presta tu grupo familiar de Steam'}>
            <Users aria-hidden /> Del grupo{who && <span className="lib-own__who">· {who}</span>}
        </span>
    )
}
