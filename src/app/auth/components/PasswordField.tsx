import { forwardRef, useState } from 'react'
import { Icon } from '../../../components/icons'
import { AuthField, type AuthFieldProps } from './AuthField'

type PasswordFieldProps = Omit<AuthFieldProps, 'icon' | 'type' | 'trailing'>

/** Campo de senha com botão mostrar/ocultar. */
export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
  function PasswordField(props, ref) {
    const [visible, setVisible] = useState(false)
    return (
      <AuthField
        ref={ref}
        icon="lock"
        type={visible ? 'text' : 'password'}
        trailing={
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
            aria-pressed={visible}
            className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-mint-dark lg:-mr-1.5 lg:size-9"
          >
            <Icon name={visible ? 'eyeOff' : 'eye'} />
          </button>
        }
        {...props}
      />
    )
  },
)
