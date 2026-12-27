import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'

const root = document.documentElement
try {
  root.dataset.theme = localStorage.getItem('sweety-theme') === 'dark' ? 'dark' : 'light'
} catch {
  /* Browser storage may be disabled. */
}

export function Theme() {
  const [dark, setDark] = useState(root.dataset.theme === 'dark')
  const label = dark ? 'Light mode' : 'Dark mode'
  return (
    <button
      className="theme"
      title={label}
      aria-label={label}
      onClick={() => {
        root.dataset.theme = dark ? 'light' : 'dark'
        setDark(!dark)
        try {
          localStorage.setItem('sweety-theme', root.dataset.theme)
        } catch {
          /* Keep the choice for this page. */
        }
      }}
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
      <span>{label}</span>
    </button>
  )
}
