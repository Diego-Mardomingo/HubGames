'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Bookmark, ChevronLeft, ExternalLink, Flag, Heart, Infinity as InfinityIcon, LogIn, Play, Users } from 'lucide-react'
import type { GameMark, LibraryGame } from '@/lib/tracker'
import { canMarkBacklog, inBacklog } from '@/lib/library'
import { Spinner } from '@/components/ui/spinner'
import { StatusChips } from '@/components/tracker/status'
import { useGame, type GameState } from './GameContext'
import StatusMenu from './StatusMenu'
import { ActionsSkeleton } from './GameSkeleton'

type Unowned = Extract<GameState, { kind: 'no_lo_tienes' }>

function backTo(state: GameState): [href: string, label: string] {
    if (state.kind === 'sin_sesion') return ['/', 'Inicio']
    if (state.kind === 'no_lo_tienes' && state.wish && !state.pending) return ['/wishlist', 'Wishlist']
    return ['/biblioteca', 'Biblioteca']
}

/** Volver: a la Biblioteca o, si lo tienes en la wishlist sin comprar, a la Wishlist. Sin sesión, al Inicio. */
export function BackLink() {
    const [href, label] = backTo(useGame().state)
    return (
        <Link href={href} className="ficha-back">
            <ChevronLeft aria-hidden /> {label}
        </Link>
    )
}

/** La fila de acciones bajo el título, con sus avisos. */
export default function GameActions() {
    const { state, actions } = useGame()
    if (state.kind === 'cargando') return <ActionsSkeleton />
    return (
        <>
            <div className="ficha-acts ficha-in">
                {state.kind === 'ok' && <OwnedActions game={state.game} />}
                {state.kind === 'no_lo_tienes' && <UnownedActions state={state} />}
                {state.kind === 'sin_sesion' && (
                    <Link href="/login" className="ficha-btn ficha-btn--inv">
                        <LogIn aria-hidden /> Iniciar sesión
                    </Link>
                )}
                <StoreLink />
            </div>
            {state.kind === 'sin_sesion' && <p className="ficha-note">Con tu cuenta verás aquí tus horas, tus logros y en qué lista lo tienes.</p>}
            <Ownership state={state} />
            {actions.error && (
                <p className="alert alert--error ficha-alert" role="alert">
                    {actions.error}
                </p>
            )}
            {actions.warning && (
                <p className="ficha-note ficha-note--warn" role="status">
                    <AlertTriangle aria-hidden />
                    <span>
                        {actions.warning}{' '}
                        <Link href="/biblioteca?estado=jugando" className="ficha-link">
                            Ver los que juegas
                        </Link>
                    </span>
                </p>
            )}
        </>
    )
}

function StoreLink() {
    const { storeUrl } = useGame()
    return (
        <a
            className="ficha-btn ficha-btn--quiet ficha-btn--icon"
            href={storeUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="Ver en la tienda de Steam"
            title="Ver en la tienda de Steam"
        >
            <ExternalLink aria-hidden />
        </a>
    )
}

/** Marca con su color encendida. Al encenderla tú, el corazón late y el ∞ se traza. */
function MarkButton({ mark, on }: { mark: GameMark; on: boolean }) {
    const { actions } = useGame()
    const [lit, setLit] = useState(false)
    const favorite = mark === 'favorite'
    const Icon = favorite ? Heart : InfinityIcon
    const saving = actions.pending === `mark:${mark}`
    return (
        <button
            type="button"
            className={`ficha-btn ficha-btn--quiet ficha-btn--mark ${favorite ? 'st-favorito' : 'st-sin_final'}`}
            aria-pressed={on}
            aria-busy={saving || undefined}
            onClick={() => {
                setLit(!on)
                actions.toggleMark(mark)
            }}
        >
            {saving ? <Spinner /> : <Icon key={on ? 'on' : 'off'} className={on && lit ? (favorite ? 'hg-beat' : 'hg-loop') : undefined} aria-hidden />}
            {favorite ? 'Favorito' : 'Sin final'}
        </button>
    )
}

function OwnedActions({ game }: { game: LibraryGame }) {
    const { appid, actions, openComplete } = useGame()
    return (
        <>
            <a className="ficha-btn ficha-btn--inv" href={`steam://run/${appid}`}>
                <Play className="ficha-play" aria-hidden /> Jugar
            </a>
            <StatusMenu game={game} />
            {game.status === 'jugando' && (
                <button type="button" className="ficha-btn ficha-btn--quiet" onClick={openComplete}>
                    <Flag aria-hidden /> Completar
                </button>
            )}
            {game.status !== 'jugando' && game.status !== 'completado' && (
                <button type="button" className="ficha-btn ficha-btn--quiet" onClick={() => actions.changeStatus('jugando')}>
                    Pasar a Jugando
                </button>
            )}
            <MarkButton mark="favorite" on={game.favorite} />
            <MarkButton mark="endless" on={game.endless} />
        </>
    )
}

function UnownedActions({ state }: { state: Unowned }) {
    const { actions } = useGame()
    const { pending: tracked, wish } = state
    const queued = !!tracked && inBacklog(tracked)
    // En Jugando o Descartado (te lo prestaban y ya no) no cabe en Pendientes: lo que queda es dejar de seguirlo.
    const stuck = !!tracked && !queued && !canMarkBacklog(tracked.status)
    return (
        <>
            {wish?.source === 'steam' ? (
                // La de Steam se quita en Steam: aquí solo se puede ir a verla.
                <Link href="/wishlist" className="ficha-btn ficha-btn--quiet ficha-btn--mark is-on st-favorito">
                    <Heart aria-hidden /> En tu wishlist de Steam
                </Link>
            ) : (
                <button
                    type="button"
                    className="ficha-btn ficha-btn--quiet ficha-btn--mark st-favorito"
                    aria-pressed={!!wish}
                    aria-busy={actions.pending === 'wish' || undefined}
                    onClick={actions.toggleWish}
                >
                    {actions.pending === 'wish' ? <Spinner /> : <Heart aria-hidden />} {wish ? 'En tu wishlist' : 'Añadir a la wishlist'}
                </button>
            )}
            <button
                type="button"
                className="ficha-btn ficha-btn--quiet ficha-btn--mark st-pendiente"
                aria-pressed={stuck ? undefined : queued}
                aria-busy={actions.pending === 'pending' || undefined}
                onClick={actions.togglePending}
            >
                {actions.pending === 'pending' ? <Spinner /> : <Bookmark aria-hidden />}{' '}
                {stuck ? 'Dejar de seguirlo' : queued ? 'En Pendientes' : 'Añadir a Pendientes'}
            </button>
            {tracked && <MarkButton mark="favorite" on={tracked.favorite} />}
        </>
    )
}

/** De quién es, si no es simplemente tuyo: del grupo familiar (#86) o uno que te prestaban y ya no. */
function Ownership({ state }: { state: GameState }) {
    if (state.kind === 'ok' && state.game.steam_source === 'family') {
        const owners = state.game.family_owners
        return (
            <p className="ficha-note">
                <Users aria-hidden />
                <span>
                    <b>Del grupo familiar.</b>
                    {owners?.length ? ` Te lo presta ${owners.join(', ')}.` : null}
                </span>
            </p>
        )
    }
    if (state.kind !== 'no_lo_tienes' || !state.pending?.family_gone_at) return null
    return (
        <p className="ficha-note">
            <Users aria-hidden />
            <span>
                <b>Ya no está en tu grupo familiar.</b> Lo sigues como
            </span>
            <StatusChips status={state.pending.status} inBacklog={state.pending.in_backlog} />
        </p>
    )
}
