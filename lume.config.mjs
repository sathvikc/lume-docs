import { defineConfig } from 'lume-docs';
import counter from './site/counter.mjs';

// Defaults are a local preview. Set these explicitly for a real static host.
const base = process.env.LUME_DOCS_BASE ?? '/';
const siteUrl = process.env.LUME_DOCS_SITE_URL;
const repo = 'https://github.com/sathvikc/lume-docs';
const sourceRef = process.env.LUME_DOCS_SOURCE_REF ?? 'evolution/lume-docs';

export default defineConfig({
  title: 'Lume Docs',
  source: 'content',
  outDir: 'dist-docs',
  base,
  ...(siteUrl ? { siteUrl, sitemap: true } : {}),
  frontmatter: true,
  callouts: true,
  search: 'body',
  downloads: ['site/counter.mjs', 'site/sample-config.mjs', 'vendor/lume-js/lume.global.js', 'vendor/lume-js/LICENSE'],
  snippets: { starter: 'site/sample-config.mjs' },
  theme: {
    brand: 'Lume Docs',
    css: 'site/theme.css',
    links: [
      { text: 'Guide', href: '/guide/install/' },
      { text: 'Examples', href: '/examples/' },
      { text: 'Reference', href: '/reference/' },
      { text: 'GitHub', href: repo }
    ],
    footer: 'Lume Docs · MIT licensed · Generated with Lume Docs',
    pageLinks({ file }) {
      return [
        { text: 'View this page on GitHub', href: repo + '/blob/' + sourceRef + '/content/' + file },
        { text: 'Report a documentation issue', href: repo + '/issues/new?title=' + encodeURIComponent('Docs: ' + file) }
      ];
    }
  },
  navigation: [
    { title: 'Start here', pages: [
      { file: 'index.md', title: 'Overview' },
      { file: 'guide/install.md', title: 'Quick start' },
      { file: 'guide/writing.md', title: 'Writing pages' },
      { file: 'guide/preview.md', title: 'Preview and publish' }
    ] },
    { title: 'Examples', pages: [
      { file: 'examples/index.md', title: 'Examples' },
      { file: 'examples/counter.md', title: 'Counter demo', trustedDemo: counter }
    ] },
    { title: 'Guides', pages: [
      { file: 'reference.md', title: 'Configuration' },
      { file: 'guide/navigation.md', title: 'Navigation and routes' },
      { file: 'guide/theme.md', title: 'Themes and page links' },
      { file: 'guide/search.md', title: 'Search' },
      { file: 'guide/versions.md', title: 'Documentation versions' },
      { file: 'guide/migration.md', title: 'Migrate existing docs' }
    ] },
    { title: 'Reference', pages: [
      { file: 'reference/cli.md', title: 'CLI commands' },
      { file: 'reference/api.md', title: 'JavaScript API' },
      { file: 'reference/security.md', title: 'Safety and limitations' },
      { file: 'faq.md', title: 'Troubleshooting' },
      { file: 'release-notes.md', title: 'Release notes' }
    ] }
  ]
});
