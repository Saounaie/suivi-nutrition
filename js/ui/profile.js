// Profil et écran de bienvenue.
import { fmtKg, parseNumber, todayISO, upsertBody } from '../logic.js';
import { ACTIVITY, GOALS, PACES, ageOf, budgetAfterProfile, estimate, validateProfile, weeksToGoal } from '../profile.js';
import { sfx } from '../sound.js';
import { $, esc, fmt, reduceMotion, toast } from './dom.js';
import { markDayAnnounced, showPop } from './motivation.js';
import { render } from './router.js';
import { latestWeight, persist, state } from './store.js';

export function profileCardHTML() {
  const p = state.profile;
  if (!p) return `<h2>Mon profil</h2><div class="card stack"><p class="small muted" style="margin:0">Renseigne ta taille, ton poids et ton objectif : l'appli estime ton budget calorique et tes protéines.</p><button class="btn primary block" data-action="wizard">Calculer mon budget calorique</button></div>`;
  const w = latestWeight(), goal = GOALS.find((g) => g.id === p.goal), act = ACTIVITY.find((a) => a.id === p.activity);
  const est = w ? estimate(p, w) : null;
  return `<h2>Mon profil</h2><div class="card stack">
    <div class="prof-grid">
      <div class="wide"><span class="small muted">Objectif</span><b>${goal.icon} ${goal.label}</b></div>
      <div><span class="small muted">Taille</span><b>${fmt(p.height)} cm</b></div>
      <div><span class="small muted">Poids actuel</span><b>${w != null ? fmtKg(w) + ' kg' : '—'}</b></div>
      <div><span class="small muted">Âge</span><b>${ageOf(p.birthDate)} ans</b></div>
      <div><span class="small muted">Activité</span><b>${act.label}</b></div>
    </div>
    ${est ? `<div class="est-box"><span class="small muted">Estimation de la formule (indicative)</span><b>${est.kcal} kcal · ${est.prot} g de protéines</b>
      <span class="small muted">Métabolisme de base ${est.bmr} kcal · dépense totale ${est.tdee} kcal</span></div>` : '<div class="small muted">Enregistre une pesée pour voir l\'estimation.</div>'}
    <div class="small muted">Ton budget actuel : ${state.settings.kcal} kcal et ${state.settings.prot} g de protéines. Il se règle dans « Objectifs ».</div>
    <button class="btn block" data-action="wizard">Modifier mon profil</button></div>`;
}

/** Formulaire en plusieurs étapes (plein écran) : bienvenue au premier lancement, puis modification du profil. */
export function openWizard({ first = false } = {}) {
  const p = state.profile;
  const W = {
    first, step: first ? 'intro' : 'goal', goal: p?.goal ?? null, sex: p?.sex ?? null, birthDate: p?.birthDate ?? '',
    height: p?.height ?? '', weight: latestWeight() ?? '', target: state.settings.goalWeight ?? '',
    activity: p?.activity ?? null, pace: p?.pace ?? null, kcal: null, est: null, err: '',
  };
  const order = () => ['goal', 'you', 'body', 'activity', ...(W.goal === 'maintain' ? [] : ['pace']), 'result'];
  const num = (v) => parseNumber(String(v ?? ''));
  const profile = () => ({ sex: W.sex, birthDate: W.birthDate, height: num(W.height), activity: W.activity, goal: W.goal, pace: W.goal === 'maintain' ? null : W.pace });
  let el = $('#welcome');
  if (!el) { el = document.createElement('div'); el.id = 'welcome'; document.body.appendChild(el); }
  document.body.classList.add('wz-open');
  const close = () => { el.remove(); document.body.classList.remove('wz-open'); setTimeout(showPop, 300); };

  const check = () => {
    switch (W.step) {
      case 'goal': return W.goal ? '' : 'Choisis ton objectif pour continuer.';
      case 'you': {
        if (!W.sex) return 'Indique ton sexe : il sert au calcul du métabolisme.';
        const a = ageOf(W.birthDate);
        return a >= 14 && a <= 100 ? '' : 'Indique ta date de naissance (entre 14 et 100 ans).';
      }
      case 'body': {
        const h = num(W.height), w = num(W.weight), t = num(W.target);
        if (!(h >= 120 && h <= 230)) return 'Taille peu plausible (entre 120 et 230 cm).';
        if (!(w >= 30 && w <= 300)) return 'Poids peu plausible (entre 30 et 300 kg).';
        if (W.goal === 'maintain') return '';
        if (!(t >= 30 && t <= 300)) return 'Indique ton poids cible.';
        if (W.goal === 'loss' ? t >= w : t <= w) return W.goal === 'loss' ? 'Ton poids cible doit être inférieur à ton poids actuel.' : 'Ton poids cible doit être supérieur à ton poids actuel.';
        return '';
      }
      case 'activity': return W.activity ? '' : "Choisis ton niveau d'activité.";
      case 'pace': return W.pace ? '' : 'Choisis un rythme.';
      default: return '';
    }
  };

  const opts = (field, list) => `<div class="opts">${list.map((o) => `
    <button type="button" class="opt ${String(W[field]) === String(o.id) ? 'on' : ''}" data-opt="${field}" data-v="${o.id}">
      ${o.icon ? `<span class="opt-ico">${o.icon}</span>` : ''}<span class="opt-txt"><b>${o.label}</b><small>${o.desc}</small></span><span class="opt-check"></span>
    </button>`).join('')}</div>`;
  const field = (id, label, value, extra = '') => `<label class="wz-field">${label}<input type="text" inputmode="decimal" data-f="${id}" value="${esc(String(value ?? '').replace('.', ','))}" autocomplete="off" ${extra}></label>`;

  const content = () => {
    const w = num(W.weight);
    switch (W.step) {
      case 'intro': return `<div class="wz-hero"><div class="wz-logo">🥗</div><h1>Bienvenue</h1>
        <p>Quelques questions pour estimer précisément ton budget calorique et tes protéines, selon ton objectif.</p>
        <ul class="wz-points"><li><span>🔒</span>Tes données restent sur ton téléphone</li><li><span>⏱️</span>Moins de deux minutes</li><li><span>✏️</span>Modifiable à tout moment dans Réglages</li></ul></div>`;
      case 'goal': return `<h1>Quel est ton objectif ?</h1><p class="wz-sub">On adapte ton budget calorique à ce que tu vises.</p>${opts('goal', GOALS)}`;
      case 'you': return `<h1>Parlons de toi</h1><p class="wz-sub">Ces informations servent au calcul de ton métabolisme (formule de Mifflin-St Jeor).</p>
        <div class="wz-label">Sexe</div>
        <div class="seg">${[['f', 'Femme'], ['m', 'Homme']].map(([v, l]) => `<button type="button" class="${W.sex === v ? 'on' : ''}" data-opt="sex" data-v="${v}">${l}</button>`).join('')}</div>
        <label class="wz-field">Date de naissance<input type="date" data-f="birthDate" value="${esc(W.birthDate)}" min="1920-01-01" max="${todayISO()}"></label>`;
      case 'body': return `<h1>Tes mensurations</h1><p class="wz-sub">Pèse-toi le matin si possible : c'est la mesure la plus fiable.</p>
        <div class="grid2">${field('height', 'Taille (cm)', W.height, 'placeholder="175"')}${field('weight', 'Poids actuel (kg)', W.weight, 'placeholder="80"')}</div>
        ${W.goal !== 'maintain' ? field('target', 'Poids visé (kg)', W.target, `placeholder="${W.goal === 'loss' ? '72' : '85'}"`) : ''}`;
      case 'activity': return `<h1>Ton niveau d'activité</h1><p class="wz-sub">Compte ton quotidien et ton sport, sur une semaine typique.</p>${opts('activity', ACTIVITY)}`;
      case 'pace': return `<h1>À quel rythme ?</h1><p class="wz-sub">${W.goal === 'loss' ? 'Un rythme modéré se tient mieux dans la durée et préserve le muscle.' : 'Une prise lente limite la graisse en plus du muscle.'}</p>
        ${opts('pace', PACES[W.goal].map((x) => ({ id: x.v, label: x.label, desc: `${x.desc} · environ ${W.goal === 'loss' ? '−' : '+'}${Math.round(x.v * 1100)} kcal par jour` })))}`;
      case 'result': {
        const e = W.est, delta = Math.round((W.kcal - e.tdee) / 10) * 10 || 0, weeks = weeksToGoal(profile(), w, num(W.target));
        return `<div class="wz-result"><span class="wz-eyebrow">Ton budget quotidien</span>
          <div class="wz-big"><span id="wz-kcal">${W.kcal}</span><small>kcal</small></div>
          <div class="stepper"><button type="button" data-act="kcal-" aria-label="Moins 50 kcal">−</button><span>ajuster</span><button type="button" data-act="kcal+" aria-label="Plus 50 kcal">+</button></div>
          <div class="wz-rows">
            <div><span>Métabolisme de base</span><b>${e.bmr} kcal</b></div>
            <div><span>Dépense quotidienne</span><b>${e.tdee} kcal</b></div>
            <div><span>Écart avec ton objectif</span><b id="wz-delta">${delta > 0 ? '+' : ''}${delta} kcal</b></div>
            <div><span>Protéines conseillées</span><b>${e.prot} g</b></div>
          </div>
          ${state.profile ? `<div class="wz-note">Ton budget actuel est gardé (${state.settings.kcal} kcal, ${state.settings.prot} g). Estimation de la formule : ${e.kcal} kcal.</div>` : ''}
          ${weeks ? `<div class="wz-note">🎯 Environ <b>${weeks} semaine${weeks > 1 ? 's' : ''}</b> pour atteindre ${fmt(num(W.target))} kg à ce rythme.</div>` : ''}
          ${e.notes.map((n) => `<div class="wz-note warn">${esc(n)}</div>`).join('')}
          <p class="small muted">Estimation indicative, pas un avis médical. Après 2 à 3 semaines, ajuste selon l'évolution de ta courbe de poids.</p></div>`;
      }
      default: return '';
    }
  };

  const draw = (animate = true) => {
    const steps = order(), idx = steps.indexOf(W.step);
    const label = W.step === 'intro' ? 'Commencer' : W.step === 'result' ? "C'est parti" : 'Continuer';
    el.innerHTML = `
      <div class="wz-top">
        ${W.step === 'intro' ? '<span></span>' : '<button type="button" class="wz-round" data-act="back" aria-label="Retour">‹</button>'}
        ${W.step === 'intro' ? '<span></span>' : `<div class="wz-dots">${steps.map((s, i) => `<i class="${i <= idx ? 'on' : ''}"></i>`).join('')}</div>`}
        ${W.first ? '<span></span>' : '<button type="button" class="wz-round" data-act="cancel" aria-label="Fermer">✕</button>'}
      </div>
      <div class="wz-body ${animate ? 'wz-in' : ''}">${content()}</div>
      <div class="wz-foot">
        <div class="wz-err" id="wz-err">${esc(W.err)}</div>
        <button type="button" class="btn primary block wz-cta" data-act="next">${label}</button>
        ${W.step === 'intro' ? '<button type="button" class="wz-skip" data-act="skip">Passer pour l\'instant</button>' : ''}
      </div>`;
    el.querySelectorAll('[data-f]').forEach((i) => i.addEventListener('input', () => { W[i.dataset.f] = i.value; }));
    el.querySelector('.wz-body').scrollTop = 0;
    if (W.step === 'result' && animate && !reduceMotion()) countUp($('#wz-kcal'), W.kcal);
  };
  const go = (step) => {
    W.step = step; W.err = '';
    if (step === 'result') { W.est = estimate(profile(), num(W.weight)); W.kcal = budgetAfterProfile(!!state.profile, state.settings, W.est).kcal; }
    draw();
  };
  const finish = async () => {
    const pr = profile(), weight = num(W.weight), target = W.goal === 'maintain' ? null : num(W.target);
    const err = validateProfile(pr);
    if (err) { W.err = err; $('#wz-err').textContent = err; return; }
    const s = state.settings;
    const { prot } = budgetAfterProfile(!!state.profile, s, W.est);
    state.profile = pr;
    s.kcal = W.kcal; s.prot = prot; s.onboarded = true;
    if (latestWeight() !== weight) upsertBody(state.body, { date: todayISO(), weight });
    if (target == null) { s.goalWeight = null; s.goalStart = null; }
    else if (s.goalWeight !== target) {
      const startOk = s.goalStart != null && (target < s.goalStart ? W.goal === 'loss' : W.goal === 'gain');
      s.goalWeight = target; s.goalStart = startOk ? s.goalStart : weight;
    }
    await persist(); close(); render(true); markDayAnnounced();
    toast(first ? 'Profil enregistré : ton budget est prêt' : 'Profil mis à jour');
  };
  const next = async () => {
    if (W.step === 'intro') return go('goal');
    const e = check();
    if (e) { W.err = e; $('#wz-err').textContent = e; sfx.error(); return; }
    if (W.step === 'result') return finish();
    const steps = order();
    go(steps[steps.indexOf(W.step) + 1]);
  };
  el.onclick = async (ev) => {
    const o = ev.target.closest('[data-opt]');
    if (o) {
      const f = o.dataset.opt, v = o.dataset.v;
      W[f] = f === 'pace' ? Number(v) : v; W.err = '';
      if (f === 'goal' && W.goal !== 'maintain' && !PACES[W.goal].some((x) => x.v === W.pace)) W.pace = null;
      el.querySelectorAll(`[data-opt="${f}"]`).forEach((b) => b.classList.toggle('on', b === o));
      $('#wz-err').textContent = ''; sfx.tap(); return;
    }
    const a = ev.target.closest('[data-act]')?.dataset.act;
    if (a === 'next') next();
    else if (a === 'back') { const steps = order(), i = steps.indexOf(W.step); if (i > 0) go(steps[i - 1]); else if (W.first) go('intro'); else close(); }
    else if (a === 'cancel') close();
    else if (a === 'skip') { state.settings.onboarded = true; await persist(); close(); render(true); }
    else if (a === 'kcal-' || a === 'kcal+') {
      W.kcal = Math.min(5000, Math.max(1000, W.kcal + (a === 'kcal+' ? 50 : -50)));
      const d = Math.round((W.kcal - W.est.tdee) / 10) * 10 || 0;
      $('#wz-kcal').textContent = W.kcal; $('#wz-delta').textContent = `${d > 0 ? '+' : ''}${d} kcal`; sfx.tap();
    }
  };
  draw();
}

function countUp(node, to, dur = 900) {
  if (!node) return;
  const t0 = performance.now();
  const tick = (now) => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    node.textContent = Math.round(to * e);
    if (k < 1 && document.body.contains(node)) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
