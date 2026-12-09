import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { getCatalogGame, getHltb, parseAppid, type CatalogGame } from '@/lib/catalog'
import { gameDuration } from '@/lib/library'
import { genreSentence, madridToday, releaseInfo, storeDate, type ReleaseInfo } from '@/lib/game-page'
import { metacriticScore, steamReviewScore, type Score } from '@/lib/scores'
import { htmlToParagraphs, parseGenres, parseScreenshots, parseTrailers } from '@/lib/steam-text'
import { storePrice } from '@/lib/store-price'
import { jsonLd, SITE_NAME, SITE_URL } from '@/lib/seo'
import { GameProvider } from './GameContext'
import GameActions, { BackLink } from './GameActions'
import GameTicket from './GameTicket'
import GameDock from './GameDock'
import GameHours from './GameHours'
import GameAchievements from './GameAchievements'
import { LastDays, WishlistSince } from './GameActivity'
import GameToast from './GameToast'
import GameMedia, { HeroImage } from './Media'
import '@/styles/lists.css'
import './juego.css'
import './logros.css'

interface Props {
    params: Promise<{ appid: string }>
}

/** Texto plano de la descripción corta de Steam, recortado a ~160 caracteres para buscadores y tarjetas. */
function metaDescription(game: CatalogGame): string {
    const text = htmlToParagraphs(game.short_description).join(' ').trim()
    if (!text) return `${game.name}: logros, duración, notas, tráiler y capturas en HubGames.`
    return text.length <= 160 ? text : `${text.slice(0, 157).replace(/\s+\S*$/, '')}…`
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const appid = parseAppid((await params).appid)
    const game = appid ? await getCatalogGame(appid) : null
    if (!game) return { title: 'Juego no encontrado', robots: { index: false, follow: true } }
    const description = metaDescription(game)
    const url = `/juego/${game.steam_appid}`
    const images = game.header_image ? [{ url: game.header_image, width: 460, height: 215, alt: game.name }] : undefined
    return {
        title: game.name,
        description,
        alternates: { canonical: url },
        // openGraph y twitter sustituyen enteros a los del layout raíz: van completos (sin portada, la de HubGames).
        openGraph: {
            type: 'website',
            locale: 'es_ES',
            siteName: SITE_NAME,
            url,
            title: game.name,
            description,
            ...(images && { images }),
        },
        twitter: { card: 'summary_large_image', title: game.name, description, ...(images && { images: [images[0].url] }) },
    }
}

/** Datos estructurados del juego (schema.org/VideoGame). Sin `aggregateRating`: no guardamos el número de reseñas. */
function gameJsonLd(game: CatalogGame, genres: string[], description: string): string {
    const org = (name: string) => ({ '@type': 'Organization', name })
    const published = storeDate(game.release_date_text) ?? game.release_date
    return jsonLd({
        '@type': 'VideoGame',
        '@id': `${SITE_URL}/juego/${game.steam_appid}#game`,
        name: game.name,
        url: `${SITE_URL}/juego/${game.steam_appid}`,
        description,
        ...(game.header_image && { image: game.header_image }),
        ...(genres.length > 0 && { genre: genres }),
        gamePlatform: 'PC',
        operatingSystem: 'Windows',
        applicationCategory: 'Game',
        ...(published && { datePublished: published }),
        ...(game.developers?.length && { author: game.developers.map(org) }),
        ...(game.publishers?.length && { publisher: game.publishers.map(org) }),
        sameAs: `https://store.steampowered.com/app/${game.steam_appid}/`,
    })
}

/** Una nota de la cabecera, que lleva a su fuente en una pestaña nueva (sin dirección, solo la nota). */
function ScoreBadge({ value, name, score, href, title }: { value: string; name: string; score: Score; href: string | null; title: string }) {
    const className = `ficha-score sc-${score.tier}`
    const body = (
        <>
            <b>{value}</b>
            <span>
                {name}
                <small>{score.label}</small>
            </span>
        </>
    )
    if (!href) return <span className={className}>{body}</span>
    return (
        <a className={className} href={href} target="_blank" rel="noreferrer" title={title}>
            {body}
        </a>
    )
}

/** Datos del juego: solo las filas que el catálogo sabe. */
function GameFacts({ game, release, genres, storeUrl }: { game: CatalogGame; release: ReleaseInfo | null; genres: string; storeUrl: string }) {
    const studio = (game.developers ?? []).join(', ')
    const publisher = (game.publishers ?? []).join(', ')
    const website = game.website && /^https?:\/\//i.test(game.website) && URL.canParse(game.website) ? game.website : null
    const rows: [string, ReactNode][] = [
        ['Estudio', studio],
        ['Editora', publisher !== studio && publisher],
        ['Lanzamiento', release && (release.soon ? `Próximamente, ${release.date}` : release.date)],
        ['Géneros', genres],
        ['Precio', game.is_free && 'Gratis'],
    ]
    return (
        <dl className="ficha-rows ficha-rows--facts">
            {rows.map(
                ([label, value]) =>
                    value && (
                        <div key={label}>
                            <dt>{label}</dt>
                            <dd>{value}</dd>
                        </div>
                    ),
            )}
            <WishlistSince />
            {website && (
                <div>
                    <dt>Web oficial</dt>
                    <dd>
                        <a className="ficha-link" href={website} target="_blank" rel="noreferrer">
                            {new URL(website).hostname.replace(/^www\./, '')}
                        </a>
                    </dd>
                </div>
            )}
            <div>
                <dt>En Steam</dt>
                <dd>
                    <a className="ficha-link" href={storeUrl} target="_blank" rel="noreferrer">
                        Abrir la tienda
                    </a>
                </dd>
            </div>
        </dl>
    )
}

/** Clase del título: los nombres largos van más pequeños para no comerse la portada. */
function titleClass(name: string): string {
    return `ficha-title${name.length > 44 ? ' is-longer' : name.length > 20 ? ' is-long' : ''}`
}

/** Ficha de un juego (#22): datos de Steam en el servidor y, en el cliente, los tuyos (estado, horas, logros, precio). */
export default async function JuegoPage({ params }: Props) {
    const appid = parseAppid((await params).appid)
    if (!appid) notFound()
    const [game, hltb] = await Promise.all([getCatalogGame(appid), getHltb(appid)])
    if (!game) notFound()

    const genres = parseGenres(game.genres)
    const genreText = genreSentence(genres)
    const release = releaseInfo(game, madridToday())
    const screenshots = parseScreenshots(game.screenshots)
    const trailers = parseTrailers(game.movies).slice(0, 4)
    const hasMedia = trailers.length + screenshots.length > 0
    const lead = htmlToParagraphs(game.short_description).join(' ')
    const about = htmlToParagraphs(game.about_the_game)
    const storeUrl = `https://store.steampowered.com/app/${appid}/`

    return (
        <GameProvider
            info={{
                appid,
                name: game.name,
                storeUrl,
                store: storePrice(game.price_overview),
                isFree: game.is_free ?? false,
                comingSoon: game.coming_soon ?? false,
                duration: gameDuration({
                    hltb_main: hltb?.main ?? null,
                    hltb_main_extra: hltb?.main_extra ?? null,
                    hltb_completionist: hltb?.completionist ?? null,
                    steamspy_median_forever: game.steamspy_median_forever,
                }),
                achievementsTotal: game.achievements_total,
            }}
        >
            <div className="ficha">
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: gameJsonLd(game, genres, metaDescription(game)) }} />
                <div className="ficha-art">
                    <HeroImage appid={appid} headerImage={game.header_image} sizes="100vw" />
                </div>
                <div className="ficha-canvas">
                    <BackLink />
                    <header className="ficha-hero">
                        <div>
                            <h1 className={titleClass(game.name)}>{game.name}</h1>
                            {(release || genreText) && (
                                <p className="ficha-facts">
                                    {release && (
                                        <span>
                                            {release.soon && 'Próximamente, '}
                                            <b>{release.date}</b>
                                            {release.ago && `, ${release.ago}`}
                                        </span>
                                    )}
                                    {genreText && <span>{genreText}</span>}
                                </p>
                            )}
                            {(game.metacritic_score !== null || game.steamspy_userscore !== null) && (
                                <div className="ficha-scores">
                                    {game.metacritic_score !== null && (
                                        <ScoreBadge
                                            value={String(game.metacritic_score)}
                                            name="Metacritic"
                                            score={metacriticScore(game.metacritic_score)}
                                            href={game.metacritic_url}
                                            title="Abrir en Metacritic"
                                        />
                                    )}
                                    {game.steamspy_userscore !== null && (
                                        <ScoreBadge
                                            value={`${game.steamspy_userscore} %`}
                                            name="Reseñas de Steam"
                                            score={steamReviewScore(game.steamspy_userscore)}
                                            href={`${storeUrl}#app_reviews_hash`}
                                            title="Leer las reseñas en Steam"
                                        />
                                    )}
                                </div>
                            )}
                            <GameActions />
                        </div>
                        <GameTicket />
                    </header>
                    <GameDock headerImage={game.header_image} hasMedia={hasMedia} />

                    <div className="ficha-duo">
                        <GameHours />
                        <GameAchievements />
                    </div>

                    {hasMedia && <GameMedia trailers={trailers} screenshots={screenshots} name={game.name} storeUrl={storeUrl} />}

                    <section id="juego" className="ficha-sec" aria-labelledby="ficha-about">
                        <h2 id="ficha-about">De qué va</h2>
                        <div className="ficha-about">
                            <div>
                                <p className="ficha-lead">{lead || about[0] || 'Steam no da la descripción de este juego.'}</p>
                                {about.length > (lead ? 0 : 1) && (
                                    <details>
                                        <summary className="ficha-link">Leer la descripción completa</summary>
                                        {about.map((p, i) => (
                                            <p key={i}>{p}</p>
                                        ))}
                                    </details>
                                )}
                            </div>
                            <LastDays />
                            <GameFacts game={game} release={release} genres={genreText} storeUrl={storeUrl} />
                        </div>
                    </section>
                </div>
                <GameToast />
            </div>
        </GameProvider>
    )
}
