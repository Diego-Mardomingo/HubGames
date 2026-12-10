'use client'

import { useId, useRef, useState, type FormEvent } from 'react'
import { Pencil, Star } from 'lucide-react'
import RatingDots from '@/components/tracker/RatingDots'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { formatRating } from '@/lib/scores'
import { STATUS_LABELS, type LibraryGame } from '@/lib/tracker'
import { useGame } from './GameContext'

/** Botón de tu nota y su editor: flota junto a ella o, en el móvil, sube como hoja inferior. No cambia el juego de lista. */
export default function RatingEditor({ game }: { game: LibraryGame }) {
    const [open, setOpen] = useState<'popover' | 'sheet' | null>(null)
    const button = useRef<HTMLButtonElement>(null)
    // Con la reseña a medias, un clic fuera no la tira: se sale con Cancelar o Esc.
    const [writing, setWriting] = useState(false)
    const { rating, review } = game
    const title = rating === null ? 'Poner nota' : 'Editar nota'
    const show = (as: typeof open) => {
        setWriting(false)
        setOpen(as)
    }
    const close = () => show(null)
    const keepWriting = (e: Event) => writing && e.preventDefault()

    return (
        <>
            <Popover
                open={open === 'popover'}
                onOpenChange={(o) => show(!o ? null : window.matchMedia('(max-width: 640px)').matches ? 'sheet' : 'popover')}
            >
                <PopoverTrigger ref={button} className="ficha-btn ficha-btn--sm ficha-btn--soft">
                    {rating === null && <Star aria-hidden />}
                    {rating !== null && review ? 'Editar nota y reseña' : title}
                </PopoverTrigger>
                {/* Con esta separación sale por debajo de la tarjeta; en ventanas bajas, Radix lo sube y tapa la nota de antes */}
                <PopoverContent
                    align="start"
                    sideOffset={26}
                    collisionPadding={{ top: 12, bottom: 12, left: 12, right: 36 }}
                    className="ficha-rate"
                    aria-label={title}
                    onInteractOutside={keepWriting}
                >
                    <RatingForm game={game} onWriting={setWriting} onClose={close} />
                </PopoverContent>
            </Popover>
            <Sheet open={open === 'sheet'} onOpenChange={(o) => !o && close()}>
                <SheetContent
                    side="bottom"
                    className="ficha-rate"
                    aria-describedby={undefined}
                    onInteractOutside={keepWriting}
                    onCloseAutoFocus={(e) => {
                        e.preventDefault()
                        button.current?.focus()
                    }}
                >
                    <SheetTitle className="sr-only">{title}</SheetTitle>
                    <RatingForm game={game} onWriting={setWriting} onClose={close} />
                </SheetContent>
            </Sheet>
        </>
    )
}

function RatingForm({ game, onWriting, onClose }: { game: LibraryGame; onWriting: (writing: boolean) => void; onClose: () => void }) {
    const { setVerdict } = useGame().actions
    const id = useId()
    const form = useRef<HTMLFormElement>(null)
    // Lo que había al abrir: al guardar cambia el juego y el editor aún se está cerrando.
    const [start] = useState({ rating: game.rating, review: game.review ?? '' })
    const [rating, setRating] = useState(start.rating)
    const [review, setReview] = useState(start.review)
    const [reviewOpen, setReviewOpen] = useState(start.review !== '')
    const [saving, setSaving] = useState(false)
    const [failed, setFailed] = useState(false)
    const isNew = start.rating === null
    const changed = rating !== start.rating || review.trim() !== start.review.trim()

    async function submit(e: FormEvent) {
        e.preventDefault()
        if (saving) return
        if (!changed) return onClose()
        setSaving(true)
        setFailed(false)
        const saved = await setVerdict({ rating, review: review.trim() || null })
        setSaving(false)
        if (saved) onClose()
        else setFailed(true)
    }

    return (
        <form ref={form} className="ficha-rate__form" onSubmit={submit}>
            <div className="ficha-rate__head">
                <h2 id={`${id}-title`}>{isNew ? 'Poner nota' : 'Editar nota'}</h2>
                <p>
                    Sigue en <b className={`st-${game.status}`}>{STATUS_LABELS[game.status]}</b>
                </p>
            </div>
            <RatingDots value={rating} labelledBy={`${id}-title`} onChange={setRating} onSubmit={() => form.current?.requestSubmit()} />
            <div className="ficha-rate__under">
                {!isNew && rating !== start.rating ? (
                    <span>Antes, un {formatRating(start.rating!)}</span>
                ) : (
                    <>
                        <span className="ficha-rate__mouse">Medio punto: mitad izquierda del círculo</span>
                        <span className="ficha-rate__touch">Otro toque igual quita medio punto</span>
                    </>
                )}
                {!isNew && rating !== null && (
                    <button
                        type="button"
                        className="ficha-link"
                        onClick={() => {
                            setRating(null)
                            // El enlace desaparece: el foco vuelve a la nota.
                            form.current?.querySelector<HTMLElement>('[role="slider"]')?.focus()
                        }}
                    >
                        Quitar nota
                    </button>
                )}
            </div>
            {reviewOpen ? (
                <div className="ficha-rate__review">
                    <label htmlFor={`${id}-review`}>Reseña</label>
                    <textarea
                        id={`${id}-review`}
                        className="hg-input"
                        rows={3}
                        value={review}
                        placeholder="¿Qué te ha parecido?"
                        autoFocus={start.review === ''}
                        onChange={(e) => {
                            setReview(e.target.value)
                            onWriting(e.target.value.trim() !== start.review.trim())
                        }}
                    />
                </div>
            ) : (
                <button type="button" className="ficha-btn ficha-btn--sm ficha-btn--soft ficha-rate__add" onClick={() => setReviewOpen(true)}>
                    <Pencil aria-hidden /> Añadir reseña
                </button>
            )}
            {failed && (
                <p className="alert alert--error" role="alert">
                    No se pudo guardar. Prueba otra vez.
                </p>
            )}
            <div className="ficha-rate__foot">
                <button type="button" className="ficha-btn ficha-btn--soft" onClick={onClose}>
                    Cancelar
                </button>
                <button type="submit" className="ficha-btn ficha-btn--inv" disabled={!changed} aria-busy={saving || undefined}>
                    {saving && <Spinner />} {failed ? 'Reintentar' : 'Guardar'}
                </button>
            </div>
        </form>
    )
}
