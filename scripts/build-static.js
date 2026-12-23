'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {manifest,languages,renderLanding,renderGlossary,renderRobots,renderSitemap} = require('./site-renderer');

const root = path.join(__dirname,'..');
if (!process.argv[2]) throw new Error('Usage: node scripts/build-static.js <output-directory>');
const output = path.resolve(process.argv[2]);
if(output===root) throw new Error('Build into a separate directory to preserve the HTML template');
const origin = new URL(process.env.PDD_PUBLIC_ORIGIN || 'https://pddponyatno.ru');
if (!['http:','https:'].includes(origin.protocol) || origin.pathname!=='/' || origin.username || origin.password || origin.search || origin.hash) {
  throw new Error('PDD_PUBLIC_ORIGIN must be an HTTP(S) origin');
}
const metricaId = (process.env.PDD_METRICA_ID || '').trim();
if (!/^[1-9]\d{0,14}$/.test(metricaId)) throw new Error('PDD_METRICA_ID is missing or invalid. Set the repository Actions variable.');
const trainingMaxErrors = Number(process.env.PDD_TRAINING_MAX_ERRORS || 0);
if (!Number.isInteger(trainingMaxErrors) || trainingMaxErrors<0 || trainingMaxErrors>20) throw new Error('Invalid PDD_TRAINING_MAX_ERRORS');
const template = fs.readFileSync(path.join(root,'index.html'),'utf8');
const glossaryTemplate = fs.readFileSync(path.join(__dirname,'glossary.html'),'utf8');
const hash = createHash('sha256');
for (const name of ['app.js','glossary.js','locales.js','questions.js','analytics.js','tokens.css','styles.css','icons.css']) {
  hash.update(fs.readFileSync(path.join(root,name)));
}
const config = {metricaId,trainingMaxErrors,assetVersion:hash.digest('hex').slice(0,12)};
fs.mkdirSync(output,{recursive:true});
for (const language of languages) {
  fs.writeFileSync(path.join(output,language.code+'.html'),renderLanding(language.code,origin.origin,config,template));
  fs.writeFileSync(path.join(output,'glossary-'+language.code+'.html'),renderGlossary(language.code,origin.origin,config,glossaryTemplate));
}
fs.writeFileSync(path.join(output,'index.html'),renderLanding(manifest.defaultLocale,origin.origin,config,template));
fs.writeFileSync(path.join(output,'glossary.html'),renderGlossary(manifest.defaultLocale,origin.origin,config,glossaryTemplate));
fs.writeFileSync(path.join(output,'robots.txt'),renderRobots(origin.origin));
fs.writeFileSync(path.join(output,'sitemap.xml'),renderSitemap(origin.origin));
console.log('Generated '+(languages.length*2)+' crawlable language pages, root and glossary HTML, sitemap and robots.txt with Metrica configured.');
