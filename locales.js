// Locale negotiation, resource loading, fallback, and interpolation in one place.
// Locale codes use BCP 47, with a manifest decoupled from the application.
const I18n = (() => {
  const resources = new Map();
  const pending = new Map();
  let manifest;

  async function readJson(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`);
    return response.json();
  }

  function canonicalTag(tag) {
    try { return Intl.getCanonicalLocales(tag)[0]; }
    catch { return undefined; }
  }

  function language(code) {
    return manifest.locales.find(item => item.code === code);
  }

  function resolve(preferred) {
    for (const tag of preferred) {
      let code = canonicalTag(tag);
      while (code) {
        if (language(code)) return code;
        const separator = code.lastIndexOf('-');
        code = separator < 0 ? undefined : code.slice(0, separator);
      }
    }
    return manifest.defaultLocale;
  }

  function validateResource(code, resource) {
    if (!resource || !resource.messages || typeof resource.messages !== 'object' || !resource.questions) {
      throw new Error(`Invalid locale resource: ${code}`);
    }
    for (const question of QUESTIONS) {
      const content = resource.questions[question.id];
      if (!content || !content.question || !content.explanation ||
          !question.answerIds.every(id => typeof content.answers?.[id] === 'string' && content.answers[id].trim())) {
        throw new Error(`Missing question or answer: ${code}/${question.id}`);
      }
    }
  }

  async function load(code) {
    if (!language(code)) throw new Error(`Unsupported locale: ${code}`);
    if (resources.has(code)) return resources.get(code);
    if (pending.has(code)) return pending.get(code);
    const request = readJson(`locales/${encodeURIComponent(code)}.json`).then(resource => {
      validateResource(code, resource);
      resources.set(code, resource);
      return resource;
    }).finally(() => pending.delete(code));
    pending.set(code, request);
    return request;
  }

  async function init() {
    manifest = await readJson('locales/manifest.json');
    await Promise.all([...new Set([manifest.defaultLocale, manifest.sourceLocale, manifest.demoLocale])].map(load));
  }

  function t(code, key, values = {}) {
    const template = resources.get(code)?.messages[key] || resources.get(manifest.defaultLocale)?.messages[key];
    if (typeof template !== 'string') throw new Error(`Missing localization key: ${key}`);
    return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (placeholder, name) =>
      Object.hasOwn(values, name) ? String(values[name]) : placeholder);
  }

  function question(code, id) {
    const content = resources.get(code)?.questions[id];
    if (!content) throw new Error(`Question translation missing: ${code}/${id}`);
    return content;
  }

  function label(code) {
    const item = language(code);
    return `${item.flag ? item.flag + ' ' : ''}${item.nativeName}`;
  }

  function formatNumber(code, value, options) {
    return new Intl.NumberFormat(code, options).format(value);
  }

  return {
    init, resolve, canonicalTag, load, language, label, t, question, formatNumber,
    get languages() { return manifest.locales; },
    get defaultLocale() { return manifest.defaultLocale; },
    get sourceLocale() { return manifest.sourceLocale; },
    get demoLocale() { return manifest.demoLocale; }
  };
})();
