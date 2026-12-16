import { defineConfig } from 'sanity'
import { structureTool } from 'sanity/structure'
import { defineLocations, presentationTool } from 'sanity/presentation'
import { schemaTypes, SINGLETONS } from './schema'

// Where Presentation frames the site. Change this when the site gets its own domain.
const previewOrigin = process.env.SANITY_STUDIO_PREVIEW_ORIGIN || 'https://lukefarlie2601.vercel.app'

const entryLocation = (base: string) => defineLocations({
  select: { title: 'title', slug: 'slug.current' },
  resolve: doc => doc?.slug ? { locations: [{ title: doc.title || doc.slug, href: `/preview/${base}/${doc.slug}/` }] } : null
})
const page = (title: string, href: string) => defineLocations({ locations: [{ title, href }] })

export default defineConfig({
  name: 'lukefarlie',
  title: 'Luke Farlie',
  projectId: process.env.SANITY_STUDIO_PROJECT_ID!,
  dataset: process.env.SANITY_STUDIO_DATASET || 'production',
  plugins: [
    structureTool({
      structure: S => S.list().title('Content').items([
        S.documentTypeListItem('project').title('Work'),
        S.documentTypeListItem('lab').title('Lab'),
        S.divider(),
        S.listItem().title('Contact').child(S.document().schemaType('contact').documentId('contact')),
        S.listItem().title('Site settings & order').child(S.document().schemaType('siteSettings').documentId('siteSettings'))
      ])
    }),
    presentationTool({
      previewUrl: { initial: `${previewOrigin}/preview/`, previewMode: { enable: '/api/preview' } },
      resolve: {
        locations: {
          project: entryLocation('work'),
          lab: entryLocation('lab'),
          contact: page('Contact', '/preview/contact/'),
          siteSettings: page('Home', '/preview/')
        }
      }
    })
  ],
  schema: { types: schemaTypes },
  document: {
    newDocumentOptions: (prev, { creationContext }) =>
      creationContext.type === 'global' ? prev.filter(t => !SINGLETONS.includes(t.templateId)) : prev,
    actions: (prev, { schemaType }) =>
      SINGLETONS.includes(schemaType) ? prev.filter(a => !['duplicate', 'delete', 'unpublish'].includes(a.action!)) : prev
  }
})
