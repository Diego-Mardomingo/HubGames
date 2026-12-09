import * as React from 'react'
import { CalendarDays } from 'lucide-react'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

interface DatePickerProps {
    /** Fecha local en formato `aaaa-mm-dd`, como la de un `<input type="date">`. */
    value: string
    onChange: (value: string) => void
    /** Último día que se puede elegir, incluido (`aaaa-mm-dd`). */
    max?: string
    /** Primer año del desplegable. */
    fromYear?: number
    /** `id` del botón, para su `<label htmlFor>`. */
    id?: string
    className?: string
}

const LABEL = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })

/** A mediodía: así ni el huso horario ni el cambio de hora mueven el día. */
const toDate = (value: string) => new Date(`${value}T12:00:00`)
const toValue = (date: Date) => date.toLocaleDateString('sv-SE')

/** Elegir un día: botón con la fecha y calendario en un popover (sustituye a `<input type="date">`). */
export function DatePicker({ value, onChange, max, fromYear = 1980, id, className }: DatePickerProps) {
    const [open, setOpen] = React.useState(false)
    const date = toDate(value)
    const last = max ? toDate(max) : undefined
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button type="button" id={id} className={cn('hg-date', className)} aria-describedby={id ? `${id}-valor` : undefined}>
                    <CalendarDays size={16} aria-hidden />
                    <span id={id ? `${id}-valor` : undefined}>{LABEL.format(date)}</span>
                </button>
            </PopoverTrigger>
            <PopoverContent
                className="hg-popover--auto"
                align="start"
                aria-label="Elegir fecha"
                // El foco va al día elegido (`autoFocus` del calendario), no al primer botón
                onOpenAutoFocus={(e) => e.preventDefault()}
                // El portal propaga las teclas a quien lo contiene (p. ej. un diálogo con atajos): aquí las usa el calendario.
                onKeyDown={(e) => e.stopPropagation()}
            >
                <Calendar
                    autoFocus
                    mode="single"
                    required
                    captionLayout="dropdown"
                    reverseYears
                    startMonth={new Date(fromYear, 0)}
                    endMonth={last}
                    defaultMonth={date}
                    selected={date}
                    disabled={last ? { after: last } : undefined}
                    onSelect={(next) => {
                        onChange(toValue(next))
                        setOpen(false)
                    }}
                />
            </PopoverContent>
        </Popover>
    )
}
