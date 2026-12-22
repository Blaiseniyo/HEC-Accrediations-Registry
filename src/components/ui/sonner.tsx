import { Toaster as Sonner, type ToasterProps } from 'sonner'

// Sonner's own stylesheet gives notifications the system font; the inline style puts them back on the app font.
const appFont = { fontFamily: 'var(--font-sans)' }

function Toaster(props: ToasterProps) {
  return <Sonner theme="light" className="toaster group" richColors closeButton style={appFont} {...props} />
}

export { Toaster }
