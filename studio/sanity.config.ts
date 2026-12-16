import { defineConfig } from 'sanity'
import { structureTool } from 'sanity/structure'
import { schemaTypes, SINGLETONS } from './schema'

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
