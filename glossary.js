(async () => {
  'use strict';
  const storage = {
    get(key, fallback) { try { const value=localStorage.getItem('pdd:'+key); return value===null?fallback:JSON.parse(value); } catch { return fallback; } },
    set(key,value) { try { localStorage.setItem('pdd:'+key,JSON.stringify(value)); } catch {} }
  };
  const uniqueId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const picker = document.getElementById('language');
  const errorNotice = document.getElementById('locale-error');
  const address = new URL(location.href);
  const launch = new URLSearchParams(address.hash.slice(1));
  const telegramLaunch = Boolean(window.Telegram?.WebApp?.initData || launch.has('tgWebAppData') || address.searchParams.has('tgWebAppStartParam') || address.searchParams.has('startapp'));
  let channel = telegramLaunch ? 'telegram' : 'browser';
  try {
    if (telegramLaunch) sessionStorage.setItem('pdd:telegram','1');
    if (sessionStorage.getItem('pdd:telegram')==='1') channel='telegram';
  } catch {}
  const attribution = {};
  for (const key of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','startapp','tgWebAppStartParam']) {
    const value=address.searchParams.get(key)||launch.get(key)||(key==='startapp'?window.Telegram?.WebApp?.initDataUnsafe?.start_param:null);
    if(value) attribution[key]=value.slice(0,200);
  }
  const savedAttribution=Analytics.safeAttribution(Object.keys(attribution).length?attribution:storage.get('attribution',{}));
  storage.set('attribution',savedAttribution);
  for (const key of [...address.searchParams.keys()]) {
    if (key in savedAttribution) address.searchParams.set(key,savedAttribution[key]);
    else if (!['test','_ym_debug'].includes(key)) address.searchParams.delete(key);
  }
  if (address.searchParams.get('test')!=='1') address.searchParams.delete('test');
  if (!['1','2'].includes(address.searchParams.get('_ym_debug'))) address.searchParams.delete('_ym_debug');
  if (!['','#glossary'].includes(address.hash)) address.hash='';
  const testTraffic=['localhost','127.0.0.1','::1'].includes(location.hostname)||address.searchParams.get('test')==='1';
  const referrer=document.referrer?new URL(document.referrer):null;
  const source=savedAttribution.utm_source||savedAttribution.startapp||savedAttribution.tgWebAppStartParam||
    (channel==='telegram'?'telegram':referrer&&referrer.origin!==location.origin?referrer.hostname:storage.get('source','direct'));
  storage.set('source',source);
  const visitorId=storage.get('visitorId',uniqueId());
  storage.set('visitorId',visitorId);

  let locale, autoLocale, detectedLocale;
  let explicitLanguage=false;
  try {
    await I18n.init();
    const preferences=Array.from(navigator.languages||[]).filter(Boolean);
    if (!preferences.length && navigator.language) preferences.push(navigator.language);
    detectedLocale=I18n.canonicalTag(preferences[0])||'und';
    autoLocale=I18n.resolve(preferences);
    const pageLocale=address.pathname.match(/^\/glossary-([A-Za-z0-9-]+)\.html$/)?.[1];
    const saved=I18n.language(storage.get('languagePreference',null))?.code;
    locale=I18n.language(pageLocale)?.code||saved||autoLocale;
    explicitLanguage=saved===locale;
    await I18n.load(locale);
  } catch (error) {
    console.warn('Glossary locale unavailable',error);
    return;
  }

  const analytics=Analytics.create({storage,uniqueId,context:()=>({
    visitorId,channel,attribution:savedAttribution,source,locale,interfaceLocale:locale,
    translationLocale:locale,autoLocale,detectedLocale,explicitLanguage,explicitInterfaceLocale:explicitLanguage,
    explicitTranslationLocale:explicitLanguage,testTraffic,segment:storage.get('segment',null)
  })});

  function updateLocale() {
    I18n.apply(locale);
    document.title=I18n.t(locale,'glossaryTitle');
    picker.value=locale;
    const canonical=document.querySelector('link[rel="alternate"][hreflang="'+locale+'"]')?.href;
    if (canonical) {
      document.querySelector('link[rel="canonical"]').href=canonical;
      document.querySelector('meta[property="og:url"]').content=canonical;
      address.pathname=new URL(canonical).pathname;
      const schema=document.getElementById('site-structured-data');
      if(schema){
        const data=JSON.parse(schema.textContent);
        Object.assign(data,{'@id':canonical,url:canonical,name:document.title,description:I18n.t(locale,'glossaryIntro'),inLanguage:locale});
        schema.textContent=JSON.stringify(data);
      }
    }
    if(address.href!==location.href) history.replaceState(history.state,'',address);
    document.querySelectorAll('[data-page-link="landing"],[data-language-code]').forEach(link=>{
      const target=new URL(link.href);
      target.pathname=link.dataset.pageLink==='landing'?'/'+locale+'.html':'/glossary-'+link.dataset.languageCode+'.html';
      target.search=address.search;
      link.href=target.href;
    });
  }

  let requestedLanguage=locale;
  async function selectLanguage() {
    const selected=picker.value;
    if(selected===requestedLanguage) return;
    requestedLanguage=selected;
    try { await I18n.load(selected); }
    catch {
      if(requestedLanguage!==selected) return;
      requestedLanguage=locale;
      picker.value=locale;
      errorNotice.textContent=I18n.t(locale,'localeLoadError');
      errorNotice.hidden=false;
      return;
    }
    if(requestedLanguage!==selected || selected===locale) return;
    locale=selected;
    explicitLanguage=true;
    storage.set('languagePreference',locale);
    errorNotice.hidden=true;
    updateLocale();
    try { analytics.trackEvent('language_select',{selectedLanguage:locale}); } catch {}
  }

  picker.replaceChildren(...I18n.languages.map(item=>{
    const option=document.createElement('option');
    option.value=item.code;
    option.lang=item.code;
    option.textContent=I18n.label(item.code);
    return option;
  }));
  picker.addEventListener('input',selectLanguage);
  picker.addEventListener('change',selectLanguage);
  picker.addEventListener('focus',()=>void I18n.preload(),{once:true});
  picker.addEventListener('pointerdown',()=>void I18n.preload(),{once:true});
  document.querySelectorAll('[data-language-code]').forEach(link=>{
    link.addEventListener('click',event=>{
      if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
      event.preventDefault();
      picker.value=link.dataset.languageCode;
      void selectLanguage();
    });
  });
  updateLocale();
  picker.disabled=false;
  analytics.initialize();
})();
