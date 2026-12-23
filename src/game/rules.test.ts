import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOUBLE_FREEZE_DURATION_MS,
  FREEZE_DURATION_MS,
  FREEZE_IMMUNITY_MS,
  MAX_FREEZE_MS,
  PENALTY_MS,
  SAMPLE_CLUES,
  applyConsumeSurpriseBox,
  applyCorrectClue,
  applyFreezeAttack,
  applyGrantSurpriseBox,
  applyGrinchComplete,
  applySelfHelpSurprise,
  applyUseJoker,
  applyWrongAnswer,
  calculateAccuracyPct,
  checkValidClueDrafts,
  createPlayerState,
  formatDuration,
  getEligibleFreezeTargets,
  getPlayerDurationSec,
  pickRandomSurpriseKind,
  sortPlayersLeaderboard,
} from './rules';

test('prevents duplicate clue counts, grants surprise boxes on clues 1-5, and wins at 6/6', () => {
  const t0 = 1_000_000;
  let player = createPlayerState('p1', 'Ana', t0);

  const first = applyCorrectClue(player, 1, t0 + 1000);
  assert.equal(first.applied, true);
  assert.equal(first.earnedSurpriseBox, true);
  assert.equal(first.won, false);
  assert.equal(first.player.surpriseBoxes, 1);
  player = first.player;

  // Duplicate submission must be ignored
  const dup = applyCorrectClue(player, 1, t0 + 2000);
  assert.equal(dup.applied, false);
  assert.equal(dup.player.done.length, 1);
  assert.equal(dup.player.surpriseBoxes, 1);

  for (let i = 2; i <= 5; i++) {
    const res = applyCorrectClue(player, i, t0 + i * 1000);
    assert.equal(res.won, false);
    assert.equal(res.earnedSurpriseBox, true);
    player = res.player;
  }

  const final = applyCorrectClue(player, 6, t0 + 10_000);
  assert.equal(final.applied, true);
  assert.equal(final.won, true);
  assert.equal(final.earnedSurpriseBox, false);
  assert.equal(final.player.done.length, 6);
});

test('wrong answer sets 25s penalty and wildcard clears penalty or freeze', () => {
  const t0 = 3_000_000;
  let player = createPlayerState('p1', 'Sofía', t0);

  player = applyWrongAnswer(player, 2, 1, t0);
  assert.equal(player.lockUntil, t0 + PENALTY_MS);
  assert.equal(player.stats.wrongAnswers, 1);

  // Santa gives +1 wildcard
  player = applySelfHelpSurprise(player, 'santa', t0);
  assert.equal(player.jokers, 1);

  const cleared = applyUseJoker(player, t0 + 5000);
  assert.equal(cleared.used, true);
  assert.equal(cleared.cleared, 'penalty');
  assert.equal(cleared.player.lockUntil, 0);
  assert.equal(cleared.player.jokers, 0);

  // Grinch grants +1 wildcard; freeze attack can be cleared by wildcard
  player = applyGrinchComplete(cleared.player, 1, t0 + 6000).player;
  const frozen = applyFreezeAttack(player, FREEZE_DURATION_MS, t0 + 6000);
  assert.equal(frozen.blockedByShield, false);
  assert.ok(frozen.target.freezeUntil > t0 + 6000);

  const unfreezed = applyUseJoker(frozen.target, t0 + 7000);
  assert.equal(unfreezed.used, true);
  assert.equal(unfreezed.cleared, 'freeze');
  assert.equal(unfreezed.player.freezeUntil, 0);
});

test('golden gift clears block, grants wildcard + shield, and shield absorbs next attack', () => {
  const t0 = 4_000_000;
  let player = createPlayerState('p1', 'Carlos', t0);
  player = applyWrongAnswer(player, 1, 2, t0);
  assert.ok(player.lockUntil > t0);

  player = applySelfHelpSurprise(player, 'golden_gift', t0 + 1000);
  assert.equal(player.lockUntil, 0);
  assert.equal(player.jokers, 1);
  assert.equal(player.shields, 1);

  const blocked = applyFreezeAttack(player, DOUBLE_FREEZE_DURATION_MS, t0 + 2000);
  assert.equal(blocked.blockedByShield, true);
  assert.equal(blocked.target.shields, 0);
  assert.equal(blocked.target.freezeUntil, 0);
});

test('surprise box grant is idempotent by eventId and consumes safely', () => {
  let player = createPlayerState('p1', 'Luis', 1000);
  const g1 = applyGrantSurpriseBox(player, 1, 'qr-box-1', 1000);
  assert.equal(g1.applied, true);
  assert.equal(g1.player.surpriseBoxes, 1);

  const dup = applyGrantSurpriseBox(g1.player, 1, 'qr-box-1', 1100);
  assert.equal(dup.applied, false);
  assert.equal(dup.player.surpriseBoxes, 1);

  const open = applyConsumeSurpriseBox(g1.player, 1200);
  assert.equal(open.ok, true);
  assert.equal(open.player.surpriseBoxes, 0);
  assert.equal(open.player.stats.surprisesOpened, 1);

  const empty = applyConsumeSurpriseBox(open.player, 1300);
  assert.equal(empty.ok, false);
});

test('pickRandomSurpriseKind covers all 5 event types deterministically', () => {
  assert.equal(pickRandomSurpriseKind(0.1), 'santa');
  assert.equal(pickRandomSurpriseKind(0.35), 'grinch');
  assert.equal(pickRandomSurpriseKind(0.55), 'golden_gift');
  assert.equal(pickRandomSurpriseKind(0.75), 'freeze');
  assert.equal(pickRandomSurpriseKind(0.95), 'double_freeze');
});

test('leaderboard sorts strictly by clues found then fastest time (no points)', () => {
  const a = createPlayerState('a', 'Ana', 100);
  a.done = [1, 2, 3];
  a.lastClueAt = 900;
  const b = createPlayerState('b', 'Beto', 100);
  b.done = [1, 2, 3];
  b.lastClueAt = 600; // faster to reach 3 clues
  const c = createPlayerState('c', 'Ceci', 100);
  c.done = [1, 2, 3, 4];
  c.lastClueAt = 1200;

  const sorted = sortPlayersLeaderboard([a, b, c]);
  assert.deepEqual(
    sorted.map((p) => p.id),
    ['c', 'b', 'a']
  );
  assert.equal(formatDuration(125), '2:05');
  assert.equal(calculateAccuracyPct({ ...a.stats, correctAnswers: 3, wrongAnswers: 1 }), 75);
});

test('sample clues pass validation and detect empty fields', () => {
  assert.equal(checkValidClueDrafts(SAMPLE_CLUES).valid, true);
  const broken = SAMPLE_CLUES.map((c, idx) => (idx === 2 ? { ...c, q: '   ' } : c));
  const check = checkValidClueDrafts(broken);
  assert.equal(check.valid, false);
  assert.equal(check.firstInvalidIndex, 2);
});

test('sequential clue order enforces 1->6 and stores lastSolvedLocation', () => {
  const t0 = 5_000_000;
  let player = createPlayerState('p1', 'Elena', t0);

  const outOfOrder = applyCorrectClue(player, 2, t0 + 1000, {
    orderMode: 'sequential',
    locationHint: 'El sofá de la sala',
  });
  assert.equal(outOfOrder.applied, false);
  assert.equal(outOfOrder.reason, 'OUT_OF_ORDER');

  const first = applyCorrectClue(player, 1, t0 + 2000, {
    orderMode: 'sequential',
    locationHint: 'El refrigerador',
  });
  assert.equal(first.applied, true);
  assert.equal(first.player.lastSolvedLocation, 'El refrigerador');
  player = first.player;

  const second = applyCorrectClue(player, 2, t0 + 3000, {
    orderMode: 'sequential',
    locationHint: 'El sofá de la sala',
  });
  assert.equal(second.applied, true);
  assert.equal(second.player.lastSolvedLocation, 'El sofá de la sala');
});

test('freeze attack caps stacked duration, grants immunity, and excludes offline/finished targets', () => {
  const t0 = 6_000_000;
  let target = createPlayerState('p2', 'Mateo', t0);

  // Two stacked double freezes cap at MAX_FREEZE_MS
  const f1 = applyFreezeAttack(target, DOUBLE_FREEZE_DURATION_MS, t0);
  assert.equal(f1.blockedByShield, false);
  assert.equal(f1.blockedByImmunity, false);
  const f2 = applyFreezeAttack(f1.target, DOUBLE_FREEZE_DURATION_MS, t0 + 1000);
  assert.ok(f2.target.freezeUntil <= t0 + 1000 + MAX_FREEZE_MS);
  assert.equal(f2.target.freezeImmuneUntil, f2.target.freezeUntil + FREEZE_IMMUNITY_MS);

  // After freeze expires, immunity window blocks next attack
  const afterFreeze = f2.target.freezeUntil + 500;
  const immuneHit = applyFreezeAttack(f2.target, FREEZE_DURATION_MS, afterFreeze);
  assert.equal(immuneHit.blockedByImmunity, true);
  assert.equal(immuneHit.target.freezeUntil, f2.target.freezeUntil);

  // Eligible target filter excludes self, offline, and finished (6/6) players
  const me = createPlayerState('me', 'Yo', t0);
  const offline = { ...createPlayerState('off', 'Offline', t0), online: false };
  const finished = { ...createPlayerState('win', 'Ganador', t0), done: [1, 2, 3, 4, 5, 6] };
  const active = createPlayerState('act', 'Activo', t0);
  const eligible = getEligibleFreezeTargets([me, offline, finished, active], 'me');
  assert.deepEqual(
    eligible.map((p) => p.id),
    ['act']
  );

  // Duration freezes at winner finishedAt when provided
  const started = { ...createPlayerState('t', 'Tiempo', t0), startedAt: t0 };
  assert.equal(getPlayerDurationSec(started, t0 + 120_000, t0 + 45_000), 45);
});

