// Server-only: imported by the two on-demand routes (/api/preview, /preview/[...path]).
import type { AstroCookies } from 'astro'
import { createClient } from '@sanity/client'
import { getSecret } from 'astro:env/server'

// Viewer-role token added by the Sanity + Vercel integration. Read at runtime, never sent to the browser.
const token = () => getSecret('SANITY_API_READ_TOKEN')
const base = () => createClient({
  projectId: import.meta.env.PUBLIC_SANITY_PROJECT_ID,
  dataset: import.meta.env.PUBLIC_SANITY_DATASET || 'production',
  apiVersion: '2026-01-01',
  useCdn: false
})

// Stega adds invisible characters for click-to-edit, so only visible text gets them:
// anywhere else (slugs, URLs, ids) they break things.
const VISIBLE = new Set(['title', 'lead', 'text', 'caption', 'client', 'agency', 'role', 'label', 'homeTitle', 'homeCta'])

export const tokenClient = () => base().withConfig({ token: token() })

export const previewClient = () => tokenClient().withConfig({
  perspective: 'drafts',
  stega: {
    enabled: true,
    studioUrl: 'https://lukefarlie.sanity.studio',
    filter: ({ sourcePath }) => VISIBLE.has(String(sourcePath.at(-1)))
  }
})

export const COOKIE = 'sanity-preview'
// The cookie is a hash of the token: unforgeable without it, and rotating the token ends every session
export async function cookieValue() {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`lukefarlie-preview:${token()}`))
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
}

export const isPreview = async (cookies: AstroCookies) =>
  !!token() && cookies.get(COOKIE)?.value === await cookieValue()
