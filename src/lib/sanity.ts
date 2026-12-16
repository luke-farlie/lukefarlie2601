import { createClient, type SanityClient } from '@sanity/client'
import { createImageUrlBuilder } from '@sanity/image-url'
import type { PortableTextBlock } from '@portabletext/types'

export interface Picture {
  url: string
  width?: number
  height?: number
  alt?: string
  caption?: string
  asset?: { _ref: string }
  hotspot?: { x: number; y: number }
  crop?: object
}
export interface Video { _type: 'mediaVideo'; url: string; alt?: string; caption?: string; poster?: Picture }
export type MediaItem = (Picture & { _type: 'mediaImage' }) | Video

export interface Entry {
  title: string
  slug: string
  lead?: string
  body?: PortableTextBlock[]
  client?: string
  agency?: string
  role?: string
  awards?: string[]
  tags?: string[]
  website?: string
  seoTitle?: string
  seoDescription?: string
  cover?: Picture
  showreel?: Video
  media?: MediaItem[]
}

export interface Content {
  settings: { homeTitle?: string; homeCta?: string; description?: string }
  contact: { title?: string; lead?: string; body?: PortableTextBlock[]; links?: { label: string; url: string }[] }
  /** Listing order. Entries left out of the order list are not listed. */
  work: Entry[]
  lab: Entry[]
  /** Every published entry: all of them get a page. */
  allWork: Entry[]
  allLab: Entry[]
}

const projectId = import.meta.env.PUBLIC_SANITY_PROJECT_ID
const dataset = import.meta.env.PUBLIC_SANITY_DATASET || 'production'

const PICTURE = `..., "url": asset->url, "width": asset->metadata.dimensions.width, "height": asset->metadata.dimensions.height`
const VIDEO = `_type, alt, caption, "url": file.asset->url, "poster": poster{${PICTURE}}`
const ENTRY = `{
  title, "slug": slug.current, lead, body, client, agency, role, awards, tags, website, seoTitle, seoDescription,
  "cover": cover{${PICTURE}},
  "showreel": showreel{${VIDEO}},
  "media": media[]{ _type == "mediaVideo" => {${VIDEO}}, _type == "mediaImage" => {_type, ${PICTURE}} }
}`
// An empty order list means "show everything", so a fresh dataset isn't blank
const ordered = (field: string, type: string) => `coalesce(
  select(count(*[_id == "siteSettings"][0].${field}) > 0 => *[_id == "siteSettings"][0].${field}[]->${ENTRY}),
  *[_type == "${type}"] | order(_createdAt desc) ${ENTRY}
)[defined(slug)]`

const QUERY = `{
  "settings": coalesce(*[_id == "siteSettings"][0], {}),
  "contact": coalesce(*[_id == "contact"][0], {}),
  "work": ${ordered('workOrder', 'project')},
  "lab": ${ordered('labOrder', 'lab')},
  "allWork": *[_type == "project" && defined(slug.current)] ${ENTRY},
  "allLab": *[_type == "lab" && defined(slug.current)] ${ENTRY}
}`

const EMPTY: Content = { settings: {}, contact: {}, work: [], lab: [], allWork: [], allLab: [] }

async function load(): Promise<Content> {
  if (projectId) {
    const client = createClient({ projectId, dataset, apiVersion: '2026-01-01', useCdn: false, perspective: 'published' })
    return client.fetch<Content>(QUERY)
  }
  // An empty site must never reach production by forgetting an env var
  if (process.env.VERCEL) throw new Error('PUBLIC_SANITY_PROJECT_ID is not set in Vercel')
  const local = import.meta.glob<Content>('../data/local.json', { eager: true, import: 'default' })
  return Object.values(local)[0] ?? EMPTY
}

let cache: Promise<Content> | undefined
/** Pass the preview client to read drafts; without it, published content. */
export const getContent = (preview?: SanityClient) =>
  preview ? preview.fetch<Content>(QUERY) : import.meta.env.DEV ? load() : (cache ??= load())

/** Sized image URL; `ratio` (w/h) crops around the Sanity hotspot. */
export function imageUrl(picture: Picture, width: number, ratio?: number) {
  const height = ratio ? Math.round(width / ratio) : undefined
  // Contentful URLs only exist in the local review snapshot
  if (!picture.asset) {
    const crop = height ? `&h=${height}&fit=fill` : ''
    return `${picture.url}?w=${width}${crop}&fm=webp&q=80`
  }
  let builder = createImageUrlBuilder({ projectId, dataset }).image(picture).width(width).auto('format').quality(80)
  if (height) builder = builder.height(height)
  return builder.url()
}

export const srcset = (picture: Picture, widths: number[], ratio?: number) =>
  widths.map(w => `${imageUrl(picture, w, ratio)} ${w}w`).join(', ')
