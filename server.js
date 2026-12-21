'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.PDD_PORT || 4173);
const localeManifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'locales/manifest.json'), 'utf8'));
const languages = localeManifest.locales;
const metricaId = process.env.PDD_METRICA_ID || '';
if (metricaId && !/^[1-9]\d{0,14}$/.test(metricaId)) throw new Error('Invalid PDD_METRICA_ID');
const trainingMaxErrors = Number(process.env.PDD_TRAINING_MAX_ERRORS || 0);
if (!Number.isInteger(trainingMaxErrors) || trainingMaxErrors < 0 || trainingMaxErrors > 20) throw new Error('Invalid PDD_TRAINING_MAX_ERRORS');

const publicOrigin = process.env.PDD_PUBLIC_ORIGIN ? new URL(process.env.PDD_PUBLIC_ORIGIN) : null;
if (publicOrigin && (!['http:', 'https:'].includes(publicOrigin.protocol) || publicOrigin.username || publicOrigin.password || publicOrigin.pathname !== '/' || publicOrigin.search || publicOrigin.hash)) {
  throw new Error('PDD_PUBLIC_ORIGIN must be an HTTP(S) origin');
}
const escapeMarkup = value => String(value).replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[char]));
function siteOrigin(request) {
  if (publicOrigin) return publicOrigin.origin;
  try {
    if (!request.headers.host) throw new Error('Missing host');
    const origin = new URL(`http://${request.headers.host}`);
    if (origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw new Error('Invalid host');
    return origin.origin;
  } catch {
    return `http://localhost:${port}`;
  }
}
function localeUrl(origin, code) {
  const url = new URL('/', origin);
  url.searchParams.set('lang', code);
  return url.href;
}
function renderLanding(url, origin) {
  const language = languages.find(item => item.code === url.searchParams.get('lang')) ||
    languages.find(item => item.code === localeManifest.defaultLocale);
  const { messages } = JSON.parse(fs.readFileSync(path.join(__dirname, 'locales', `${language.code}.json`), 'utf8'));
  const canonical = localeUrl(origin, language.code);
  const alternates = languages.map(item =>
    `<link rel="alternate" hreflang="${escapeMarkup(item.code)}" href="${escapeMarkup(localeUrl(origin, item.code))}">`
  );
  const seoLinks = [
    `<link rel="canonical" href="${escapeMarkup(canonical)}">`,
    ...alternates,
    `<link rel="alternate" hreflang="x-default" href="${escapeMarkup(localeUrl(origin, localeManifest.defaultLocale))}">`,
    `<meta property="og:url" content="${escapeMarkup(canonical)}">`
  ].join('\n  ');
  const label = `${language.flag ? language.flag + ' ' : ''}${language.nativeName}`;
  return fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8')
    .replace('<html lang="ru">', `<html lang="${escapeMarkup(language.code)}" dir="${escapeMarkup(language.dir)}">`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeMarkup(messages.pageTitle)}</title>`)
    .replace(/<meta\b[^>]*\sdata-i18n-content="([^"]+)"[^>]*>/g, (tag, key) =>
      tag.replace(/\scontent="[^"]*"/, () => ` content="${escapeMarkup(messages[key])}"`))
    .replace(/<[^>]+\sdata-i18n-aria="([^"]+)"[^>]*>/g, (tag, key) =>
      tag.replace(/\saria-label="[^"]*"/, () => ` aria-label="${escapeMarkup(messages[key])}"`))
    .replace(/(<([a-z][\w-]*)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>)[^<]*(<\/\2>)/gi,
      (match, opening, element, key, closing) => opening + escapeMarkup(messages[key]) + closing)
    .replace(/<option value="ru">[^<]*<\/option>/, `<option value="${escapeMarkup(language.code)}">${escapeMarkup(label)}</option>`)
    .replace('<!-- seo-links -->', () => seoLinks + '\n  <meta name="pdd-metrica-id" content="' + metricaId + '">\n  <meta name="pdd-training-max-errors" content="' + trainingMaxErrors + '">');
}
function respond(request, response, type, content) {
  response.writeHead(200, {'Content-Type':type, 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'});
  response.end(request.method === 'HEAD' ? undefined : content);
}
const files = {
  '/': 'index.html', '/index.html': 'index.html', '/styles.css': 'styles.css',
  '/tokens.css': 'tokens.css', '/icons.css': 'icons.css', '/locales.js': 'locales.js', '/questions.js': 'questions.js',
  '/app.js': 'app.js', '/analytics.js': 'analytics.js', '/ui-kit.html': 'ui-kit.html', '/ui-kit.css': 'ui-kit.css', '/ui-kit.js': 'ui-kit.js'
};
const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8',
  '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.svg':'image/svg+xml'
};
function publicFile(pathname) {
  if (Object.hasOwn(files, pathname)) return files[pathname];
  // New BCP 47 locale files and verified official ticket assets need no server code changes.
  if (/^\/locales\/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*\.json$/.test(pathname) ||
      /^\/assets\/icons\/[a-z0-9-]+\.svg$/.test(pathname) ||
      /^\/assets\/tickets\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.(?:png|jpe?g|webp)$/.test(pathname)) {
    return pathname.slice(1);
  }
  return null;
}
const dataDir = path.join(__dirname,'data');
const eventFile = path.join(dataDir,'events.jsonl');
const received = new Set();
if(fs.existsSync(eventFile)){
  for(const line of fs.readFileSync(eventFile,'utf8').split('\n')){
    if(line){try{received.add(JSON.parse(line).eventId);}catch{}}
  }
}
const feedbackFile = path.join(dataDir, 'translation-feedback.jsonl');
const receivedFeedback = new Set();
if (fs.existsSync(feedbackFile)) {
  for (const line of fs.readFileSync(feedbackFile, 'utf8').split('\n')) {
    if (line) { try { receivedFeedback.add(JSON.parse(line).feedbackId); } catch {} }
  }
}
const feedbackReasons = new Set(['inaccurate', 'unclear', 'terminology', 'typo', 'other']);
const textField = (value, limit, required = true) => typeof value === 'string' && value.length <= limit && (!required || value.trim().length > 0);
function cleanFeedback(item) {
  if (!item || typeof item !== 'object') throw new Error('Invalid feedback');
  const {feedbackId, visitorId, attemptId, ticketId, questionId, question, block, part,
    placement, reason, sourceLocale, locale, explicitLanguage, channel, testTraffic,
    sourceText, translatedText, comment, timestamp} = item;
  if (![feedbackId, visitorId, attemptId, ticketId, questionId].every(value => textField(value, 120)) ||
      !Number.isInteger(question) || question < 1 || question > 10000 ||
      !['training', 'review'].includes(placement) || !feedbackReasons.has(reason) ||
      !['question', 'explanation'].includes(block) ||
      (block === 'explanation' ? part !== 'explanation' : !/^(?:all|question|answer:[a-zA-Z0-9_-]+)$/.test(part)) ||
      !textField(sourceLocale, 35) || !textField(locale, 35) || locale === sourceLocale ||
      !['browser', 'telegram'].includes(channel) || typeof testTraffic !== 'boolean' ||
      typeof explicitLanguage !== 'boolean' || !textField(sourceText, 12000) ||
      !textField(translatedText, 12000) || !textField(comment, 500, false) ||
      !textField(timestamp, 40) || Number.isNaN(Date.parse(timestamp))) {
    throw new Error('Invalid feedback fields');
  }
  return {feedbackId, visitorId, attemptId, ticketId, questionId, question, block, part,
    placement, reason, sourceLocale, locale, explicitLanguage, channel, testTraffic,
    sourceText, translatedText, comment, timestamp, receivedAt: new Date().toISOString()};
}
function acceptFeedback(request, response) {
  let body = '';
  request.on('data', chunk => {
    body += chunk;
    if (body.length > 30000) request.destroy();
  });
  request.on('end', () => {
    let item;
    try { item = cleanFeedback(JSON.parse(body)); }
    catch { response.writeHead(400); response.end('Invalid translation feedback'); return; }
    if (!receivedFeedback.has(item.feedbackId)) {
      try {
        fs.mkdirSync(dataDir, {recursive: true});
        fs.appendFileSync(feedbackFile, JSON.stringify(item) + '\n', 'utf8');
        receivedFeedback.add(item.feedbackId);
      } catch { response.writeHead(503); response.end('Could not save feedback'); return; }
    }
    response.writeHead(204); response.end();
  });
}
const allowedEvents = new Set(['landing_view','language_select','interface_language_select','segment_prompt_view','segment_select','segment_skip','ticket_start','question_answer','translation_toggle','translation_open','ticket_complete','review_open','next_ticket_click','ticket_repeat','notify_subscribe','preferred_language_select','return_visit','translation_feedback_submit']);
const allowedFields = new Set(['eventId','event','visitorId','attemptId','ticketId','timestamp','channel','attribution','locale','interfaceLocale','translationLocale','detectedLocale','autoLocale','explicitInterfaceLocale','explicitTranslationLocale','explicitLanguage','testTraffic','previousVisit','selectedLanguage','repeat','question','target','shown','beforeAnswer','correct','translationShown','usedTranslation','translated','independent','segment','preferred','feedbackId','questionId','part','reason','placement','source','questionDurationMs','errors','correctWithTranslation','durationMs','trainingPassed']);
const server = http.createServer((request,response)=>{
  const url = new URL(request.url,'http://localhost');
  if(request.method==='POST'&&url.pathname==='/api/translation-feedback'){
    acceptFeedback(request,response);return;
  }
  if(request.method==='POST'&&url.pathname==='/api/events'){
    let body='';
    request.on('data',chunk=>{body+=chunk;if(body.length>200000)request.destroy();});
    request.on('end',()=>{
      try{
        const events=JSON.parse(body);
        if(!Array.isArray(events)||events.length>50)throw Error('Invalid batch');
        const fresh=[];
        for(const event of events){
          if(!event||typeof event.eventId!=='string'||typeof event.visitorId!=='string'||!allowedEvents.has(event.event))throw Error('Invalid event');
          if(received.has(event.eventId)||fresh.some(item=>item.eventId===event.eventId))continue;
          const clean=Object.fromEntries(Object.entries(event).filter(([key])=>allowedFields.has(key)));
          fresh.push(clean);
        }
        if(fresh.length){fs.mkdirSync(dataDir,{recursive:true});fs.appendFileSync(eventFile,fresh.map(event=>JSON.stringify(event)).join('\n')+'\n','utf8');fresh.forEach(event=>received.add(event.eventId));}
        response.writeHead(204);response.end();
      }catch{response.writeHead(400,{'Content-Type':'text/plain'});response.end('Invalid event batch');}
    });
    return;
  }
  const readRequest = request.method === 'GET' || request.method === 'HEAD';
  if (readRequest && (url.pathname === '/' || url.pathname === '/index.html')) {
    respond(request, response, types['.html'], renderLanding(url, siteOrigin(request)));
    return;
  }
  if (readRequest && url.pathname === '/robots.txt') {
    respond(request, response, 'text/plain; charset=utf-8', `User-agent: *\nAllow: /\nSitemap: ${siteOrigin(request)}/sitemap.xml\n`);
    return;
  }
  if (readRequest && url.pathname === '/sitemap.xml') {
    const urls = languages.map(item => `  <url><loc>${escapeMarkup(localeUrl(siteOrigin(request), item.code))}</loc></url>`).join('\n');
    respond(request, response, 'application/xml; charset=utf-8', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
    return;
  }
  const filename = readRequest ? publicFile(url.pathname) : null;
  if (!filename || !fs.existsSync(path.join(__dirname, filename))) {
    response.writeHead(404); response.end('Not found'); return;
  }
  response.writeHead(200,{'Content-Type':types[path.extname(filename)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  if (request.method === 'HEAD') { response.end(); return; }
  fs.createReadStream(path.join(__dirname,filename)).pipe(response);
});
server.listen(port,'127.0.0.1',()=>console.log(`ПДД понятно: http://localhost:${port}`));
