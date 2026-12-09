'use client'

import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import { Check, Flag } from 'lucide-react'
import type { LibraryGame } from '@/lib/tracker'
import { formatHours } from '@/lib/format'
import { GAME_GOALS, goalProgress, parseGoal } from '@/lib/game-goal'
import { durationLegs, exactHours, madridToday, playedDay, type DurationLeg } from '@/lib/game-page'
import { Spinner } from '@/components/ui/spinner'
import { useGame } from './GameContext'
import { HoursSkeleton } from './GameSkeleton'

type CSSVars = CSSProperties & Record<`--${string}`, string | number>

const SOURCE_NOTE = {
    hltb: 'Duraciones de HowLongToBeat.',
    steamspy: 'La historia, según la mediana de SteamSpy.',
} as const

/** Tus horas sobre lo que dura el juego, en tres tramos. Si es tuyo, cada tramo se pulsa para ponerlo como objetivo (#24). */
export default function GameHours() {
    const { state } = useGame()
    if (state.kind === 'cargando') return <HoursSkeleton />
    return (
        <section id="partida" className="ficha-sec ficha-in" aria-labelledby="ficha-hours">
            {state.kind === 'ok' ? <OwnedHours game={state.game} /> : <JustDuration />}
        </section>
    )
}

function OwnedHours({ game }: { game: LibraryGame }) {
    const { duration, openComplete } = useGame()
    const last = game.rtime_last_played && playedDay(madridToday(new Date(game.rtime_last_played)), madridToday())
    const recent = [
        last && `Última vez, ${last.toLowerCase()}.`,
        game.playtime_2weeks > 0 && `${formatHours(game.playtime_2weeks)} en dos semanas.`,
    ].filter(Boolean)
    const progress = goalProgress(game)
    // Con objetivo 100 %, al llegar al 100 % de logros se propone marcarlo como completado.
    const suggestComplete = !game.endless && progress.goal === 'completo' && progress.done && game.status !== 'completado'

    return (
        <>
            <div className="ficha-sec__head">
                <h2 id="ficha-hours">
                    {game.playtime_forever > 0 ? exactHours(game.playtime_forever) : 'Sin jugar'}{' '}
                    <small>{game.playtime_forever > 0 ? 'jugadas' : 'todavía'}</small>
                </h2>
                {recent.length > 0 && <p>{recent.join(' ')}</p>}
            </div>
            {game.endless ? (
                <p className="ficha-say ficha-in">Lo juegas por jugar. Con la marca Sin final no hay objetivo ni horas que cumplir.</p>
            ) : (
                <>
                    <GoalLegs game={game} />
                    <p className="ficha-foot">
                        Pulsa un tramo para ponerlo como objetivo. {duration.source ? SOURCE_NOTE[duration.source] : 'HowLongToBeat aún no sabe cuánto dura.'}
                    </p>
                    {suggestComplete && (
                        <div className="ficha-next" role="status">
                            <p>{progress.basis === 'logros' ? 'Tienes todos los logros.' : 'Has cumplido tu objetivo.'} ¿Lo das por terminado?</p>
                            <button type="button" className="ficha-btn ficha-btn--sm" onClick={openComplete}>
                                Completar
                            </button>
                        </div>
                    )}
                </>
            )}
        </>
    )
}

/** Los tres tramos como un grupo de opciones: con las flechas se pasa de uno a otro. */
function GoalLegs({ game }: { game: LibraryGame }) {
    const { duration, actions } = useGame()
    const goal = parseGoal(game.goal)
    const legs = durationLegs(duration, {
        minutes: game.playtime_forever,
        unlocked: game.achievements_unlocked ?? 0,
        total: game.achievements_total ?? 0,
    })

    function onKey(e: KeyboardEvent<HTMLDivElement>) {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
        if (!step) return
        e.preventDefault()
        if (actions.pending) return
        const next = GAME_GOALS[(GAME_GOALS.indexOf(goal) + step + GAME_GOALS.length) % GAME_GOALS.length]
        actions.setGoal(next)
        e.currentTarget.querySelector<HTMLButtonElement>(`[data-goal='${next}']`)?.focus()
    }

    return (
        <div className="ficha-legs ficha-legs--goal" role="radiogroup" aria-label="Tu objetivo" onKeyDown={onKey}>
            {legs.map((leg, i) => {
                const on = leg.goal === goal
                return (
                    <button
                        key={leg.goal}
                        type="button"
                        role="radio"
                        className="ficha-leg"
                        aria-checked={on}
                        tabIndex={on ? 0 : -1}
                        data-goal={leg.goal}
                        style={{ '--i': i, '--c': `var(--step-${i + 1})` } as CSSVars}
                        onClick={() => actions.setGoal(leg.goal)}
                    >
                        <LegBody leg={leg}>
                            {on && leg.done ? (
                                <span className="ficha-leg__goal">
                                    <Flag aria-hidden /> Objetivo cumplido
                                </span>
                            ) : (
                                <>
                                    <span className="ficha-leg__note">
                                        {leg.done && <Check aria-hidden />}
                                        {leg.note}
                                    </span>
                                    {on && (
                                        <span className="ficha-leg__goal">
                                            {actions.pending === `goal:${leg.goal}` ? <Spinner /> : <Flag aria-hidden />}
                                            <span>Tu objetivo</span>
                                        </span>
                                    )}
                                </>
                            )}
                        </LegBody>
                    </button>
                )
            })}
        </div>
    )
}

const FIRST_LEG = { historia: 'de historia', extras: 'con extras', completo: 'para el 100 %' } as const

/** Sin el juego (o sin sesión): lo que dura, a escala. */
function JustDuration() {
    const { duration, achievementsTotal } = useGame()
    const legs = durationLegs(duration, null, achievementsTotal)
    if (legs.length === 0) {
        return (
            <>
                <div className="ficha-sec__head">
                    <h2 id="ficha-hours">
                        Duración <small>sin datos</small>
                    </h2>
                </div>
                <p className="ficha-say">HowLongToBeat aún no sabe cuánto dura este juego.</p>
            </>
        )
    }
    return (
        <>
            <div className="ficha-sec__head">
                <h2 id="ficha-hours">
                    Unas {formatHours(legs[0].minutes!)} <small>{FIRST_LEG[legs[0].goal]}</small>
                </h2>
            </div>
            <div className="ficha-legs ficha-legs--goal">
                {legs.map((leg, i) => (
                    <div
                        key={leg.goal}
                        className="ficha-leg"
                        style={
                            {
                                '--i': i,
                                '--c': `var(--step-${GAME_GOALS.indexOf(leg.goal) + 1})`,
                                '--w': leg.weight,
                                '--len': `${leg.length * 100}%`,
                            } as CSSVars
                        }
                    >
                        <LegBody leg={leg}>
                            <span className="ficha-leg__note">{leg.note}</span>
                        </LegBody>
                    </div>
                ))}
            </div>
            {duration.source && <p className="ficha-foot">{SOURCE_NOTE[duration.source]}</p>}
        </>
    )
}

function LegBody({ leg, children }: { leg: DurationLeg; children: ReactNode }) {
    return (
        <>
            <span className="ficha-leg__bar" aria-hidden>
                <span style={{ width: `${leg.fraction * 100}%` }} />
            </span>
            <span className="ficha-leg__top">
                <span>{leg.name}</span>
                <b>{leg.minutes === null ? '—' : formatHours(leg.minutes)}</b>
            </span>
            <span className="ficha-leg__sub">{children}</span>
        </>
    )
}
