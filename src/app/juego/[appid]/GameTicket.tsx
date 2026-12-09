'use client'

import { ShoppingCart } from 'lucide-react'
import CountUp from '@/components/CountUp'
import type { PriceData } from '@/components/wishlist/PriceInfo'
import type { LibraryGame } from '@/lib/tracker'
import { euroPerHour, priceVerdict, ratingTier } from '@/lib/scores'
import { formatPrice, itadUrl } from '@/lib/wishlist'
import { shortDate } from '@/lib/game-page'
import { useGame } from './GameContext'

const LONG_DATE = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })

/** Lo que manda en cada caso, a la derecha de la cabecera: tu nota o, si no lo tienes, el precio. */
export default function GameTicket() {
    const { state, store, isFree, comingSoon } = useGame()
    if (state.kind === 'cargando') return null
    if (state.kind === 'ok') {
        // Uno que completaste y ahora está en otra lista (Rejugable…) conserva su nota.
        return state.game.status === 'completado' || state.game.rating !== null ? <RatingTicket game={state.game} /> : null
    }
    const price = state.kind === 'no_lo_tienes' ? state.price : null
    return <PriceTicket price={price ?? storeOnly(store, isFree, comingSoon)} />
}

/** Sin precio sincronizado (o sin sesión): el de la tienda cuando se guardó la ficha, sin mínimos. */
function storeOnly(store: ReturnType<typeof useGame>['store'], isFree: boolean, comingSoon: boolean): PriceData {
    return {
        is_free: isFree,
        coming_soon: comingSoon,
        price_initial: store?.initial ?? null,
        price_final: store?.final ?? null,
        discount_percent: store?.discount_percent ?? null,
        itad_id: null,
        steam_low: null,
        steam_low_at: null,
        all_low: null,
        all_low_shop: null,
        all_low_at: null,
    }
}

function RatingTicket({ game }: { game: LibraryGame }) {
    const { openComplete, landed } = useGame()
    const { rating, review, completed_at } = game
    return (
        // Al aterrizar tras completar se vuelve a montar: la nota cuenta.
        <aside key={landed} className={`ficha-ticket ficha-in${rating !== null ? ` sc-${ratingTier(rating)}` : ''}`} aria-label="Tu nota">
            <div className="ficha-verdict">
                {rating !== null && (
                    <span className="ficha-verdict__n">
                        <CountUp value={rating} decimals={rating % 1 ? 1 : 0} />
                    </span>
                )}
                <p>
                    <b>{rating !== null ? 'Tu nota' : 'Sin nota'}</b>
                    {completed_at && (
                        <>
                            Completado el <span>{LONG_DATE.format(new Date(completed_at))}</span>
                        </>
                    )}
                </p>
            </div>
            {review && <p className="ficha-review">{review}</p>}
            {game.status === 'completado' && (
                <button type="button" className="ficha-btn ficha-btn--sm ficha-btn--soft" onClick={openComplete}>
                    {rating === null ? 'Poner nota' : review ? 'Editar nota y reseña' : 'Escribir reseña'}
                </button>
            )}
        </aside>
    )
}

function PriceTicket({ price }: { price: PriceData }) {
    const { storeUrl, duration } = useGame()
    const verdict = priceVerdict(price)
    const onSale = (price.discount_percent ?? 0) > 0
    const perHour = euroPerHour(price.price_final, duration.main)
    const tone = verdict === 'low' ? ' is-deal' : onSale ? ' sc-top' : ''
    return (
        <aside className={`ficha-ticket ficha-in${tone}`} aria-label="Precio">
            {price.price_final !== null ? (
                <div className="ficha-price">
                    <b>{formatPrice(price.price_final)}</b>
                    {onSale && (
                        <>
                            <s>
                                <span className="sr-only">Antes </span>
                                {formatPrice(price.price_initial)}
                            </s>
                            <span className="ficha-off">
                                -{price.discount_percent} %{verdict === 'low' && ', mínimo histórico'}
                            </span>
                        </>
                    )}
                </div>
            ) : (
                <div className="ficha-price ficha-price--text">
                    <b>{price.is_free ? 'Gratis' : price.coming_soon ? 'Próximamente' : 'Sin precio'}</b>
                </div>
            )}

            <PriceLows price={price} atLow={verdict === 'low'} />

            <a className="ficha-btn ficha-btn--inv" href={storeUrl} target="_blank" rel="noreferrer">
                <ShoppingCart aria-hidden /> {price.price_final ? 'Comprar en Steam' : price.is_free ? 'Conseguir en Steam' : 'Ver en Steam'}
            </a>
            {perHour !== null && <p className="ficha-ticket__hint">Sale a {formatPrice(Math.round(perHour * 100))} por hora de historia</p>}
        </aside>
    )
}

/** Lo más barato que ha estado, con su fecha y su tienda (IsThereAnyDeal, enlazado como piden sus condiciones). */
function PriceLows({ price, atLow }: { price: PriceData; atLow: boolean }) {
    const { steam_low, steam_low_at, all_low, all_low_shop, all_low_at, itad_id } = price
    if (steam_low === null && all_low === null) return null
    const steamWhen = steam_low_at ? `Visto el ${shortDate(steam_low_at)}${atLow ? ' e igualado hoy' : ''}` : atLow ? 'Igualado hoy' : ''
    const allWhen = [all_low_shop, all_low_at && shortDate(all_low_at)].filter(Boolean).join(', ')
    const history = itad_id && (
        <a className="ficha-link" href={itadUrl(itad_id)} target="_blank" rel="noreferrer" title="Historial de precios en IsThereAnyDeal">
            Historial
        </a>
    )
    const sub = (when: string, link: typeof history | false) =>
        (when || link) && (
            <dd className="ficha-rows__sub">
                {when}
                {when && link && '. '}
                {link}
            </dd>
        )
    return (
        <dl className="ficha-rows">
            {steam_low !== null && (
                <div>
                    <dt>Mínimo en Steam</dt>
                    <dd>{formatPrice(steam_low)}</dd>
                    {sub(steamWhen, all_low === null && history)}
                </div>
            )}
            {all_low !== null && (
                <div>
                    <dt>{all_low_shop === 'Steam' ? 'Mínimo en cualquier tienda' : 'Mínimo en otras tiendas'}</dt>
                    <dd>{formatPrice(all_low)}</dd>
                    {sub(allWhen, history)}
                </div>
            )}
        </dl>
    )
}
