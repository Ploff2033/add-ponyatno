'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = filename => JSON.parse(fs.readFileSync(path.join(root, 'locales', filename), 'utf8'));
const manifest = read('manifest.json');
const metadata = vm.runInNewContext(
  fs.readFileSync(path.join(root, 'questions.js'), 'utf8') + '\n;({ QUESTIONS });'
);
const source = read(`${manifest.sourceLocale}.json`);
const messageKeys = Object.keys(source.messages).sort();
const questionIds = metadata.QUESTIONS.map(question => question.id).sort();
const questionById = new Map(metadata.QUESTIONS.map(question => [question.id, question]));
for (const question of metadata.QUESTIONS) {
  assert.ok(Array.isArray(question.answerIds) && question.answerIds.length >= 2 && new Set(question.answerIds).size === question.answerIds.length, `Invalid answer IDs: ${question.id}`);
  assert.ok(Number.isInteger(question.correct) && question.correct >= 0 && question.correct < question.answerIds.length, `Invalid correct answer: ${question.id}`);
}
const placeholders = text => Array.from(text.matchAll(/\{([a-zA-Z0-9_]+)\}/g), match => match[1]).sort();
const codes = new Set();

for (const language of manifest.locales) {
  const { code, nativeName, dir } = language;
  assert.equal(Intl.getCanonicalLocales(code)[0], code, `Use a canonical BCP 47 tag for ${code}`);
  assert.ok(!codes.has(code), `Duplicate locale ${code}`);
  assert.ok(nativeName?.trim(), `Missing native name for ${code}`);
  assert.ok(['ltr', 'rtl'].includes(dir), `Invalid text direction for ${code}`);
  codes.add(code);
  const resource = read(`${code}.json`);
  assert.deepEqual(Object.keys(resource.messages).sort(), messageKeys, `Message keys: ${code}`);
  assert.deepEqual(Object.keys(resource.questions).sort(), Array.from(questionIds), `Question IDs: ${code}`);
  for (const key of messageKeys) {
    assert.ok(typeof resource.messages[key] === 'string' && resource.messages[key].trim(), `Empty message ${code}/${key}`);
    assert.deepEqual(placeholders(resource.messages[key]), placeholders(source.messages[key]), `Interpolation keys ${code}/${key}`);
  }
  for (const id of questionIds) {
    const item = resource.questions[id];
    assert.ok(item.question?.trim() && item.explanation?.trim(), `Missing content ${code}/${id}`);
    const answerIds = Array.from(questionById.get(id).answerIds).sort();
    assert.deepEqual(Object.keys(item.answers).sort(), answerIds, `Answer IDs: ${code}/${id}`);
    for (const answer of answerIds) assert.ok(item.answers[answer]?.trim(), `Missing answer ${code}/${id}/${answer}`);
  }
}
for (const code of [manifest.defaultLocale, manifest.sourceLocale, manifest.demoLocale]) {
  assert.ok(codes.has(code), `Unregistered locale: ${code}`);
}
console.log(`OK: ${codes.size} locales, ${messageKeys.length} interface keys and ${questionIds.length} complete questions.`);
