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
  await loadDesktopConfig()
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  )
}

void bootstrap()
