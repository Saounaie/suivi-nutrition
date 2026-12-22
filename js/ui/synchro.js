// Synchronisation vers un dépôt privé (lecture par Claude).
import { validateState } from '../logic.js';
import { saveState } from '../store.js';
import { dataSize, fetchSnapshot, pushSnapshot, validRepo } from '../sync.js';
import { $, esc, toast } from './dom.js';
import { renderSettings } from './settings.js';
import { applyTheme, ls, setState, state, tab } from './store.js';

/** La synchro fait-elle office de sauvegarde (configurée et dernière copie réussie) ? */
export function syncActive() { return !!ls.get('syncCfg')?.token && ls.get('syncStatus')?.ok === true; }

let syncSha = null, syncTimer = null, syncBusy = false;

export function scheduleSync() {
  const cfg = ls.get('syncCfg');
  if (!cfg?.token || !cfg?.repo) return;
  ls.set('syncDirty', true);
  clearTimeout(syncTimer);
  syncTimer = setTimeout(doSync, 4000);
}

export async function doSync() {
  const cfg = ls.get('syncCfg');
  if (!cfg?.token || !cfg?.repo || syncBusy) return null;
  clearTimeout(syncTimer);
  syncBusy = true;
  const r = await pushSnapshot(cfg, state, fetch, syncSha);
  syncBusy = false;
  if (r.ok) { syncSha = r.sha; ls.del('syncDirty'); ls.set('syncStatus', { ok: true, at: new Date().toISOString() }); }
  else ls.set('syncStatus', { ok: false, at: new Date().toISOString(), message: r.message });
  if (tab === 'settings') showSyncInfo();
  return r;
}

function showSyncInfo() {
  const el = $('#sync-info'); if (!el) return;
  const cfg = ls.get('syncCfg'), st = ls.get('syncStatus');
  const when = st ? new Date(st.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  el.innerHTML = !cfg?.token ? 'Synchronisation désactivée.'
    : st?.ok ? `<span class="down">Dernière copie réussie : ${esc(when)}</span>`
    : st ? `<span style="color:var(--danger)">Échec (${esc(when)}) : ${esc(st.message)}</span>`
    : 'En attente de la première copie.';
}

export function bindSyncSettings() {
  const cfg = ls.get('syncCfg');
  $('#sync-repo').value = cfg?.repo || '';
  $('#sync-token').placeholder = cfg?.token ? '•••••••• (enregistré)' : 'github_pat_…';
  showSyncInfo();
  $('#sync-save').addEventListener('click', async () => {
    const repo = $('#sync-repo').value.trim(), token = $('#sync-token').value.trim() || cfg?.token || '';
    if (!validRepo(repo)) { toast('Dépôt invalide : écris-le sous la forme compte/nom', 'error'); return; }
    if (!token) { toast('Colle ton jeton GitHub', 'error'); return; }
    $('#sync-info').textContent = 'Vérification de la copie en ligne…';
    const remote = await fetchSnapshot({ repo, token });
    if (!remote.ok) { toast(remote.message, 'error'); $('#sync-info').textContent = remote.message; return; }
    if (remote.state) {
      let rs = null;
      try { rs = validateState(remote.state); } catch (_) { /* fichier illisible : on ne propose pas la restauration */ }
      if (rs && dataSize(rs) > dataSize(state)) {
        const msg = `La copie en ligne contient ${rs.foods.length} aliments, ${rs.entries.length} repas, ${rs.stock.length} lignes de stock et ${rs.body.length} mesures, contre ${state.foods.length} / ${state.entries.length} / ${state.stock.length} / ${state.body.length} sur cet appareil.\n\nOK = restaurer la copie en ligne sur cet appareil.\nAnnuler = ne pas restaurer.`;
        if (confirm(msg)) {
          setState(rs); await saveState(state); applyTheme();
          ls.set('syncCfg', { repo, token }); $('#sync-token').value = '';
          const r2 = await doSync(); toast('Données restaurées', 'success'); renderSettings(); return r2;
        }
        if (!confirm("Remplacer la copie en ligne par les données de cet appareil ? Les données de la copie seront écrasées.")) { $('#sync-info').textContent = 'Synchronisation non activée.'; return; }
      }
    }
    ls.set('syncCfg', { repo, token }); $('#sync-token').value = '';
    $('#sync-info').textContent = 'Envoi en cours…';
    const r = await doSync();
    toast(r?.ok ? 'Synchronisation active' : (r?.message || 'Échec'), r?.ok ? 'success' : 'error');
    renderSettings();
  });
  $('#sync-copy')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(ls.get('syncCfg')?.token || ''); toast('Jeton copié : colle-le dans Muscu › Réglages', 'success'); }
    catch (_) { toast('Copie impossible sur cet appareil', 'error'); }
  });
  $('#sync-off')?.addEventListener('click', () => {
    if (!confirm('Désactiver la synchronisation et effacer le jeton de cet appareil ? (Pense à le révoquer aussi sur GitHub.)')) return;
    ['syncCfg', 'syncStatus', 'syncDirty'].forEach(ls.del); syncSha = null; renderSettings();
  });
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && ls.get('syncDirty')) doSync(); });
