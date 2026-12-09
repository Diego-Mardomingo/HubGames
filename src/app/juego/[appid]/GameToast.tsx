'use client'

import { useEffect, useState } from 'react'
import { useGame } from './GameContext'

const VISIBLE_MS = 5000

/** Aviso con Deshacer tras cambiar algo. Dura 5 s y no se va mientras lo señalas o tienes el foco en él. */
export default function GameToast() {
    const { notice, dismissNotice } = useGame().actions
    const [held, setHeld] = useState<number | null>(null)
    const waiting = notice !== null && held === notice.id

    useEffect(() => {
        if (!notice || waiting) return
        const t = window.setTimeout(dismissNotice, VISIBLE_MS)
        return () => window.clearTimeout(t)
    }, [notice, waiting, dismissNotice])

    return (
        // La región existe siempre: así los lectores de pantalla anuncian lo que entra en ella.
        <div className="ficha-toasts" role="status" aria-live="polite">
            {notice && (
                <div
                    key={notice.id}
                    className="ficha-toast"
                    onPointerEnter={() => setHeld(notice.id)}
                    onPointerLeave={() => setHeld(null)}
                    onFocus={() => setHeld(notice.id)}
                    onBlur={() => setHeld(null)}
                >
                    <span>
                        {notice.text} {notice.strong && <b>{notice.strong}</b>}
                    </span>
                    <button type="button" onClick={notice.undo}>
                        Deshacer
                    </button>
                </div>
            )}
        </div>
    )
}
