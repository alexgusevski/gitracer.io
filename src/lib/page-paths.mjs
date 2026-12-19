export const CONTENT_SIGNAL = 'search=yes, ai-input=yes, ai-train=yes';
export const CORE_PAGES = ['/', '/how-it-works', '/privacy', '/sponsor'];

/** Sitemap <lastmod> per core page: the date its content last really changed (last commit touching src/pages/<page>.astro), never the build date. Bump a page's date in the same commit that changes its content. */
/** @type {Record<string, string>} */
export const CORE_PAGE_LASTMOD = { '/': '2026-10-27', '/how-it-works': '2026-10-27', '/privacy': '2026-10-27', '/sponsor': '2026-08-13' };

/** @param {string} pagePath */
export function markdownPath(pagePath) {
  return pagePath === '/' ? '/index.md' : `${pagePath}.md`;
}
