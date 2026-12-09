// Ficha de un juego (/juego/[appid]): fechas, géneros en una frase y la duración en tres tramos. Puro (sin base de
// datos), con tests en game-page.test.ts.
import { formatHours } from './format'
import { GAME_GOALS, type GameGoal } from './game-goal'
import type { GameDuration } from './library'

const DAY = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const DAY_YEAR = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const DAY_MS = 24 * 3600_000

/** Hoy en Madrid, AAAA-MM-DD (como los días de hubgames_playtime_daily). */
export function madridToday(now: Date = new Date()): string {
    return now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
}

/** "9 mar 2023" a partir de una fecha AAAA-MM-DD (o ISO). */
export function shortDate(iso: string): string {
    return DAY_YEAR.format(new Date(iso))
}

/** "hoy", "hace 12 días", "hace 5 meses" o "hace 3 años" (años y meses cumplidos). null si aún no ha llegado. */
export function timeAgo(date: string, today: string): string | null {
    const days = Math.round((Date.parse(today) - Date.parse(date.slice(0, 10))) / DAY_MS)
    if (Number.isNaN(days) || days < 0) return null
    if (days === 0) return 'hoy'
    if (days === 1) return 'ayer'
    const [y, m, d] = date.slice(0, 10).split('-').map(Number)
    const [ty, tm, td] = today.split('-').map(Number)
    const months = (ty - y) * 12 + (tm - m) - (td < d ? 1 : 0)
    if (months < 1) return `hace ${days} días`
    if (months < 12) return `hace ${months} ${months === 1 ? 'mes' : 'meses'}`
    const years = Math.floor(months / 12)
    return `hace ${years} ${years === 1 ? 'año' : 'años'}`
}

export interface ReleaseInfo {
    /** "9 mar 2023" o, sin fecha exacta, lo que diga la tienda ("2026", "Primer trimestre de 2027"). */
    date: string
    ago: string | null
    soon: boolean
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** "27 AGO 2020" (como la escribe la tienda en español) → "2020-08-27"; null si no es un día concreto. */
export function storeDate(text: string | null): string | null {
    const m = /^(\d{1,2}) ([a-záéíóú]+)\.?,? (\d{4})$/i.exec(text?.trim() ?? '')
    const month = m ? MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) : -1
    if (!m || month < 0) return null
    return `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`
}

/** Fecha de lanzamiento de la cabecera, o null si la tienda no la da. */
export function releaseInfo(
    game: { release_date: string | null; release_date_text: string | null; coming_soon: boolean | null },
    today: string,
): ReleaseInfo | null {
    const soon = game.coming_soon ?? false
    // Un juego por salir enseña el texto de la tienda: su fecha exacta puede ser solo una aproximación ("2027").
    if (soon && game.release_date_text) return { date: game.release_date_text, ago: null, soon }
    // Manda el día que escribe la tienda: el guardado aparte falta en muchos y en otros va un día por detrás.
    const day = storeDate(game.release_date_text) ?? game.release_date
    if (day) return { date: shortDate(day), ago: timeAgo(day, today), soon }
    return game.release_date_text ? { date: game.release_date_text, ago: null, soon } : null
}

/** ["Acción", "Indie", "Rol"] → "Acción, indie y rol". Las siglas se quedan como están. */
export function genreSentence(genres: string[]): string {
    const words = genres.map((g, i) => (i === 0 || g === g.toUpperCase() ? g : g[0].toLowerCase() + g.slice(1)))
    if (words.length < 2) return words.join('')
    const last = words[words.length - 1]
    // «y» pasa a «e» delante del sonido /i/ ("acción e indie"), no delante de un diptongo ("hielo").
    const and = /^h?[ií](?![aeou])/i.test(last) ? 'e' : 'y'
    return `${words.slice(0, -1).join(', ')} ${and} ${last}`
}

/** Minutos exactos: "52 h 20 min", "3 h", "40 min". */
export function exactHours(minutes: number): string {
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    if (h === 0) return `${m} min`
    return m ? `${h} h ${m} min` : `${h} h`
}

/** Día de una partida: "Hoy", "Ayer", "7 dic" o, de otro año, "7 dic 2025". */
export function playedDay(date: string, today: string): string {
    const days = Math.round((Date.parse(today) - Date.parse(date)) / DAY_MS)
    if (days === 0) return 'Hoy'
    if (days === 1) return 'Ayer'
    return (date.slice(0, 4) === today.slice(0, 4) ? DAY : DAY_YEAR).format(new Date(date))
}

/** Lo tuyo del juego que mide los tramos; null = no lo tienes (solo se enseña lo que dura). */
export interface LegProgress {
    minutes: number
    unlocked: number
    /** Logros del juego; 0 si no tiene (el 100 % se mide entonces por horas). */
    total: number
}

export interface DurationLeg {
    goal: GameGoal
    name: string
    /** Minutos de la meta, o null si HowLongToBeat no los da. */
    minutes: number | null
    /** Parte recorrida del tramo (0 a 1). Sin el juego, el tramo va lleno. */
    fraction: number
    /** Con este objetivo, ya lo has cumplido. */
    done: boolean
    note: string
    /** Ancho relativo del tramo y longitud sobre el total (solo sin el juego: los tramos van a escala). */
    weight: number
    length: number
}

const LEG_NAMES: Record<GameGoal, string> = { historia: 'Historia', extras: 'Con extras', completo: '100 %' }

const clamp = (n: number) => Math.min(1, Math.max(0, n))

/**
 * La duración en tres tramos (historia, con extras y 100 %). Con el juego, cada uno lleva lo que has recorrido: historia
 * y extras por horas (el de extras empieza donde acaba la historia) y el 100 % por logros. Sin él, solo lo que dura, a
 * escala y sin los tramos que HowLongToBeat no da.
 */
export function durationLegs(duration: GameDuration, progress: LegProgress | null, achievementsTotal: number | null = null): DurationLeg[] {
    const times: Record<GameGoal, number | null> = {
        historia: duration.main,
        extras: duration.mainExtra,
        completo: duration.completionist,
    }
    if (!progress) {
        const known = GAME_GOALS.filter((g) => times[g] !== null)
        const max = Math.max(...known.map((g) => times[g]!))
        const notes: Record<GameGoal, string> = {
            historia: 'Solo lo principal',
            extras: 'Con secundarias',
            completo: achievementsTotal ? `Los ${achievementsTotal} logros` : 'Todo lo que tiene',
        }
        return known.map((goal, i) => {
            const minutes = times[goal]!
            const from = i === 0 ? 0 : times[known[i - 1]]!
            return {
                goal,
                name: LEG_NAMES[goal],
                minutes,
                fraction: 1,
                done: false,
                note: notes[goal],
                weight: Math.max(0, minutes - from) / max + 0.34,
                length: minutes / max,
            }
        })
    }

    const { minutes: played, unlocked, total } = progress
    return GAME_GOALS.map((goal) => {
        const target = times[goal]
        const base = { goal, name: LEG_NAMES[goal], minutes: target, weight: 1, length: 1 }
        if (goal === 'completo' && total > 0) {
            const done = unlocked >= total
            return { ...base, fraction: clamp(unlocked / total), done, note: done ? 'Superado' : `${unlocked} de ${total} logros` }
        }
        if (target === null) return { ...base, fraction: 0, done: false, note: 'Sin duración' }
        if (played >= target) return { ...base, fraction: 1, done: true, note: 'Superado' }
        // El tramo de extras (y el del 100 % sin logros) se llena con lo que pasas del anterior.
        const before = goal === 'historia' ? 0 : goal === 'extras' ? (times.historia ?? 0) : (times.extras ?? times.historia ?? 0)
        const from = before < target ? before : 0
        return {
            ...base,
            fraction: clamp((played - from) / (target - from)),
            done: false,
            note: played > from || goal === 'historia' ? `Faltan ${formatHours(target - played)}` : `${formatHours(target - from)} más`,
        }
    })
}
