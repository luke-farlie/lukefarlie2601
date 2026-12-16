import { defineArrayMember, defineField, defineType } from 'sanity'

export const SINGLETONS = ['contact', 'siteSettings']

const alt = defineField({ name: 'alt', title: 'Alt text', type: 'string', description: 'What it shows, for screen readers and search engines' })
const caption = defineField({ name: 'caption', title: 'Caption', type: 'string', description: 'Shown under the item on the page' })

const mediaImage = defineType({
  name: 'mediaImage',
  title: 'Image',
  type: 'image',
  options: { hotspot: true },
  fields: [alt, caption]
})

const mediaVideo = defineType({
  name: 'mediaVideo',
  title: 'Video',
  type: 'object',
  fields: [
    defineField({ name: 'file', title: 'Video file (mp4)', type: 'file', options: { accept: 'video/mp4,video/webm' }, validation: r => r.required() }),
    defineField({ name: 'poster', title: 'Poster image', type: 'image', options: { hotspot: true }, description: 'Shown before the video plays' }),
    alt,
    caption
  ],
  preview: {
    select: { alt: 'alt', caption: 'caption', media: 'poster' },
    prepare: ({ alt, caption, media }) => ({ title: caption || alt || 'Video', subtitle: 'Video', media })
  }
})

const socialLink = defineType({
  name: 'socialLink',
  title: 'Link',
  type: 'object',
  fields: [
    defineField({ name: 'label', type: 'string', validation: r => r.required() }),
    defineField({ name: 'url', title: 'URL or mailto:', type: 'url', validation: r => r.required().uri({ scheme: ['https', 'http', 'mailto', 'tel'] }) })
  ]
})

const lead = defineField({ name: 'lead', title: 'Lead', type: 'text', rows: 4, description: 'Opening paragraph, set larger' })
const body = defineField({ name: 'body', title: 'Body', type: 'array', of: [defineArrayMember({ type: 'block' })] })

const entryFields = [
  defineField({ name: 'title', type: 'string', validation: r => r.required() }),
  defineField({ name: 'slug', type: 'slug', options: { source: 'title' }, validation: r => r.required() }),
  lead,
  body,
  defineField({ name: 'cover', title: 'Cover image', type: 'image', options: { hotspot: true }, fields: [alt], description: 'Used on the listing, cropped to 16:9 around the hotspot', validation: r => r.required() }),
  defineField({ name: 'showreel', title: 'Showreel', type: 'mediaVideo', description: 'Optional. Shown first on the page' }),
  defineField({ name: 'media', title: 'Images and videos', type: 'array', of: [defineArrayMember({ type: 'mediaImage' }), defineArrayMember({ type: 'mediaVideo' })] })
]
const seoFields = [
  defineField({ name: 'seoTitle', title: 'SEO title', type: 'string', group: 'seo' }),
  defineField({ name: 'seoDescription', title: 'SEO description', type: 'text', rows: 3, group: 'seo' })
]

const entry = (name: string, title: string, extra: ReturnType<typeof defineField>[]) => defineType({
  name,
  title,
  type: 'document',
  groups: [{ name: 'content', title: 'Content', default: true }, { name: 'seo', title: 'SEO' }],
  fields: [...[...entryFields, ...extra].map(field => ({ ...field, group: 'content' })), ...seoFields],
  preview: { select: { title: 'title', subtitle: 'client', media: 'cover' } }
})

const project = entry('project', 'Work', [
  defineField({ name: 'client', type: 'string' }),
  defineField({ name: 'agency', type: 'string' }),
  defineField({ name: 'role', type: 'string' }),
  defineField({ name: 'awards', type: 'array', of: [{ type: 'string' }] }),
  defineField({ name: 'website', type: 'url' })
])
const lab = entry('lab', 'Lab', [
  defineField({ name: 'tags', type: 'array', of: [{ type: 'string' }], options: { layout: 'tags' } })
])

const contact = defineType({
  name: 'contact',
  title: 'Contact',
  type: 'document',
  fields: [
    defineField({ name: 'title', title: 'Heading', type: 'text', rows: 3, validation: r => r.required() }),
    lead,
    body,
    defineField({ name: 'links', type: 'array', of: [defineArrayMember({ type: 'socialLink' })] })
  ],
  preview: { prepare: () => ({ title: 'Contact' }) }
})

const orderField = (name: string, title: string, type: string) => defineField({
  name,
  title,
  type: 'array',
  description: 'Drag to reorder. Only items listed here appear on the listing page; leave empty to show all, newest first.',
  of: [defineArrayMember({ type: 'reference', to: [{ type }], weak: true })],
  validation: r => r.unique()
})

const siteSettings = defineType({
  name: 'siteSettings',
  title: 'Site settings',
  type: 'document',
  fields: [
    defineField({ name: 'homeTitle', title: 'Home heading', type: 'string' }),
    defineField({ name: 'homeCta', title: 'Home link label', type: 'string' }),
    defineField({ name: 'description', title: 'Default SEO description', type: 'text', rows: 3 }),
    orderField('workOrder', 'Work order', 'project'),
    orderField('labOrder', 'Lab order', 'lab')
  ],
  preview: { prepare: () => ({ title: 'Site settings' }) }
})

export const schemaTypes = [mediaImage, mediaVideo, socialLink, project, lab, contact, siteSettings]
