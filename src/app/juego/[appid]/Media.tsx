'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import Image from 'next/image'
import { ChevronLeft, ChevronRight, Play } from 'lucide-react'
import type Hls from 'hls.js'
import type { Screenshot, Trailer } from '@/lib/steam-text'
import Carousel from '@/components/dashboard/Carousel'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

/**
 * Imagen grande de la ficha: el arte "hero" de la biblioteca de Steam (1920×620, sin logo) y, si no existe, la
 * cabecera de la tienda. Sin imagen no se pinta nada. También la usa el resumen anual.
 */
export function HeroImage({ appid, headerImage, sizes = '(max-width: 1100px) 100vw, 1040px' }: { appid: number; headerImage: string | null; sizes?: string }) {
    const sources = [`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appid}/library_hero.jpg`, headerImage].filter(
        (s): s is string => !!s,
    )
    const [index, setIndex] = useState(0)
    const src = sources[index]
    if (!src) return null
    return (
        <span className={`juego__hero${index === 0 ? '' : ' juego__hero--header'}`}>
            <Image key={src} src={src} alt="" fill sizes={sizes} priority onError={() => setIndex((i) => i + 1)} />
        </span>
    )
}

/** Muchos llegan con el nombre del archivo («Launch_trailer»). */
const trailerName = (t: Trailer) => t.name.replace(/_+/g, ' ').trim()

/** Lo que enseña el visor: un tráiler o una captura. */
type View = { kind: 'trailer' | 'shot'; index: number }

/**
 * Tráiler y capturas en el carrusel del Inicio. Al pulsar se abren en el visor: las capturas se pasan con las flechas y
 * los tráileres se eligen por su nombre.
 */
export default function GameMedia({ trailers, screenshots, name, storeUrl }: { trailers: Trailer[]; screenshots: Screenshot[]; name: string; storeUrl: string }) {
    const [view, setView] = useState<View | null>(null)
    const count = screenshots.length
    const go = (delta: number) => setView((v) => (v?.kind === 'shot' ? { ...v, index: (v.index + delta + count) % count } : v))
    const poster = trailers[0]?.poster ?? screenshots[0]?.thumb

    function onKey(e: KeyboardEvent) {
        if (e.key === 'ArrowRight') go(1)
        if (e.key === 'ArrowLeft') go(-1)
    }

    const title = trailers.length === 0 ? 'Capturas' : count === 0 ? 'Tráiler' : 'Tráiler y capturas'
    const trailer = view?.kind === 'trailer' ? trailers[view.index] : null
    const shot = view?.kind === 'shot' ? screenshots[view.index] : null

    return (
        <section id="capturas" className="ficha-sec" aria-labelledby="ficha-media">
            <Carousel head={<h2 id="ficha-media">{title}</h2>} label={title} className="ficha-rail">
                {trailers.length > 0 && (
                    <div role="listitem">
                        <button type="button" className="ficha-shot" onClick={() => setView({ kind: 'trailer', index: 0 })}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- póster del CDN de Steam */}
                            {poster && <img src={poster} alt="" />}
                            <span className="ficha-shot__play">
                                <Play className="ficha-play" aria-hidden /> {trailers.length > 1 ? `Ver los ${trailers.length} tráileres` : 'Ver el tráiler'}
                            </span>
                        </button>
                    </div>
                )}
                {screenshots.map((s, i) => (
                    <div role="listitem" key={s.full}>
                        <button type="button" className="ficha-shot" onClick={() => setView({ kind: 'shot', index: i })} aria-label={`Ampliar la captura ${i + 1} de ${count}`}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- Steam ya sirve la miniatura a 600 px */}
                            <img src={s.thumb} alt="" loading={i > 2 ? 'lazy' : undefined} />
                        </button>
                    </div>
                ))}
            </Carousel>

            <Dialog open={view !== null} onOpenChange={(o) => !o && setView(null)}>
                <DialogContent className="ficha-viewer" onKeyDown={onKey} aria-describedby={undefined}>
                    <DialogTitle className="sr-only">{trailer ? `${name}: ${trailerName(trailer)}` : `${name}: captura ${(view?.index ?? 0) + 1} de ${count}`}</DialogTitle>
                    {trailer && (
                        <>
                            <div className="ficha-viewer__stage">
                                <TrailerVideo key={view!.index} trailer={trailer} storeUrl={storeUrl} />
                            </div>
                            {trailers.length > 1 && (
                                <div className="ficha-viewer__bar" role="group" aria-label="Tráileres">
                                    {trailers.map((t, i) => (
                                        <button
                                            key={`${t.name}-${i}`}
                                            type="button"
                                            className="ficha-btn ficha-btn--sm"
                                            aria-pressed={i === view!.index}
                                            onClick={() => setView({ kind: 'trailer', index: i })}
                                        >
                                            {trailerName(t)}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                    {shot && (
                        <>
                            {/* eslint-disable-next-line @next/next/no-img-element -- imagen a tamaño completo del CDN de Steam */}
                            <img className="ficha-viewer__shot" src={shot.full} alt="" />
                            {count > 1 && (
                                <div className="ficha-viewer__bar">
                                    <button type="button" className="ficha-btn ficha-btn--icon" onClick={() => go(-1)} aria-label="Anterior">
                                        <ChevronLeft aria-hidden />
                                    </button>
                                    <span aria-live="polite">
                                        {view!.index + 1} de {count}
                                    </span>
                                    <button type="button" className="ficha-btn ficha-btn--icon" onClick={() => go(1)} aria-label="Siguiente">
                                        <ChevronRight aria-hidden />
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </section>
    )
}

/** Steam sirve los tráileres en HLS; fuera de Safari se carga hls.js solo al abrir uno. */
function TrailerVideo({ trailer, storeUrl }: { trailer: Trailer; storeUrl: string }) {
    const ref = useRef<HTMLVideoElement>(null)
    const [failed, setFailed] = useState(false)
    const direct = trailer.mp4 || trailer.webm

    useEffect(() => {
        const video = ref.current
        if (!video || direct || !trailer.hls) return
        if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = trailer.hls
            video.play().catch(() => {})
            return
        }
        let hls: Hls | null = null
        let cancelled = false
        import('hls.js').then(({ default: HlsLib }) => {
            if (cancelled) return
            if (!HlsLib.isSupported()) {
                setFailed(true)
                return
            }
            hls = new HlsLib()
            hls.on(HlsLib.Events.ERROR, (_, data) => {
                if (data.fatal) setFailed(true)
            })
            hls.loadSource(trailer.hls!)
            hls.attachMedia(video)
            video.play().catch(() => {})
        })
        return () => {
            cancelled = true
            hls?.destroy()
        }
    }, [trailer, direct])

    if (failed) {
        return (
            <p className="ficha-viewer__error">
                No se puede reproducir aquí.{' '}
                <a className="ficha-link" href={storeUrl} target="_blank" rel="noreferrer">
                    Verlo en Steam
                </a>
            </p>
        )
    }
    return (
        <video ref={ref} controls autoPlay={!!direct} playsInline poster={trailer.poster ?? undefined} onError={() => direct && setFailed(true)}>
            {trailer.webm && <source src={trailer.webm} type="video/webm" />}
            {trailer.mp4 && <source src={trailer.mp4} type="video/mp4" />}
        </video>
    )
}
