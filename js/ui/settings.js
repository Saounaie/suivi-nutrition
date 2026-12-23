// Écran Réglages, export / import, mise à jour.
import { parseNumber, todayISO, validateState } from '../logic.js';
import { sfx } from '../sound.js';
import { APP_VERSION } from '../version.js';
import { $, toast, view } from './dom.js';
import { profileCardHTML } from './profile.js';
import { render } from './router.js';
import { applyTheme, ls, persist, setState, state } from './store.js';
import { bindSyncSettings, syncActive } from './synchro.js';

export function renderSettings() {
  const s = state.settings;
  view.innerHTML = `
    <h1>Réglages</h1>
    ${profileCardHTML()}
    <h2>Objectifs</h2>
    <div class="card stack">
      <div class="grid2">
        <label>Budget (kcal / jour)<input type="number" inputmode="numeric" id="s-kcal" value="${s.kcal}"></label>
        <label>Protéines visées (g)<input type="number" inputmode="numeric" id="s-prot" value="${s.prot}"></label>
      </div>
    </div>
    <h2>Préférences</h2>
    <div class="card stack">
      <label>Bruitages
        <select id="s-sounds">
          <option value="on" ${s.sounds !== false ? 'selected' : ''}>Activés</option>
          <option value="off" ${s.sounds === false ? 'selected' : ''}>Désactivés</option>
        </select>
      </label>
      <label>Ton des messages
        <select id="s-tone">
          <option value="mix" ${(s.tone || 'mix') === 'mix' ? 'selected' : ''}>Mélangé</option>
          <option value="warm" ${s.tone === 'warm' ? 'selected' : ''}>Sobre et chaleureux</option>
          <option value="fun" ${s.tone === 'fun' ? 'selected' : ''}>Fun, avec des emojis</option>
        </select>
      </label>
      <label>Thème
        <select id="s-theme">
          <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Sombre</option>
          <option value="light" ${s.theme === 'light' ? 'selected' : ''}>Clair</option>
          <option value="auto" ${s.theme === 'auto' ? 'selected' : ''}>Automatique (iPhone)</option>
        </select>
      </label>
    </div>
    <h2>Sauvegarde</h2>
    <div class="card stack">
      <p class="small muted" style="margin:0">${syncActive() ? "Tes données sont sur cet iPhone, avec une copie dans ton dépôt privé. L'export reste possible pour une copie de plus." : "Tes données sont uniquement sur cet iPhone. Exporte-les régulièrement : le fichier s'enregistre dans Fichiers / iCloud Drive."}</p>
      <button class="btn primary block" data-action="export">Exporter mes données</button>
      <label class="btn block" style="flex-direction:row;justify-content:center;align-items:center;color:var(--text)">Importer un fichier<input type="file" id="import" accept="application/json,.json" hidden></label>
      <div class="small muted" id="backup-info"></div>
    </div>
    <h2>Synchronisation avec Claude</h2>
    <div class="card stack">
      <p class="small muted" style="margin:0">Envoie une copie de tes données dans un dépôt GitHub <b>privé</b> après chaque changement, pour que Claude puisse les consulter. Elle sert aussi de sauvegarde.</p>
      <label>Dépôt privé (compte/nom)<input type="text" id="sync-repo" placeholder="Saounaie/suivi-nutrition-data" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <label>Jeton d'accès GitHub<input type="password" id="sync-token" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <button class="btn primary block" id="sync-save">Enregistrer et synchroniser</button>
      <div class="small" id="sync-info"></div>
      ${ls.get('syncCfg')?.token ? '<button class="btn block" id="sync-copy">Copier le jeton pour l\'appli Muscu</button>' : ''}
      ${ls.get('syncCfg')?.token ? '<button class="btn danger block" id="sync-off">Désactiver et effacer le jeton</button>' : ''}
    </div>
    <h2>Application</h2>
    <div class="card stack">
      <div class="row between"><span>Version</span><b>${APP_VERSION}</b></div>
      <button class="btn block" id="update-now">Mettre à jour maintenant</button>
      <p class="small muted" style="margin:0">Cherche la dernière version sans toucher à tes données. <b>Ne supprime jamais l'icône de l'écran d'accueil</b> : ça efface toutes tes données et ta synchronisation.</p>
    </div>
    <h2>À propos</h2>
    <div class="card small muted">Valeurs nutritionnelles saisies à la main ou reprises d'Open Food Facts au scan (licence ODbL).</div>`;
  const save = () => {
    const k = parseNumber($('#s-kcal').value), p = parseNumber($('#s-prot').value);
    if (k > 0) state.settings.kcal = k;
    if (p > 0) state.settings.prot = p;
    state.settings.theme = $('#s-theme').value;
    state.settings.sounds = $('#s-sounds').value !== 'off';
    state.settings.tone = $('#s-tone').value;
    applyTheme(); persist(); sfx.tap();
  };
  ['#s-kcal', '#s-prot', '#s-theme', '#s-sounds', '#s-tone'].forEach((id) => $(id).addEventListener('change', save));
  $('#import').addEventListener('change', onImport);
  bindSyncSettings();
  $('#update-now').addEventListener('click', forceUpdate);
  const last = localStorage.getItem('lastExport');
  $('#backup-info').textContent = last ? `Dernier export : ${new Date(last).toLocaleDateString('fr-FR')}` : "Aucun export pour l'instant.";
}

export function onExport() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `suivi-nutrition-${todayISO()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  localStorage.setItem('lastExport', new Date().toISOString());
  toast('Export prêt : enregistre-le dans Fichiers');
}

async function onImport(ev) {
  const file = ev.target.files[0]; if (!file) return;
  try {
    const next = validateState(JSON.parse(await file.text()));
    if (!confirm(`Remplacer toutes tes données par ce fichier (${next.foods.length} aliments, ${next.entries.length} repas) ?`)) return;
    setState(next); await persist(); applyTheme(); render(); toast('Import réussi');
  } catch (e) { toast('Import impossible : ' + e.message, 'error'); }
  ev.target.value = '';
}

async function forceUpdate() {
  toast('Recherche de la dernière version…', null);
  // L'appli s'ouvre depuis le cache : le vider sans réseau la rendrait inutilisable.
  try { if (!(await fetch('sw.js', { cache: 'no-store' })).ok) throw new Error(); } catch (_) { toast('Pas de connexion : réessaie plus tard', 'error'); return; }
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    await reg?.unregister();
    if (window.caches) await Promise.all((await caches.keys()).filter((k) => !k.startsWith('muscu-')).map((k) => caches.delete(k)));
  } catch (_) { /* on recharge quand même */ }
  location.reload();
}
