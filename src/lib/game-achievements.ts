// Logros de un juego en su ficha (/juego/[appid]#logros): lo que se ve con cada pestaña, rareza, búsqueda y orden, los
// recuentos, los más fáciles que te faltan, el resumen por rareza y la fecha del último logro. Puro, con tests en
// game-achievements.test.ts.
import { achievementPoints, type Achievement, type Difficulty } from './achievements'
import { RARITY_TIERS, rarityTier, type RarityTier } from './rarity'

/** Pestañas de la lista completa. */
export type AchievementShow = 'faltan' | 'conseguidos' | 'todos'
export const ACHIEVEMENT_SHOWS: readonly AchievementShow[] = ['faltan', 'conseguidos', 'todos']
export const ACHIEVEMENT_SHOW_LABELS: Record<AchievementShow, string> = { faltan: 'Te faltan', conseguidos: 'Conseguidos', todos: 'Todos' }

export type AchievementOrder = 'facil' | 'raro' | 'fecha' | 'nombre'
export const ACHIEVEMENT_ORDERS: readonly AchievementOrder[] = ['facil', 'raro', 'fecha', 'nombre']
export const ACHIEVEMENT_ORDER_LABELS: Record<AchievementOrder, string> = {
    facil: 'Más fáciles primero',
    raro: 'Más raros primero',
    fecha: 'Más recientes primero',
    nombre: 'Por nombre',
}

/** Lo elegido en la lista completa. */
export interface AchievementView {
    show: AchievementShow
    rarity: RarityTier | null
    query: string
    order: AchievementOrder
}

/** Oculto y sin conseguir: no se enseña su nombre hasta que lo pides. */
export function isSecret(a: Pick<Achievement, 'hidden' | 'achieved'>): boolean {
    return a.hidden && !a.achieved
}

/** Con una rareza, solo los de esa rareza; los que no tienen dato de Steam solo salen sin filtro. */
export function matchesRarity(a: Pick<Achievement, 'global_percent'>, rarity: RarityTier | null): boolean {
    return rarity === null || rarityTier(a.global_percent) === rarity
}

function matchesShow(a: Pick<Achievement, 'achieved'>, show: AchievementShow): boolean {
    return show === 'todos' || a.achieved === (show === 'conseguidos')
}

/** Sin mayúsculas ni tildes, para buscar. */
const plain = (text: string) =>
    text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()

const byName = (a: Achievement, b: Achievement) => (a.display_name ?? a.apiname).localeCompare(b.display_name ?? b.apiname, 'es')

/** Los que no tienen % global van al final, tanto del más fácil al más raro como al revés. */
const COMPARE: Record<AchievementOrder, (a: Achievement, b: Achievement) => number> = {
    facil: (a, b) => (b.global_percent ?? -1) - (a.global_percent ?? -1),
    raro: (a, b) => (a.global_percent ?? 101) - (b.global_percent ?? 101),
    fecha: (a, b) => (b.unlocktime ? Date.parse(b.unlocktime) : 0) - (a.unlocktime ? Date.parse(a.unlocktime) : 0),
    nombre: () => 0,
}

export function sortAchievements(list: Achievement[], order: AchievementOrder): Achievement[] {
    return [...list].sort((a, b) => COMPARE[order](a, b) || byName(a, b))
}

/** Lo que se ve: pestaña, rareza y búsqueda a la vez. Buscar no encuentra los ocultos (daría pistas de cuáles son). */
export function achievementsIn(list: Achievement[], { show, rarity, query, order }: AchievementView): Achievement[] {
    const q = plain(query.trim())
    return sortAchievements(
        list.filter(
            (a) =>
                matchesShow(a, show) &&
                matchesRarity(a, rarity) &&
                (!q || (!isSecret(a) && plain(`${a.display_name ?? a.apiname} ${a.description ?? ''}`).includes(q))),
        ),
        order,
    )
}

/** Recuento de cada pestaña dentro de la rareza elegida (o de todos, sin rareza). */
export function showCounts(list: Pick<Achievement, 'achieved' | 'global_percent'>[], rarity: RarityTier | null): Record<AchievementShow, number> {
    const inRarity = list.filter((a) => matchesRarity(a, rarity))
    const conseguidos = inRarity.filter((a) => a.achieved).length
    return { faltan: inRarity.length - conseguidos, conseguidos, todos: inRarity.length }
}

/** Orden al cambiar de pestaña: los conseguidos, por fecha; fuera de ellos la fecha no dice nada. */
export function orderForShow(show: AchievementShow, current: AchievementOrder): AchievementOrder {
    if (show === 'conseguidos') return 'fecha'
    return current === 'fecha' ? 'facil' : current
}

/** Los que te faltan y más jugadores tienen. */
export function easiestMissing(list: Achievement[], limit: number): Achievement[] {
    return sortAchievements(
        list.filter((a) => !a.achieved),
        'facil',
    ).slice(0, limit)
}

export interface RarityColumn {
    tier: RarityTier
    unlocked: number
    total: number
    /** Puntos de cazador que llevas en esta rareza y los que da en total. */
    earned: number
    possible: number
}

/** Columnas por rareza del resumen, de común a legendaria; solo las rarezas que tiene el juego. */
export function rarityColumns(list: Pick<Achievement, 'achieved' | 'global_percent'>[]): RarityColumn[] {
    const rows = RARITY_TIERS.map((tier): RarityColumn => ({ tier, unlocked: 0, total: 0, earned: 0, possible: 0 }))
    for (const a of list) {
        const tier = rarityTier(a.global_percent)
        if (!tier) continue
        const row = rows[RARITY_TIERS.indexOf(tier)]
        const points = achievementPoints(a.global_percent)
        row.total++
        row.possible += points
        if (a.achieved) {
            row.unlocked++
            row.earned += points
        }
    }
    return rows.filter((r) => r.total > 0)
}

/** Fecha (ISO) del último logro desbloqueado, o null. */
export function lastUnlock(list: Pick<Achievement, 'achieved' | 'unlocktime'>[]): string | null {
    let best: string | null = null
    let bestMs = -Infinity
    for (const a of list) {
        if (!a.achieved || !a.unlocktime) continue
        const ms = Date.parse(a.unlocktime)
        if (ms > bestMs) {
            bestMs = ms
            best = a.unlocktime
        }
    }
    return best
}

/** La dificultad reutiliza la escala de rarezas para su color (fácil = común … muy difícil = legendaria). */
export const DIFFICULTY_TIERS: Record<Difficulty, RarityTier> = {
    facil: 'comun',
    asequible: 'poco',
    exigente: 'rara',
    dificil: 'epica',
    muy_dificil: 'leg',
}
