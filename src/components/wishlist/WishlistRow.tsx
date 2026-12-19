'use client'

import Link from 'next/link'
import { AlertTriangle, BellOff, Bell, CalendarDays, Check, ExternalLink, Gamepad2, Hourglass, LineChart, MoreHorizontal, ThumbsDown, ThumbsUp, Trash2, TrendingDown, Users } from 'lucide-react'
import GameCover from '@/components/tracker/GameCover'
import { MarkFlags, StatusChip } from '@/components/tracker/status'
import PriceAlertControl from '@/components/wishlist/PriceAlertControl'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { DURATION_SOURCE_LABEL } from '@/lib/library'
import { alertLabel, alertTarget, meetsAlert, type PriceAlert } from '@/lib/price-alerts'
import { costPerHourTier, metacriticScore, priceRule, steamReviewScore } from '@/lib/scores'
import { formatHours } from '@/lib/format'
import type { GameStatus } from '@/lib/tracker'
import { formatPrice, isAtAllStoresLow, isOnSale, itadUrl, type WishlistGame } from '@/lib/wishlist'
import { formatEuroPerHour, hasOwnAlert, rowFacts } from '@/lib/wishlist-list'
import './wishlist.css'

/** El juego también está en tu Biblioteca (sin comprar: la wishlist no enseña los que tienes en Steam). */
export interface LibraryEntry {
    status: GameStatus
    favorite: boolean
    endless: boolean
}

type CSSVars = React.CSSProperties & Record<`--${string}`, string | number>

const steamUrl = (appid: number) => `https://store.steampowered.com/app/${appid}/`

/** Lo que comparten la fila, la portada y la tarjeta del mínimo. */
interface ItemProps {
    game: WishlistGame
    priority: boolean
    userId: string | null
    alert: PriceAlert | null
    /** El aviso se acaba de guardar: su etiqueta entra con un pop. */
    freshAlert: boolean
    onAlertSaved: (alert: PriceAlert) => void
    onRemove: () => void
}

/** Metacritic con su color: «Metacritic 92» (o solo la cifra en las portadas). */
function Metacritic({ score, short = false }: { score: number | null; short?: boolean }) {
    if (score === null) return null
    const mc = metacriticScore(score)
    return (
        <span className={`wl-fact sc-${mc.tier}`} title={`Metacritic: ${mc.label}`}>
            {!short && <span className="wl-fact__lbl">Metacritic</span>}
            <b className="wl-sc">{score}</b>
        </span>
    )
}

/** € por hora de historia, con el color de la ficha. */
function EuroPerHour({ value, className = '' }: { value: number | null; className?: string }) {
    if (value === null) return null
    return (
        <span className={`wl-fact sc-${costPerHourTier(value)} ${className}`} title="Precio por hora de historia">
            <b className="wl-sc">{formatEuroPerHour(value)}</b>
        </span>
    )
}

/** Duración de la historia, Metacritic, reseñas con su palabra y € por hora. */
function RowScores({ game }: { game: WishlistGame }) {
    const { duration, euroPerHour } = rowFacts(game)
    const rev = game.steamspy_userscore !== null && game.steamspy_userscore > 0 ? steamReviewScore(game.steamspy_userscore) : null
    if (duration.main === null && game.metacritic_score === null && !rev) return <span>Sin datos de duración ni notas todavía</span>
    return (
        <>
            {duration.main !== null && duration.source && (
                <span className="wl-fact" title={`Historia (${DURATION_SOURCE_LABEL[duration.source]})`}>
                    <Hourglass aria-hidden /> {formatHours(duration.main)}
                </span>
            )}
            <Metacritic score={game.metacritic_score} />
            {rev && (
                <span className={`wl-fact sc-${rev.tier}`} title={`Reseñas de Steam: ${rev.label} (${game.steamspy_userscore} %)`}>
                    <b className="wl-sc">
                        {rev.tier === 'bad' ? <ThumbsDown aria-hidden /> : <ThumbsUp aria-hidden />}
                        {game.steamspy_userscore} %
                    </b>
                    <span className="wl-fact__lbl wl-wide">{rev.label}</span>
                </span>
            )}
            <EuroPerHour value={euroPerHour} className="wl-wide" />
        </>
    )
}

/** Etiqueta del aviso propio: en cobalto, o en verde si el precio de hoy lo cumple. */
function AlertPill({ game, alert, fresh }: { game: WishlistGame; alert: PriceAlert | null; fresh: boolean }) {
    const target = alertTarget(alert)
    if (!alert || !hasOwnAlert(alert) || !target) return null
    const pop = fresh ? ' is-new' : ''
    if (meetsAlert(game, alert)) {
        return (
            <span className={`wl-pill sc-top${pop}`} title={`El precio de hoy cumple tu aviso (${target})`}>
                <Check aria-hidden /> Cumple tu aviso
            </span>
        )
    }
    return (
        <span className={`wl-pill wl-pill--own${pop}`}>
            <Bell aria-hidden /> {alertLabel(alert)}
        </span>
    )
}

/** Etiquetas de la fila: lista de la Biblioteca, grupo familiar, aviso y «Añadir en Steam» (solo en HubGames). */
function RowTags({ game, alert, library, fresh }: { game: WishlistGame; alert: PriceAlert | null; library: LibraryEntry | null; fresh: boolean }) {
    const own = hasOwnAlert(alert)
    if (!library && !game.in_family && !own && alert?.mode !== 'off' && game.source !== 'manual') return null
    return (
        <div className="wl-tags">
            {library && (
                <span className="wl-lib" title="También en tu Biblioteca, sin comprar">
                    <StatusChip status={library.status} />
                    <MarkFlags favorite={library.favorite} endless={library.endless} />
                </span>
            )}
            {game.in_family && (
                <span className="wl-pill st-pendiente" title="Te lo presta tu grupo familiar de Steam: ya puedes jugarlo">
                    <Users aria-hidden /> En tu grupo familiar
                </span>
            )}
            <AlertPill game={game} alert={alert} fresh={fresh} />
            {alert?.mode === 'off' && (
                <span className={`wl-pill wl-pill--plain${fresh ? ' is-new' : ''}`}>
                    <BellOff aria-hidden /> Sin avisos
                </span>
            )}
            {/* Steam no deja escribir en tu wishlist desde fuera: se abre su página y lo añades tú. Al sincronizar pasa a ser «de Steam». */}
            {game.source === 'manual' && (
                <a
                    className="wl-pill wl-pill--plain wl-pill--link"
                    href={steamUrl(game.appid)}
                    target="_blank"
                    rel="noreferrer"
                    title="Se abre su página en Steam: pulsa «Añadir a tu lista de deseados». En la próxima sincronización quedará como de Steam."
                >
                    <ExternalLink aria-hidden /> <span className="wl-wide">Solo en HubGames · </span>Añadir en Steam
                </a>
            )}
        </div>
    )
}

/**
 * Regla de precios pequeña (la de la ficha): de lo más barato que ha estado en cualquier tienda al precio normal, con el
 * tramo amarillo hasta el mínimo de Steam y un punto en el precio de hoy. Si el mínimo es de otra tienda, se nombra.
 */
function PriceRuleMini({ game }: { game: WishlistGame }) {
    if (game.price_final === null) return <div className="wl-rule wl-rule--none">{game.coming_soon ? 'Aún sin precio' : ''}</div>
    const rule = priceRule(game)
    if (!rule) {
        return (
            <div className="wl-rule wl-rule--none">
                {game.steam_low === null && game.all_low === null ? 'Sin historial de precios' : `Siempre ha costado ${formatPrice(game.price_final)}`}
            </div>
        )
    }
    const low = rowFacts(game).verdict === 'low'
    // Si otra tienda lo ha tenido más barato que Steam, se dice: «Mínimo histórico» habla solo de Steam.
    const otherShop = game.all_low !== null && game.steam_low !== null && game.all_low < game.steam_low ? (game.all_low_shop ?? 'otra tienda') : null
    const tip = `Hoy ${formatPrice(game.price_final)} · lo más barato: ${formatPrice(rule.floor)}${otherShop ? ` en ${otherShop}` : ''} · precio normal ${formatPrice(rule.regular)}`
    return (
        <div className={`wl-rule${low ? ' is-low' : ''}`} title={tip} role="img" aria-label={tip}>
            <div className="wl-rule__track" style={{ '--lw': `${rule.steamLowAt}%` } as CSSVars}>
                <span className="wl-rule__low" />
                <span className="wl-rule__pos" style={{ '--p': `${rule.position}%` } as CSSVars}>
                    <span className="wl-rule__dot" />
                </span>
            </div>
            <div className="wl-rule__labels" aria-hidden>
                <span className="wl-rule__min">
                    Mín. <b>{formatPrice(rule.floor)}</b>
                    {otherShop && <span className="wl-rule__shop"> · {otherShop}</span>}
                </span>
                <span>
                    Normal <b>{formatPrice(rule.regular)}</b>
                </span>
            </div>
        </div>
    )
}

/** Precio grande con el descuento (amarillo en el mínimo, verde rebajado) y lo que dice de él. */
function RowPrice({ game }: { game: WishlistGame }) {
    if (game.price_final === null) {
        return (
            <div className="wl-price wl-price--none">
                <b>{game.is_free ? 'Gratis' : game.coming_soon ? 'Próximamente' : 'Sin precio'}</b>
                {game.coming_soon && game.release_date_text && (
                    <span className="wl-say">
                        <CalendarDays aria-hidden /> {game.release_date_text}
                    </span>
                )}
            </div>
        )
    }
    const sale = isOnSale(game)
    const { verdict } = rowFacts(game)
    return (
        <div className="wl-price">
            <div className="wl-price__now">
                {sale && <span className={`wl-off${verdict === 'low' ? ' is-low' : ''}`}>-{game.discount_percent} %</span>}
                <b className="wl-big">{formatPrice(game.price_final)}</b>
                {sale && <s className="wl-was">{formatPrice(game.price_initial)}</s>}
            </div>
            {verdict === 'low' ? (
                <span className="wl-say wl-say--low" title="El precio de hoy es el más bajo que ha tenido en Steam">
                    <TrendingDown aria-hidden /> Mínimo histórico
                </span>
            ) : verdict === 'sale' && game.steam_low !== null && game.steam_low < game.price_final ? (
                <span className="wl-say wl-say--was" title="Rebajado, pero ha estado más barato en Steam">
                    <AlertTriangle aria-hidden /> Ha estado a {formatPrice(game.steam_low)}
                </span>
            ) : (
                <span className="wl-say">{sale ? 'Rebajado' : 'Precio normal'}</span>
            )}
        </div>
    )
}

/** Menú ⋯ de un juego: ficha, tienda, historial y quitar (los de Steam se quitan en Steam). */
function GameActions({ game, name, onRemove, className = '' }: { game: WishlistGame; name: string; onRemove: () => void; className?: string }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button type="button" className={`wl-ib wl-more ${className}`} aria-label={`Más opciones de ${name}`} title="Más opciones">
                    <MoreHorizontal aria-hidden />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="wl-menu">
                <DropdownMenuItem asChild>
                    <Link href={`/juego/${game.appid}`}>
                        <Gamepad2 aria-hidden /> Ver la ficha
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <a href={steamUrl(game.appid)} target="_blank" rel="noreferrer">
                        <ExternalLink aria-hidden /> Ver en la tienda de Steam
                    </a>
                </DropdownMenuItem>
                {game.itad_id && (
                    <DropdownMenuItem asChild>
                        <a href={itadUrl(game.itad_id)} target="_blank" rel="noreferrer">
                            <LineChart aria-hidden /> Historial de precios
                        </a>
                    </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                {game.source === 'manual' ? (
                    <DropdownMenuItem variant="destructive" onSelect={onRemove}>
                        <Trash2 aria-hidden /> Quitar de la wishlist
                    </DropdownMenuItem>
                ) : (
                    <>
                        <DropdownMenuItem disabled>
                            <Trash2 aria-hidden /> Quitar de la wishlist
                        </DropdownMenuItem>
                        <p className="wl-menu__note">Viene de tu wishlist de Steam: se quita en Steam y aquí desaparece en la siguiente sincronización.</p>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

function Alert({ game, name, userId, alert, onAlertSaved, variant }: Pick<ItemProps, 'game' | 'userId' | 'alert' | 'onAlertSaved'> & { name: string; variant: 'row' | 'poster' }) {
    if (!userId) return null
    return <PriceAlertControl game={game} userId={userId} name={name} alert={alert} onSaved={onAlertSaved} variant={variant} />
}

/** Vista lista: fila plana con la cabecera del juego, datos, regla de precios, precio y acciones. */
export default function WishlistRow({ game, priority, userId, alert, library, freshAlert, onAlertSaved, onRemove }: ItemProps & { library: LibraryEntry | null }) {
    const name = game.name ?? `App ${game.appid}`
    const { verdict } = rowFacts(game)
    return (
        <div className={`wl-row v-${verdict ?? 'none'}`}>
            <span className="wl-row__art">
                <GameCover appid={game.appid} name={game.name} headerImage={game.header_image} variant="header" sizes="128px" priority={priority} />
            </span>
            <div className="wl-row__main">
                <p className="wl-row__name">
                    <Link href={`/juego/${game.appid}`} className="wl-row__link" data-row-link>
                        {name}
                    </Link>
                </p>
                <p className="wl-facts">
                    <RowScores game={game} />
                </p>
                <RowTags game={game} alert={alert} library={library} fresh={freshAlert} />
            </div>
            <PriceRuleMini game={game} />
            <RowPrice game={game} />
            <div className="wl-row__acts">
                <Alert game={game} name={name} userId={userId} alert={alert} onAlertSaved={onAlertSaved} variant="row" />
                <GameActions game={game} name={name} onRemove={onRemove} />
            </div>
        </div>
    )
}

/** Precio sobre la portada: en el mínimo, el bloque amarillo; si no, una píldora oscura con el descuento en verde. */
function PosterPrice({ game }: { game: WishlistGame }) {
    if (game.price_final === null) {
        return (
            <span className="wl-tag wl-tag--soon">
                <CalendarDays aria-hidden /> {game.is_free ? 'Gratis' : game.coming_soon ? (game.release_date_text ?? 'Próximamente') : 'Sin precio'}
            </span>
        )
    }
    if (rowFacts(game).verdict === 'low') {
        return (
            <span className="lib-deal wl-deal">
                <span className="lib-deal__top">
                    <span>-{game.discount_percent} %</span>
                    <b>{formatPrice(game.price_final)}</b>
                </span>
                <span className="lib-deal__low">Mínimo histórico</span>
            </span>
        )
    }
    return (
        <span className="wl-tag">
            {isOnSale(game) && <i>-{game.discount_percent} %</i>}
            {formatPrice(game.price_final)}
        </span>
    )
}

/** Vista portadas: la carátula vertical con el precio encima; campana y menú al pasar por encima. */
export function WishlistPoster({ game, priority, userId, alert, freshAlert, onAlertSaved, onRemove }: ItemProps) {
    const name = game.name ?? `App ${game.appid}`
    const { euroPerHour, duration } = rowFacts(game)
    const own = hasOwnAlert(alert)
    return (
        <div className={`lib-poster wl-poster${own ? ' has-alert' : ''}${freshAlert ? ' is-fresh' : ''}`}>
            <span className="lib-poster__art">
                <GameCover appid={game.appid} name={game.name} headerImage={game.header_image} variant="vertical" sizes="(max-width: 640px) 45vw, 180px" priority={priority} />
                <PosterPrice game={game} />
            </span>
            <span className="wl-poster__acts">
                <Alert game={game} name={name} userId={userId} alert={alert} onAlertSaved={onAlertSaved} variant="poster" />
                <GameActions game={game} name={name} onRemove={onRemove} className="wl-ib--dark" />
            </span>
            <span className="lib-poster__name">
                <Link href={`/juego/${game.appid}`} className="lib-poster__link" title={name} data-row-link>
                    {name}
                </Link>
            </span>
            <span className="wl-poster__meta">
                {game.price_final === null ? (
                    <span>Sin precio aún</span>
                ) : (
                    <>
                        <Metacritic score={game.metacritic_score} short />
                        {duration.main !== null && <span>{formatHours(duration.main)}</span>}
                        <EuroPerHour value={euroPerHour} />
                    </>
                )}
            </span>
        </div>
    )
}

/**
 * Tarjeta de «Hoy en su mínimo»: la cabecera del juego con el sello amarillo, el precio grande, lo que te ahorras y
 * los datos. `near`: a un paso de su mínimo (más apagada, con lo que le falta).
 */
export function LowCard({ game, alert, near = false, priority = false }: { game: WishlistGame; alert: PriceAlert | null; near?: boolean; priority?: boolean }) {
    const name = game.name ?? `App ${game.appid}`
    const { euroPerHour, duration } = rowFacts(game)
    const met = !near && hasOwnAlert(alert) && alert !== null && meetsAlert(game, alert)
    const save = (game.price_initial ?? 0) - (game.price_final ?? 0)
    return (
        <Link href={`/juego/${game.appid}`} className={`wl-low${near ? ' is-near' : ''}`} role="listitem">
            <span className="wl-low__art">
                <GameCover appid={game.appid} name={game.name} headerImage={game.header_image} variant="header" sizes="(max-width: 640px) 80vw, 420px" priority={priority} />
                {near ? (
                    <span className="wl-low__near">A {formatPrice((game.price_final ?? 0) - (game.steam_low ?? 0))} de su mínimo</span>
                ) : (
                    <span className="wl-low__off">
                        <TrendingDown aria-hidden /> -{game.discount_percent} %
                    </span>
                )}
                {met && (
                    <span className="wl-low__met">
                        <Check aria-hidden /> Cumple tu aviso
                    </span>
                )}
            </span>
            <span className="wl-low__name">{name}</span>
            <span className="wl-low__price">
                <b>{formatPrice(game.price_final)}</b>
                <s>{formatPrice(game.price_initial)}</s>
                {near ? (
                    <span className="wl-low__save is-near">-{game.discount_percent} %</span>
                ) : (
                    save > 0 && <span className="wl-low__save">Ahorras {formatPrice(save)}</span>
                )}
            </span>
            <span className="wl-low__meta">
                {!near && isAtAllStoresLow(game) ? <b className="wl-low__all">Mínimo en todas las tiendas</b> : <Metacritic score={game.metacritic_score} />}
                {duration.main !== null && <span>{formatHours(duration.main)} de historia</span>}
                <EuroPerHour value={euroPerHour} />
            </span>
        </Link>
    )
}
