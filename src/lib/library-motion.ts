/**
 * Lógica pura del movimiento de la biblioteca: qué le pasa a una fila al cambiar un juego (sale de la lista,
 * cambia de puesto o se queda) y el cambio que se guarda al elegir un estado.
 */
import { canMarkBacklog } from './library'
import type { GameStatus, LibraryGame } from './tracker'

export type RowChange = { kind: 'leave'; index: number } | { kind: 'move'; from: number; to: number } | { kind: 'stay' } | { kind: 'none' }

/**
 * Qué le pasa a la fila de `appid` entre dos listas visibles (ids en orden): sale (y en qué puesto estaba), cambia de
 * puesto, se queda donde estaba o no estaba (`none`; si aparece, entra sin más).
 */
export function rowChange(before: readonly number[], after: readonly number[], appid: number): RowChange {
    const from = before.indexOf(appid)
    if (from < 0) return { kind: 'none' }
    const to = after.indexOf(appid)
    if (to < 0) return { kind: 'leave', index: from }
    // El puesto cuenta entre las filas que siguen: si sale otra de encima, no es un cambio de puesto.
    const common = new Set(after)
    const prevRank = before.filter((id) => common.has(id)).indexOf(appid)
    return prevRank === to ? { kind: 'stay' } : { kind: 'move', from, to }
}

/**
 * Cambio que se guarda al pasar un juego a `status` desde el menú de la biblioteca (el mismo que el menú hacía al
 * guardar). `suggested`: la fecha de completado sugerida (`suggestedCompletionDate`); sin ella, ahora.
 */
export function statusPatch(game: LibraryGame, status: GameStatus, now: string, suggested: string | null = null): Partial<LibraryGame> {
    if (status === 'completado') return { status, status_source: 'manual', suggestion: null, completed_at: suggested ?? now }
    return {
        status,
        status_source: 'manual',
        suggestion: null,
        status_changed_at: now,
        ...(status === 'jugando' && !game.started_at && { started_at: now }),
        // Como el trigger de la base de datos: en Pendiente, Jugando o Descartado pierde la marca de Pendientes (#140).
        ...(game.in_backlog && !canMarkBacklog(status) && { in_backlog: false }),
    }
}
