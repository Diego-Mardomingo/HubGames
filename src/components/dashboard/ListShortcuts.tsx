'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { moveListCount, type ListCountKey } from '@/lib/dashboard'
import { Inbox } from 'lucide-react'
import CountUp from '@/components/CountUp'
import ListTiles, { type ListTileCover } from '@/components/tracker/ListTiles'

const LIST_SHORTCUTS: { key: ListCountKey; label: string }[] = [
    { key: 'jugando', label: 'Jugando' },
    { key: 'pendiente', label: 'Pendientes' },
    { key: 'pausado', label: 'Pausados' },
    { key: 'rejugable', label: 'Rejugables' },
    { key: 'completado', label: 'Completados' },
    { key: 'ya_jugado', label: 'Ya jugados' },
    { key: 'otros', label: 'Otros' },
    { key: 'bandeja', label: 'Bandeja' },
]

/** Lo emite quien mueve un juego de lista sin recargar el Inicio (aparcados, sale pronto); los atajos lo cuentan. */
const LIST_MOVE_EVENT = 'hubgames:list-move'

interface ListMove {
    from: string
    to: string
    /** 1 al mover; -1 al deshacer. */
    n: number
}

/** Un juego pasa de `from` a `to` (n = -1 lo deshace): el atajo de destino sube, el de origen baja y el de destino se ilumina. */
export function announceListMove(from: string, to: string, n: number = 1) {
    window.dispatchEvent(new CustomEvent<ListMove>(LIST_MOVE_EVENT, { detail: { from, to, n } }))
}

/** El atajo de una lista en la cabecera del Inicio, si se ve. */
function listShortcut(list: string): HTMLElement | null {
    const el = document.querySelector<HTMLElement>(`.home-lib [data-list="${list}"]`)
    if (!el) return null
    const r = el.getBoundingClientRect()
    const nav = el.closest('.list-tiles__grid')?.getBoundingClientRect()
    // En móvil los atajos se desplazan en horizontal: uno fuera de la franja no cuenta.
    const inside = !nav || (r.right > nav.left && r.left < nav.right)
    return r.width > 0 && inside && r.bottom > 0 && r.top < window.innerHeight ? el : null
}

/**
 * Atajos a tus listas: las mismas fichas que la Biblioteca (todas iguales, cada una con el resplandor de su color y el
 * abanico de sus primeras portadas), en dos filas de cuatro; la bandeja, la última.
 */
export default function ListShortcuts({
    counts: initial,
    limit,
    covers,
    style,
}: {
    counts: Record<ListCountKey, number>
    limit: number
    covers: Record<ListCountKey, ListTileCover[]>
    style?: CSSProperties
}) {
    // Los cambios hechos en el Inicio se suman a lo que vino del servidor; al recargar (sincronizar), manda el servidor.
    const [base, setBase] = useState(initial)
    const [counts, setCounts] = useState(initial)
    if (base !== initial && JSON.stringify(base) !== JSON.stringify(initial)) {
        setBase(initial)
        setCounts(initial)
    }

    useEffect(() => {
        function onMove(e: Event) {
            const { from, to, n } = (e as CustomEvent<ListMove>).detail
            setCounts((c) => moveListCount(c, from, to, n))
            // La ficha a la que llega el juego se ilumina un instante (con el contorno de su color) y su número salta.
            const el = n > 0 ? listShortcut(to) : null
            if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
            const c = getComputedStyle(el).getPropertyValue('--c').trim() || 'currentColor'
            el.animate(
                [{ boxShadow: `inset 0 0 0 0 ${c}` }, { boxShadow: `inset 0 0 0 2px ${c}`, offset: 0.3 }, { boxShadow: 'inset 0 0 0 2px transparent' }],
                { duration: 500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
            )
            el.querySelector('b')?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: 0.4 }, { transform: 'scale(1)' }], {
                duration: 300,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            })
        }
        window.addEventListener(LIST_MOVE_EVENT, onMove)
        return () => window.removeEventListener(LIST_MOVE_EVENT, onMove)
    }, [])

    return (
        <ListTiles
            label="Tus listas"
            className="home-lib hg-enter"
            style={style}
            items={LIST_SHORTCUTS.map(({ key, label }) => ({
                key,
                label,
                count: <CountUp value={counts[key]} />,
                suffix: key === 'jugando' ? `/${limit}` : undefined,
                icon: key === 'bandeja' ? <Inbox aria-hidden /> : undefined,
                covers: covers[key],
                href: key === 'bandeja' ? '/biblioteca/bandeja' : `/biblioteca?estado=${key}`,
                over: key === 'jugando' && counts.jugando > limit,
                title: key === 'bandeja' ? 'Clasificar los juegos nuevos' : `Ver ${label.toLowerCase()}`,
            }))}
        />
    )
}
