'use client'

import { useState, type CSSProperties, type ReactNode } from 'react'
import { AlertTriangle, Check, Clock, Flag, Loader2, Minus, Pencil, Plus, Target, Trophy } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { GOAL_KINDS, GOAL_LABELS, GOAL_MAX, goalPace, monthName, type GoalKind, type GoalPace } from '@/lib/goals'

type Targets = Record<GoalKind, number>

interface Props {
    userId: string
    month: string
    /** Las guardadas; vacío = aún no has aceptado ninguna este mes. */
    saved: Partial<Targets>
    suggested: Targets
    progress: Targets
    /** Fracción del mes que ha pasado. */
    elapsed: number
    /** Día de hoy y días del mes, para la marca de «hoy» en las barras. */
    today: { day: number; days: number }
}

const PACE_LABELS: Record<GoalPace, string> = { cumplida: '¡Cumplida!', al_dia: 'Vas al día', por_detras: 'Vas por detrás' }

/** Color e icono del ritmo: cumplida en verde, al día en el acento, por detrás en ámbar (barra y chip). */
const PACE_TONE: Record<GoalPace, string> = { cumplida: 'dash-ok', al_dia: 'st-todos', por_detras: 'dash-warn' }
const PACE_ICON: Record<GoalPace, ReactNode> = { cumplida: <Check aria-hidden />, al_dia: <Clock aria-hidden />, por_detras: <AlertTriangle aria-hidden /> }

/** Icono y color de cada meta: terminar (Completado), logros (como en la ficha) y al 100 %. */
const KIND_ICON: Record<GoalKind, { icon: ReactNode; tone: string }> = {
    completar: { icon: <Flag aria-hidden />, tone: 'st-completado' },
    logros: { icon: <Trophy aria-hidden />, tone: 'st-sin_final' },
    perfectos: { icon: <Target aria-hidden />, tone: 'st-completado' },
}

/** Paso del +/−: los logros van de 5 en 5. */
const STEP: Record<GoalKind, number> = { completar: 1, logros: 5, perfectos: 1 }

function label(kind: GoalKind, n: number) {
    return n === 1 ? GOAL_LABELS[kind].one : GOAL_LABELS[kind].many
}

/**
 * Metas mensuales (#31): se proponen a partir de tu media; las aceptas o las ajustas, y el progreso se mide solo.
 * Propuesta: barra rayada en el acento. Aceptadas: barra del color del ritmo con la marca de hoy y su chip.
 */
export default function MonthlyGoals({ userId, month, saved, suggested, progress, elapsed, today }: Props) {
    const hasSaved = GOAL_KINDS.every((k) => saved[k] !== undefined)
    const [targets, setTargets] = useState<Targets | null>(hasSaved ? (saved as Targets) : null)
    const [draft, setDraft] = useState<Targets | null>(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    // Tras guardar, los iconos de los chips de ritmo se dibujan.
    const [justSaved, setJustSaved] = useState(false)
    // El número que acaba de cambiar con −/+ da un salto.
    const [bumped, setBumped] = useState<{ kind: GoalKind; n: number } | null>(null)

    async function save(values: Targets) {
        setBusy(true)
        setError('')
        const { error } = await supabase
            .from('hubgames_monthly_goals')
            .upsert(GOAL_KINDS.map((kind) => ({ user_id: userId, month, kind, target: values[kind] })), { onConflict: 'user_id,month,kind' })
        setBusy(false)
        if (error) {
            setError(`No se pudieron guardar: ${error.message}`)
            return
        }
        setTargets(values)
        setDraft(null)
        setJustSaved(true)
    }

    function step(kind: GoalKind, dir: 1 | -1) {
        if (!draft) return
        setDraft({ ...draft, [kind]: Math.max(STEP[kind], Math.min(GOAL_MAX[kind], draft[kind] + dir * STEP[kind])) })
        setBumped((b) => ({ kind, n: (b?.n ?? 0) + 1 }))
    }

    const shown = draft ?? targets ?? suggested
    const accepted = targets !== null && draft === null
    const left = today.days - today.day

    return (
        <section className="home-panel home-goals" aria-labelledby="home-goals">
            <div className="home-head">
                <h2 id="home-goals" className="home-head__title">
                    Metas de {monthName(month)}
                </h2>
                <span className="home-head__count">
                    día {today.day} de {today.days}
                </span>
                {accepted && (
                    <span className="home-head__end">
                        <button type="button" className="home-btn home-btn--ghost" onClick={() => setDraft(targets)}>
                            <Pencil aria-hidden /> Ajustar
                        </button>
                    </span>
                )}
            </div>
            {!targets && !draft && <p className="home-goals__note">Te proponemos estas según tu media de los últimos meses.</p>}
            {draft && <p className="home-goals__note">Ajusta cada meta. Los logros van de 5 en 5.</p>}
            <ul className="home-goals__list">
                {GOAL_KINDS.map((kind, i) => {
                    const target = shown[kind]
                    const done = progress[kind]
                    const pct = Math.min(100, Math.round((done / target) * 100))
                    const pace = goalPace(done, target, elapsed)
                    return (
                        <li key={kind} className="home-goal" style={{ '--k': i } as CSSProperties}>
                            <span className={`home-goal__icon hg-tint ${KIND_ICON[kind].tone}`} aria-hidden>
                                {KIND_ICON[kind].icon}
                            </span>
                            <span className="home-goal__txt">
                                {draft ? (
                                    <>
                                        <span className="home-goal__stepper" role="group" aria-label={GOAL_LABELS[kind].many}>
                                            <button type="button" aria-label="Menos" disabled={target <= STEP[kind]} onClick={() => step(kind, -1)}>
                                                <Minus aria-hidden />
                                            </button>
                                            <output key={bumped?.kind === kind ? bumped.n : 0} className={bumped?.kind === kind ? 'is-bump' : undefined}>
                                                {target}
                                            </output>
                                            <button type="button" aria-label="Más" disabled={target >= GOAL_MAX[kind]} onClick={() => step(kind, 1)}>
                                                <Plus aria-hidden />
                                            </button>
                                        </span>
                                        <span>{label(kind, target)}</span>
                                    </>
                                ) : (
                                    <>
                                        <span className="home-goal__n">
                                            {done}
                                            <small>/{target}</small>
                                        </span>
                                        <span>{label(kind, target)}</span>
                                        {accepted && done > target && <span className="home-goal__extra">+{done - target} de más</span>}
                                    </>
                                )}
                            </span>
                            <span className="home-goal__pace">
                                {accepted && (
                                    <span className={`home-chip hg-tint ${PACE_TONE[pace]}${justSaved ? ' hg-draw' : ''}`}>
                                        {PACE_ICON[pace]}
                                        {PACE_LABELS[pace]}
                                    </span>
                                )}
                            </span>
                            <span className={`home-goal__track ${accepted ? PACE_TONE[pace] : 'st-todos'}`} aria-hidden>
                                <span className={`home-goal__fill${accepted ? '' : ' is-draft'}`} style={{ width: `${pct}%` }} />
                                {accepted && <span className="home-goal__today" style={{ left: `${Math.min(100, elapsed * 100)}%` }} />}
                            </span>
                        </li>
                    )
                })}
            </ul>
            {error && (
                <p className="alert alert--error" role="alert">
                    {error}
                </p>
            )}
            <div className="home-panel__foot">
                {accepted && (
                    <>
                        <span className="home-goals__mark">
                            <i aria-hidden />
                            Hoy, día {today.day} de {today.days}
                        </span>
                        <span>{left <= 0 ? 'Último día' : left === 1 ? 'Queda 1 día' : `Quedan ${left} días`}</span>
                    </>
                )}
                {draft && (
                    <span className="home-panel__acts">
                        <button type="button" className="home-btn home-btn--inv" disabled={busy} onClick={() => save(draft)}>
                            {busy ? <Loader2 aria-hidden className="home-spin" /> : <Check aria-hidden />} Guardar
                        </button>
                        <button type="button" className="home-btn home-btn--ghost" disabled={busy} onClick={() => setDraft(null)}>
                            Cancelar
                        </button>
                    </span>
                )}
                {!targets && !draft && (
                    <span className="home-panel__acts">
                        <button type="button" className="home-btn home-btn--inv" disabled={busy} onClick={() => save(suggested)}>
                            {busy ? <Loader2 aria-hidden className="home-spin" /> : <Check aria-hidden />} Aceptar
                        </button>
                        <button type="button" className="home-btn home-btn--ghost" disabled={busy} onClick={() => setDraft(suggested)}>
                            <Pencil aria-hidden /> Ajustar
                        </button>
                    </span>
                )}
            </div>
        </section>
    )
}
