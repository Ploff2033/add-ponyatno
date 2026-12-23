(async () => {
  'use strict';
  const storage = {
    get(key, fallback) { try { const value=localStorage.getItem('pdd:'+key); return value===null?fallback:JSON.parse(value); } catch { return fallback; } },
    set(key,value) { try { localStorage.setItem('pdd:'+key,JSON.stringify(value)); } catch {} }
  };
  const uniqueId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const initialParams = new URLSearchParams(location.search);
  const launchHash = new URLSearchParams(location.hash.slice(1));
  let previousTelegram=false;
  try { previousTelegram=sessionStorage.getItem('pdd:telegram')==='1'; } catch {}
  const telegramLaunch = Boolean(window.Telegram?.WebApp?.initData || launchHash.has('tgWebAppData') || initialParams.has('tgWebAppStartParam') || initialParams.has('startapp') || previousTelegram);
  if(telegramLaunch) { try { sessionStorage.setItem('pdd:telegram','1'); } catch {} }
  const errorNotice = document.getElementById('locale-error');
  let locale;
  let detectedLocale;
  let autoLocale;
  let explicitLanguage=false;
  try {
    await I18n.init();
    const browserLanguages=Array.from(navigator.languages||[]).filter(Boolean);
    const telegramLocale=window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code;
    const preferences=browserLanguages.length?browserLanguages:[navigator.language||telegramLocale].filter(Boolean);
    detectedLocale=I18n.canonicalTag(preferences[0])||'und';
    autoLocale=I18n.resolve(preferences);
    const pageLocale=location.pathname.match(/^\/([A-Za-z0-9-]+)\.html$/)?.[1];
    const requestedLocale=I18n.language(pageLocale)?.code||I18n.language(initialParams.get('lang'))?.code;
    let savedLocale=storage.get('languagePreference',undefined);
    let migratingTranslation=false;
    if(savedLocale===undefined){
      // Preserve a previously explicit selection when migrating from either settings layout.
      const savedInterface=storage.get('interfaceLocale',null);
      const savedTranslation=storage.get('translationLocale',null);
      const legacyLocale=storage.get('locale',null);
      const explicitInterface=storage.get('explicitInterfaceLocale',false);
      const explicitTranslation=storage.get('explicitTranslationLocale',false);
      migratingTranslation=!explicitInterface&&explicitTranslation&&Boolean(I18n.language(savedTranslation));
      const previous=explicitInterface?savedInterface:migratingTranslation?savedTranslation:storage.get('explicitLanguage',false)?legacyLocale:null;
      savedLocale=I18n.language(previous)?.code||null;
      storage.set('languagePreference',savedLocale);
    }
    const saved=I18n.language(savedLocale)?.code;
    // A previous automatically generated interface URL should not discard an explicit translation choice.
    locale=migratingTranslation&&(!requestedLocale||requestedLocale===autoLocale)?saved:requestedLocale||saved||autoLocale;
    explicitLanguage=saved===locale;
    try {
      await I18n.load(locale);
    } catch (error) {
      console.warn('Locale unavailable',error);
      locale=I18n.defaultLocale;
      explicitLanguage=false;
      errorNotice.textContent=I18n.t(locale,'localeLoadError');
      errorNotice.hidden=false;
    }
  } catch (error) {
    console.error('Localization initialization failed', error);
    errorNotice.textContent = location.protocol === 'file:'
      ? 'Откройте страницу через локальный сервер (node server.js).'
      : 'Не удалось загрузить локализацию. Обновите страницу.';
    errorNotice.hidden = false;
    return;
  }
  const visitorId = storage.get('visitorId',uniqueId());
  storage.set('visitorId',visitorId);
  const knownSegment = value => ['first', 'exchange', 'skipped'].includes(value) ? value : null;
  let visitorSegment = knownSegment(storage.get('segment', null));
  const attribution = {};
  for(const name of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','startapp','tgWebAppStartParam']) {
    const value=initialParams.get(name)||launchHash.get(name)||(name==='startapp'?window.Telegram?.WebApp?.initDataUnsafe?.start_param:null);
    if(value) attribution[name]=value.slice(0,200);
  }
  const savedAttribution = Analytics.safeAttribution(Object.keys(attribution).length?attribution:storage.get('attribution',{}));
  storage.set('attribution',savedAttribution);
  const safeAddress = new URL(location.href);
  for (const key of [...safeAddress.searchParams.keys()]) {
    if (!['lang','test','_ym_debug',...Object.keys(savedAttribution)].includes(key)) safeAddress.searchParams.delete(key);
    else if (key in savedAttribution) safeAddress.searchParams.set(key,savedAttribution[key]);
  }
  if (safeAddress.searchParams.get('test')!=='1') safeAddress.searchParams.delete('test');
  if (!['1','2'].includes(safeAddress.searchParams.get('_ym_debug'))) safeAddress.searchParams.delete('_ym_debug');
  if (!['','#ticket','#home','#how','#audience','#faq','#glossary'].includes(safeAddress.hash)) safeAddress.hash='';
  if (safeAddress.href!==location.href) history.replaceState(history.state,'',safeAddress);
  const channel=telegramLaunch?'telegram':'browser';
  const testTraffic = location.protocol==='file:' || ['localhost','127.0.0.1','::1'].includes(location.hostname) || initialParams.get('test')==='1';
  const referrer = document.referrer ? new URL(document.referrer) : null;
  const source = savedAttribution.utm_source || savedAttribution.startapp || savedAttribution.tgWebAppStartParam ||
    (channel==='telegram'?'telegram':referrer && referrer.origin!==location.origin ? referrer.hostname : storage.get('source','direct'));
  storage.set('source',source);
  if (safeAddress.hash==='#glossary') {
    safeAddress.pathname='/glossary-'+locale+'.html';
    safeAddress.hash='';
    location.replace(safeAddress.href);
    return;
  }
  const analytics = Analytics.create({storage,uniqueId,context:attemptId=>({
    visitorId,ticketId:attemptId?TICKET.id:null,channel,attribution:savedAttribution,source,
    locale,interfaceLocale:locale,translationLocale:locale,detectedLocale,autoLocale,explicitInterfaceLocale:explicitLanguage,explicitTranslationLocale:explicitLanguage,explicitLanguage,testTraffic,segment:attemptId&&attempt?.id===attemptId?attempt.segment:visitorSegment
  })});
  const record=analytics.trackEvent;
  const flushEvents=analytics.flush;
  let attempt=storage.get('attempt',null);
  if (attempt) {
    // Existing local sessions predate the ticket ID; they are the same demonstration ticket.
    const savedTicket = attempt.ticketId || 'demo-v1';
    if (attempt.version!==1 || savedTicket!==TICKET.id || !Array.isArray(attempt.answers) || attempt.answers.length!==QUESTIONS.length) attempt=null;
    else {
      attempt.ticketId=TICKET.id;
      attempt.segment=knownSegment(attempt.segment)||knownSegment(attempt.survey?.segment)||visitorSegment;
      if (!visitorSegment && attempt.segment) {
        visitorSegment=attempt.segment;
        storage.set('segment',visitorSegment);
      }
      storage.set('attempt',attempt);
    }
  }
  const landing=document.getElementById('landing');
  const trainer=document.getElementById('trainer');
  const language=document.getElementById('language');
  const demoToggle=document.getElementById('demo-toggle');
  const demoTranslation=document.getElementById('demo-translation');
  const segmentDialog=document.getElementById('segment-dialog');
  let pendingRepeat=false;
  let demoOpen=false;
  let demoPending=false;
  let languageHint=null;
  let feedbackHint=null;
  let landingRecorded=false;
  let currentScreen='landing';
  const t = (key, values) => I18n.t(locale, key, values);
  const icon = (name, size = 'md') => `<span class="icon icon-${name} icon-${size}" aria-hidden="true"></span>`;
  const number = (value, options) => I18n.formatNumber(locale, value, options);
  const score = value => t('score', { value: number(value), total: number(QUESTIONS.length) });
  const localeLabel = item => I18n.label(item.code);
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const saveAttempt=()=>storage.set('attempt',attempt);
  const answerCount=()=>attempt.answers.filter(answer=>answer!==null).length;
  const feedbackReasons = {
    inaccurate: 'feedbackInaccurate', unclear: 'feedbackUnclear',
    terminology: 'feedbackTerm', typo: 'feedbackTypo', other: 'feedbackOther'
  };
  const feedbackRecords = storage.get('translationFeedback', []);
  const feedbackDrafts = new Map();
  let feedbackFlushing = false;
  let sendingFeedbackId = null;

  function feedbackKey(question, block, placement) {
    return [attempt.id, locale, question.id, block, placement].join('|');
  }
  function feedbackParts(question, block, placement) {
    if (block === 'explanation') return [['explanation', t('explanation')]];
    const answers = question.answerIds.map((id, index) => [
      `answer:${id}`, t('feedbackAnswer', {number: number(index + 1)})
    ]);
    const selected = attempt.answers[QUESTIONS.indexOf(question)];
    const visibleAnswers = placement === 'review' ? answers.filter((_,index)=>index===selected||index===question.correct) : answers;
    return [['all', t('feedbackWhole')], ['question', t('question')], ...visibleAnswers];
  }
  function defaultFeedbackDraft(block) {
    return {open: false, part: block === 'explanation' ? 'explanation' : 'all', reason: '', comment: ''};
  }
  function feedbackControl(question, block, translationVisible) {
    if (translationVisible) return feedbackMarkup(question, block);
    return `<div class="translation-feedback"><button type="button" class="feedback-open" data-action="feedback-open" data-target="${block}">${esc(t('feedbackReport'))}</button></div>`;
  }
  function feedbackMarkup(question, block, placement = 'training') {
    const key = feedbackKey(question, block, placement);
    const existing = feedbackRecords.find(entry => entry.key === key);
    const attrs = `class="translation-feedback" data-feedback-key="${esc(key)}" data-question-id="${esc(question.id)}" data-block="${block}" data-placement="${placement}"`;
    if (existing) {
      const sent = existing.status === 'sent';
      const sending = existing.payload.feedbackId === sendingFeedbackId;
      return `<div ${attrs}><p class="feedback-status ${sent ? 'feedback-good' : ''}" role="status">${esc(t(sent ? 'feedbackSent' : sending ? 'feedbackSending' : 'feedbackPending'))}</p>${!sent && !sending ? `<button type="button" class="text-button feedback-retry" data-action="feedback-retry">${esc(t('feedbackRetry'))}</button>` : ''}</div>`;
    }
    const draft = feedbackDrafts.get(key) || defaultFeedbackDraft(block);
    const option = (value, label, selected) => `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(label)}</option>`;
    const parts = feedbackParts(question, block, placement);
    const partField = block === 'explanation' ? '<input type="hidden" name="part" value="explanation">' : `<label>${esc(t('feedbackPart'))}<select name="part">${parts.map(([value, label]) => option(value, label, draft.part)).join('')}</select></label>`;
    return `<details ${attrs} ${draft.open ? 'open' : ''}><summary>${esc(t('feedbackReport'))}</summary><form class="feedback-form">${partField}<label>${esc(t('feedbackReason'))}<select name="reason" required>${option('', t('select'), draft.reason)}${Object.entries(feedbackReasons).map(([value, label]) => option(value, t(label), draft.reason)).join('')}</select></label><label>${esc(t('feedbackComment'))}<textarea name="comment" rows="2" maxlength="500">${esc(draft.comment)}</textarea></label><button class="button secondary" type="submit">${esc(t('feedbackSend'))}</button></form></details>`;
  }
  function rememberFeedbackDrafts() {
    trainer.querySelectorAll('details.translation-feedback').forEach(panel => {
      const form = panel.querySelector('form');
      const values = new FormData(form);
      feedbackDrafts.set(panel.dataset.feedbackKey, {
        open: panel.open,
        part: String(values.get('part') || ''),
        reason: String(values.get('reason') || ''),
        comment: String(values.get('comment') || '')
      });
    });
  }
  function refreshFeedbackPanel(key) {
    trainer.querySelectorAll('[data-feedback-key]').forEach(panel => {
      if (panel.dataset.feedbackKey !== key) return;
      const question = QUESTIONS.find(item => item.id === panel.dataset.questionId);
      if (question && feedbackKey(question, panel.dataset.block, panel.dataset.placement) === key) {
        panel.outerHTML = feedbackMarkup(question, panel.dataset.block, panel.dataset.placement);
      }
    });
  }
  function feedbackText(question, code, part, placement) {
    const content = getQuestionText(question, code);
    if (part === 'explanation') return content.explanation;
    if (part === 'question') return content.question;
    if (part.startsWith('answer:')) return content.answers[question.answerIds.indexOf(part.slice(7))];
    const selected = attempt.answers[QUESTIONS.indexOf(question)];
    const answers = placement === 'review' ? content.answers.filter((_,index)=>index===selected||index===question.correct) : content.answers;
    return [content.question, ...answers].join('\n');
  }
  function submitFeedback(form) {
    const panel = form.closest('.translation-feedback');
    const {feedbackKey: key, questionId, block, placement} = panel.dataset;
    const question = QUESTIONS.find(item => item.id === questionId);
    if (!question || !hasTranslation() || feedbackRecords.some(entry => entry.key === key)) return;
    const values = new FormData(form);
    const part = String(values.get('part') || '');
    const reason = String(values.get('reason') || '');
    if (!feedbackParts(question, block, placement).some(([value]) => value === part) || !Object.hasOwn(feedbackReasons, reason)) return;
    const payload = {
      feedbackId: uniqueId(), visitorId, attemptId: attempt.id, ticketId: TICKET.id,
      questionId, question: QUESTIONS.indexOf(question) + 1, block, part, placement, reason,
      sourceLocale: I18n.sourceLocale, locale, explicitLanguage, channel, testTraffic,
      sourceText: feedbackText(question, I18n.sourceLocale, part, placement),
      translatedText: feedbackText(question, locale, part, placement),
      comment: String(values.get('comment') || '').trim().slice(0, 500),
      timestamp: new Date().toISOString()
    };
    feedbackRecords.push({key, status: 'pending', payload});
    storage.set('translationFeedback', feedbackRecords);
    feedbackDrafts.delete(key);
    refreshFeedbackPanel(key);
    void flushFeedback();
  }
  async function flushFeedback() {
    if (feedbackFlushing) return;
    feedbackFlushing = true;
    try {
      for (const entry of feedbackRecords) {
        if (entry.status !== 'pending') continue;
        sendingFeedbackId = entry.payload.feedbackId;
        refreshFeedbackPanel(entry.key);
        try {
          const response = await fetch('/api/translation-feedback', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(entry.payload), keepalive: true
          });
          if (!response.ok) break;
          entry.status = 'sent';
          storage.set('translationFeedback', feedbackRecords);
          const {feedbackId, questionId, question, block, part, reason, placement, ticketId, locale: feedbackLocale, explicitLanguage: chosen, channel: feedbackChannel, testTraffic: isTest} = entry.payload;
          record('translation_feedback_submit', {
            feedbackId, questionId, question, target: block, part, reason, placement, ticketId,
            translationLocale: feedbackLocale, explicitTranslationLocale: chosen, explicitLanguage: chosen, channel: feedbackChannel, testTraffic: isTest
          }, entry.payload.attemptId);
        } catch { break; }
        finally {
          sendingFeedbackId = null;
          refreshFeedbackPanel(entry.key);
        }
      }
    } finally { feedbackFlushing = false; }
  }

  const hasTranslation=()=>locale!==I18n.sourceLocale;
  const dateKey=()=>new Date().toLocaleDateString('sv-SE');
  const lastVisit=storage.get('lastVisit',null);
  if(lastVisit&&lastVisit!==dateKey()) record('return_visit',{previousVisit:lastVisit});
  storage.set('lastVisit',dateKey());

  function updateDemo(){
    const exampleLocale=hasTranslation()?locale:null;
    const exampleQuestion=QUESTIONS.find(question=>question.image)||QUESTIONS[0];
    const original=getQuestionText(exampleQuestion,I18n.sourceLocale);
    document.querySelector('.demo-russian').textContent=original.question;
    document.querySelector('.demo-answer').textContent=original.answers[exampleQuestion.correct];
    const image=document.getElementById('demo-image');
    image.hidden=!exampleQuestion.image;
    if(exampleQuestion.image){
      image.src=exampleQuestion.image;
      image.width=exampleQuestion.imageWidth;
      image.height=exampleQuestion.imageHeight;
      image.alt=t('ticketIllustration');
    }
    document.querySelector('.demo-count').textContent=`${number(QUESTIONS.indexOf(exampleQuestion)+1,{minimumIntegerDigits:2})} / ${number(QUESTIONS.length)}`;
    if (exampleLocale) {
      const example=getQuestionText(exampleQuestion,exampleLocale);
      demoTranslation.innerHTML=`<strong>${esc(localeLabel(I18n.language(exampleLocale)))}</strong><br><span lang="${esc(exampleLocale)}">${esc(example.question)}<br>${esc(example.answers[exampleQuestion.correct])}</span>`;
    } else {
      demoTranslation.textContent='';
      demoOpen=false;
    }
    demoTranslation.hidden=!demoOpen;
    demoToggle.setAttribute('aria-expanded',String(demoOpen));
    demoToggle.querySelector('[data-i18n]').textContent=t(!hasTranslation()?'chooseLanguage':demoOpen?'hideTranslation':'showTranslation');
  }
  function updateLocale(){
    I18n.apply(locale);
    document.title=t('pageTitle');
    const alternate = Array.from(document.querySelectorAll('link[rel="alternate"][hreflang]')).find(link=>link.hreflang===locale);
    if (alternate) {
      document.querySelector('link[rel="canonical"]').href=alternate.href;
      document.querySelector('meta[property="og:url"]').content=alternate.href;
    }
    const address = new URL(location.href);
    if(alternate){
      address.pathname=new URL(alternate.href).pathname;
      address.searchParams.delete('lang');
    }else{
      address.searchParams.set('lang',locale);
    }
    if (address.href!==location.href) history.replaceState(history.state,'',address);
    language.value=locale;
    document.querySelectorAll('[data-page-link="glossary"]').forEach(link=>{
      const target=new URL('/glossary-'+locale+'.html',location.origin);
      target.search=address.search;
      link.href=target.href;
    });
    const schema=document.getElementById('site-structured-data');
    if(schema&&alternate){
      const data=JSON.parse(schema.textContent);
      const application=data['@graph'].find(item=>item['@type']==='WebApplication');
      const faq=data['@graph'].find(item=>item['@type']==='FAQPage');
      Object.assign(application,{url:alternate.href,description:t('pageDescription'),inLanguage:locale});
      Object.assign(faq,{'@id':alternate.href+'#faq',url:alternate.href,inLanguage:locale});
      faq.mainEntity=Array.from(document.querySelectorAll('.faq-item')).map(item=>{
        const links=Array.from(item.querySelectorAll('.faq-language-links a')).map(link=>link.textContent);
        return {'@type':'Question',name:item.querySelector('h3').textContent,acceptedAnswer:{
          '@type':'Answer',text:item.querySelector('p').textContent+(links.length?' '+links.join(', ')+'.':'')
        }};
      });
      schema.textContent=JSON.stringify(data);
    }
    document.querySelector('.prototype-note').hidden = TICKET.status === 'official';
    document.querySelectorAll('[data-action="start"] [data-i18n]').forEach(node=>{node.textContent=attempt?(attempt.complete?t('finish'):t('continue')):t('start');});
    updateDemo();
  }
  function showLanding(){
    currentScreen='landing'; landing.hidden=false; trainer.hidden=true;
    languageHint=null; feedbackHint=null;
    document.body.classList.remove('trainer-home'); updateLocale();
    if(!landingRecorded){landingRecorded=true;record('landing_view');}
  }
  function showTrainer(){
    if(!attempt){showLanding();return;}
    if(!hasTranslation()&&(attempt.translationShown||attempt.explanationOriginalOpen)){
      attempt.translationShown=false;attempt.explanationOriginalOpen=false;saveAttempt();
    }
    currentScreen='trainer'; landing.hidden=true; trainer.hidden=false;
    if (!attempt.complete && attempt.answers[attempt.index]===null && !attempt.questionStartedAt) { attempt.questionStartedAt=Date.now();saveAttempt(); }
    document.body.classList.add('trainer-home'); renderTrainer();
  }
  function navigate(hash){
    if(location.hash!==hash) location.hash=hash;
    if(hash==='#ticket') showTrainer();else showLanding();
    window.scrollTo({top:0,behavior:'instant'});
  }
  function requestStart(repeat=false) {
    if (!visitorSegment) {
      if (segmentDialog.open) return;
      pendingRepeat=repeat;
      segmentDialog.showModal();
      record('segment_prompt_view',{repeat});
      return;
    }
    start(repeat);
  }
  function chooseSegment(value) {
    if (!segmentDialog.open || !knownSegment(value)) return;
    const repeat=pendingRepeat;
    visitorSegment=value;
    storage.set('segment',visitorSegment);
    segmentDialog.close();
    if (attempt && !repeat) {
      attempt.segment=value;
      saveAttempt();
      record(value==='skipped'?'segment_skip':'segment_select',{segment:value},attempt.id);
      start();
      return;
    }
    start(repeat,value);
  }
  function start(repeat=false, selectedSegment=null){
    if(!attempt||repeat){
      attempt={version:1,ticketId:TICKET.id,id:uniqueId(),index:0,startedAt:Date.now(),questionStartedAt:null,answers:Array(QUESTIONS.length).fill(null),usedBefore:Array(QUESTIONS.length).fill(false),translationShown:false,explanationOriginalOpen:false,explanationOpen:false,complete:false,resultShown:false,reviewOpen:false,nextOpen:false,segment:visitorSegment};
      saveAttempt();
      if (selectedSegment) record(selectedSegment==='skipped'?'segment_skip':'segment_select',{segment:selectedSegment},attempt.id);
      record(repeat?'ticket_repeat':'ticket_start',{},attempt.id);
      if(repeat) record('ticket_start',{repeat:true},attempt.id);
    } else if(attempt.complete){attempt.resultShown=true;saveAttempt();}
    navigate('#ticket');
  }
  function signMarkup(question){
    if(!question.image) return '';
    return `<img class="ticket-asset" src="${esc(question.image)}" width="${esc(question.imageWidth)}" height="${esc(question.imageHeight)}" alt="${esc(t('ticketIllustration'))}">`;
  }
  function choiceMarkup(question,russian,translation,answer){
    return russian.answers.map((text,index)=>{
      const answered=answer!==null;
      const status=answered?(index===question.correct?'correct':index===answer?'incorrect':''):'';
      const marker=answered&&index===question.correct?`${icon('check','sm')}<span class="sr-only">${esc(t('correct'))}</span>`:answered&&index===answer?`${icon('close','sm')}<span class="sr-only">${esc(t('wrong'))}</span>`:number(index+1);
      return `<button type="button" class="answer-option ${status}" data-answer="${index}" ${answered?'disabled':''}><span class="answer-index">${marker}</span><span class="answer-label"><span lang="ru" dir="ltr">${esc(text)}</span>${translation?`<span class="answer-translation" lang="${esc(locale)}" dir="auto">${esc(translation.answers[index])}</span>`:''}</span></button>`;
    }).join('');
  }
  function translationButton(target,shown){
    return `<button class="translation-toggle" data-action="translation" data-target="${target}" aria-expanded="${shown}">${icon('type','sm')}${esc(t(!hasTranslation()?'chooseLanguage':shown?'hideTranslation':'showTranslation'))}</button>`;
  }
  function explanationMarkup(question,russian,translated,placement,showLabel){
    const text=translated?translated.explanation:russian.explanation;
    const label=showLabel?`<b lang="${esc(locale)}">${esc(t('explanation'))}.</b> `:'';
    const original=translated?`<details class="explanation-original" ${placement==='training'?`data-question-id="${esc(question.id)}" ${attempt.explanationOriginalOpen?'open':''}`:''}><summary>${esc(t('russianOriginal'))}</summary><p lang="ru" dir="ltr">${esc(russian.explanation)}</p></details>`:'';
    const feedback=placement==='training'?feedbackControl(question,'explanation',Boolean(translated)):translated?feedbackMarkup(question,'explanation','review'):'';
    return `<p class="${translated?'explanation-translation':'explanation-source'}" lang="${esc(translated?locale:I18n.sourceLocale)}" dir="auto">${label}${esc(text)}</p>${original}${feedback}`;
  }
  function renderQuestion(){
    const question=QUESTIONS[attempt.index];
    const russian=getQuestionText(question,'ru');
    const translated=hasTranslation()?getQuestionText(question,locale):null;
    const translation=attempt.translationShown?translated:null;
    const answer=attempt.answers[attempt.index];
    const correct=answer===question.correct;
    const answered=answer!==null;
    const progress=answerCount()/QUESTIONS.length*100;
    const explanationContent=answered?explanationMarkup(question,russian,translated,'training',!correct):'';
    const explanation=answered?`<div class="explanation"><strong class="${correct?'feedback-good':'feedback-bad'}">${esc(t(correct?'correct':'wrong'))}</strong>${correct?`<details class="answer-explanation" data-question-id="${esc(question.id)}" ${(attempt.explanationOpen??attempt.explanationShown)?'open':''}><summary>${esc(t('explanation'))}</summary>${explanationContent}</details>`:explanationContent}</div>`:'';
    trainer.innerHTML=`<div class="trainer-top"><button class="text-button" data-action="home">${icon('arrow-left','sm')} ${esc(t('home'))}</button><span class="trainer-badge">${esc(t('questionProgress',{current:number(attempt.index+1),total:number(QUESTIONS.length)}))}</span></div><div class="progress-track" role="progressbar" aria-label="${esc(t('progressFeature'))}" aria-valuemin="0" aria-valuemax="${QUESTIONS.length}" aria-valuenow="${answerCount()}"><div class="progress-fill" style="width:${progress}%"></div></div><div class="training-card"><div class="question-head${question.image?' has-ticket-asset':''}">${signMarkup(question)}<h1 lang="ru" dir="ltr">${esc(russian.question)}${translation?`<span class="question-translation" lang="${esc(locale)}" dir="auto">${esc(translation.question)}</span>`:''}</h1></div><div class="answer-list">${choiceMarkup(question,russian,translation,answer)}</div>${translationButton('question',attempt.translationShown&&Boolean(translated))}${feedbackControl(question,'question',Boolean(translation))}${languageHint?`<p class="language-hint">${esc(t('selectHint'))}</p>`:''}${explanation}${answered?`<div class="next-row"><button class="button next" data-action="next">${esc(t(attempt.complete?'finish':'next'))} ${icon('arrow-right','sm')}</button></div>`:''}</div>`;
  }
  function reviewMarkup(){
    const errors=QUESTIONS.map((question,index)=>({question,index})).filter(({question,index})=>attempt.answers[index]!==question.correct);
    if(!errors.length) return `<section class="review"><h2>${esc(t('review'))}</h2><p>${esc(t('noMistakes'))}</p></section>`;
    return `<section class="review"><h2>${esc(t('review'))}</h2>${errors.map(({question,index})=>{const ru=getQuestionText(question,'ru');const translated=hasTranslation()?getQuestionText(question,locale):null;return `<details><summary>${index+1}. <span lang="ru" dir="ltr">${esc(ru.question)}</span></summary>${signMarkup(question)}<p>${esc(t('yourAnswer'))}: <span lang="ru" dir="ltr">${esc(ru.answers[attempt.answers[index]])}</span></p><p class="review-correct">${esc(t('rightAnswer'))}: <span lang="ru" dir="ltr">${esc(ru.answers[question.correct])}</span></p>${translated?`<button class="translation-toggle" data-action="review-translation" aria-expanded="false">${esc(t('showTranslation'))}</button><div class="review-translation" lang="${esc(locale)}" dir="auto" hidden><p>${esc(translated.question)}</p><p><span lang="${esc(locale)}">${esc(t('yourAnswer'))}:</span> ${esc(translated.answers[attempt.answers[index]])}</p><p><span lang="${esc(locale)}">${esc(t('rightAnswer'))}:</span> ${esc(translated.answers[question.correct])}</p>${feedbackMarkup(question,'question','review')}</div>`:''}${explanationMarkup(question,ru,translated,'review',true)}</details>`;}).join('')}</section>`;
  }
  function renderResult(){
    const correct=QUESTIONS.reduce((sum,question,index)=>sum+Number(attempt.answers[index]===question.correct),0);
    const independent=QUESTIONS.reduce((sum,question,index)=>sum+Number(attempt.answers[index]===question.correct&&!attempt.usedBefore[index]),0);
    const used=attempt.usedBefore.filter(Boolean).length;
    trainer.innerHTML=`<div class="trainer-top"><button class="text-button" data-action="home">${icon('arrow-left','sm')} ${esc(t('home'))}</button><span class="trainer-badge">${esc(t('ticketNumber',{number:number(1,{minimumIntegerDigits:2})}))}</span></div><div class="result-card"><h1>${esc(t('result'))}</h1><p>${esc(t('resultText'))}</p><div class="result-score"><div class="score-tile"><strong>${esc(score(correct))}</strong><span>${esc(t('correctAnswers'))}</span></div><div class="score-tile secondary"><strong>${esc(score(independent))}</strong><span>${esc(t('independent'))}</span></div></div><div class="translation-stat">${esc(t('usedTranslation'))}: <strong>${esc(score(used))}</strong></div><div class="result-actions"><button class="button primary" data-action="next-ticket">${esc(t('nextTicket'))} ${icon('arrow-top-right')}</button><button class="button secondary" data-action="review">${esc(t('review'))}</button><button class="button secondary" data-action="repeat">${icon('restart')} ${esc(t('repeat'))}</button></div></div>${attempt.nextOpen?`<section class="next-notice"><h2>${esc(t('nextNotice'))}</h2><p>${esc(t('nextNoticeText'))}</p></section>`:''}${attempt.reviewOpen?reviewMarkup():''}`;
  }
  function renderTrainer(){
    for(const [selector,state] of [['details.answer-explanation','explanationOpen'],['details.explanation-original[data-question-id]','explanationOriginalOpen']]){
      if(state==='explanationOriginalOpen'&&!hasTranslation()) continue;
      const disclosure=trainer.querySelector(selector);
      if(disclosure?.dataset.questionId===QUESTIONS[attempt.index].id&&attempt[state]!==disclosure.open){
        attempt[state]=disclosure.open;
        saveAttempt();
      }
    }
    rememberFeedbackDrafts();
    if(attempt.resultShown)renderResult();else renderQuestion();
  }
  function openFeedback(block) {
    if (!attempt || attempt.resultShown) return;
    if (!hasTranslation()) {
      feedbackHint=block;
      toggleTranslation(block);
      return;
    }
    const question=QUESTIONS[attempt.index];
    const key=feedbackKey(question, block, 'training');
    if (block==='question'&&!attempt.translationShown) {
      const draft=feedbackDrafts.get(key)||defaultFeedbackDraft(block);
      feedbackDrafts.set(key, {...draft, open:true});
      // A report opened before the answer reveals the translation and counts in the existing metric.
      toggleTranslation(block);
    }
    const panel=Array.from(trainer.querySelectorAll('[data-feedback-key]')).find(item=>item.dataset.feedbackKey===key);
    if (panel) {
      if (panel.tagName==='DETAILS') panel.open=true;
      panel.querySelector('summary')?.focus({preventScroll:true});
      panel.scrollIntoView({block:'nearest'});
    }
  }
  function toggleTranslation(target,forceOpen=false){
    if(!hasTranslation()){
      languageHint=target;renderTrainer();focusTranslationLanguage();
      return;
    }
    if(target!=='question') return;
    attempt.translationShown=forceOpen||!attempt.translationShown;
    const beforeAnswer=attempt.answers[attempt.index]===null;
    if(attempt.translationShown&&beforeAnswer)attempt.usedBefore[attempt.index]=true;
    saveAttempt();
    const details={questionId:QUESTIONS[attempt.index].id,question:attempt.index+1,target,shown:attempt.translationShown,beforeAnswer};
    record('translation_toggle',details,attempt.id);
    if(attempt.translationShown) record('translation_open',details,attempt.id);
    renderTrainer();
  }
  function answerQuestion(index){
    const question=QUESTIONS[attempt.index];
    if(attempt.answers[attempt.index]!==null||!Number.isInteger(index)||index<0||index>=question.answerIds.length)return;
    attempt.answers[attempt.index]=index;
    attempt.explanationOpen=false;
    const finished=answerCount()===QUESTIONS.length;
    attempt.complete=finished;saveAttempt();
    record('question_answer',{questionId:question.id,question:attempt.index+1,correct:index===question.correct,translationShown:attempt.translationShown,usedTranslation:attempt.usedBefore[attempt.index],questionDurationMs:attempt.questionStartedAt?Math.max(0,Date.now()-attempt.questionStartedAt):null},attempt.id);
    if(finished) {
      const correct=QUESTIONS.filter((q,i)=>attempt.answers[i]===q.correct).length;
      const independent=QUESTIONS.filter((q,i)=>attempt.answers[i]===q.correct&&!attempt.usedBefore[i]).length;
      const errors=QUESTIONS.length-correct;
      record('ticket_complete',{correct,errors,translated:attempt.usedBefore.filter(Boolean).length,independent,correctWithTranslation:correct-independent,durationMs:attempt.startedAt?Math.max(0,Date.now()-attempt.startedAt):null,trainingPassed:errors<=Analytics.maxErrors},attempt.id);
    }
    renderTrainer();
  }
  function nextQuestion(){
    if(attempt.answers[attempt.index]===null)return;
    if(attempt.complete) attempt.resultShown=true;
    else{attempt.index++;attempt.questionStartedAt=Date.now();attempt.translationShown=false;attempt.explanationOriginalOpen=false;attempt.explanationOpen=false;}
    languageHint=null;feedbackHint=null;saveAttempt();renderTrainer();window.scrollTo({top:0,behavior:'instant'});
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-action]');
    if(!button)return;
    switch(button.dataset.action){
      case 'start':requestStart();break;
      case 'segment':chooseSegment(button.dataset.segment);break;
      case 'segment-cancel':segmentDialog.close();break;
      case 'home':navigate('#home');break;
      case 'translation':feedbackHint=null;toggleTranslation(button.dataset.target);break;
      case 'feedback-open':openFeedback(button.dataset.target);break;
      case 'next':nextQuestion();break;
      case 'repeat':requestStart(true);break;
      case 'review':if(!attempt.reviewOpen){attempt.reviewOpen=true;saveAttempt();record('review_open',{},attempt.id);renderTrainer();}trainer.querySelector('.review')?.scrollIntoView({block:'start'});break;
      case 'next-ticket':if(!attempt.nextOpen){attempt.nextOpen=true;saveAttempt();record('next_ticket_click',{},attempt.id);renderTrainer();}trainer.querySelector('.next-notice')?.scrollIntoView({block:'nearest'});break;
      case 'feedback-retry':void flushFeedback();break;
      case 'review-translation':{const content=button.nextElementSibling;content.hidden=!content.hidden;button.textContent=t(content.hidden?'showTranslation':'hideTranslation');button.setAttribute('aria-expanded',String(!content.hidden));break;}
    }
  });
  trainer.addEventListener('click',event=>{const button=event.target.closest('button[data-answer]');if(button)answerQuestion(Number(button.dataset.answer));});
  trainer.addEventListener('toggle',event=>{
    const details=event.target;
    if(!details.matches('details.answer-explanation,details.explanation-original[data-question-id]')||!trainer.contains(details)||!attempt||details.dataset.questionId!==QUESTIONS[attempt.index].id) return;
    const state=details.classList.contains('answer-explanation')?'explanationOpen':'explanationOriginalOpen';
    attempt[state]=details.open;
    saveAttempt();
  },true);
  trainer.addEventListener('submit',event=>{
    if(event.target.classList.contains('feedback-form')){event.preventDefault();submitFeedback(event.target);return;}
  });
  function focusTranslationLanguage(){
    language.focus();
    if(typeof language.showPicker==='function'){try{language.showPicker();}catch{}}
  }
  let requestedLanguage=locale;
  async function selectLanguage(){
    const selected=language.value;
    if(selected===requestedLanguage) return;
    requestedLanguage=selected;
    try {
      await I18n.load(selected);
    } catch(error) {
      if(requestedLanguage!==selected) return;
      console.warn('Locale unavailable',error);
      requestedLanguage=locale;
      language.value=locale;
      errorNotice.textContent=t('localeLoadError');errorNotice.hidden=false;
      return;
    }
    if(requestedLanguage!==selected || selected===locale) return;
    errorNotice.hidden=true;
    locale=selected;explicitLanguage=true;
    storage.set('languagePreference',locale);
    if(demoPending){demoOpen=hasTranslation();demoPending=false;}
    updateLocale();
    try { record('language_select',{selectedLanguage:locale},currentScreen==='trainer'?attempt?.id:null); } catch {}
    if(currentScreen==='trainer'){
      if(!hasTranslation()){attempt.translationShown=false;attempt.explanationOriginalOpen=false;}
      if(languageHint&&hasTranslation()&&!attempt.resultShown){
        const target=languageHint;
        const wantsFeedback=feedbackHint===target;
        languageHint=null;feedbackHint=null;
        if(wantsFeedback){renderTrainer();openFeedback(target);}else if(target==='question')toggleTranslation(target,true);
      } else {
        languageHint=null;feedbackHint=null;saveAttempt();renderTrainer();
      }
    }
  }
  language.addEventListener('input',selectLanguage);
  language.addEventListener('change',selectLanguage);
  language.addEventListener('focus',()=>void I18n.preload(),{once:true});
  language.addEventListener('pointerdown',()=>void I18n.preload(),{once:true});
  demoToggle.addEventListener('click',()=>{
    if(!hasTranslation()){demoPending=true;focusTranslationLanguage();return;}
    demoOpen=!demoOpen;updateDemo();
  });
  document.querySelectorAll('[data-language-code]').forEach(link=>{
    link.addEventListener('click',event=>{
      if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||language.disabled) return;
      event.preventDefault();
      if(language.value!==link.dataset.languageCode){
        language.value=link.dataset.languageCode;
        language.dispatchEvent(new Event('change'));
      }
    });
  });
  document.querySelector('.brand').addEventListener('click',event=>{event.preventDefault();navigate('#home');});
  window.addEventListener('hashchange',()=>{if(location.hash==='#ticket')showTrainer();else showLanding();});
  window.addEventListener('online',()=>{void flushEvents();void flushFeedback();});
  function languageOption(item){
    const option=document.createElement('option');
    option.value=item.code;option.lang=item.code;option.textContent=localeLabel(item);
    return option;
  }
  language.replaceChildren(...I18n.languages.map(languageOption));
  language.disabled=false;
  demoToggle.disabled = false;
  document.querySelectorAll('[data-action="start"]').forEach(button => { button.disabled = false; });
  updateLocale();
  analytics.initialize(location.hash==='#ticket'&&attempt?attempt.id:null);
  if(location.hash==='#ticket'&&attempt)showTrainer();else showLanding();
  void flushEvents();
  void flushFeedback();
})();
