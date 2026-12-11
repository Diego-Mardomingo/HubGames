import { Suspense } from 'react'
import Link from 'next/link'
import { AlertTriangle, Flag, Gamepad2, Inbox, Play, Star, Trophy } from 'lucide-react'
import {
    listCounts,
    minutesInMonth,
    nextInQueue,
    parkedGames,
    playingNow,
    queueHorizon,
    queueMinutes,
    recentActivity,
    steamRunUrl,
    untilRelease,
    upcomingReleases,
    weekStrip,
    weeklyPace,
    yearSummary,
    type Activity,
    type ListCountKey,
} from '@/lib/dashboard'
import type { DashboardData, HomeWishlistGame } from '@/lib/dashboard-db'
import { buildHeatmap, heatmapRangeLabel, longestDay, madridDate } from '@/lib/activity-heatmap'
import { RARITY_TIER_LABELS, rarityColor, rarityTier } from '@/lib/rarity'
import { formatPercent } from '@/lib/achievements'
import { achievementPercent, gameDuration, inTab, sortGames, sortsFor } from '@/lib/library'
import { formatHours } from '@/lib/format'
import { metacriticScore, ratingTier } from '@/lib/scores'
import { formatPrice, isAtAllStoresLow, isAtHistoricalLow } from '@/lib/wishlist'
import { loadMostWishlisted } from '@/lib/steam-upcoming'
import type { LibraryGame } from '@/lib/tracker'
import { Button } from '@/components/ui/button'
import GameCover from '@/components/tracker/GameCover'
import { StatusChip } from '@/components/tracker/status'
import CountUp from '@/components/CountUp'
import ActivityHeatmap from './ActivityHeatmap'
import SyncButton from './SyncButton'
import ListShortcuts from './ListShortcuts'
import type { ListTileCover } from '@/components/tracker/ListTiles'
import OpenSearchButton from './OpenSearchButton'
import Carousel from './Carousel'
import { ParkedActions, SoonActions } from './HomeActions'
import { shortDate, timeAgo } from './format'
import './dashboard.css'
import './home.css'
import { achievementIconUrl } from '@/lib/steam-icon'

type CSSVars = React.CSSProperties & Record<`--${string}`, string | number>

/** Posición en la entrada escalonada (`.hg-enter`, styles/lists.css). */
const enter = (i: number): CSSVars => ({ '--i': i })

const HOUR = new Intl.DateTimeFormat('es-ES', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Madrid' })
const LONG_DAY = new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' })
const RELEASE_DAY = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const MONTH = new Intl.DateTimeFormat('es-ES', { month: 'long', timeZone: 'UTC' })

/** «Buenos días» de 6 a 14, «Buenas tardes» hasta las 21 y «Buenas noches» el resto, en hora de Madrid. */
function greeting(now: number): string {
    const h = Number(HOUR.format(new Date(now)))
    return h >= 6 && h < 14 ? 'Buenos días' : h >= 14 && h < 21 ? 'Buenas tardes' : 'Buenas noches'
}

/** «1,6 h», «45 min» o «0». */
function short(minutes: number): string {
    return minutes === 0 ? '0' : formatHours(minutes)
}

/** Cabecera de sección: título en frase, recuento en gris y un enlace. */
function Head({ id, title, count, more }: { id: string; title: string; count?: string; more?: { href: string; label: string } }) {
    return (
        <>
            <h2 id={id} className="home-head__title">
                {title}
            </h2>
            {count && <span className="home-head__count">{count}</span>}
            {more && (
                <Link href={more.href} className="home-head__more">
                    {more.label}
                </Link>
            )}
        </>
    )
}

/** Tu semana: una portada por día con lo que más jugaste y las horas debajo; los días sin jugar, un hueco punteado. */
function WeekStrip({ data }: { data: DashboardData }) {
    const unlockDays = data.activity.unlockTimes.map((t) => madridDate(t))
    const week = weekStrip(data.activity.playtime, unlockDays, data.activity.today)
    const names = new Map(data.games.map((g) => [g.appid, g]))
    return (
        <ol className="home-week" aria-label="Lo que más jugaste cada día de los últimos 7">
            {week.map((d) => {
                const g = d.appid !== null ? names.get(d.appid) : undefined
                const day = d.today ? 'Hoy' : LONG_DAY.format(new Date(`${d.date}T00:00:00Z`))
                const tip = d.minutes
                    ? `${day[0].toUpperCase() + day.slice(1)}: ${formatHours(d.minutes)}${g?.name ? `, sobre todo ${g.name}` : ''}${d.unlocks ? `, ${d.unlocks} ${d.unlocks === 1 ? 'logro' : 'logros'}` : ''}`
                    : `${day[0].toUpperCase() + day.slice(1)}: no jugaste`
                return (
                    <li key={d.date} className={`${d.minutes ? '' : 'is-zero'}${d.today ? ' is-today' : ''}`} title={tip}>
                        <span className="home-week__d" aria-hidden>
                            {d.label}
                        </span>
                        <span className="home-week__tile" aria-hidden>
                            {d.appid !== null && <GameCover appid={d.appid} name={g?.name ?? null} headerImage={g?.header_image ?? null} variant="vertical" sizes="48px" />}
                        </span>
                        <span className="home-week__h" aria-hidden>
                            {short(d.minutes)}
                        </span>
                        <span className="sr-only">{tip}</span>
                    </li>
                )
            })}
        </ol>
    )
}

/** Continuar jugando: la cabecera horizontal de fondo, recortada, y encima, sobre una franja desenfocada, horas, Jugar y logros. */
function PlayingTile({ game, rarest, now }: { game: LibraryGame; rarest: number | undefined; now: number }) {
    const tier = rarityTier(rarest)
    const name = game.name ?? `App ${game.appid}`
    const pct = achievementPercent(game)
    return (
        <article className="home-play">
            {/* La imagen también lleva a la ficha: el ::after del nombre no sale de la franja (su backdrop-filter lo encierra). */}
            <Link href={`/juego/${game.appid}`} className="home-play__art" tabIndex={-1} aria-hidden>
                <GameCover appid={game.appid} name={game.name} headerImage={game.header_image} variant="header" sizes="(max-width: 640px) 85vw, (max-width: 1100px) 50vw, 460px" />
            </Link>
            <div className="home-play__body">
                <div className="home-play__top">
                    <div className="home-play__id">
                        <Link href={`/juego/${game.appid}`} className="home-play__name">
                            {name}
                        </Link>
                        <div className="home-play__meta" title={game.rtime_last_played ? `Última partida: ${shortDate(game.rtime_last_played)}` : undefined}>
                            {formatHours(game.playtime_forever)} jugadas, {game.rtime_last_played ? timeAgo(game.rtime_last_played, now) : 'sin jugar'}
                        </div>
                    </div>
                    <a className="home-play__go" href={steamRunUrl(game.appid)} aria-label={`Jugar a ${name}`} title="Jugar">
                        <Play aria-hidden />
                    </a>
                </div>
                {pct === null ? (
                    <div className="home-prog__label">Sin logros</div>
                ) : (
                    <div>
                        <div className="home-prog__label">
                            <Link href={`/juego/${game.appid}#logros`} className="home-play__ach">
                                <b>{game.achievements_unlocked ?? 0}</b> de {game.achievements_total} logros
                            </Link>
                            {tier && rarest !== undefined && (
                                <span className="home-rar" style={{ '--c': rarityColor(tier) } as CSSVars} title="Tu logro más raro">
                                    {RARITY_TIER_LABELS[tier]} {formatPercent(rarest)}
                                </span>
                            )}
                        </div>
                        <span className="home-bar" aria-hidden>
                            <span style={{ width: `${pct}%` }} />
                        </span>
                    </div>
                )}
            </div>
        </article>
    )
}

/** El hueco libre: la misma ficha, punteada, con la cabecera del siguiente pendiente (o vacía) y cómo llenarlo. */
function FreeSlot({ next }: { next: LibraryGame | undefined }) {
    return (
        <div className="home-slot">
            <span className="home-slot__art">
                {next ? (
                    <GameCover appid={next.appid} name={next.name} headerImage={next.header_image} variant="header" sizes="(max-width: 640px) 85vw, (max-width: 1100px) 50vw, 460px" />
                ) : (
                    <Gamepad2 aria-hidden />
                )}
            </span>
            <div className="home-slot__body">
                <div>
                    <div className="home-slot__title">Tienes un hueco libre</div>
                    {next ? (
                        <>
                            <b>{next.name ?? `App ${next.appid}`}</b>
                            <small>Es el siguiente en Pendientes</small>
                        </>
                    ) : (
                        <small>Elige algo de la bandeja o busca un juego</small>
                    )}
                </div>
                {!next ? (
                    <OpenSearchButton size="sm" />
                ) : next.owned ? (
                    <a className="home-btn home-btn--inv" href={steamRunUrl(next.appid)}>
                        Empezar
                    </a>
                ) : (
                    <Link className="home-btn home-btn--inv" href={`/juego/${next.appid}`}>
                        Ver
                    </Link>
                )}
            </div>
        </div>
    )
}

/** Un pendiente en el carrusel: portada, posición, oferta si no lo tienes, duración, nota y cuándo llegas a él. */
function Poster({ game, index, weeks, freeSlot }: { game: LibraryGame; index: number; weeks: number | null; freeSlot: boolean }) {
    const main = gameDuration(game).main
    const mc = game.metacritic_score !== null ? metacriticScore(game.metacritic_score) : null
    const deal = !game.owned && (game.discount_percent ?? 0) > 0 ? { now: formatPrice(game.price_final), was: formatPrice(game.price_initial) } : null
    const now = weeks === 0
    const when = weeks === null ? null : now ? 'Puedes empezarlo ya' : weeks <= 1 ? 'La semana que viene' : `En unas ${weeks} semanas`
    return (
        <Link href={`/juego/${game.appid}`} className="home-poster" role="listitem">
            <span className="home-poster__art">
                <GameCover appid={game.appid} name={game.name} headerImage={game.header_image} variant="vertical" sizes="192px" />
                <span className={`home-pos${index === 0 ? ' home-pos--next' : ''}`}>{index === 0 ? 'Siguiente' : index + 1}</span>
                {deal && (
                    <span className="home-deal">
                        {deal.now} <s>{deal.was}</s>
                    </span>
                )}
            </span>
            <span className="home-poster__name">{game.name ?? `App ${game.appid}`}</span>
            {/* Añadido a Pendientes con su estado (#140): se ve cuál es. */}
            {game.status !== 'pendiente' && <StatusChip status={game.status} />}
            <span className="home-poster__meta">
                <span>{game.endless ? 'Sin final' : main !== null ? `Historia ${formatHours(main)}` : 'Sin duración'}</span>
                {mc && (
                    <span className={`home-score sc-${mc.tier}`} title={`Metacritic: ${mc.label}`}>
                        {game.metacritic_score}
                    </span>
                )}
            </span>
            {when && <span className={`home-poster__when${now && freeSlot ? ' is-now' : ''}`}>{when}</span>}
        </Link>
    )
}

/** Un juego de la wishlist en su mínimo histórico. */
function Deal({ game, queued }: { game: HomeWishlistGame; queued: boolean }) {
    return (
        <Link href={`/juego/${game.appid}`} className="home-dl" role="listitem">
            <span className="home-dl__art">
                <GameCover appid={game.appid} name={game.name} headerImage={game.header_image} variant="header" sizes="384px" />
                <span className="home-dl__off">−{game.discount_percent} %</span>
            </span>
            <span className="home-dl__name">{game.name ?? `App ${game.appid}`}</span>
            <span className="home-dl__price">
                <b>{formatPrice(game.price_final)}</b>
                <s>{formatPrice(game.price_initial)}</s>
            </span>
            <span className="home-dl__meta">
                {isAtAllStoresLow(game) ? <b>Mínimo en todas las tiendas</b> : 'Mínimo en Steam'}
                {queued && '. Está en tus pendientes'}
            </span>
        </Link>
    )
}

/** Aparcado: la cabecera en gris (coge polvo) con los días sin jugar; recupera el color al pasar por encima. */
function Parked({ game, days }: { game: LibraryGame; days: number }) {
    const name = game.name ?? `App ${game.appid}`
    const pct = achievementPercent(game)
    return (
        <article className="home-park" role="listitem">
            <Link href={`/juego/${game.appid}`} className="home-park__art" aria-label={name}>
                <GameCover appid={game.appid} name={game.name} headerImage={game.header_image} variant="header" sizes="384px" />
                <span className="home-park__days">
                    <b>{days} días</b>
                    <span>sin jugar</span>
                </span>
            </Link>
            <div className="home-park__body">
                <div>
                    <Link href={`/juego/${game.appid}`} className="home-park__name">
                        {name}
                    </Link>
                    <div className="home-park__meta">
                        <b>{game.status === 'pausado' ? 'Pausado' : 'Jugando'}</b>
                        {pct !== null ? `, con el ${pct} % de los logros` : `, ${formatHours(game.playtime_forever)} jugadas`}
                    </div>
                </div>
                <ParkedActions appid={game.appid} status={game.status} name={name} />
            </div>
        </article>
    )
}

/** Fecha de una fila de «Sale pronto» («4 de diciembre»). */
function releaseDay(date: string): string {
    return RELEASE_DAY.format(new Date(`${date}T00:00:00Z`))
}

/** Sale pronto: lo de tu wishlist que tiene fecha y, debajo, lo más deseado de Steam que aún no sigues. */
async function SoonList({ data, today, tracked, pending }: { data: DashboardData; today: string; tracked: Set<number>; pending: Set<number> }) {
    // Solo con día concreto: «2027» o «Q1 2027» no dicen cuándo sale.
    const dated = data.wishlist.filter((w) => w.coming_soon !== false && /\b\d{1,2}\b/.test(w.release_date_text ?? ''))
    const mine = upcomingReleases(dated, today, 4)
    const wished = new Set(data.wishlist.map((w) => w.appid))
    const hyped = upcomingReleases(
        (await loadMostWishlisted()).filter((h) => !wished.has(h.appid) && !tracked.has(h.appid)),
        today,
        4,
    )
    if (mine.length === 0 && hyped.length === 0) return <p className="home-empty">No hay lanzamientos con fecha en tu wishlist ni entre lo más esperado de Steam.</p>
    const row = (g: { appid: number; name: string | null; header_image: string | null; release_date: string; days: number }, sub: string, wishlist: boolean) => (
        <li key={g.appid} className="home-row home-row--soon">
            <span className="home-row__media home-row__media--wide">
                <GameCover appid={g.appid} name={g.name} headerImage={g.header_image} variant="header" sizes="192px" />
            </span>
            <span className="home-row__main">
                <Link href={`/juego/${g.appid}`} className="home-row__name">
                    {g.name ?? `App ${g.appid}`}
                </Link>
                <span className="home-row__sub">
                    <b className={g.days < 14 ? 'is-close' : undefined}>{untilRelease(g.days)}</b>, {sub}
                </span>
            </span>
            <SoonActions appid={g.appid} name={g.name ?? `App ${g.appid}`} pending={pending.has(g.appid)} wishlist={wishlist} />
        </li>
    )
    return (
        <>
            {mine.length > 0 && (
                <>
                    <h3 className="home-soon__group">De tu wishlist</h3>
                    <ul className="home-rows">{mine.map((g) => row(g, releaseDay(g.release_date), true))}</ul>
                </>
            )}
            {hyped.length > 0 && (
                <>
                    <h3 className="home-soon__group">Lo más esperado en Steam</h3>
                    <ul className="home-rows">{hyped.map((g) => row(g, `${releaseDay(g.release_date)}. Nº ${g.rank} en lo más deseado`, false))}</ul>
                </>
            )}
        </>
    )
}

function SoonSkeleton() {
    return (
        <ul className="home-rows" aria-busy="true" aria-label="Cargando lo que sale pronto">
            {[0, 1, 2, 3].map((i) => (
                <li key={i} className="home-row home-row--soon is-loading">
                    <span className="home-row__media home-row__media--wide" />
                    <span className="home-row__main">
                        <span className="home-skel" style={{ width: '60%' }} />
                        <span className="home-skel" style={{ width: '35%' }} />
                    </span>
                </li>
            ))}
        </ul>
    )
}

function ActivityItem({ item, index, now }: { item: Activity; index: number; now: number }) {
    if (item.kind === 'completado') {
        return (
            <li className="hg-ach hg-ach--completed st-completado">
                <span className="hg-ach__icon" aria-hidden>
                    <Flag size={18} />
                </span>
                <span className="hg-ach__body">
                    <span className="hg-ach__name">
                        Completaste <Link href={`/juego/${item.appid}`}>{item.game ?? `App ${item.appid}`}</Link>
                    </span>
                    <span className="hg-ach__game">
                        <time dateTime={item.at} title={shortDate(item.at)}>
                            {timeAgo(item.at, now)}
                        </time>
                    </span>
                </span>
                {item.rating !== null && (
                    <span className="hg-ach__pct">
                        <span className={`hg-score hg-tint sc-${ratingTier(item.rating)}`}>
                            <Star aria-hidden /> {String(item.rating).replace('.', ',')}
                        </span>
                        <small>tu nota</small>
                    </span>
                )}
            </li>
        )
    }
    const a = item.achievement
    const tier = rarityTier(a.global_percent)
    const flash = tier === 'epica' || tier === 'leg'
    return (
        <li className={`hg-ach${flash ? ' hg-rar-flash' : ''}`} style={tier ? ({ '--c': rarityColor(tier), '--i': index } as CSSVars) : undefined}>
            <span className="hg-ach__icon" aria-hidden>
                {a.icon ? <img src={achievementIconUrl(a.icon) ?? undefined} alt="" loading="lazy" /> : <Trophy size={18} />}
            </span>
            <span className="hg-ach__body">
                <span className="hg-ach__name">{a.display_name ?? 'Logro'}</span>
                <span className="hg-ach__game">
                    <Link href={`/juego/${item.appid}#logros`}>{item.game ?? `App ${item.appid}`}</Link>
                    {' · '}
                    <time dateTime={item.at} title={shortDate(item.at)}>
                        {timeAgo(item.at, now)}
                    </time>
                </span>
            </span>
            {a.global_percent !== null && (
                <span className="hg-ach__pct">
                    <span>
                        {formatPercent(a.global_percent)}
                        <span className="sr-only"> de jugadores</span>
                    </span>
                    {tier && <small>{RARITY_TIER_LABELS[tier]}</small>}
                </span>
            )}
        </li>
    )
}

function ConnectCard() {
    return (
        <section className="dash-panel dash-connect hg-enter" style={enter(1)} aria-labelledby="dash-connect">
            <span className="dash-connect__icon hg-tint st-todos" aria-hidden>
                <Gamepad2 />
            </span>
            <div>
                <h2 id="dash-connect">Conecta tu cuenta de Steam</h2>
                <p>HubGames lee tus juegos, horas y logros de Steam y los ordena por listas. Solo lectura: no publica nada en tu nombre.</p>
                <ol className="dash-connect__steps">
                    <li>
                        <b>
                            <span className="hg-tile__icon hg-tint st-bandeja" aria-hidden>
                                <Inbox />
                            </span>
                            Llegan a la bandeja
                        </b>
                        Tus juegos entran sin clasificar.
                    </li>
                    <li>
                        <b>
                            <span className="hg-tile__icon hg-tint st-jugando" aria-hidden>
                                <Play />
                            </span>
                            Los clasificas
                        </b>
                        Jugando, Pendiente, Completado…
                    </li>
                    <li>
                        <b>
                            <span className="hg-tile__icon hg-tint rar-ink" style={{ '--c': 'var(--rar-epica)' } as CSSVars} aria-hidden>
                                <Trophy />
                            </span>
                            Sigues tus logros
                        </b>
                        Con su rareza y lo que te falta.
                    </li>
                </ol>
                <div className="dash-connect__actions">
                    <Button asChild>
                        <a href="/api/steam/link">
                            <Gamepad2 aria-hidden /> Conectar con Steam
                        </a>
                    </Button>
                    <OpenSearchButton />
                </div>
            </div>
        </section>
    )
}


/** Las tres primeras portadas de cada lista (en su orden de la biblioteca), para el abanico de su ficha. */
function listCovers(games: LibraryGame[]): Record<ListCountKey, ListTileCover[]> {
    const keys: ListCountKey[] = ['jugando', 'pendiente', 'pausado', 'rejugable', 'completado', 'ya_jugado', 'otros', 'bandeja']
    return Object.fromEntries(
        keys.map((k) => [
            k,
            sortGames(
                games.filter((g) => inTab(g, k)),
                sortsFor(k)[0],
            )
                .slice(0, 3)
                .map((g) => ({ appid: g.appid, name: g.name, headerImage: g.header_image })),
        ]),
    ) as Record<ListCountKey, ListTileCover[]>
}

/**
 * Inicio con sesión: tu semana y tus listas arriba; lo que juegas, tus pendientes (lo más usado), los mínimos de la
 * wishlist y lo aparcado en carruseles; logros y lanzamientos; y tu año al final.
 */
export default function Dashboard({ data, now }: { data: DashboardData; now: number }) {
    const playing = playingNow(data.games)
    const queue = nextInQueue([...data.games, ...data.unowned], Infinity)
    const activity = recentActivity(data.recentUnlocks, data.games, 6)
    const year = yearSummary(data.games, data.unlocksThisYear, data.minutesThisYear)
    const heatmap = buildHeatmap({ today: data.activity.today, playtime: data.activity.playtime, unlocks: data.activity.unlockTimes })
    const counts = listCounts(data.games, data.unowned)
    const covers = listCovers([...data.games, ...data.unowned])
    // Clave del mes en curso (YYYY-MM-01, hora de Madrid) y su nombre, para «en diciembre» en Tu año.
    const monthKey = `${data.activity.today.slice(0, 7)}-01`
    const month = MONTH.format(new Date(`${monthKey}T12:00:00Z`))
    const linked = data.steam.linked
    const hidden = linked && data.steam.visibility !== null && data.steam.visibility !== 'publico'

    const weekFrom = Date.parse(`${data.activity.today}T00:00:00Z`) - 6 * 86400_000
    const weekMinutes = data.activity.playtime.reduce((s, r) => s + (Date.parse(`${r.date}T00:00:00Z`) >= weekFrom ? r.minutes : 0), 0)
    const weekUnlocks = data.activity.unlockTimes.filter((t) => Date.parse(`${madridDate(t)}T00:00:00Z`) >= weekFrom).length

    const head = (
        <header className="home-top hg-enter" style={enter(0)}>
            <div className="home-top__row">
                <div>
                    <h1 className="home-hello">{data.username ? `${greeting(now)}, ${data.username}` : greeting(now)}</h1>
                    <p className="home-sub">
                        {!linked ? (
                            <span>Conecta tu cuenta de Steam para ver tu biblioteca y tus logros.</span>
                        ) : (
                            <span>
                                Esta semana llevas <b>{formatHours(weekMinutes)}</b> y{' '}
                                <b>
                                    {weekUnlocks} {weekUnlocks === 1 ? 'logro' : 'logros'}
                                </b>
                                .
                            </span>
                        )}
                        {hidden && (
                            <span className="home-sub__warn">
                                <AlertTriangle aria-hidden /> Tu perfil de Steam oculta los detalles de juego: no se pueden leer horas ni logros.{' '}
                                <Link href="/perfil">Cómo cambiarlo</Link>
                            </span>
                        )}
                    </p>
                </div>
                {linked && (
                    <div className="home-top__end">
                        <WeekStrip data={data} />
                        <SyncButton
                            variant="secondary"
                            className="home-sync"
                            hint={data.steam.lastSyncAt ? `Sincronizado ${timeAgo(data.steam.lastSyncAt, now)}` : 'Aún sin sincronizar'}
                            hintTitle={data.steam.lastSyncAt ? new Date(data.steam.lastSyncAt).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' }) : undefined}
                        />
                    </div>
                )}
            </div>
            {linked && <ListShortcuts counts={counts} limit={data.playingLimit} covers={covers} style={enter(1)} />}
        </header>
    )

    if (!linked) {
        return (
            <div className="home">
                {head}
                <ConnectCard />
            </div>
        )
    }

    const free = Math.max(0, data.playingLimit - playing.length)
    const pace = weeklyPace(data.activity.playtime, data.activity.today)
    const horizon = queueHorizon(queue, pace, free > 0)
    const queueTotal = queueMinutes(queue)
    const pending = new Set(queue.map((g) => g.appid))
    const tracked = new Set([...data.games, ...data.unowned].map((g) => g.appid))
    const deals = data.wishlist.filter(isAtHistoricalLow).sort((a, b) => (b.discount_percent ?? 0) - (a.discount_percent ?? 0))
    const parked = parkedGames(data.games, now)
    const rating = year.averageRating
    const longest = longestDay(heatmap)

    return (
        <div className="home">
            {head}

            <section className="hg-enter" style={enter(2)} aria-labelledby="home-playing">
                <div className="home-head">
                    <Head
                        id="home-playing"
                        title="Continuar jugando"
                        count={`${playing.length} de ${data.playingLimit} a la vez`}
                        more={{ href: '/biblioteca?estado=jugando', label: 'Ver todos' }}
                    />
                </div>
                <div className="home-playing">
                    {playing.map((g) => (
                        <PlayingTile key={g.appid} game={g} rarest={data.rarestPercent[g.appid]} now={now} />
                    ))}
                    {free > 0 && <FreeSlot next={queue[0]} />}
                </div>
            </section>

            <section className="hg-enter" style={enter(3)} aria-labelledby="home-queue">
                {queue.length === 0 ? (
                    <>
                        <div className="home-head">
                            <Head id="home-queue" title="Pendientes" />
                        </div>
                        <p className="home-empty">
                            Tu lista de pendientes está vacía.{' '}
                            {counts.bandeja > 0 ? (
                                <Link href="/biblioteca/bandeja">
                                    <Inbox aria-hidden /> Clasifica los {counts.bandeja} de la bandeja
                                </Link>
                            ) : (
                                'Busca un juego para añadirlo.'
                            )}
                        </p>
                    </>
                ) : (
                    <>
                        <Carousel
                            label="Tus pendientes, en orden"
                            className="home-queue"
                            head={
                                <Head
                                    id="home-queue"
                                    title="Pendientes"
                                    count={`${queue.length} ${queue.length === 1 ? 'juego' : 'juegos'}${queueTotal ? `, unas ${Math.round(queueTotal / 60)} h` : ''}`}
                                    more={{ href: '/biblioteca?estado=pendiente', label: 'Ordenar' }}
                                />
                            }
                        >
                            {queue.map((g, i) => (
                                <Poster key={g.appid} game={g} index={i} weeks={horizon[i]} freeSlot={free > 0} />
                            ))}
                        </Carousel>
                        {pace > 0 && (
                            <p className="home-note">
                                Calculado a tu ritmo de los últimos 28 días, <b>{formatHours(pace)} por semana</b>.
                                {queueTotal > 0 && ` A ese ritmo acabas todos tus pendientes en unas ${Math.max(1, Math.round(queueTotal / pace))} semanas.`}
                            </p>
                        )}
                    </>
                )}
            </section>

            {deals.length > 0 && (
                <section className="hg-enter" style={enter(4)} aria-labelledby="home-deals">
                    <Carousel
                        label="Juegos de tu wishlist en su mínimo histórico"
                        className="home-deals"
                        head={
                            <Head
                                id="home-deals"
                                title="En su mínimo histórico"
                                count={`${deals.length} de los ${data.wishlist.length} de tu wishlist`}
                                more={{ href: '/wishlist?filtro=minimo', label: 'Ver en la wishlist' }}
                            />
                        }
                    >
                        {deals.map((g) => (
                            <Deal key={g.appid} game={g} queued={pending.has(g.appid)} />
                        ))}
                    </Carousel>
                </section>
            )}

            {parked.length > 0 && (
                <section className="hg-enter" style={enter(5)} aria-labelledby="home-parked">
                    <Carousel
                        label="Juegos aparcados"
                        className="home-parked"
                        head={
                            <Head
                                id="home-parked"
                                title="Aparcados"
                                count={`${parked.length} ${parked.length === 1 ? 'juego' : 'juegos'} con más de 60 días sin jugar`}
                                more={{ href: '/biblioteca?estado=pausado', label: 'Ver pausados' }}
                            />
                        }
                    >
                        {parked.map((p) => (
                            <Parked key={p.game.appid} game={p.game} days={p.days} />
                        ))}
                    </Carousel>
                </section>
            )}

            <div className="home-cols">
                <section className="home-panel hg-enter" style={enter(6)} aria-labelledby="home-activity">
                    <div className="home-head">
                        <Head id="home-activity" title="Logros recientes" more={{ href: '/logros/historial', label: 'Historial' }} />
                    </div>
                    {activity.length === 0 ? (
                        <p className="home-empty">Aparecerán aquí al sincronizar.</p>
                    ) : (
                        <ul className="hg-achs">
                            {activity.map((a, i) => (
                                <ActivityItem key={`${a.kind}-${a.appid}-${a.at}-${a.kind === 'logro' ? a.achievement.display_name : ''}`} item={a} index={i} now={now} />
                            ))}
                        </ul>
                    )}
                </section>
                <section className="home-panel hg-enter" style={enter(7)} aria-labelledby="home-soon">
                    <div className="home-head">
                        <Head id="home-soon" title="Sale pronto" more={{ href: '/wishlist', label: 'Wishlist' }} />
                    </div>
                    <Suspense fallback={<SoonSkeleton />}>
                        <SoonList data={data} today={data.activity.today} tracked={tracked} pending={pending} />
                    </Suspense>
                </section>
            </div>

            <section className="home-panel home-year hg-enter" style={enter(8)} aria-labelledby="home-year">
                <div className="home-head">
                    <Head id="home-year" title="Tu año" count={heatmapRangeLabel(heatmap)} more={{ href: '/estadisticas', label: 'Ver estadísticas' }} />
                </div>
                <dl className="home-figs">
                    <div>
                        <dd>
                            <CountUp value={Math.round(year.minutes / 60)} />
                            <small>h</small>
                        </dd>
                        <dt>jugadas este año</dt>
                    </div>
                    <div>
                        <dd>
                            <CountUp value={Math.round(minutesInMonth(data.activity.playtime, monthKey) / 60)} />
                            <small>h</small>
                        </dd>
                        <dt>en {month}</dt>
                    </div>
                    <div>
                        <dd>
                            <CountUp value={year.unlocks} />
                        </dd>
                        <dt>{year.unlocks === 1 ? 'logro' : 'logros'}</dt>
                    </div>
                    <div>
                        <dd>
                            <CountUp value={year.completed} />
                        </dd>
                        <dt>{year.completed === 1 ? 'completado' : 'completados'}</dt>
                    </div>
                    {rating !== null && (
                        <div className={`home-figs__score sc-${ratingTier(rating)}`}>
                            <dd>
                                <Star aria-hidden />
                                <CountUp value={rating} decimals={1} />
                            </dd>
                            <dt>tu nota media</dt>
                        </div>
                    )}
                </dl>
                <ActivityHeatmap
                    map={heatmap}
                    className="home-heat"
                    labelledBy="home-year"
                    weekdays
                    range={false}
                    footer={
                        heatmap.totals.activeDays > 0 && (
                            <span className="home-heat__sum">
                                <b>{heatmap.totals.activeDays}</b> {heatmap.totals.activeDays === 1 ? 'día' : 'días'} con actividad
                                {longest && (
                                    <>
                                        {' '}
                                        · el más largo, <b>{formatHours(longest.minutes)}</b>
                                    </>
                                )}
                            </span>
                        )
                    }
                />
            </section>
        </div>
    )
}
