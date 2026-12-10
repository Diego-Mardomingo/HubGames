import { Skeleton, SkeletonZone } from '@/components/ui/skeleton'
import '@/styles/lists.css'
import '@/components/dashboard/carousel.css'
import './juego.css'
import './logros.css'

const PILL = { borderRadius: 999 }
const BAR = { borderRadius: 99 }

/** Las acciones mientras llega lo tuyo: en móvil, dos grandes y tres pequeñas, como las de verdad. */
export function ActionsSkeleton() {
    return (
        <div className="ficha-acts" role="status" aria-busy="true" aria-label="Cargando tus datos">
            {[98, 128, 130, 116, 114].map((w, i) => (
                <Skeleton key={i} className={`ficha-acts__skel${i < 2 ? ' is-main' : ''}`} w={w} style={PILL} />
            ))}
        </div>
    )
}

/** «52 h 20 min jugadas» y los tres tramos. */
export function HoursSkeleton() {
    return (
        <section id="partida" className="ficha-sec" aria-hidden>
            <div className="ficha-sec__head">
                <h2>
                    <Skeleton shape="text" w="11ch" />
                </h2>
            </div>
            <div className="ficha-legs ficha-legs--goal">
                {[0, 1, 2].map((i) => (
                    <div key={i} className="ficha-leg">
                        <Skeleton h={8} w="100%" style={BAR} />
                        <span className="ficha-leg__top">
                            <span>
                                <Skeleton shape="text" w="8ch" />
                            </span>
                            <b>
                                <Skeleton shape="text" w="4ch" />
                            </b>
                        </span>
                        <span className="ficha-leg__sub">
                            <Skeleton shape="text" w="11ch" />
                        </span>
                    </div>
                ))}
            </div>
            <p className="ficha-foot">
                <Skeleton shape="text" w="28ch" /> <Skeleton shape="text" w="20ch" />
            </p>
        </section>
    )
}

/** Cuántos logros, las cinco rarezas y tres logros. */
export function AchievementsSkeleton() {
    return (
        <section id="logros" className="ficha-sec" aria-hidden>
            <div className="ficha-sec__head">
                <h2>
                    <Skeleton shape="text" w="9ch" />
                </h2>
            </div>
            <div className="ficha-pair">
                <div>
                    <h3>Por rareza</h3>
                    <div className="ficha-tiers">
                        {[0, 1, 2, 3, 4].map((i) => (
                            <div key={i} className="ficha-tiers__skel">
                                <Skeleton shape="text" w="9ch" />
                                <Skeleton h={6} w="100%" style={BAR} />
                                <Skeleton shape="text" w="5ch" />
                            </div>
                        ))}
                    </div>
                </div>
                <div>
                    <h3>Los más fáciles</h3>
                    <ul className="ficha-achs">
                        {['62%', '48%', '56%'].map((w) => (
                            <li key={w} className="ficha-ach">
                                <div className="ficha-ach__skel">
                                    <Skeleton w={34} h={34} style={{ borderRadius: 7 }} />
                                    <span className="ficha-ach__text">
                                        <b>
                                            <Skeleton shape="text" w={w} />
                                        </b>
                                        <span>
                                            <Skeleton shape="text" w="75%" />
                                        </span>
                                    </span>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </section>
    )
}

/** Esqueleto de la ficha entera (`loading.tsx`): la misma cabecera sin la portada, las dos mitades y el carrusel. */
export default function GameSkeleton() {
    return (
        <SkeletonZone label="Cargando el juego">
            <div className="ficha">
                <div className="ficha-canvas">
                    <Skeleton className="ficha-back__skel" w={112} style={PILL} />
                    <div className="ficha-hero">
                        <div>
                            {/* Sin nombre no es el título de verdad: un div, para no sumar un h1 vacío al HTML */}
                            <div className="ficha-title">
                                <Skeleton shape="text" w="min(9ch, 100%)" />
                            </div>
                            <p className="ficha-facts">
                                <span>
                                    <Skeleton shape="text" w="17ch" />
                                </span>
                                <span>
                                    <Skeleton shape="text" w="25ch" />
                                </span>
                            </p>
                            <div className="ficha-scores">
                                {[0, 1].map((i) => (
                                    <Skeleton key={i} className="ficha-scores__skel" w={150} style={{ borderRadius: 12 }} />
                                ))}
                            </div>
                            <ActionsSkeleton />
                        </div>
                        <Skeleton className="ficha-ticket__skel" />
                    </div>
                    <div className="ficha-duo">
                        <HoursSkeleton />
                        <AchievementsSkeleton />
                    </div>
                    <section className="ficha-sec" aria-hidden>
                        <div className="home-head">
                            <h2>
                                <Skeleton shape="text" w="9ch" />
                            </h2>
                        </div>
                        <div className="ficha-rail ficha-rail--skel">
                            {[0, 1, 2, 3].map((i) => (
                                <Skeleton key={i} className="ficha-shot" />
                            ))}
                        </div>
                    </section>
                </div>
            </div>
        </SkeletonZone>
    )
}
