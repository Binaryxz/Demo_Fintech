import './lib/storageShim'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { initStore } from './lib/store'
import { seedBase, populate } from './lib/seed'
import { setLang, getLang } from './lib/i18n'
import App from './App'

initStore(seedBase, populate)
setLang(getLang())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
