import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { API_BASE_URL_KEY } from './api'
import './index.css'

interface ClientConfig {
  api_base_url: string
  config_path: string
}

function isDesktopClient() {
  return window.location.protocol === 'tauri:' || window.location.hostname === 'tauri.localhost'
}

function isEditableElement(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  const editable = target.closest('input, textarea, [contenteditable="true"]')
  if (!(editable instanceof HTMLElement)) return false
  if (editable instanceof HTMLInputElement) {
    const readonlyTypes = ['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit']
    return !editable.disabled && !editable.readOnly && !readonlyTypes.includes(editable.type)
  }
  if (editable instanceof HTMLTextAreaElement) {
    return !editable.disabled && !editable.readOnly
  }
  return editable.isContentEditable
}

function installDesktopContextMenuGuard() {
  if (!isDesktopClient()) return
  window.addEventListener(
    'contextmenu',
    (event) => {
      if (!isEditableElement(event.target)) {
        event.preventDefault()
      }
    },
    { capture: true }
  )
}

async function loadDesktopConfig() {
  if (!isDesktopClient()) return
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    const config = await invoke<ClientConfig>('get_client_config')
    if (config.api_base_url) {
      localStorage.setItem(API_BASE_URL_KEY, config.api_base_url)
      console.info('TaskFlow API base URL loaded', config)
    }
  } catch (error) {
    console.warn('Failed to load desktop client config', error)
  }
}

async function bootstrap() {
  installDesktopContextMenuGuard()
  await loadDesktopConfig()
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  )
}

void bootstrap()
