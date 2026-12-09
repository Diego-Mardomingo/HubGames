import * as React from 'react'
import { DayPicker, type DropdownProps } from 'react-day-picker'
import { es } from 'react-day-picker/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import 'react-day-picker/dist/style.css'

type CalendarProps = React.ComponentProps<typeof DayPicker>

/** Mes y año (`captionLayout="dropdown"`) con el Select de la app en vez del nativo del navegador. */
function CalendarDropdown({ options = [], value, onChange, disabled, 'aria-label': label }: DropdownProps) {
    return (
        <Select
            value={value === undefined ? undefined : String(value)}
            disabled={disabled}
            // react-day-picker espera el evento de un <select>: solo lee `target.value`.
            onValueChange={(next) => onChange?.({ target: { value: next } } as unknown as React.ChangeEvent<HTMLSelectElement>)}
        >
            <SelectTrigger className="hg-cal__select" aria-label={label}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent className="hg-cal__options">
                {options.map((o) => (
                    <SelectItem key={o.value} value={String(o.value)} disabled={o.disabled}>
                        {o.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    )
}

function CalendarChevron({ orientation, className }: { orientation?: 'up' | 'down' | 'left' | 'right'; className?: string }) {
    const Icon = orientation === 'left' ? ChevronLeft : ChevronRight
    return <Icon size={18} className={cn('hg-cal__chevron', className)} aria-hidden />
}

/** Calendario (react-day-picker 9) con las clases `rdp-*` de la librería tematizadas en styles/ui.css (`.hg-cal`). */
function Calendar({ className, showOutsideDays = true, components, ...props }: CalendarProps) {
    return (
        <DayPicker
            showOutsideDays={showOutsideDays}
            locale={es}
            className={cn('hg-cal', className)}
            components={{ Dropdown: CalendarDropdown, Chevron: CalendarChevron, ...components }}
            {...props}
        />
    )
}

Calendar.displayName = 'Calendar'

export { Calendar }
