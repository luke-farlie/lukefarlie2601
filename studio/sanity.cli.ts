import { defineCliConfig } from 'sanity/cli'

export default defineCliConfig({
  api: {
    projectId: process.env.SANITY_STUDIO_PROJECT_ID,
    dataset: process.env.SANITY_STUDIO_DATASET || 'production'
  },
  // `npm run studio:deploy` publishes to https://lukefarlie.sanity.studio
  studioHost: 'lukefarlie',
  deployment: { appId: 'm76obr2pqw2jegq1rg4o6ywm' }
})
