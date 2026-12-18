"use strict";
window.CitadelRules = function ({ $, openModal, closeModal, startTour }) {
  function openRules(back) {
    openModal('<h2 id="modalTitle">How to play</h2>' +
      '<h3>Goal</h3><ul><li>Seat <b>7 white swords</b> on the wheel by completing quests.</li>' +
      '<li>You lose at <b>6 black swords</b>, <b>12 siege engines</b>, or if every defender falls.</li></ul>' +
      '<h3>Each turn</h3><ul><li>On Normal and Hard, the siege counter warns when reinforcements arrive. Add that engine before drawing Shadow.</li>' +
      '<li><b>Shadow:</b> draw a card (siege, wounds, treachery...).</li>' +
      '<li><b>Heroic:</b> the active defender takes 2 actions: move, play cards on a quest, gather supplies, rest, or accuse.</li>' +
      '<li>Playing cards: up to 3. A card matching the quest\'s favoured suit is worth 2, others 1.</li>' +
      '<li><b>Suit powers:</b> play <b>two cards of the same suit</b> in one play and that suit\'s power triggers as well. ' +
        '<b>Blade</b> Charge pushes the siege back one. <b>Shield</b> Ward absorbs the next wound anyone takes (hold up to two). ' +
        '<b>Scroll</b> Lore gives the quest one more round. <b>Boot</b> Swift makes the play cost no action. Choose your pairs.</li>' +
      '<li><b>Give card:</b> pass one card to a defender standing in the same place (1 action).</li>' +
      '<li><b>Sortie</b> (at the Citadel): ride out with 1 to 3 cards, Blades worth 2, others 1. Beat an eight-sided die and a siege engine burns; fail and you are wounded.</li>' +
      '<li><b>Tend wounds:</b> discard two cards of one suit to heal 1, yourself or someone standing with you, anywhere. <b>Rest</b> at the Citadel heals everyone there.</li>' +
      '<li><b>Press on:</b> once per turn, lose 1 health for one more action (never from your last point).</li>' +
      '<li><b>Hand limit 7:</b> you may hold more during your turn. At its end, choose what to <b>Discard</b>, or the oldest cards go.</li>' +
      '<li><b>Hint</b> suggests a sensible next step. <b>Undo</b> takes back an action, but not one that drew cards.</li>' +
      '<li>Quests have a deadline in rounds. Miss it and a black sword is seated.</li>' +
      '<li>Finishing a quest seats a white sword, pushes the siege back one, and everyone draws a card.</li></ul>' +
      '<h3>Defenders</h3><ul><li>Choose your defenders on the start screen (or let them be dealt). Select any portrait, in play or before, to read their sheet.</li>' +
      '<li>Each has a <b>power</b> that is always on and a <b>Feat</b>: a free deed they can use once per game, on their own turn.</li></ul>' +
      '<h3>The Traitor</h3><ul><li>One defender secretly serves the enemy and sabotages quests and gates.</li>' +
      '<li>A sabotage springs at the <b>start of a turn</b>, on anyone\'s turn, so its timing tells you nothing.</li>' +
      '<li>Each sabotage produces a rumor: a short list of who was near. The Traitor is <b>always</b> on it, so compare rumors.</li>' +
      '<li>Accuse a defender: right seats a white sword and ends the sabotage; wrong stuns them and seats a black sword. ' +
        'A Traitor who falls in battle is unmasked and seats no black sword.</li>' +
      '<li><b>Do not leave them hidden.</b> If the Traitor is still hidden when the 7th white sword is seated, they betray you at the last: one white sword turns black and the fight goes on.</li></ul>' +
      '<h3>Online</h3><ul><li>Each friend controls one defender; empty seats are played by bots.</li>' +
      '<li>If the Traitor is a person, they secretly <b>lay a plot</b> (free) against a mission or the gates; it springs a few turns later. Their role is shown only to them.</li>' +
      '<li>If the host closes the page, they can <b>Resume hosted game</b> from the start screen and invite everyone back.</li></ul>' +
      '<h3>Oaths and witnesses</h3><p>Each defender has an optional personal oath. Online, only yours appears until the end. Oaths do not change victory. Gifts, successful sorties and Blade charges earn public credit in Rumors, even for the Traitor.</p><p>Combine both witnesses for each attack, then compare attacks. Only someone named in every combined report can be guilty. A defender cannot accuse themselves.</p><h3>Keys</h3><p><b>1-9</b> select a card, <b>P</b>/<b>Enter</b> play, <b>G</b> gather, <b>R</b> rest, <b>H</b> hint, <b>U</b> undo, <b>E</b> end turn.</p>' +
      '<div class="modal-actions"><button type="button" class="ghost" data-a="tour">Guided tour</button><button type="button" class="primary" data-a="back">Got it</button></div>');
    $('modalCard').querySelector('[data-a="back"]').onclick = () => { closeModal(); if (back) back(); };
    $('modalCard').querySelector('[data-a="tour"]').onclick = () => { closeModal(); startTour(); };
  }

  return { openRules };
};
