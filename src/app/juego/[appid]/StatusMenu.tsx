'use client'

import { ChevronDown } from 'lucide-react'
import { STATUS_LABELS, type GameStatus, type LibraryGame } from '@/lib/tracker'
import { canMarkBacklog } from '@/lib/library'
import { Spinner } from '@/components/ui/spinner'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useGame } from './GameContext'

/** Las listas, por grupos: en marcha, terminadas y fuera de en medio. */
const GROUPS: { status: GameStatus; hint: string }[][] = [
    [
        { status: 'jugando', hint: 'Estás con él ahora' },
        { status: 'pendiente', hint: 'En la cola para jugarlo' },
        { status: 'pausado', hint: 'Lo retomarás' },
        { status: 'rejugable', hint: 'Vuelves de vez en cuando' },
    ],
    [
        { status: 'completado', hint: 'Terminado y con nota' },
        { status: 'ya_jugado', hint: 'De hace tiempo, sin nota' },
        { status: 'abandonado', hint: 'No lo vas a terminar' },
    ],
    [
        { status: 'descartado', hint: 'No te interesa' },
        { status: 'otros', hint: 'Demos, programas…' },
        { status: 'bandeja', hint: 'Por clasificar' },
    ],
]

/** La píldora con el color de su lista: abre el menú para cambiarla y, si su estado lo admite, añadirlo a Pendientes. */
export default function StatusMenu({ game }: { game: LibraryGame }) {
    const { actions, landed } = useGame()
    const { pending, changeStatus, toggleBacklog } = actions
    const saving = pending?.startsWith('status:') || pending === 'backlog' || pending === 'undo'
    const label = STATUS_LABELS[game.status]
    return (
        // Sin `modal`: la página sigue desplazándose y «Completado» puede abrir su diálogo al elegirlo.
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger className={`ficha-state st-${game.status}`} aria-label={`Lista: ${label}. Cambiar`} aria-busy={saving || undefined}>
                {saving ? <Spinner /> : <i key={`${game.status}-${landed}`} className="ficha-state__dot" aria-hidden />}
                {label}
                <ChevronDown className="ficha-state__chev" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="ficha-menu" aria-label="Cambiar de lista">
                <DropdownMenuRadioGroup value={game.status} onValueChange={(v) => changeStatus(v as GameStatus)}>
                    {GROUPS.map((group, i) => (
                        <div key={group[0].status} role="presentation">
                            {i > 0 && <DropdownMenuSeparator />}
                            {group.map(({ status, hint }) => (
                                <DropdownMenuRadioItem key={status} value={status} className={`ficha-menu__opt st-${status}`}>
                                    <i className="ficha-state__dot" aria-hidden />
                                    <b>{STATUS_LABELS[status]}</b>
                                    <span className="ficha-menu__hint">{hint}</span>
                                </DropdownMenuRadioItem>
                            ))}
                        </div>
                    ))}
                </DropdownMenuRadioGroup>
                {canMarkBacklog(game.status) && (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="ficha-menu__also" role="menuitemcheckbox" aria-checked={game.in_backlog} onSelect={toggleBacklog}>
                            <span>
                                <b>También en Pendientes</b>
                                <small>Sigue como {label} y entra en tu cola</small>
                            </span>
                            <span className="ficha-switch" aria-hidden />
                        </DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
