// The Studio's Presentation tool calls this with a short-lived secret it saved in the dataset
import type { APIRoute } from 'astro'
import { validatePreviewUrl } from '@sanity/preview-url-secret'
import { COOKIE, cookieValue, tokenClient } from '../../lib/preview'

export const prerender = false

export const GET: APIRoute = async ({ request, cookies, redirect }) => {
  const client = tokenClient()
  if (!client.config().token) return new Response('Preview is not configured', { status: 500 })
  const { isValid, redirectTo = '/preview/' } = await validatePreviewUrl(client, request.url)
  if (!isValid) return new Response('Invalid secret', { status: 401 })
  // The Studio frames the site from another origin, so the cookie must work third-party
  cookies.set(COOKIE, await cookieValue(), { path: '/', httpOnly: true, secure: true, sameSite: 'none', partitioned: true })
  // never redirect outside the preview area
  return redirect(redirectTo.startsWith('/preview/') ? redirectTo : '/preview/', 307)
}
