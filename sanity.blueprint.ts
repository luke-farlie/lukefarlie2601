import { defineBlueprint, defineDataset, defineDocumentWebhook } from '@sanity/blueprints'

// Run with: VERCEL_DEPLOY_HOOK_URL=https://... npx sanity blueprints deploy
// The ID is public. Don't read it from SANITY_PROJECT_ID: the CLI takes that as the Stack's scope.
const project = 'n0iycrzm'
const deployHook = process.env.VERCEL_DEPLOY_HOOK_URL

export default defineBlueprint({
  resources: [
    // public-read: the static build needs no token
    defineDataset({
      name: 'production',
      project,
      datasetName: 'production',
      aclMode: 'public',
      // Project creation made the dataset already, so adopt it; never drop content with the Stack
      lifecycle: {
        ownershipAction: { type: 'attach', projectId: project, id: 'production' },
        deletionPolicy: 'retain'
      }
    }),
    // The site is static, so publishing has to trigger a Vercel rebuild
    ...(deployHook
      ? [defineDocumentWebhook({
          name: 'vercel-rebuild',
          project,
          dataset: 'production',
          apiVersion: 'v2026-01-01',
          url: deployHook,
          on: ['create', 'update', 'delete'],
          filter: '_type in ["project", "lab", "contact", "siteSettings"]'
        })]
      : [])
  ]
})
