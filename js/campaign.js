"use strict";
window.CitadelCampaign = function ({ C, $, ui, esc, campBg, chapterArt, closeModal, leaveOnline, startFrom, toast, chronicle, CI, maybeStartTour }) {
  const CAMPAIGN_KEY = 'citadel-campaign-v1';
  const CHAPTERS = [
    { title: 'The First Night', size: 4, diff: 'easy', seed: 1101 },
    { title: 'Smoke on the Pass', size: 5, diff: 'easy', seed: 1102 },
    { title: 'The Whispering Court', size: 5, diff: 'normal', seed: 1103 },
    { title: 'Iron Rain', size: 6, diff: 'normal', seed: 1104 },
    { title: 'The Last Wall', size: 5, diff: 'hard', seed: 1105 }
  ];
  function readCampaign() {
    try { return Object.assign({ chapter: 0, done: false }, JSON.parse(localStorage.getItem(CAMPAIGN_KEY)) || {}); } catch (e) { return { chapter: 0, done: false }; }
  }
  function saveCampaign(c) { try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(c)); } catch (e) { /* ignore */ } }
  function campaignRow() {
    const c = readCampaign();
    if (c.done) return '<h3>Campaign</h3><div class="daily camp-row" style="' + campBg(CHAPTERS.length) + '"><div><b>All five chapters won</b><small>A legend of the Citadel.</small></div><button type="button" data-a="camp">Start again</button></div>';
    const ch = CHAPTERS[c.chapter], wards = Math.min(C.WARD_MAX, c.chapter);
    return `<h3>Campaign</h3><div class="daily camp-row" style="${campBg(c.chapter + 1)}"><div><b>Chapter ${c.chapter + 1} of ${CHAPTERS.length}: ${esc(ch.title)}</b>` +
      `<small>${ch.size} defenders, ${ch.diff}.${wards ? ` Your veterans start with ${wards} ward${wards > 1 ? 's' : ''}.` : ''}</small></div>` +
      `<button type="button" data-a="camp">Play chapter ${c.chapter + 1}</button></div>`;
  }
  function startCampaign() {
    let c = readCampaign();
    if (c.done) { c = { chapter: 0, done: false }; saveCampaign(c); }
    const ch = CHAPTERS[c.chapter];
    delete $('modal').dataset.lock; closeModal();
    leaveOnline(); ui.preview = false;
    const g = C.createGame({ seed: ch.seed, partySize: ch.size, difficulty: ch.diff });
    g.campaign = c.chapter + 1;
    g.ward = Math.min(C.WARD_MAX, c.chapter);            // the perk for every chapter already won
    startFrom(g);
    toast(`Campaign chapter ${g.campaign}: ${ch.title}`, 'win');
    chronicle({ type: 'chapter', icon: CI.complete, title: ch.title, text: `Chapter ${g.campaign} of ${CHAPTERS.length}`, tone: 'win', img: chapterArt(g.campaign) });
    maybeStartTour();
  }
  function recordCampaign(s) {
    if (!s.campaign || !s.over) return '';
    const c = readCampaign();
    if (c.done || c.chapter !== s.campaign - 1) return '';
    if (!s.over.win) return `<p class="record">Campaign chapter ${s.campaign} was lost. Try it again from the setup screen.</p>`;
    c.chapter++;
    if (c.chapter >= CHAPTERS.length) { c.done = true; c.chapter = CHAPTERS.length - 1; }
    saveCampaign(c);
    return c.done ? '<p class="record"><b>The campaign is won.</b> All five chapters held. A legend of the Citadel.</p>'
      : `<div class="next-chapter"><img src="${chapterArt(c.chapter + 1)}" alt=""><p class="record">Chapter ${s.campaign} won. Next: <b>${esc(CHAPTERS[c.chapter].title)}</b>, with one more ward for your veterans.</p></div>`;
  }

  return { readCampaign, campaignRow, startCampaign, recordCampaign };
};
