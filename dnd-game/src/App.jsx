import React, { useState, useEffect } from 'react';
import './style.css';

// ── Helpers ──────────────────────────────────────────────────────────────────
const roll     = () => Math.floor(Math.random() * 20) + 1;
const rollBoss = () => Math.floor(Math.random() * 41) + 10; // 10–50
const calcMax = (v, s) => 250 + v * 5 + s * 2;
const allDead = (party) => party.every(c => !c.alive);
const randLivingIdx = (party) => {
  const idxs = party.map((c, i) => ({ c, i })).filter(x => x.c.alive).map(x => x.i);
  return idxs.length ? idxs[Math.floor(Math.random() * idxs.length)] : -1;
};
const checkAlive = (c) => { if (c.hp <= 0) { c.hp = 0; c.alive = false; } };

// ── Titles ───────────────────────────────────────────────────────────────────
export const getTitles = (char) => {
  const t = [];
  if (char.isBoss) t.push({ label: 'BOSS', cls: 'title-boss' });
  if (char.s > 15) t.push({ label: 'Warrior', cls: 'title-warrior' });
  if (char.s > 12 && char.d > 12) t.push({ label: 'Rogue', cls: 'title-rogue' });
  if (char.s > 10 && char.f > 10) t.push({ label: 'Paladin', cls: 'title-paladin' });
  if (char.i > 15) t.push({ label: 'Wizard', cls: 'title-wizard' });
  if (char.f > 15) t.push({ label: 'Healer', cls: 'title-healer' });
  return t;
};

// ── Name pools ───────────────────────────────────────────────────────────────
const ALLY_POOLS = {
  Warrior: ['Brandur', 'Thorin', 'Ragnar', 'Keld', 'Halvar'],
  Wizard: ['Valdris', 'Seraphel', 'Miranta', 'Zephyr', 'Elaris'],
  Healer: ['Liriel', 'Solenne', 'Fenara', 'Alara', 'Mirael'],
  Paladin: ['Galant', 'Oryn', 'Thessaly', 'Brynn', 'Alton'],
  Default: ['Scout', 'Pathfinder', 'Wanderer', 'Drifter', 'Hex'],
};
const ENEMY_F  = ['Goblin', 'Orc', 'Shadow', 'Blood', 'Iron', 'Plague', 'Chaos', 'Vile'];
const ENEMY_L  = ['Brute', 'Mage', 'Knight', 'Wraith', 'Shaman', 'Warrior', 'Assassin', 'Lord'];

const pickAllyName = (stats, used) => {
  const titles = getTitles(stats);
  let pool = ALLY_POOLS.Default;
  if (titles.some(t => t.label === 'Warrior')) pool = ALLY_POOLS.Warrior;
  else if (titles.some(t => t.label === 'Healer')) pool = ALLY_POOLS.Healer;
  else if (titles.some(t => t.label === 'Wizard')) pool = ALLY_POOLS.Wizard;
  else if (titles.some(t => t.label === 'Paladin')) pool = ALLY_POOLS.Paladin;
  const avail = pool.filter(n => !used.includes(n));
  const name = avail.length ? avail[Math.floor(Math.random() * avail.length)] : pool[0];
  used.push(name);
  return name;
};
const pickEnemyName = (used) => {
  for (let i = 0; i < 60; i++) {
    const n = `${ENEMY_F[Math.floor(Math.random() * ENEMY_F.length)]} ${ENEMY_L[Math.floor(Math.random() * ENEMY_L.length)]}`;
    if (!used.includes(n)) { used.push(n); return n; }
  }
  return 'Enemy';
};

const makeChar = (stats, name) => ({
  ...stats, name,
  hp: calcMax(stats.v, stats.s),
  max: calcMax(stats.v, stats.s),
  bl: 0, dg: 0, chPct: 0, turn: 0, hand: [], alive: true,
});

// ── Cards ────────────────────────────────────────────────────────────────────
const CARDS = [
  // Basic Cards
  { id: 1,  name: 'Dragon Strike',   desc: 'Physical Attack scaling with STR and DEX', targetEnemy: true,
    run: (me, them) => { const d = Math.floor(me.s * 3 + me.d * 1.5); them.hp -= d; return { d, t: `${d} dmg` }; } },
  { id: 2,  name: 'Fireball',        desc: 'Magical Attack scaling with INT', targetEnemy: true,
    run: (me, them) => { const d = Math.floor(me.i * 4.5); them.hp -= d; return { d, t: `${d} dmg` }; } },
  { id: 3,  name: 'Lesser Heal',     desc: 'Heals ally (or self), scaling with FAI', heal: true,
    run: (me, tgt) => { const h = Math.floor(me.f * 2); tgt.hp = Math.min(tgt.max, tgt.hp + h); return { h, t: `+${h} HP → ${tgt.name}` }; } },
  { id: 4,  name: 'Greater Heal',    desc: 'Only works if Faith > 15. Massive Heal, with the potency to revive fallen party members', heal: true, pop: true, need: m => m.f > 15, txt: 'Faith>15',
    run: (me, tgt) => { 
      if (!tgt.alive) { 
        const h = Math.floor(me.f * 2.5); 
        tgt.alive = true; 
        tgt.hp = h; 
        return { revived: true, h, t: `Revived → ${h} HP` }; 
      } 
      const h = Math.floor(me.f * 4.5); 
      tgt.hp = Math.min(tgt.max, tgt.hp + h); 
      return { h, t: `+${h} HP → ${tgt.name}` }; 
    } },
  { id: 5,  name: 'Explosion',       desc: 'Only works if Intelligence > 10. Deals massive area Magic Damage, but not without high recoil', aoe: true, pop: true, need: m => m.i > 10, txt: 'Int>10',
    run: (me, aliveEnemies) => { const base = Math.floor(me.i * 20); const perTarget = Math.max(1, Math.floor(base / aliveEnemies.length)); const s = Math.floor(me.i * 10); aliveEnemies.forEach(e => { e.hp -= perTarget; }); me.hp -= s; return { t: `${perTarget}×${aliveEnemies.length} dmg, ${s} self` }; } },
  { id: 6,  name: 'Sweet Talk',      desc: 'Try to charm your opponent into submission, scaling with CHA. Stacks', targetEnemy: true,
    run: (me, them) => { const gain = parseFloat((me.c * 5 * 0.1).toFixed(2)); them.chPct = parseFloat(((them.chPct || 0) + gain).toFixed(2)); if (them.chPct >= 100) { them.hp = 0; return { charmed: true, t: `💀 Charmed! (${them.chPct.toFixed(1)}%)` }; } return { t: `Charm ×${them.chPct.toFixed(1)}% on ${them.name}` }; } },
  { id: 7,  name: "Witch's Favour",  desc: 'Increases random stat of caster by 1-5 pts (does not overflow)', selfOnly: true,
    run: (me) => { const st = ['v', 's', 'i', 'f', 'c', 'd'], r = st[Math.floor(Math.random() * st.length)], a = Math.floor(Math.random() * 5) + 1; const maxStat = me.isBoss ? 50 : 20; me[r] = Math.min(maxStat, me[r] + a); if (r === 'v' || r === 's') { const o = me.max; me.max = calcMax(me.v, me.s); me.hp += me.max - o; } return { t: `+${a} ${r.toUpperCase()}` }; } },
  { id: 8,  name: 'Cleave',          desc: 'Only works if Strength > 15 and Dex > 10. Deals massive single target Physical Damage, lowering vitality of opponent', targetEnemy: true, pop: true, need: m => m.s > 15 && m.d > 10, txt: 'Str>15,Dex>10',
    run: (me, them) => { const d = Math.floor(me.s * 10 + me.d * 10); them.hp -= d; them.v = Math.max(1, them.v - 2); them.max = calcMax(them.v, them.s); if (them.hp > them.max) them.hp = them.max; return { d, t: `${d} dmg, -2 VIT` }; } },
  { id: 9,  name: 'Block',           desc: 'Decreases damage taken from next attack', selfOnly: true,
    run: (me) => { const b = Math.floor(me.v * 0.5 + me.d); me.bl = b; return { t: `Block ${b}%` }; } },
  { id: 10, name: 'Out of Spite',    desc: 'Curses opponent at some cost', autoTarget: true,
    run: (me, them) => { const st = ['v', 's', 'i', 'f', 'c', 'd'], r = st[Math.floor(Math.random() * st.length)], a = Math.floor(Math.random() * 10) + 1; them[r] = Math.max(1, them[r] - a); const dmg = a * 3; me.hp -= dmg; if (r === 'v' || r === 's') { them.max = calcMax(them.v, them.s); if (them.hp > them.max) them.hp = them.max; } return { t: `-${a} ${r.toUpperCase()}, ${dmg} self` }; } },
  { id: 11, name: 'Dodge',           desc: 'Chance to negate incoming damage from next attack, scaling with DEX', selfOnly: true,
    run: (me) => { const dg = Math.floor(me.d * 0.5); me.dg = dg; return { t: `Dodge ${dg}%` }; } },
  { id: 12, name: 'Judgement',       desc: 'Only works if Faith >= 18. Brings down Heavenly Punishment on transgressors', targetEnemy: true, pop: true, need: m => m.f >= 18, txt: 'Faith>=18',
    run: (me, them) => { const d = Math.floor(me.f * 15); them.hp -= d; return { d, t: `${d} dmg` }; } },
  { id: 13, name: 'Thunder',         desc: 'Magical Attack scaling with INT and DEX', targetEnemy: true,
    run: (me, them) => { const d = Math.floor(me.i * 2 + me.d * 2); them.hp -= d; return { d, t: `${d} dmg` }; } },
];

// ── Hand management ──────────────────────────────────────────────────────────
const BASIC_CARD_IDS = [1, 2, 3, 6, 9, 11, 13];  // Basic cards
const POWER_CARD_IDS = [4, 5, 8, 12];               // Power cards
const isBasic = (id) => BASIC_CARD_IDS.includes(id);
const isPower = (id) => POWER_CARD_IDS.includes(id);

const getHand = (who) => {
  const h = [], cnt = {};
  let pwr = 0, basicCount = 0;
  who.turn++;
  const use = who.turn >= 5 && (who.turn - 5) % 4 === 0;
  
  for (let i = 0; i < 5; i++) {
    let c = null, try_ = 0;
    while (!c && try_ < 100) {
      try_++;
      
      // Try to pick a basic card first (to ensure 3 of 5 are basic)
      if (basicCount < 3 && Math.random() < 0.7) {
        const basicPool = BASIC_CARD_IDS.filter(id => (cnt[id] || 0) < 2);
        if (basicPool.length) {
          const cardId = basicPool[Math.floor(Math.random() * basicPool.length)];
          c = CARDS.find(card => card.id === cardId);
          if (c) {
            cnt[cardId] = (cnt[cardId] || 0) + 1;
            basicCount++;
            break;
          }
        }
      }
      
      // Fallback: pick any card
      const r = CARDS[Math.floor(Math.random() * CARDS.length)];
      if ((cnt[r.id] || 0) >= 2) continue;
      if (isPower(r.id)) { if (!use || pwr) continue; pwr = 1; who.turn = 5; }
      if (r.id === 7 && Math.random() > 0.1) continue;  // Witch's Favour rare (10% spawn)
      if (r.id === 10 && Math.random() > 0.1) continue;  // Out of Spite rare (10% spawn)
      
      cnt[r.id] = (cnt[r.id] || 0) + 1;
      if (isBasic(r.id)) basicCount++;
      c = r;
    }
    if (!c) c = CARDS.find(card => card.id === 1);  // Fallback to Dragon Strike (ID 1)
    h.push({ ...c, age: 0 });
  }
  return h;
};
const getOne = (who) => {
  const cnt = {};
  who.hand.forEach(c => cnt[c.id] = (cnt[c.id] || 0) + 1);
  who.turn++;
  const use = who.turn >= 5 && (who.turn - 5) % 4 === 0;
  for (let i = 0; i < 200; i++) {
    const r = CARDS[Math.floor(Math.random() * CARDS.length)];
    if ((cnt[r.id] || 0) >= 2) continue;
    if (isPower(r.id) && !use) continue;
    if (r.id === 7 && Math.random() > 0.1) continue;  // Witch's Favour rare
    if (r.id === 10 && Math.random() > 0.1) continue;  // Out of Spite rare
    if (isPower(r.id)) who.turn = 5;
    return { ...r, age: 0 };
  }
  return { ...CARDS.find(card => card.id === 1), age: 0 };  // Fallback to Dragon Strike
};

// ── AI auto-play one character ───────────────────────────────────────────────
const autoPlay = (pp, ep, side, charIdx, addLog) => {
  let newPP = pp.map(c => ({ ...c, hand: [...c.hand] }));
  let newEP = ep.map(c => ({ ...c, hand: [...c.hand] }));
  const myParty = side === 'player' ? newPP : newEP;
  const theirParty = side === 'player' ? newEP : newPP;
  const char = myParty[charIdx];
  if (!char || !char.alive) return [newPP, newEP];

  const canPlay = char.hand.filter(c => !c.need || c.need(char));
  if (!canPlay.length) { addLog(`${char.name} skips.`); return [newPP, newEP]; }
  const card = canPlay[Math.floor(Math.random() * canPlay.length)];

  // Self-only (Block, Dodge, Witch's Favour)
  if (card.selfOnly) {
    const res = card.run(char);
    addLog(`${char.name}: ${card.name} — ${res.t}`);
    const ci = char.hand.findIndex(c => c.id === card.id);
    if (ci !== -1) { char.hand.splice(ci, 1); char.hand.push(getOne(char)); }
    return [newPP, newEP];
  }

  // Heal — random living ally
  if (card.heal) {
    const tIdx = randLivingIdx(myParty);
    if (tIdx === -1) return [newPP, newEP];
    const res = card.run(char, myParty[tIdx]);
    addLog(`${char.name}: ${card.name} — ${res.t}`);
    const ci = char.hand.findIndex(c => c.id === card.id);
    if (ci !== -1) { char.hand.splice(ci, 1); char.hand.push(getOne(char)); }
    return [newPP, newEP];
  }

  // AOE (Explosion) — split across all alive enemies
  if (card.aoe) {
    const alive = theirParty.filter(c => c.alive);
    if (!alive.length) return [newPP, newEP];
    const res = card.run(char, alive);
    alive.forEach(e => checkAlive(e));
    checkAlive(char);
    addLog(`${char.name}: ${card.name} — ${res.t}`);
    const ci = char.hand.findIndex(c => c.id === card.id);
    if (ci !== -1) { char.hand.splice(ci, 1); char.hand.push(getOne(char)); }
    return [newPP, newEP];
  }

  // targetEnemy / autoTarget — random living enemy
  const tIdx = randLivingIdx(theirParty);
  if (tIdx === -1) return [newPP, newEP];
  const target = theirParty[tIdx];
  const res = card.run(char, target);
  
  // Handle Dodge (negate attack completely)
  let dodged = false;
  if (res.d && target.dg && target.dg > 0) {
    if (Math.random() * 100 < target.dg) {
      dodged = true;
      target.hp += res.d;
      addLog(`Dodged!`);
    }
    target.dg = 0;
  }
  
  // Handle Block (reduce damage)
  if (!dodged && res.d && target.bl && target.bl > 0) {
    const blocked = Math.floor(res.d * target.bl / 100);
    target.hp += blocked; 
    target.bl = 0;
    addLog(`Blocked ${blocked}!`);
  }
  
  checkAlive(char);
  checkAlive(target);
  addLog(`${char.name}: ${card.name} — ${res.t}`);
  const ci = char.hand.findIndex(c => c.id === card.id);
  if (ci !== -1) { char.hand.splice(ci, 1); char.hand.push(getOne(char)); }
  return [newPP, newEP];
};

// ── Component ────────────────────────────────────────────────────────────────
function App() {
  const [phase, setPhase] = useState('start');
  const [startAnimating, setStartAnimating] = useState(false);
  const [gameMode, setGameMode] = useState(null); // 'solo' | 'coop'
  const [playerParty, setPlayerParty] = useState([]);
  const [enemyParty, setEnemyParty] = useState([]);
  const [rolledStats, setRolledStats] = useState({ v: '?', s: '?', i: '?', f: '?', c: '?', d: '?' });
  const [rolling, setRolling] = useState(false);
  const [logs, setLogs] = useState([]);
  const [gameOver, setGameOver] = useState(null);
  const [lastAction, setLastAction] = useState('');
  const [pendingHeal, setPendingHeal]     = useState(null);
  const [pendingTarget, setPendingTarget] = useState(null);
  const [playerTurnActive, setPlayerTurnActive] = useState(true);
  const [activeActor, setActiveActor]     = useState(null);
  const [entryDone, setEntryDone]         = useState(false);
  // Evolution cutscene state
  const [evolutionQueue, setEvolutionQueue] = useState([]); // [{side,charIdx,name}]
  const [evoIdx, setEvoIdx]                 = useState(0);
  const [evoState, setEvoState]             = useState('text1'); // text1|text2|show
  // Score state
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(
    () => parseInt(localStorage.getItem('dndHighScore') || '0', 10)
  );
  const [newHighScore, setNewHighScore] = useState(false);

  // ── Scoring helpers ──────────────────────────────────────────────────────
  const statSum = (char) => (char.s || 0) + (char.v || 0) + (char.i || 0) + (char.f || 0) + (char.c || 0) + (char.d || 0);

  const addHealScore = (cardId) => {
    if (cardId === 3) setScore(prev => prev + 1000);
    else if (cardId === 4) setScore(prev => prev + 3000);
  };

  const addKillScore = (enemy) => {
    const eSum = statSum(enemy);
    setScore(prev => prev + 200 * eSum);
  };
  // Co-op roll state
  const [coopRollPhase, setCoopRollPhase]   = useState(0);
  const [coopPlayerStats, setCoopPlayerStats] = useState([]);
  // Co-op battle state
  const [currentCoopPlayer, setCurrentCoopPlayer] = useState(0); // 0-3, whose turn to act
  const [coopPendingActions, setCoopPendingActions] = useState([]); // queued before resolution

  const addLog = (txt) => setLogs(prev => [txt, ...prev].slice(0, 12));

  // Update high score on game over
  const endGame = (result) => {
    const isNewHighScore = score > highScore;
    if (isNewHighScore) {
      setHighScore(score);
      localStorage.setItem('dndHighScore', String(score));
    }
    setNewHighScore(isNewHighScore);
    setGameOver(result);
    setActiveActor(null);
  };

  // ── Start screen ────────────────────────────────────────────────────────────
  const handleEnter = () => {
    setStartAnimating(true);
    setTimeout(() => { setPhase('modeSelect'); setStartAnimating(false); }, 800);
  };

  const handleTutorial = () => {
    setPhase('tutorial');
  };

  const handleSelectMode = (mode) => {
    setGameMode(mode);
    if (mode === 'coop') {
      setCoopRollPhase(0);
      setCoopPlayerStats([]);
      setRolledStats({ v: '?', s: '?', i: '?', f: '?', c: '?', d: '?' });
      setPhase('coopRoll');
    } else {
      setPhase('dice');
    }
  };

  // ── Co-op: confirm one player's stats and advance ────────────────────────────
  const handleConfirmCoopStats = () => {
    const confirmed = { ...rolledStats };
    const allStats  = [...coopPlayerStats, confirmed];
    setCoopPlayerStats(allStats);
    if (coopRollPhase < 3) {
      // Next player rolls
      setCoopRollPhase(p => p + 1);
      setRolledStats({ v: '?', s: '?', i: '?', f: '?', c: '?', d: '?' });
    } else {
      // All 4 confirmed — launch battle (implemented in Step 4)
      handleStartCoop(allStats);
    }
  };

  // Full co-op battle start
  const handleStartCoop = (allStats) => {
    const usedAlly = [];
    const allies = allStats.map((stats, i) => {
      const name = `P${i + 1}: ${pickAllyName(stats, usedAlly)}`;
      const a = makeChar(stats, name);
      a.hand = getHand(a);
      return a;
    });
    const usedEnemy = [];
    const enemies = [];
    for (let i = 0; i < 4; i++) {
      const st = { v: roll(), s: roll(), i: roll(), f: roll(), c: roll(), d: roll() };
      const e  = makeChar(st, pickEnemyName(usedEnemy));
      e.hand = getHand(e);
      enemies.push(e);
    }
    // 40% boss chance per enemy in co-op
    const queue = [];
    enemies.forEach((char, i) => {
      if (Math.random() < 0.4) {
        const bs = { v: rollBoss(), s: rollBoss(), i: rollBoss(), f: rollBoss(), c: rollBoss(), d: rollBoss() };
        Object.assign(char, bs);
        char.hp = calcMax(bs.v, bs.s); char.max = char.hp;
        char.isBoss = true; char.turn = 0; char.hand = getHand(char);
        queue.push({ side: 'enemy', charIdx: i, name: char.name });
      }
    });
    setPlayerParty(allies); setEnemyParty(enemies);
    setCurrentCoopPlayer(0); setCoopPendingActions([]);
    addLog('⚔️ Co-op Battle begins!');
    if (queue.length > 0) {
      setEvolutionQueue(queue); setEvoIdx(0); setEvoState('text1'); setPhase('evolution');
    } else {
      setPhase('battle'); setPlayerTurnActive(true); setEntryDone(false);
      setTimeout(() => setEntryDone(true), 1800);
    }
  };

  // ── Evolution state machine ─────────────────────────────────────
  useEffect(() => {
    if (phase !== 'evolution' || !evolutionQueue.length) return;
    let t;
    if (evoState === 'text1') {
      t = setTimeout(() => setEvoState('text2'), 2200);
    } else if (evoState === 'text2') {
      t = setTimeout(() => setEvoState('show'), 3200);
    } else if (evoState === 'show') {
      t = setTimeout(() => {
        if (evoIdx + 1 < evolutionQueue.length) {
          setEvoIdx(i => i + 1);
          setEvoState('text1');
        } else {
          // All evolutions done — start battle
          setPhase('battle');
          setPlayerTurnActive(true);
          setEntryDone(false);
          setTimeout(() => setEntryDone(true), 1800);
        }
      }, 2200);
    }
    return () => clearTimeout(t);
  }, [phase, evoState, evoIdx, evolutionQueue]);

  // ── Reset score to base when entering battle ────────────────────────────
  useEffect(() => {
    if (phase === 'battle' && playerParty[0]) {
      const calcBaseScore = (playerChar) => {
        const sum = statSum(playerChar);
        const base = 9000 - Math.max(0, sum - 6) * (8000 / 114);
        return Math.max(1000, Math.floor(base));
      };
      setScore(calcBaseScore(playerParty[0]));
    }
  }, [phase, playerParty]);

  // ── Roll stats ───────────────────────────────────────────────────────────
  const handleRollStats = () => {
    setRolling(true);
    const stats = ['v', 's', 'i', 'f', 'c', 'd'];
    stats.forEach((stat, idx) => {
      const iv = setInterval(() => {
        setRolledStats(prev => ({ ...prev, [stat]: Math.floor(Math.random() * 20) + 1 }));
      }, 50);
      setTimeout(() => {
        clearInterval(iv);
        const final = roll();
        setRolledStats(prev => ({ ...prev, [stat]: final }));
      }, 500 + idx * 120);
    });
    setTimeout(() => setRolling(false), 1300);
  };

  // ── Start battle ─────────────────────────────────────────────────────────
  const handleStart = () => {
    const pStats = { v: rolledStats.v, s: rolledStats.s, i: rolledStats.i, f: rolledStats.f, c: rolledStats.c, d: rolledStats.d };
    const usedAlly = ['You'];
    const pChar = makeChar(pStats, 'You');
    pChar.hand = getHand(pChar);

    // Generate all 8 characters with normal stats first
    const allies = [pChar];
    for (let i = 0; i < 3; i++) {
      const st   = { v: roll(), s: roll(), i: roll(), f: roll(), c: roll(), d: roll() };
      const name = pickAllyName(st, usedAlly);
      const a    = makeChar(st, name);
      a.hand = getHand(a);
      allies.push(a);
    }
    const usedEnemy = [];
    const enemies = [];
    for (let i = 0; i < 4; i++) {
      const st   = { v: roll(), s: roll(), i: roll(), f: roll(), c: roll(), d: roll() };
      const name = pickEnemyName(usedEnemy);
      const e    = makeChar(st, name);
      e.hand = getHand(e);
      enemies.push(e);
    }

    // Post-hoc: 10% per character to evolve into a boss (keep name, reroll stats)
    const queue = [];
    const applyBoss = (party, side) => {
      party.forEach((char, i) => {
        if (Math.random() < 0.1) {
          const bs = { v: rollBoss(), s: rollBoss(), i: rollBoss(), f: rollBoss(), c: rollBoss(), d: rollBoss() };
          Object.assign(char, bs);
          char.hp      = calcMax(bs.v, bs.s);
          char.max     = char.hp;
          char.isBoss  = true;
          char.turn    = 0;
          char.hand    = getHand(char);
          queue.push({ side, charIdx: i, name: char.name });
        }
      });
    };
    applyBoss(allies, 'player');
    applyBoss(enemies, 'enemy');

    setPlayerParty(allies);
    setEnemyParty(enemies);
    addLog('⚔️ Battle begins!');

    if (queue.length > 0) {
      setEvolutionQueue(queue);
      setEvoIdx(0);
      setEvoState('text1');
      setPhase('evolution');
    } else {
      setPhase('battle');
      setPlayerTurnActive(true);
      setEntryDone(false);
      setTimeout(() => setEntryDone(true), 1800);
    }
  };

  // ── Run sequence of auto-plays ────────────────────────────────────────────
  const runSequence = (actions, pp, ep) => {
    if (!actions.length) {
      // Age all cards in player[0]'s hand that survived this round
      setPlayerParty(prev => prev.map((c, i) =>
        i === 0 ? { ...c, hand: c.hand.map(card => ({ ...card, age: (card.age || 0) + 1 })) } : c
      ));
      // If the player character is dead, skip their turn automatically
      if (!pp[0]?.alive) {
        addLog('☠ Your character is down — skipping your turn.');
        setTimeout(() => runSequence(buildAftermath(pp, ep), pp, ep), 900);
        return;
      }
      setPlayerTurnActive(true);
      setActiveActor(null);
      return;
    }
    const [{ side, idx }, ...rest] = actions;
    setTimeout(() => {
      setActiveActor({ side, idx });
      const [newPP, newEP] = autoPlay(pp, ep, side, idx, addLog);
      setPlayerParty([...newPP]);
      setEnemyParty([...newEP]);
      if (allDead(newEP)) { endGame('win'); setActiveActor(null); return; }
      if (allDead(newPP)) { endGame('lose'); setActiveActor(null); return; }
      runSequence(rest, newPP, newEP);
    }, 700);
  };

  // ── Build aftermath sequence ──────────────────────────────────────────────
  const buildAftermath = (pp, ep) => {
    const allyActions = [1, 2, 3].filter(i => pp[i]?.alive).map(i => ({ side: 'player', idx: i }));
    const enemyActions = ep.map((c, i) => ({ c, i })).filter(x => x.c.alive).map(x => ({ side: 'enemy', idx: x.i }));
    return [...allyActions, ...enemyActions];
  };

  // ── Player plays a card (solo) — dispatches to coop handler in co-op mode ──
  const handlePlayCard = (cardIdx) => {
    if (gameMode === 'coop') { handleCoopPlayCard(cardIdx); return; }
    if (!playerTurnActive || gameOver || pendingHeal || pendingTarget) return;
    const card = playerParty[0].hand[cardIdx];
    if (!card) return;
    if (card.need && !card.need(playerParty[0])) return;

    if (card.heal)        { setPendingHeal({ cardIdx });   return; }
    if (card.targetEnemy) { setPendingTarget({ cardIdx }); return; }

    setPlayerTurnActive(false);
    setActiveActor({ side: 'player', idx: 0 });
    let newPP = playerParty.map(c => ({ ...c, hand: [...c.hand] }));
    let newEP = enemyParty.map(c => ({ ...c, hand: [...c.hand] }));
    const player = newPP[0];

    // Self-only: Block / Witch's Favour
    if (card.selfOnly) {
      const res = card.run(player);
      const ci = player.hand.findIndex(c => c.id === card.id);
      if (ci !== -1) { player.hand.splice(ci, 1); player.hand.push(getOne(player)); }
      setLastAction(`You: ${card.name} — ${res.t}`);
      addLog(`You: ${card.name} — ${res.t}`);
      setPlayerParty([...newPP]);
      runSequence(buildAftermath(newPP, newEP), newPP, newEP);
      return;
    }

    // AOE: Explosion — split damage across all alive enemies
    if (card.aoe) {
      const alive = newEP.filter(c => c.alive);
      if (!alive.length) return;
      const res = card.run(player, alive);
      alive.forEach((e, i) => {
        const wasAlive = e.alive;
        checkAlive(e);
        // Track kill score if this enemy died
        if (wasAlive && !e.alive) {
          addKillScore(e);
        }
      });
      checkAlive(player);
      const ci = player.hand.findIndex(c => c.id === card.id);
      if (ci !== -1) { player.hand.splice(ci, 1); player.hand.push(getOne(player)); }
      setLastAction(`You: ${card.name} — ${res.t}`);
      addLog(`You: ${card.name} — ${res.t}`);
      setPlayerParty([...newPP]); setEnemyParty([...newEP]);
      if (allDead(newEP)) { endGame('win'); return; }
      if (allDead(newPP)) { endGame('lose'); return; }
      runSequence(buildAftermath(newPP, newEP), newPP, newEP);
      return;
    }

    // autoTarget: Out of Spite — random enemy
    const tIdx = randLivingIdx(newEP);
    if (tIdx === -1) return;
    const target = newEP[tIdx];
    const res = card.run(player, target);
    if (res.w) { setLastAction(`You: ${card.name} — ${res.t}`); addLog(res.t); endGame('win'); return; }
    // Handle Dodge (negate attack completely)
    let dodged = false;
    if (res.d && target.dg && target.dg > 0) {
      if (Math.random() * 100 < target.dg) {
        dodged = true;
        target.hp += res.d;
        addLog(`Dodged!`);
      }
      target.dg = 0;
    }
    // Handle Block (reduce damage)
    if (!dodged && res.d && target.bl > 0) {
      const blocked = Math.floor(res.d * target.bl / 100);
      target.hp += blocked; target.bl = 0; addLog(`Blocked ${blocked}!`);
    }
    checkAlive(player); checkAlive(target);
    // Track kill score if enemy died from this card
    if (!target.alive) {
      addKillScore(target);
    }
    const ci = player.hand.findIndex(c => c.id === card.id);
    if (ci !== -1) { player.hand.splice(ci, 1); player.hand.push(getOne(player)); }
    setLastAction(`You: ${card.name} — ${res.t}`);
    addLog(`You: ${card.name} — ${res.t}`);
    setPlayerParty([...newPP]); setEnemyParty([...newEP]);
    if (allDead(newEP)) { endGame('win'); return; }
    if (allDead(newPP)) { endGame('lose'); return; }
    runSequence(buildAftermath(newPP, newEP), newPP, newEP);
  };

  // ── Player selects heal target (ally) — dispatches to coop in co-op mode ───────
  const handleHealTarget = (targetIdx) => {
    if (gameMode === 'coop') { handleCoopHealTarget(targetIdx); return; }
    if (!pendingHeal) return;
    const { cardIdx } = pendingHeal;
    const card = playerParty[0].hand[cardIdx];
    if (!card) return;
    setPendingHeal(null);
    setPlayerTurnActive(false);
    setActiveActor({ side: 'player', idx: 0 });
    let newPP = playerParty.map(c => ({ ...c, hand: [...c.hand] }));
    let newEP = enemyParty.map(c => ({ ...c, hand: [...c.hand] }));
    const caster = newPP[0];
    const res = card.run(caster, newPP[targetIdx]);
    addHealScore(card.id);
    const ci = caster.hand.findIndex(c => c.id === card.id);
    if (ci !== -1) { caster.hand.splice(ci, 1); caster.hand.push(getOne(caster)); }
    setLastAction(`You: ${card.name} — ${res.t}`);
    addLog(`You: ${card.name} — ${res.t}`);
    setPlayerParty([...newPP]); setEnemyParty([...newEP]);
    if (allDead(newEP)) { endGame('win'); return; }
    if (allDead(newPP)) { endGame('lose'); return; }
    runSequence(buildAftermath(newPP, newEP), newPP, newEP);
  };

  // ── Player selects attack target (enemy) — dispatches to coop in co-op mode ────
  const handleEnemyTarget = (enemyIdx) => {
    if (gameMode === 'coop') { handleCoopEnemyTarget(enemyIdx); return; }
    if (!pendingTarget) return;
    const { cardIdx } = pendingTarget;
    const card = playerParty[0].hand[cardIdx];
    if (!card) return;
    setPendingTarget(null);
    setPlayerTurnActive(false);
    setActiveActor({ side: 'player', idx: 0 });
    let newPP = playerParty.map(c => ({ ...c, hand: [...c.hand] }));
    let newEP = enemyParty.map(c => ({ ...c, hand: [...c.hand] }));
    const caster = newPP[0];
    const target = newEP[enemyIdx];
    const res = card.run(caster, target);
    // charmed → defeat that enemy only, not the whole battle
    if (!res.charmed) {
      if (res.w) { setLastAction(`You: ${card.name} — ${res.t}`); addLog(res.t); endGame('win'); return; }
      // Handle Dodge (negate attack completely)
      let dodged = false;
      if (res.d && target.dg && target.dg > 0) {
        if (Math.random() * 100 < target.dg) {
          dodged = true;
          target.hp += res.d;
          addLog(`Dodged!`);
        }
        target.dg = 0;
      }
      // Handle Block (reduce damage)
      if (!dodged && res.d && target.bl > 0) {
        const blocked = Math.floor(res.d * target.bl / 100);
        target.hp += blocked; target.bl = 0; addLog(`Blocked ${blocked}!`);
      }
    }
    checkAlive(caster); checkAlive(target);
    // Track kill score if enemy died from this card
    if (!target.alive && enemyParty[enemyIdx]?.alive) {
      addKillScore(enemyParty[enemyIdx]);
    }
    const ci = caster.hand.findIndex(c => c.id === card.id);
    if (ci !== -1) { caster.hand.splice(ci, 1); caster.hand.push(getOne(caster)); }
    setLastAction(`You: ${card.name} — ${res.t}`);
    addLog(`You: ${card.name} — ${res.t}`);
    setPlayerParty([...newPP]); setEnemyParty([...newEP]);
    if (allDead(newEP)) { endGame('win'); return; }
    if (allDead(newPP)) { endGame('lose'); return; }
    runSequence(buildAftermath(newPP, newEP), newPP, newEP);
  };

  // ── Pop (discard) stale card — dispatches to coop in co-op mode ─────────────
  const handlePop = (cardIdx) => {
    if (gameMode === 'coop') { handleCoopPop(cardIdx); return; }
    if (!playerTurnActive || pendingHeal || pendingTarget || gameOver) return;
    setPlayerTurnActive(false);
    setActiveActor({ side: 'player', idx: 0 });
    let newPP = playerParty.map(c => ({ ...c, hand: [...c.hand] }));
    let newEP = enemyParty.map(c => ({ ...c, hand: [...c.hand] }));
    const player = newPP[0];
    const popped = player.hand[cardIdx];
    player.hand.splice(cardIdx, 1);
    player.hand.push(getOne(player));
    addLog(`🗑 Discarded ${popped.name} (turn skipped)`);
    setPlayerParty([...newPP]); setEnemyParty([...newEP]);
    if (allDead(newEP)) { endGame('win'); return; }
    runSequence(buildAftermath(newPP, newEP), newPP, newEP);
  };

  // ── Co-op: execute one player action (mutable copies of pp/ep) ───────────────
  const executeCoopPlayerAction = (pp, ep, action) => {
    const newPP = pp.map(c => ({ ...c, hand: [...c.hand] }));
    const newEP = ep.map(c => ({ ...c, hand: [...c.hand] }));
    const { playerIdx, card, targetType, targetIdx } = action;
    const actor = newPP[playerIdx];
    if (!actor || !actor.alive) return [newPP, newEP];
    let res;
    if (targetType === 'selfOnly') {
      res = card.run(actor); checkAlive(actor);
    } else if (targetType === 'heal') {
      let ti = (targetIdx !== null && newPP[targetIdx]?.alive) ? targetIdx : randLivingIdx(newPP);
      if (ti === -1) return [newPP, newEP];
      res = card.run(actor, newPP[ti]);
      addHealScore(card.id);
    } else if (targetType === 'aoe') {
      const alive = newEP.filter(c => c.alive);
      if (!alive.length) return [newPP, newEP];
      res = card.run(actor, alive);
      alive.forEach(e => {
        const wasAlive = e.alive;
        checkAlive(e);
        if (wasAlive && !e.alive) {
          addKillScore(e);
        }
      });
      checkAlive(actor);
    } else {
      // targetEnemy or autoTarget
      let tgt = (targetType === 'targetEnemy' && targetIdx !== null && newEP[targetIdx]?.alive)
        ? newEP[targetIdx] : null;
      if (!tgt) { const ti = randLivingIdx(newEP); if (ti === -1) return [newPP, newEP]; tgt = newEP[ti]; }
      res = card.run(actor, tgt);
      if (!tgt.alive) {
        addKillScore(tgt);
      }
      if (!res.charmed) {
        // Handle Dodge (negate attack completely)
        let dodged = false;
        if (res.d && tgt.dg && tgt.dg > 0) {
          if (Math.random() * 100 < tgt.dg) {
            dodged = true;
            tgt.hp += res.d;
            addLog(`Dodged!`);
          }
          tgt.dg = 0;
        }
        // Handle Block (reduce damage)
        if (!dodged && res.d && tgt.bl > 0) {
          const blocked = Math.floor(res.d * tgt.bl / 100);
          tgt.hp += blocked; tgt.bl = 0; addLog(`Blocked ${blocked}!`);
        }
      }
      checkAlive(actor); checkAlive(tgt);
    }
    addLog(`P${playerIdx + 1} (${actor.name}): ${card.name} — ${res?.t || ''}`);
    const ci = actor.hand.findIndex(c => c.id === card.id);
    if (ci !== -1) { actor.hand.splice(ci, 1); actor.hand.push(getOne(actor)); }
    return [newPP, newEP];
  };

  // ── Co-op: advance to next alive player, or fire resolution ──────────────────
  const advanceCoopPlayer = (newActions, pp, ep, fromPlayer) => {
    let next = fromPlayer + 1;
    while (next < 4 && !pp[next]?.alive) next++;
    if (next >= 4) {
      setCoopPendingActions([]); setCurrentCoopPlayer(0); setPlayerTurnActive(false);
      executeCoopRound(newActions, pp, ep);
    } else {
      setCurrentCoopPlayer(next); setCoopPendingActions(newActions);
    }
  };

  // ── Co-op: build and fire the full resolution sequence ──────────────────────
  const executeCoopRound = (actions, pp, ep) => {
    const playerSeq = actions.map(a => ({ type: 'coop-player', action: a }));
    const enemySeq  = ep.map((c, i) => ({ c, i })).filter(x => x.c.alive).map(x => ({ type: 'enemy', idx: x.i }));
    runCoopSequence([...playerSeq, ...enemySeq], pp, ep);
  };

  const runCoopSequence = (seq, pp, ep) => {
    if (!seq.length) {
      setPlayerParty(prev => prev.map(c =>
        c.alive ? { ...c, hand: c.hand.map(card => ({ ...card, age: (card.age || 0) + 1 })) } : c
      ));
      let first = 0;
      while (first < 4 && !pp[first]?.alive) first++;
      if (first >= 4) { endGame('lose'); setActiveActor(null); return; }
      setCurrentCoopPlayer(first); setCoopPendingActions([]);
      setPlayerTurnActive(true); setActiveActor(null);
      return;
    }
    const [item, ...rest] = seq;
    setTimeout(() => {
      if (item.type === 'enemy') {
        setActiveActor({ side: 'enemy', idx: item.idx });
        const [newPP, newEP] = autoPlay(pp, ep, 'enemy', item.idx, addLog);
        setPlayerParty([...newPP]); setEnemyParty([...newEP]);
        if (allDead(newEP)) { endGame('win'); setActiveActor(null); return; }
        if (allDead(newPP)) { endGame('lose'); setActiveActor(null); return; }
        runCoopSequence(rest, newPP, newEP);
      } else {
        setActiveActor({ side: 'player', idx: item.action.playerIdx });
        const [newPP, newEP] = executeCoopPlayerAction(pp, ep, item.action);
        setPlayerParty([...newPP]); setEnemyParty([...newEP]);
        if (allDead(newEP)) { endGame('win'); setActiveActor(null); return; }
        if (allDead(newPP)) { endGame('lose'); setActiveActor(null); return; }
        runCoopSequence(rest, newPP, newEP);
      }
    }, 700);
  };

  // ── Co-op card handlers ────────────────────────────────────────────────────────
  const handleCoopPlayCard = (cardIdx) => {
    if (!playerTurnActive || gameOver || pendingHeal || pendingTarget) return;
    const cur = currentCoopPlayer;
    const card = playerParty[cur]?.hand[cardIdx];
    if (!card || (card.need && !card.need(playerParty[cur]))) return;
    if (card.heal)        { setPendingHeal({ cardIdx }); return; }
    if (card.targetEnemy) { setPendingTarget({ cardIdx }); return; }
    const targetType = card.selfOnly ? 'selfOnly' : card.aoe ? 'aoe' : 'autoTarget';
    const newActions = [...coopPendingActions, { playerIdx: cur, card, targetType, targetIdx: null }];
    advanceCoopPlayer(newActions, playerParty, enemyParty, cur);
  };

  const handleCoopHealTarget = (targetIdx) => {
    if (!pendingHeal) return;
    const cur = currentCoopPlayer;
    const card = playerParty[cur]?.hand[pendingHeal.cardIdx];
    if (!card) return;
    setPendingHeal(null);
    const newActions = [...coopPendingActions, { playerIdx: cur, card, targetType: 'heal', targetIdx }];
    advanceCoopPlayer(newActions, playerParty, enemyParty, cur);
  };

  const handleCoopEnemyTarget = (enemyIdx) => {
    if (!pendingTarget) return;
    const cur = currentCoopPlayer;
    const card = playerParty[cur]?.hand[pendingTarget.cardIdx];
    if (!card) return;
    setPendingTarget(null);
    const newActions = [...coopPendingActions, { playerIdx: cur, card, targetType: 'targetEnemy', targetIdx: enemyIdx }];
    advanceCoopPlayer(newActions, playerParty, enemyParty, cur);
  };

  const handleCoopPop = (cardIdx) => {
    if (!playerTurnActive || pendingHeal || pendingTarget || gameOver) return;
    const cur = currentCoopPlayer;
    const newPP = playerParty.map(c => ({ ...c, hand: [...c.hand] }));
    const popped = newPP[cur].hand[cardIdx];
    newPP[cur].hand.splice(cardIdx, 1);
    newPP[cur].hand.push(getOne(newPP[cur]));
    addLog(`🗑 P${cur + 1} discarded ${popped.name} (turn skipped)`);
    setPlayerParty([...newPP]);
    advanceCoopPlayer([...coopPendingActions], newPP, enemyParty, cur);
  };
  const hpColor = (char) => {
    const pct = char.hp / char.max;
    if (pct > 0.6) return '#22c55e';
    if (pct > 0.3) return '#eab308';
    return '#ef4444';
  };

  // ── Char card component ───────────────────────────────────────────────────
  const CharCard = ({ char, side, idx, isPlayer, isEvolving }) => {
    const titles = getTitles(char);
    const isActive      = activeActor?.side === side && activeActor?.idx === idx;
    const isHealTarget   = pendingHeal   && side === 'player' && char.alive;
    const isAttackTarget = pendingTarget && side === 'enemy'  && char.alive;
    const pct = Math.max(0, char.alive ? (char.hp / char.max) * 100 : 0);

    const classes = [
      'char-card',
      side === 'player' ? 'char-player' : 'char-enemy',
      char.alive ? '' : 'defeated',
      isActive      ? 'active-actor'     : '',
      isHealTarget   ? 'heal-selectable'  : '',
      isAttackTarget ? 'target-selectable': '',
      isPlayer  ? 'is-player'   : '',
      char.isBoss ? 'is-boss-card' : '',
      isEvolving  ? 'evo-boss-shake' : '',
    ].filter(Boolean).join(' ');

    const handleClick = () => {
      if (isHealTarget)   handleHealTarget(idx);
      if (isAttackTarget) handleEnemyTarget(idx);
    };

    return (
      <div
        className={classes}
        style={{ animationDelay: `${idx * 0.1}s` }}
        onClick={handleClick}
      >
        <div className="char-titles">
          {titles.map(t => <span key={t.label} className={`title-badge ${t.cls}`}>{t.label}</span>)}
        </div>
        <div className="char-name">{char.name}{isPlayer ? ' ★' : ''}</div>
        <div className="char-hp-bar">
          <div className="char-hp-fill" style={{ width: `${pct}%`, background: hpColor(char) }} />
        </div>
        <div className="char-hp-text">{char.alive ? `${char.hp} / ${char.max}` : '☠ Defeated'}</div>
        <div className="char-stats-mini">
          {[['VIT', char.v], ['STR', char.s], ['INT', char.i], ['FAI', char.f], ['CHA', char.c], ['DEX', char.d]].map(([k, v]) => (
            <div key={k} className="mini-stat"><span className="mini-label">{k}</span><span className="mini-val">{v}</span></div>
          ))}
        </div>
        {char.alive && (char.bl > 0 || char.chPct > 0 || char.dg > 0) && (
          <div className="char-status">
            {char.bl   > 0 && <span className="status-pill status-block">🛡 {char.bl}%</span>}
            {char.chPct > 0 && <span className="status-pill status-charm">💜 {char.chPct.toFixed(0)}% charmed</span>}
            {char.dg > 0 && <span className="status-pill status-dodge">⚡ {char.dg}% dodge</span>}
          </div>
        )}
        {isHealTarget   && <div className="heal-indicator">🎯 Heal?</div>}
        {isAttackTarget && <div className="heal-indicator target-indicator">🗡 Target?</div>}
        {isActive && <div className="acting-indicator">▶ Acting</div>}
      </div>
    );
  };

  // ── Render ────────────────────────────────────────────────────────────────
  const STAT_LABELS = [
    ['Vitality', 'v'], ['Strength', 's'], ['Intelligence', 'i'], ['Faith', 'f'], ['Charisma', 'c'], ['Dexterity', 'd']
  ];

  return (
    <div className="container">
      <h1>D&amp;D Card Battle</h1>

      {/* ── START SCREEN ── */}
      {phase === 'start' && (
        <div className="start-screen">
          <div className="start-tagline">A D&amp;D Card Battle Experience</div>
          <div className="start-runes">⚔ ✦ 🐉 ✦ ⚔</div>
          <button
            id="enter-realm-btn"
            className={`enter-btn${startAnimating ? ' enter-btn-fly' : ''}`}
            onClick={handleEnter}
          >
            Enter the Realm
          </button>
          <button
            id="tutorial-btn"
            className="tutorial-btn"
            onClick={handleTutorial}
          >
            📖 Tutorial
          </button>
        </div>
      )}

      {/* ── TUTORIAL SCREEN ── */}
      {phase === 'tutorial' && (
        <div className="tutorial-screen">
          <button className="back-btn" onClick={() => setPhase('start')}>← Back</button>
          <h2>📖 Tutorial</h2>
          
          <div className="tutorial-section">
            <h3>Character Stats</h3>
            <div className="stats-description">
              <div className="stat-desc">
                <strong>Vitality (VIT)</strong>: Increases your maximum HP and provides defensive value
              </div>
              <div className="stat-desc">
                <strong>Strength (STR)</strong>: Boosts physical damage output and attack power
              </div>
              <div className="stat-desc">
                <strong>Intelligence (INT)</strong>: Increases magical damage and elemental power
              </div>
              <div className="stat-desc">
                <strong>Faith (FAI)</strong>: Enhances healing power and divine abilities
              </div>
              <div className="stat-desc">
                <strong>Charisma (CHA)</strong>: Improves charm and persuasion abilities
              </div>
              <div className="stat-desc">
                <strong>Dexterity (DEX)</strong>: Increases evasion chance and movement speed
              </div>
            </div>
          </div>

          <div className="tutorial-section">
            <h3>How to Play</h3>
            <ul className="tutorial-steps">
              <li>Roll your character's stats or select from generated options</li>
              <li>Lead your party of three allies into battle against four enemies</li>
              <li>Each turn, you can play one card from your hand of five cards</li>
              <li>Choose to attack enemies, heal allies, or use special abilities</li>
              <li>Cards age over time — discard old cards to draw new ones</li>
              <li>Power cards are rare and have requirements to use</li>
              <li>Defeat all enemies to win, or lose if your whole party falls</li>
              <li>Build a high score by efficiently winning battles</li>
            </ul>
          </div>

          <div className="tutorial-section">
            <h3>Available Cards</h3>
            <div className="cards-grid">
              {CARDS.map((card) => (
                <div key={card.id} className="tutorial-card">
                  <div className="card-name">{card.name}</div>
                  <div className="card-desc">{card.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── MODE SELECT ── */}
      {phase === 'modeSelect' && (
        <div className="mode-select">
          <p className="mode-select-heading">Choose Your Path</p>
          <div className="mode-cards">
            <div id="mode-solo" className="mode-card mode-solo" onClick={() => handleSelectMode('solo')}>
              <div className="mode-icon">🗡</div>
              <div className="mode-title">Solo</div>
              <div className="mode-desc">Roll your stats and lead three allies against four foes</div>
            </div>
            <div id="mode-coop" className="mode-card mode-coop" onClick={() => handleSelectMode('coop')}>
              <div className="mode-icon">⚔</div>
              <div className="mode-title">Co-op</div>
              <div className="mode-desc">Four players unite — beware powerful bosses</div>
            </div>
          </div>
        </div>
      )}

      {/* ── DICE PHASE (solo) ── */}
      {phase === 'dice' && (
        <div className="dice-wrapper">
          <div className="highscore-bar">
            <span className="highscore-icon">🏆</span>
            <span className="highscore-label">High Score</span>
            <span className="highscore-val">{highScore}</span>
          </div>
          <div className="dice-box">
            <h2>Roll Your Stats</h2>
            {STAT_LABELS.map(([label, key]) => (
              <div className="stat-item" key={key}>
                <span className="stat-name">{label}</span>
                <span className="stat-value">{rolledStats[key]}</span>
              </div>
            ))}
            {!rolling && rolledStats.v === '?' && (
              <button onClick={handleRollStats}>Roll Stats</button>
            )}
            {!rolling && rolledStats.v !== '?' && (
              <button onClick={handleStart}>⚔ Start Battle</button>
            )}
          </div>
        </div>
      )}

      {/* ── COOP ROLL PHASE ── */}
      {phase === 'coopRoll' && (
        <div className="dice-wrapper">
          <div className="highscore-bar">
            <span className="highscore-icon">🏆</span>
            <span className="highscore-label">High Score</span>
            <span className="highscore-val">{highScore}</span>
          </div>
          {/* Player progress stepper */}
          <div className="coop-progress">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className={`coop-progress-step${
                i < coopRollPhase ? ' done' : i === coopRollPhase ? ' active' : ''
              }`}>
                <div className="coop-progress-dot">{i < coopRollPhase ? '✓' : `P${i + 1}`}</div>
                <div className="coop-progress-label">Player {i + 1}</div>
              </div>
            ))}
          </div>
          <div className="dice-box">
            <h2>Player {coopRollPhase + 1} — Roll Your Stats</h2>
            <div className="coop-player-tag">P{coopRollPhase + 1}</div>
            {STAT_LABELS.map(([label, key]) => (
              <div className="stat-item" key={key}>
                <span className="stat-name">{label}</span>
                <span className="stat-value">{rolledStats[key]}</span>
              </div>
            ))}
            {!rolling && rolledStats.v === '?' && (
              <button onClick={handleRollStats}>Roll Stats</button>
            )}
            {!rolling && rolledStats.v !== '?' && (
              <button onClick={handleConfirmCoopStats}>
                {coopRollPhase < 3 ? `✔ Confirm — Next: Player ${coopRollPhase + 2}` : '⚔ Begin Co-op Battle'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── EVOLUTION PHASE ── */}
      {phase === 'evolution' && evolutionQueue.length > 0 && (() => {
        const ev = evolutionQueue[evoIdx];
        if (!ev) return null;
        const { side, charIdx, name } = ev;
        return (
          <div className="battle-phase">
            {/* Enemy row */}
            <div className="party-label enemy-label">— Enemies —</div>
            <div className={`char-row enemy-row entry-done${side === 'enemy' ? ' evo-active-row' : ''}`}>
              {enemyParty.map((char, i) => (
                <CharCard key={i} char={char} side="enemy" idx={i} isPlayer={false}
                  isEvolving={side === 'enemy' && i === charIdx && evoState === 'show'} />
              ))}
              {side === 'enemy' && evoState !== 'show' && (
                <div className="evo-dialog">
                  <div key={evoState} className="evo-dialog-text">
                    {evoState === 'text1' ? 'Oh\u2026?' : `${name} is evolving by forces of nature!!!`}
                  </div>
                </div>
              )}
            </div>

            <div className="battlefield-divider">⚔</div>

            {/* Player row */}
            <div className="party-label player-label">— Your Party —</div>
            <div className={`char-row player-row entry-done${side === 'player' ? ' evo-active-row' : ''}`}>
              {playerParty.map((char, i) => (
                <CharCard key={i} char={char} side="player" idx={i} isPlayer={i === 0}
                  isEvolving={side === 'player' && i === charIdx && evoState === 'show'} />
              ))}
              {side === 'player' && evoState !== 'show' && (
                <div className="evo-dialog">
                  <div key={evoState} className="evo-dialog-text">
                    {evoState === 'text1' ? 'Oh\u2026?' : `${name} is evolving by forces of nature!!!`}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ── BATTLE PHASE ── */}
      {phase === 'battle' && (
        <div className="battle-phase">
          <div className="score-badge">Score: <span className="score-badge-val">{score}</span></div>

          {/* Enemy row — slides from right */}
          <div className="party-label enemy-label">— Enemies —</div>
          <div className={`char-row enemy-row${entryDone ? ' entry-done' : ''}`}>
            {enemyParty.map((char, idx) => (
              <CharCard key={idx} char={char} side="enemy" idx={idx} isPlayer={false} />
            ))}
          </div>

          {/* Divider */}
          <div className="battlefield-divider">⚔</div>

          {/* Player row — slides from left */}
          <div className="party-label player-label">— Your Party —</div>
          <div className={`char-row player-row${entryDone ? ' entry-done' : ''}`}>
            {playerParty.map((char, idx) => (
              <CharCard key={idx} char={char} side="player" idx={idx}
                isPlayer={gameMode === 'coop' ? idx === currentCoopPlayer : idx === 0} />
            ))}
          </div>

          {/* Action area */}
          <div className="action-area">
            <div className="hand-section">
              {/* Co-op turn banner */}
              {gameMode === 'coop' && playerTurnActive && (
                <div className="coop-turn-banner">
                  <span className="coop-turn-p">P{currentCoopPlayer + 1}</span>
                  <span className="coop-turn-label">Player {currentCoopPlayer + 1}'s Turn</span>
                  <span className="coop-turn-queued">{coopPendingActions.length}/4 queued</span>
                </div>
              )}
              <div className="hand-header">
                {pendingHeal
                  ? <span className="heal-prompt">✨ Choose ally to heal — <button className="btn-cancel" onClick={() => setPendingHeal(null)}>Cancel</button></span>
                  : pendingTarget
                  ? <span className="heal-prompt target-prompt">🗡 Choose enemy to target — <button className="btn-cancel" onClick={() => setPendingTarget(null)}>Cancel</button></span>
                  : playerTurnActive
                    ? <span>{gameMode === 'coop' ? `P${currentCoopPlayer + 1}'s Hand` : 'Your Hand'} <span className="turn-indicator">Your Turn</span></span>
                    : <span>{gameMode === 'coop' ? 'Resolving...' : 'Your Hand'} <span className="turn-indicator waiting">Waiting...</span></span>
                }
              </div>
              <div className="cards">
                {(gameMode === 'coop' ? playerParty[currentCoopPlayer] : playerParty[0])?.hand.map((card, idx) => {
                  const actor = gameMode === 'coop' ? playerParty[currentCoopPlayer] : playerParty[0];
                  const ok = playerTurnActive && !pendingHeal && !pendingTarget && (!card.need || card.need(actor));
                  const stale = (card.age || 0) >= 3;
                  return (
                    <div
                      key={idx}
                      className={`card ${!ok ? 'disabled' : ''} ${card.heal && playerTurnActive ? 'card-heal' : ''} ${card.targetEnemy && playerTurnActive ? 'card-attack' : ''} ${stale ? 'card-stale' : ''}`}
                      onClick={() => ok && handlePlayCard(idx)}
                    >
                      <div className="card-name">{card.name}</div>
                      <div className="card-desc">{card.desc}</div>
                      {card.txt && !ok && actor && card.need && !card.need(actor) && (
                        <div className="card-need">{card.txt}</div>
                      )}
                      {stale && card.pop && playerTurnActive && !pendingHeal && !pendingTarget && (
                        <button
                          className="btn-pop"
                          onClick={e => { e.stopPropagation(); handlePop(idx); }}
                          title="Discard this power card (skips your turn)"
                        >🗑 Pop</button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="log">
              <h4>Battle Log</h4>
              <div className="log-entries">
                {logs.map((log, i) => (
                  <div key={i} className={`log-entry ${i === 0 ? 'log-latest' : ''}`}>{log}</div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── GAME OVER ── */}
      {gameOver && (
        <div className="modal">
          <div className="modal-box">
            <h2>{gameOver === 'win' ? '⚔ VICTORY!' : '💀 DEFEAT'}</h2>
            <p>{gameOver === 'win' ? 'Your party triumphed!' : 'Your party was defeated.'}</p>
            <div className="score-panel">
              <div className="score-panel-row">
                <span className="score-panel-label">Score</span>
                <span className="score-panel-val">{score}</span>
              </div>
              <div className="score-panel-row score-panel-hs">
                <span className="score-panel-label">🏆 High Score</span>
                <span className="score-panel-val">{highScore}</span>
              </div>
              {newHighScore && (
                <div className="score-panel-new">✨ New High Score!</div>
              )}
            </div>
            <div className="final">{lastAction}</div>
            <button onClick={() => window.location.reload()}>Play Again</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;