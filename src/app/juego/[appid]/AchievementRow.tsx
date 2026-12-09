import type { CSSProperties } from 'react'
import { Lock, Trophy } from 'lucide-react'
import { formatPercent, youtubeSearchUrl, type Achievement } from '@/lib/achievements'
import { isSecret } from '@/lib/game-achievements'
import { madridToday, playedDay } from '@/lib/game-page'
import { RARITY_TIER_LABELS, rarityColor, rarityTier } from '@/lib/rarity'
import { achievementIconUrl } from '@/lib/steam-icon'

type CSSVars = CSSProperties & Record<`--${string}`, string>

/**
 * Un logro en una línea: icono, nombre, descripción y qué parte de los jugadores lo tiene, con el color de su rareza.
 * Se abre para leer la descripción entera y buscar cómo se consigue; si es oculto, además es ahí donde se destapa.
 * `color`: icono a color aunque no lo tengas (modo consulta: no hay conseguidos con los que distinguirlo).
 */
export default function AchievementRow({ achievement: a, gameName, color = false }: { achievement: Achievement; gameName: string; color?: boolean }) {
    const secret = isSecret(a)
    const name = a.display_name ?? a.apiname
    const tier = rarityTier(a.global_percent)
    const icon = secret ? null : achievementIconUrl(a.achieved || color ? a.icon : (a.icongray ?? a.icon))
    return (
        <li className="ficha-ach" style={tier ? ({ '--c': rarityColor(tier) } as CSSVars) : undefined}>
            <details>
                <summary>
                    {icon ? (
                        // eslint-disable-next-line @next/next/no-img-element -- icono del CDN de Steam; next/image gastaría transformaciones
                        <img src={icon} alt="" width={34} height={34} loading="lazy" />
                    ) : (
                        <span className="ficha-ach__lock">{secret ? <Lock aria-hidden /> : <Trophy aria-hidden />}</span>
                    )}
                    <span className="ficha-ach__text">
                        <b>{secret ? 'Logro oculto' : name}</b>
                        {secret ? <span>Pulsa para ver cuál es</span> : a.description && <span>{a.description}</span>}
                    </span>
                    <span className="ficha-ach__end">
                        {a.achieved && a.unlocktime && (
                            <time dateTime={a.unlocktime}>{playedDay(madridToday(new Date(a.unlocktime)), madridToday())}</time>
                        )}
                        {tier ? (
                            <b title={`${RARITY_TIER_LABELS[tier]}: lo tiene el ${formatPercent(a.global_percent)} de los jugadores`}>
                                {formatPercent(a.global_percent)}
                                <span className="sr-only"> de los jugadores, {RARITY_TIER_LABELS[tier].toLowerCase()}</span>
                            </b>
                        ) : (
                            <span>Sin dato</span>
                        )}
                    </span>
                </summary>
                <div className="ficha-ach__more">
                    {secret && (
                        <p>
                            <b>{name}</b>
                        </p>
                    )}
                    <p>{a.description || 'Steam no da la descripción.'}</p>
                    {!a.achieved && (
                        <a className="ficha-link" href={youtubeSearchUrl(gameName, name)} target="_blank" rel="noreferrer">
                            Cómo conseguirlo, en YouTube
                        </a>
                    )}
                </div>
            </details>
        </li>
    )
}
