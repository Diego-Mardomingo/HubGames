import * as React from 'react'
import * as MenuPrimitive from '@radix-ui/react-dropdown-menu'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Menú desplegable (API de shadcn/ui sobre Radix): acciones o una elección entre pocas opciones con un botón que las abre.
 * Para un campo de formulario, `Select`. Estilos en styles/ui.css (.hg-menu*), los mismos que los del Select.
 */
const DropdownMenu = MenuPrimitive.Root
const DropdownMenuTrigger = MenuPrimitive.Trigger
const DropdownMenuGroup = MenuPrimitive.Group
const DropdownMenuRadioGroup = MenuPrimitive.RadioGroup

const DropdownMenuContent = React.forwardRef<
    React.ElementRef<typeof MenuPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof MenuPrimitive.Content>
>(({ className, align = 'start', sideOffset = 6, collisionPadding = 12, ...props }, ref) => (
    <MenuPrimitive.Portal>
        <MenuPrimitive.Content
            ref={ref}
            align={align}
            sideOffset={sideOffset}
            collisionPadding={collisionPadding}
            className={cn('hg-menu', className)}
            {...props}
        />
    </MenuPrimitive.Portal>
))
DropdownMenuContent.displayName = MenuPrimitive.Content.displayName

const DropdownMenuItem = React.forwardRef<
    React.ElementRef<typeof MenuPrimitive.Item>,
    React.ComponentPropsWithoutRef<typeof MenuPrimitive.Item> & { variant?: 'default' | 'destructive' }
>(({ className, variant = 'default', ...props }, ref) => (
    <MenuPrimitive.Item
        ref={ref}
        className={cn('hg-menu__item', variant === 'destructive' && 'hg-menu__item--danger', className)}
        {...props}
    />
))
DropdownMenuItem.displayName = MenuPrimitive.Item.displayName

const DropdownMenuRadioItem = React.forwardRef<
    React.ElementRef<typeof MenuPrimitive.RadioItem>,
    React.ComponentPropsWithoutRef<typeof MenuPrimitive.RadioItem>
>(({ className, children, ...props }, ref) => (
    <MenuPrimitive.RadioItem ref={ref} className={cn('hg-menu__item hg-menu__item--radio', className)} {...props}>
        {children}
        {/* El check, en su columna a la derecha: los textos quedan alineados esté o no marcada la opción */}
        <span className="hg-menu__check" aria-hidden>
            <MenuPrimitive.ItemIndicator>
                <Check size={16} strokeWidth={2.5} />
            </MenuPrimitive.ItemIndicator>
        </span>
    </MenuPrimitive.RadioItem>
))
DropdownMenuRadioItem.displayName = MenuPrimitive.RadioItem.displayName

const DropdownMenuLabel = React.forwardRef<
    React.ElementRef<typeof MenuPrimitive.Label>,
    React.ComponentPropsWithoutRef<typeof MenuPrimitive.Label>
>(({ className, ...props }, ref) => <MenuPrimitive.Label ref={ref} className={cn('hg-menu__label', className)} {...props} />)
DropdownMenuLabel.displayName = MenuPrimitive.Label.displayName

const DropdownMenuSeparator = React.forwardRef<
    React.ElementRef<typeof MenuPrimitive.Separator>,
    React.ComponentPropsWithoutRef<typeof MenuPrimitive.Separator>
>(({ className, ...props }, ref) => <MenuPrimitive.Separator ref={ref} className={cn('hg-menu__sep', className)} {...props} />)
DropdownMenuSeparator.displayName = MenuPrimitive.Separator.displayName

export {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
}
