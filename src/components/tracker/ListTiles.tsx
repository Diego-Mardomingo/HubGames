'use client'

import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { Pin } from 'lucide-react'
import GameCover from '@/components/tracker/GameCover'
import './list-tiles.css'

export interface ListTileCover {
    appid: number
    name: string | null
    headerImage: string | null
}

export interface ListTileItem {
    /** Clave de la lista: da el color (st-<clave>) y el `data-list` al que apuntan los vuelos y destellos. */
    key: string
    label: string
    /** El número (con su animación, si la lleva). */
    count: ReactNode
    /** Junto al número, más pequeño: el límite de Jugando («/3»). */
    suffix?: ReactNode
    /** Icono delante del nombre, en lugar del punto de color (las marcas: favoritos, sin final). */
    icon?: ReactNode
    /** Las tres primeras portadas de la lista, en abanico. */
    covers: ListTileCover[]
    href?: string
    onSelect?: () => void
    current?: boolean
    pinned?: boolean
    /** Jugando por encima de tu límite: el número en ámbar. */
    over?: boolean
    title?: string
}

/**
 * Fichas de tus listas, todas del mismo tamaño: un abanico con sus tres primeras portadas, el nombre y el número. Cada
 * una lleva un degradado suave con el color de su lista; la abierta, más presente. Las usan la Biblioteca (para cambiar
 * de lista) y el Inicio (atajos).
 */
export default function ListTiles({ items, label, className, style }: { items: ListTileItem[]; label: string; className?: string; style?: CSSProperties }) {
    return (
        <nav className={`list-tiles${className ? ` ${className}` : ''}`} aria-label={label} style={style}>
            <ul className="list-tiles__grid">
                {items.map((item) => (
                    <li key={item.key} className={`st-${item.key}`}>
                        <Tile item={item} />
                    </li>
                ))}
            </ul>
        </nav>
    )
}

function Tile({ item }: { item: ListTileItem }) {
    // El primero, en el centro y encima; el segundo a la izquierda y el tercero a la derecha.
    const [a, b, c] = item.covers
    const fan = [b, a, c]
    const body = (
        <>
            <span className="list-tile__fan" aria-hidden>
                {fan.map((cover, i) =>
                    cover ? (
                        <span key={i} className="list-tile__cover">
                            <GameCover appid={cover.appid} name={cover.name} headerImage={cover.headerImage} variant="vertical" sizes="40px" />
                        </span>
                    ) : (
                        <span key={i} className="list-tile__cover is-empty" />
                    ),
                )}
            </span>
            <span className="list-tile__text">
                <span className={`list-tile__label${item.icon ? ' has-icon' : ''}`}>
                    {item.icon && <span className="list-tile__icon">{item.icon}</span>}
                    <span className="list-tile__name">{item.label}</span>
                    {item.pinned && <Pin className="list-tile__pin" aria-label="Lista de inicio" />}
                </span>
                <b className="list-tile__n">
                    {item.count}
                    {item.suffix && <small>{item.suffix}</small>}
                </b>
            </span>
        </>
    )
    const cls = `list-tile${item.over ? ' is-over' : ''}`
    const current = item.current ? ('page' as const) : undefined
    if (item.href) {
        return (
            <Link href={item.href} className={cls} aria-current={current} data-list={item.key} title={item.title} onClick={item.onSelect}>
                {body}
            </Link>
        )
    }
    return (
        <button type="button" className={cls} aria-current={current} data-list={item.key} title={item.title} onClick={item.onSelect}>
            {body}
        </button>
    )
}
