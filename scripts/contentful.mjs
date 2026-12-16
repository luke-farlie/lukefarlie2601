// One-off move off Contentful (read only). Writes the same content twice:
//   src/data/local.json  review the site before Sanity exists
//   migration.ndjson     `sanity datasets import`, which downloads and re-uploads every asset
// Needs CTF_SPACE_ID and CTF_CDA_ACCESS_TOKEN, or CTF_CONFIG=/path/to/old/.contentful.json
import { readFileSync, writeFileSync } from 'node:fs'

const env = process.env.CTF_CONFIG ? JSON.parse(readFileSync(process.env.CTF_CONFIG, 'utf8')) : process.env
if (!env.CTF_SPACE_ID || !env.CTF_CDA_ACCESS_TOKEN) {
  throw new Error('Set CTF_CONFIG=/path/to/.contentful.json, or CTF_SPACE_ID and CTF_CDA_ACCESS_TOKEN')
}

const res = await fetch(
  `https://cdn.contentful.com/spaces/${env.CTF_SPACE_ID}/environments/master/entries?limit=1000&include=2`,
  { headers: { Authorization: `Bearer ${env.CTF_CDA_ACCESS_TOKEN}` } }
)
if (!res.ok) throw new Error(`Contentful ${res.status}: ${await res.text()}`)
const data = await res.json()
if (data.total > data.items.length) throw new Error(`More than ${data.items.length} entries: add paging`)

const assets = new Map((data.includes?.Asset ?? []).map(a => [a.sys.id, a.fields]))
const entries = [...data.items, ...(data.includes?.Entry ?? [])]
const byType = type => data.items.filter(e => e.sys.contentType.sys.id === type)

const key = (() => { let n = 0; return () => `k${(n++).toString(36)}` })()
const clean = object => Object.fromEntries(Object.entries(object).filter(([, v]) => v != null && v !== ''))
// Contentful descriptions include placeholders like "_" and "PLACEHOLDER****"
const altFrom = text => (text && text.length > 3 && !text.includes('PLACEHOLDER') ? text.trim() : undefined)

const blocks = paragraphs => paragraphs.map(text => ({
  _type: 'block', _key: key(), style: 'normal', markDefs: [],
  children: [{ _type: 'span', _key: key(), text, marks: [] }]
}))
function split(text = '') {
  // the old site rendered descriptions as HTML, so some use <br> for paragraph breaks
  const [lead, ...rest] = text.replace(/<br\s*\/?>/gi, '\n').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
  return { lead, body: blocks(rest) }
}

// mode 'sanity' points assets at _sanityAsset; mode 'local' keeps Contentful URLs
function convert(mode) {
  function asset(link, type, fallbackAlt) {
    const fields = link && assets.get(link.sys.id)
    if (!fields?.file) return undefined
    const url = `https:${fields.file.url}`
    const alt = altFrom(fields.description) ?? fallbackAlt
    const isVideo = fields.file.contentType.startsWith('video/')
    if (isVideo) {
      const video = mode === 'sanity' ? { file: { _type: 'file', _sanityAsset: `file@${url}` } } : { url }
      return clean({ _type: type ?? 'mediaVideo', ...video, alt })
    }
    const { width, height } = fields.file.details.image ?? {}
    const image = mode === 'sanity' ? { _sanityAsset: `image@${url}` } : { url, width, height }
    return clean({ _type: type ?? 'mediaImage', ...image, alt })
  }

  const entry = (type, source) => {
    const f = source.fields
    return clean({
      _id: `${type}-${source.sys.id}`,
      _type: type,
      title: f.title,
      slug: mode === 'sanity' ? { _type: 'slug', current: f.slug } : f.slug,
      ...split(f.description),
      client: f.client,
      agency: f.agency,
      role: f.role,
      awards: f.awards,
      tags: f.tags,
      website: f.website,
      seoTitle: f.seoTitle,
      seoDescription: f.seoDescription,
      cover: asset(f.featuredImage, 'image', f.title),
      showreel: asset(f.showreel, 'mediaVideo'),
      media: (f.assets ?? []).map(link => asset(link)).filter(Boolean)
        .map(item => ({ _key: key(), ...item }))
    })
  }

  const work = byType('projects').map(e => entry('project', e))
  const lab = byType('lab').map(e => entry('lab', e))

  const order = (listType, field, prefix) =>
    (byType(listType)[0]?.fields[field] ?? [])
      .map(link => entries.find(e => e.sys.id === link.sys.id))
      .filter(Boolean)
      .map(e => `${prefix}-${e.sys.id}`)

  const c = byType('contact')[0]?.fields ?? {}
  const contact = clean({
    _id: 'contact',
    _type: 'contact',
    title: c.introTitle,
    ...split(c.introBody),
    links: [
      ['E-mail', c.email && `mailto:${c.email}`],
      ['Dribbble', c.dribbble],
      ['Instagram', c.instagram],
      ['LinkedIn', c.linkedIn]
    ].filter(([, url]) => url).map(([label, url]) => ({ _type: 'socialLink', _key: key(), label, url }))
  })

  const settings = {
    _id: 'siteSettings',
    _type: 'siteSettings',
    homeTitle: 'Crafting all things digital',
    homeCta: 'View projects',
    description: 'Luke Farlie is a London based digital freelance designer that loves crafting all things digital.',
    workOrder: order('projectsList', 'projectListOrder', 'project'),
    labOrder: order('labsList', 'labListOrder', 'lab')
  }
  return { settings, contact, work, lab }
}

const local = convert('local')
const sorted = (list, ids) => (ids.length ? ids.map(id => list.find(d => d._id === id)).filter(Boolean) : list)
writeFileSync('src/data/local.json', JSON.stringify({
  settings: local.settings,
  contact: local.contact,
  work: sorted(local.work, local.settings.workOrder),
  lab: sorted(local.lab, local.settings.labOrder),
  allWork: local.work,
  allLab: local.lab
}))

const sanity = convert('sanity')
const refs = ids => ids.map(_ref => ({ _type: 'reference', _key: key(), _ref, _weak: true }))
const documents = [
  { ...sanity.settings, workOrder: refs(sanity.settings.workOrder), labOrder: refs(sanity.settings.labOrder) },
  sanity.contact,
  ...sanity.work,
  ...sanity.lab
]
writeFileSync('migration.ndjson', documents.map(d => JSON.stringify(d)).join('\n') + '\n')
console.log(`${sanity.work.length} work, ${sanity.lab.length} lab -> src/data/local.json + migration.ndjson`)
