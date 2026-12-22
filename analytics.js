/* One event pipeline: local journal plus optional Yandex Metrica. */
const Analytics = (() => {
  const targets = new Set([
    'landing_view', 'language_select', 'segment_select', 'ticket_start',
    'question_answer', 'translation_open', 'ticket_complete', 'next_ticket_click',
    'notify_subscribe', 'ticket_repeat'
  ]);
  const segments = {first:'first_license', exchange:'foreign_license_exchange', curious:'other',
    first_license:'first_license', foreign_license_exchange:'foreign_license_exchange', other:'other'};
  const config = document.querySelector('meta[name="pdd-metrica-id"]');
  const counterId = Number(config?.content) || 0;
  const maxErrors = Number(document.querySelector('meta[name="pdd-training-max-errors"]')?.content || 0);
  const slug = value => typeof value === 'string' && /^[\p{L}\p{N}_ .-]{1,100}$/u.test(value) ? value : '';
  const safeAttribution = attribution => Object.fromEntries(
    ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','startapp','tgWebAppStartParam']
      .map(key => [key, slug(attribution?.[key])]).filter(([,value]) => value)
  );
  function create({storage, context, uniqueId}) {
    let queue = storage.get('pendingEvents', []);
    let sending = false;
    let loading = false;
    let ready = false;
    let pending = [];
    const key = 'metricaSent:' + counterId;
    const sent = new Set(storage.get(key, []));
    function goalParams(item) {
      const attrib = safeAttribution(item.attribution);
      const interfaceLocale = item.interfaceLocale || item.locale;
      const translationLocale = Object.hasOwn(item,'translationLocale') ? item.translationLocale : item.locale;
      return {
        visitor_id:item.visitorId, attempt_id:item.attemptId || '', language:translationLocale || 'unknown',
        interface_locale:interfaceLocale,
        translation_locale:translationLocale || 'unknown',
        detected_locale:item.detectedLocale || 'unknown',
        auto_locale:item.autoLocale || 'unknown',
        explicit_interface_locale:item.explicitInterfaceLocale ? 1 : 0,
        explicit_translation_locale:(item.explicitTranslationLocale??item.explicitLanguage) ? 1 : 0,
        segment:segments[item.segment] || 'unknown', platform:item.channel==='telegram'?'telegram_mini_app':'website',
        source:attrib.utm_source || attrib.startapp || attrib.tgWebAppStartParam || (item.channel==='telegram'?'telegram':item.source||'direct'),
        ...attrib, event_id:item.eventId, ticket_id:item.ticketId || '',
        explicit_language:item.explicitLanguage ? 1 : 0,
        ...Object.fromEntries(Object.entries({
          selected_language:item.selectedLanguage,
          locale_mismatch:translationLocale&&item.autoLocale?Number(translationLocale!==item.autoLocale):undefined,
          question_id:item.questionId, question_number:item.question,
          correct:item.event==='question_answer'?Number(item.correct):undefined,
          translation_before_answer:item.usedTranslation===undefined?undefined:Number(item.usedTranslation),
          before_answer:item.beforeAnswer===undefined?undefined:Number(item.beforeAnswer),
          question_duration_ms:item.questionDurationMs, correct_count:item.event==='ticket_complete'?item.correct:undefined,
          error_count:item.errors, translated_questions:item.translated,
          correct_without_translation:item.independent, correct_with_translation:item.correctWithTranslation,
          duration_ms:item.durationMs, training_passed:item.trainingPassed===undefined?undefined:Number(item.trainingPassed)
        }).filter(([,value]) => value!==undefined && value!==null))
      };
    }
    function sendGoal(item) {
      if (!ready || sent.has(item.eventId)) return;
      // Persist before handing off: never replay an ambiguous delivery after reload.
      sent.add(item.eventId);
      storage.set(key, [...sent].slice(-3000));
      try { window.ym(counterId,'reachGoal',item.event,goalParams(item)); } catch {}
    }
    function loadMetrica(item) {
      if (loading || !counterId || item.testTraffic) return;
      loading = true;
      // SDK is loaded only after launch data has been consumed and the URL sanitized.
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://mc.yandex.ru/metrika/tag.js';
      script.referrerPolicy = 'no-referrer';
      script.onload = () => {
        if (typeof window.ym !== 'function') return;
        try {
          window.ym(counterId,'init',{defer:true,clickmap:false,trackLinks:false,webvisor:false,trackHash:false});
          const url = new URL(location.pathname, location.origin);
          url.searchParams.set('lang',item.interfaceLocale||item.locale);
          for (const [name,value] of Object.entries(safeAttribution(item.attribution))) if (name.startsWith('utm_')) url.searchParams.set(name,value);
          window.ym(counterId,'hit',url.href,{title:document.title,referer:item.source==='direct'?'':document.referrer ? new URL(document.referrer).origin : '',params:goalParams(item)});
          ready = true;
          for (const event of pending) sendGoal(event);
          pending = [];
        } catch { pending = []; }
      };
      script.onerror = () => { pending = []; };
      // Official API stub allows commands while the SDK initializes.
      window.ym = window.ym || function(){ (window.ym.a = window.ym.a || []).push(arguments); };
      window.ym.l = Date.now();
      document.head.append(script);
    }
    function initialize(attemptId=null) {
      const common=context(attemptId);
      loadMetrica({
        ...common,
        event:'page_view',
        eventId:uniqueId(),
        attemptId,
        timestamp:new Date().toISOString()
      });
    }
    async function flush() {
      if(sending || !queue.length || !['http:','https:'].includes(location.protocol)) return;
      sending=true;
      const batch=queue.slice(0,50);
      try {
        const response=await fetch('/api/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(batch),keepalive:true});
        if(response.ok){const ids=new Set(batch.map(item=>item.eventId));queue=queue.filter(item=>!ids.has(item.eventId));storage.set('pendingEvents',queue);}
      } catch {} finally {sending=false;}
      if(queue.length && queue[0]?.eventId!==batch[0]?.eventId) void flush();
    }
    function trackEvent(event, details={}, attemptId=null) {
      const common = context(attemptId);
      if (event==='landing_view') {
        const visitKey='pdd:landingView:'+(common.testTraffic?'test':counterId||'local');
        try {
          const previous=Number(sessionStorage.getItem(visitKey));
          if(previous && Date.now()-previous<1800000) return;
          sessionStorage.setItem(visitKey,String(Date.now()));
        } catch {}
      }
      const stable = attemptId && (
        ['ticket_start','ticket_complete','ticket_repeat','next_ticket_click','notify_subscribe'].includes(event) ? event :
        event==='question_answer' ? event+':'+details.questionId : null
      );
      const item={eventId:stable?attemptId+':'+stable:uniqueId(),event,attemptId,timestamp:new Date().toISOString(),...common,...details};
      const history=storage.get('events',[]);
      if (history.some(previous=>previous.eventId===item.eventId)) return;
      history.push(item);storage.set('events',history.slice(-1500));
      queue.push(item);queue=queue.slice(-1500);storage.set('pendingEvents',queue);void flush();
      if (counterId && !item.testTraffic && targets.has(event)) {
        if (ready) sendGoal(item);
        else { pending.push(item);loadMetrica(item); }
      }
    }
    return {initialize,trackEvent,flush};
  }
  return {create,safeAttribution,maxErrors};
})();
