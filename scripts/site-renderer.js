'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'locales/manifest.json'), 'utf8'));
const languages = manifest.locales;
const escapeMarkup = value => String(value).replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[char]));

function localePath(code, page='landing') {
  return '/' + (page==='glossary' ? 'glossary-' : '') + code + '.html';
}

function localeUrl(origin, code, page) {
  return new URL(localePath(code,page), origin).href;
}

function resolvePageLocale(url) {
  const page = languages.find(item => url.pathname === '/' + item.code + '.html');
  if (page) return page.code;
  if (url.pathname !== '/' && url.pathname !== '/index.html') return null;
  return languages.find(item => item.code === url.searchParams.get('lang'))?.code || manifest.defaultLocale;
}

function resolveGlossaryLocale(url) {
  const page = languages.find(item => url.pathname === localePath(item.code,'glossary'));
  return page?.code || (url.pathname === '/glossary.html' ? manifest.defaultLocale : null);
}

function structuredData(origin, canonical, code, messages, page) {
  const websiteId = new URL('/#website', origin).href;
  if (page==='glossary') {
    return {
      '@context':'https://schema.org',
      '@type':'WebPage',
      '@id':canonical,
      url:canonical,
      name:messages.glossaryTitle,
      description:messages.glossaryIntro,
      inLanguage:code,
      isPartOf:{'@id':websiteId}
    };
  }
  const faqTopics = ['Languages', 'Practice', 'Ticket', 'Price', 'Exchange', 'Source'];
  return {
    '@context':'https://schema.org',
    '@graph':[
      {
        '@type':'WebSite',
        '@id':websiteId,
        name:'ПДД понятно',
        url:new URL('/', origin).href,
        inLanguage:languages.map(item => item.code)
      },
      {
        '@type':'WebApplication',
        '@id':new URL('/#trainer', origin).href,
        name:'ПДД понятно',
        url:canonical,
        description:messages.pageDescription,
        applicationCategory:'EducationalApplication',
        operatingSystem:'Any',
        inLanguage:code,
        isAccessibleForFree:true,
        offers:{'@type':'Offer',price:0,priceCurrency:'RUB'}
      },
      {
        '@type':'FAQPage',
        '@id':canonical + '#faq',
        url:canonical,
        inLanguage:code,
        isPartOf:{'@id':websiteId},
        mainEntity:faqTopics.map(topic => ({
          '@type':'Question',
          name:messages['faq' + topic + 'Q'],
          acceptedAnswer:{
            '@type':'Answer',
            text:messages['faq' + topic + 'A'] + (topic==='Languages' ? ' ' + languages.map(item=>item.nativeName).join(', ') + '.' : '')
          }
        }))
      }
    ]
  };
}

function renderPage(code, origin, {metricaId='', trainingMaxErrors=0, assetVersion=''} = {}, template, page) {
  const language = languages.find(item => item.code === code);
  if (!language) throw new Error('Unsupported page locale: ' + code);
  const {messages} = JSON.parse(fs.readFileSync(path.join(root,'locales',code+'.json'),'utf8'));
  const canonical = localeUrl(origin, code, page);
  const socialImage = new URL('/assets/brand/social-cover.png',origin).href;
  const alternates = languages.map(item =>
    `<link rel="alternate" hreflang="${escapeMarkup(item.code)}" href="${escapeMarkup(localeUrl(origin,item.code,page))}">`
  );
  const data = JSON.stringify(structuredData(origin,canonical,code,messages,page)).replace(/</g,'\\u003c');
  const seoLinks = [
    `<link rel="canonical" href="${escapeMarkup(canonical)}">`,
    ...alternates,
    `<link rel="alternate" hreflang="x-default" href="${escapeMarkup(localeUrl(origin,manifest.defaultLocale,page))}">`,
    `<meta property="og:url" content="${escapeMarkup(canonical)}">`,
    `<meta property="og:image" content="${escapeMarkup(socialImage)}">`,
    '<meta property="og:image:type" content="image/png">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="ПДД понятно">',
    `<meta name="twitter:image" content="${escapeMarkup(socialImage)}">`,
    '<meta name="twitter:image:alt" content="ПДД понятно">',
    `<meta name="pdd-metrica-id" content="${escapeMarkup(metricaId)}">`,
    `<meta name="pdd-training-max-errors" content="${escapeMarkup(trainingMaxErrors)}">`,
    `<script type="application/ld+json" id="site-structured-data">${data}</script>`
  ].join('\n  ');
  const label = `${language.flag ? language.flag + ' ' : ''}${language.nativeName}`;
  const localeLinks = languages.map(item =>
    `<a href="${escapeMarkup(localePath(item.code,page))}" lang="${escapeMarkup(item.code)}" data-language-code="${escapeMarkup(item.code)}">${escapeMarkup(item.nativeName)}</a>`
  ).join('\n              ');
  if (!template.includes('<!-- seo-links -->')) throw new Error('Missing HTML SEO configuration marker');
  return template
    .replace('<html lang="ru">', `<html lang="${escapeMarkup(code)}" dir="${escapeMarkup(language.dir)}">`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeMarkup(page==='glossary'?messages.glossaryTitle:messages.pageTitle)}</title>`)
    .replace(/<meta\b[^>]*\sdata-i18n-content="([^"]+)"[^>]*>/g, (tag,key) =>
      tag.replace(/\scontent="[^"]*"/, () => ` content="${escapeMarkup(messages[key])}"`))
    .replace(/<[^>]+\sdata-i18n-aria="([^"]+)"[^>]*>/g, (tag,key) =>
      tag.replace(/\saria-label="[^"]*"/, () => ` aria-label="${escapeMarkup(messages[key])}"`))
    .replace(/(<([a-z][\w-]*)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>)[^<]*(<\/\2>)/gi,
      (match,opening,element,key,closing) => opening + escapeMarkup(messages[key]) + closing)
    .replace(/<a\b[^>]*data-page-link="(landing|glossary)"[^>]*>/g, (tag,target) =>
      tag.replace(/href="[^"]*"/, href => {
        const hash = href.match(/#[^"]*/)?.[0] || '';
        return `href="${escapeMarkup(localePath(code,target)+hash)}"`;
      }))
    .replace(/<option value="ru">[^<]*<\/option>/, () => `<option value="${escapeMarkup(code)}">${escapeMarkup(label)}</option>`)
    .replace(/(<nav class="faq-language-links"[^>]*>)[\s\S]*?(<\/nav>)/, (match,opening,closing) =>
      opening + '\n              ' + localeLinks + '\n            ' + closing)
    .replace(/((?:src|href)="[a-z-]+\.(?:js|css))"/g, (match,opening) =>
      assetVersion ? opening+'?v='+escapeMarkup(assetVersion)+'"' : match)
    .replace('<!-- seo-links -->', () => seoLinks);
}

function renderLanding(code, origin, options, template = fs.readFileSync(path.join(root,'index.html'),'utf8')) {
  return renderPage(code,origin,options,template,'landing');
}

function renderGlossary(code, origin, options, template = fs.readFileSync(path.join(__dirname,'glossary.html'),'utf8')) {
  return renderPage(code,origin,options,template,'glossary');
}

function renderRobots(origin) {
  return `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /data/\nSitemap: ${new URL('/sitemap.xml',origin).href}\n`;
}

function renderSitemap(origin) {
  const urls = languages.flatMap(item=>['landing','glossary'].map(page=>
    `  <url><loc>${escapeMarkup(localeUrl(origin,item.code,page))}</loc></url>`
  )).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

module.exports={manifest,languages,resolvePageLocale,resolveGlossaryLocale,renderLanding,renderGlossary,renderRobots,renderSitemap};
