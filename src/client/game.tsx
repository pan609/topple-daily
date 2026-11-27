import './style.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Siege } from '../shared/engine.ts';
import { AMMO, AMMO_IDS, VERSION, isRecord, parseCastle } from '../shared/types.ts';
import type { AmmoId, Bootstrap, Castle, DayProgress, Kind, Piece, Point, Ranking, Result, Run, SavedRun, Submit } from '../shared/types.ts';
import { MILESTONES, castleArchetype, currentMilestone, dailyCastle, dayKey } from '../shared/levels.ts';
import { Field } from './Field.tsx';
import type { Status } from './Field.tsx';
import { sound } from './audio.ts';
import { DEFAULT_AIM } from '../shared/aim.ts';

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch('/api' + path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const value = await res.json();
  if (!res.ok) throw new Error(isRecord(value) && typeof value.message === 'string' ? value.message : 'Please try again.');
  return value;
}
const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';
const stars = (count: number) => '★'.repeat(count) + '☆'.repeat(3 - count);
export function Dialog({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const node = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const old = document.activeElement;
    node.current?.querySelector<HTMLElement>('button')?.focus();
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab' || !node.current) return;
      const items = [...node.current.querySelectorAll<HTMLElement>('button:not(:disabled),input,textarea,select,[tabindex="0"]')].filter(item => item.getClientRects().length);
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', handler);
    return () => { document.removeEventListener('keydown', handler); if (old instanceof HTMLElement) old.focus(); };
  }, [onClose]);
  return <div className="modal-backdrop"><div ref={node} className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}><div className="modal-heading"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label={`Close ${title}`}>✕</button></div>{children}</div></div>;
}

const PRESETS: { label: string; cost: number; belt: AmmoId[] }[] = [
  { label: 'Budget $40', cost: 40, belt: ['iron', 'iron'] },
  { label: 'Combo $75', cost: 75, belt: ['frost', 'iron', 'remote'] },
];

export function Round({ castle, day, customId, best = null, mode, campaign, nextDay, onSelectDay, onOpenMap, onSaved, onProof, onExitVerify, onLeaderboard, verify = false }: { castle: Castle; day: string; customId?: string; best?: SavedRun | null; mode: Bootstrap['mode']; campaign?: { cleared: number; total: number; stars: number; maxStars: number }; nextDay?: DayProgress | null; onSelectDay?: (day: string) => void; onOpenMap?: () => void; onSaved?: (saved: Submit) => void; onProof?: (run: Run) => void; onExitVerify?: () => void; onLeaderboard?: () => void; verify?: boolean }) {
  const [armoryOpen, setArmoryOpen] = useState(true);
  const [peeking, setPeeking] = useState(false);
  const [belt, setBelt] = useState<AmmoId[]>([]);
  const [usedSlots, setUsedSlots] = useState<number[]>([]);
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [siege, setSiege] = useState(() => new Siege(castle));
  const [angle, setAngle] = useState(DEFAULT_AIM.angle), [power, setPower] = useState(DEFAULT_AIM.power), [inspect, setInspect] = useState(false);
  const [status, setStatus] = useState<Status>({ phase: 'aim', remaining: siege.totalGuards, shotFrame: 0, ability: false, shots: 0, combos: [] });
  const [result, setResult] = useState<Result | null>(null), [saved, setSaved] = useState<Submit | null>(null), [pending, setPending] = useState(false), [error, setError] = useState(''), [card, setCard] = useState(''), [notice, setNotice] = useState('');
  const [sharing, setSharing] = useState(false), [shared, setShared] = useState(false), [fast, setFast] = useState(false), [baseline, setBaseline] = useState(best), [unlockedTitle, setUnlockedTitle] = useState<{ icon: string; title: string; stars: number } | null>(null);
  const generation = useRef(0), alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  useEffect(() => () => siege.dispose(), [siege]);

  const beltCost = belt.reduce((sum, id) => sum + AMMO[id].cost, 0);
  const armoryRemaining = castle.budget - beltCost;
  const activeSlot = !usedSlots.includes(selectedSlot) && selectedSlot < belt.length
    ? selectedSlot
    : belt.findIndex((_, index) => !usedSlots.includes(index));
  const current: AmmoId = (activeSlot >= 0 ? belt[activeSlot] : belt[0]) ?? 'iron';
  const remainingBudget = castle.budget - siege.result.spent;
  const canFire = !armoryOpen && status.phase === 'aim' && !result && !pending && activeSlot >= 0 && AMMO[current].cost <= remainingBudget;
  const flyingAmmo = siege.shots.at(-1)?.ammo ?? current;
  const rank = campaign ? currentMilestone(campaign.stars) : null;

  function freshSiege(openArmory: boolean) {
    setBaseline(best); setUnlockedTitle(null); setShared(false); generation.current++; setPending(false); setResult(null); setSaved(null); setError(''); setCard(''); setNotice(''); setInspect(false); setFast(false); setPeeking(false);
    setUsedSlots([]); setSelectedSlot(0);
    const next = new Siege(castle);
    setSiege(next);
    setStatus({ phase: 'aim', remaining: next.totalGuards, shotFrame: 0, ability: false, shots: 0, combos: [] });
    setArmoryOpen(openArmory);
  }
  function addWeapon(id: AmmoId) {
    if (belt.length >= 3 || AMMO[id].cost > armoryRemaining) return;
    setBelt(old => [...old, id]);
  }
  function removeWeapon(index: number) {
    setBelt(old => old.filter((_, i) => i !== index));
  }
  function startSiege() {
    if (!belt.length) return;
    freshSiege(false);
  }
  function changeWeapons() {
    freshSiege(true);
  }
  function fire(a = angle, p = power) {
    if (!canFire || activeSlot < 0) return;
    setInspect(false); setError('');
    try {
      siege.fire({ ammo: current, angle: a, power: p, triggerFrame: null }); sound.playLaunch();
      const nextUsed = [...usedSlots, activeSlot];
      setUsedSlots(nextUsed);
      const nextSlot = belt.findIndex((_, index) => !nextUsed.includes(index));
      if (nextSlot >= 0) setSelectedSlot(nextSlot);
      setStatus(s => ({ ...s, phase: 'flight', shots: siege.shots.length, ability: siege.canActivate }));
    } catch (error) { setError(message(error)); }
  }
  async function save(finished: Siege) {
    if (verify) { if (finished.result.cleared) onProof?.(finished.run); return; }
    if (finished.phase !== 'complete') return;
    const ticket = generation.current; setPending(true); setError('');
    try {
      const response = await api<Submit>('/run', { day, ...(customId ? { customId } : {}), run: finished.run });
      if (!alive.current || ticket !== generation.current) return;
      if (JSON.stringify(response.result) !== JSON.stringify(finished.result)) throw new Error('The replay check differed. Your score was not confirmed on this screen.');
      const beforeStars = campaign?.stars ?? 0;
      const afterStars = response.progress.reduce((sum, item) => sum + item.stars, 0);
      const beforeRank = currentMilestone(beforeStars), afterRank = currentMilestone(afterStars);
      if (afterRank && (!beforeRank || afterRank.stars > beforeRank.stars)) setUnlockedTitle(afterRank);
      setSaved(response); onSaved?.(response);
    } catch (error) { if (alive.current && ticket === generation.current) setError(message(error)); } finally { if (alive.current && ticket === generation.current) setPending(false); }
  }
  async function complete(finished: Siege) { const outcome = finished.result; setResult(outcome); if (outcome.cleared) sound.playVictory(); else sound.playFail(); await save(finished); }

  const handleStatus = useCallback((next: Status) => {
    setStatus(next);
    if (!armoryOpen && next.phase === 'aim' && !result && belt.length > 0 && usedSlots.length >= belt.length && next.remaining > 0) {
      setResult(siege.result);
      sound.playFail();
    }
  }, [armoryOpen, belt.length, result, siege, usedSlots.length]);

  async function share() {
    setSharing(true); setNotice('');
    try {
      const response = await api<{ posted: boolean; text: string; reason?: string }>('/share', { day });
      if (response.posted) { setShared(true); setNotice('✓ Posted to Reddit comments! Close this popup to view it below the post.'); }
      else { setCard(response.text); try { await navigator.clipboard.writeText(response.text); setNotice('Score card copied. ' + (response.reason ?? '')); } catch { setNotice('Select and copy your score card below. ' + (response.reason ?? '')); } }
    } catch (error) {
      const msg = message(error);
      if (msg.includes('already been posted')) { setShared(true); setNotice('✓ Already posted to Reddit comments! Close this popup to view it below.'); }
      else setNotice(msg);
    } finally { setSharing(false); }
  }

  return <div className="round fullscreen-stage">
    <div className="battle-hud">
      <div className="belt-strip" aria-label="Chosen weapons">
        {belt.length > 0 ? belt.map((id, i) => {
          const used = usedSlots.includes(i);
          const active = !armoryOpen && !used && i === activeSlot;
          return <button key={`${id}-${i}`} className={`belt-pill ${active ? 'active' : ''} ${used ? 'used' : ''}`} disabled={armoryOpen || used || status.phase !== 'aim' || !!result} onClick={() => setSelectedSlot(i)} aria-pressed={active} aria-label={`Slot ${i + 1}: ${AMMO[id].name}, $${AMMO[id].cost}`}>
            <img src={`/assets/ammo-${id}.png`} alt="" />
            <span><b>{AMMO[id].name}</b><small>{used ? 'Fired' : AMMO[id].short}</small></span>
          </button>;
        }) : <span className="belt-placeholder">No weapons loaded · pick 1–3 bombs to start</span>}
      </div>
      <div className="battle-meta">
        <span><b>{status.remaining}</b>/{siege.totalGuards} guards <span className="mutator-label">· {castle.mutator}</span></span>
        <div className="battle-meta-actions">
          {armoryOpen && peeking ? (
            <button className="primary compact-button" onClick={() => setPeeking(false)}>← Back to weapon picker</button>
          ) : (
            <button className="secondary compact-button" onClick={changeWeapons}>⚔ Weapons</button>
          )}
          <button className="text-button" onClick={() => setInspect(!inspect)} disabled={status.phase === 'flight'}>{inspect ? 'Full view' : 'Inspect'}</button>
        </div>
      </div>
    </div>

    <div className="stage-viewport">
      <div className="battle-wrap">
        <Field siege={siege} angle={angle} power={power} ammo={status.phase === 'flight' ? flyingAmmo : current} canAim={canFire} inspect={inspect} onAim={(a, p) => { setAngle(a); setPower(p); }} onFire={fire} onStatus={handleStatus} onComplete={finished => void complete(finished)} speed={fast ? 2 : 1} />
        {!armoryOpen && status.shots === 0 && status.phase === 'aim' && !result && !inspect && canFire && <div className="aim-note aim-whisper">Drag catapult to aim · release to fire</div>}
        {!armoryOpen && status.phase === 'flight' && status.ability && <div className="ability-prompt" role="status">TAP ANYWHERE TO {AMMO[flyingAmmo].action}!</div>}
        {!armoryOpen && status.phase === 'flight' && status.combos.length > 0 && <div className="combo-banner" aria-live="polite">{status.combos.at(-1)}</div>}
        {result && <div className="result-veil"><section className="result-card" aria-label="Siege result" aria-live="polite">
          <div className="result-stars">{stars(result.stars)}</div>
          <p className="eyebrow">{verify ? 'BLUEPRINT TEST' : result.cleared ? 'THE CROWN HAS FALLEN' : 'A LITTLE MORE CHAOS'}</p>
          <h2>{result.cleared ? result.spent <= 40 ? `A $${result.spent} masterpiece.` : 'Beautifully toppled.' : 'Still standing. For now.'}</h2>
          <p>{result.cleared ? `${result.shots} shot${result.shots > 1 ? 's' : ''} · $${result.spent} spent · ${result.destruction}% rubble` : `${result.guards} of ${result.totalGuards} guards toppled. Try another angle or change weapons.`}</p>
          {result.cleared && <div className="score-number">{result.score.toLocaleString()} <small>pts</small></div>}
          {!!result.combos.length && <div className="result-combos">{result.combos.join(' · ')}</div>}
          {saved && result.cleared && <p className="personal-record">{!baseline ? 'First clear. Can you make it cheaper?' : result.score > baseline.result.score ? `New personal best · +${result.score - baseline.result.score} pts` : `Your best stands at $${baseline.result.spent} · ${baseline.result.score.toLocaleString()} pts`}</p>}
          <p className="save-status">{verify ? result.cleared ? 'Verified locally. You can publish this blueprint.' : 'Clear the castle to prove your blueprint.' : pending ? 'Checking your replay…' : saved ? mode === 'practice' ? 'Practice score checked · saved for this local session' : `Replay verified${saved.rank ? ` · rank #${saved.rank}` : ''}` : !result.cleared && siege.phase !== 'complete' ? 'Out of brought weapons · change weapons or retry' : 'Score not saved'}</p>
          {error && <div className="error" role="alert">{error} {!pending && <button className="text-button" onClick={() => void save(siege)}>Retry save</button>}</div>}
          {unlockedTitle && <p className="milestone-unlock">🏆 Rank unlocked: {unlockedTitle.icon} {unlockedTitle.title} ({unlockedTitle.stars}★)</p>}
          {saved?.flair && <p className="flair">New flair: {saved.flair}</p>}
          <div className="result-actions">
            {result.cleared && !verify && !customId && nextDay && onSelectDay && <button className="primary" onClick={() => onSelectDay(nextDay.day)}>{nextDay.number > 0 ? `Next siege (#${nextDay.number}) →` : 'Next castle →'}</button>}
            <button className={result.cleared && nextDay ? 'secondary' : 'primary'} onClick={() => freshSiege(false)}>Retry loadout</button>
            <button className="secondary" onClick={changeWeapons}>Change weapons</button>
            {verify && onExitVerify && <button className="secondary" onClick={onExitVerify}>{result.cleared ? 'Use verified blueprint' : 'Back to blueprint'}</button>}
            {!verify && onLeaderboard && <button className="secondary" onClick={onLeaderboard}>Hall of fame</button>}
          </div>
          {result.cleared && !customId && !verify && saved && (shared ? <p className="share-done" role="status">✓ Posted to Reddit comments</p> : <button className="text-button share-button" disabled={sharing} onClick={() => void share()}>{sharing ? 'Sharing…' : mode === 'practice' ? 'Copy score card' : 'Post spoiler-free card'}</button>)}
          {notice && <p className="notice" role="status">{notice}</p>}{card && <textarea className="score-card-text" aria-label="Spoiler-free score card" value={card} readOnly onFocus={e => e.currentTarget.select()} />}
        </section></div>}
      </div>
    </div>

    <div className="aim-controls">
      <label>Angle <strong>{Math.abs(angle).toFixed(1)}°</strong><input aria-label="Launch angle" type="range" min="8" max="80" step="0.1" value={-angle} disabled={armoryOpen || status.phase !== 'aim' || !!result} onChange={e => setAngle(-Number(e.target.value))} /></label>
      <label>Power <strong>{Math.round(power * 100)}%</strong><input aria-label="Launch power" type="range" min="0" max="100" step="1" value={Math.round(power * 100)} disabled={armoryOpen || status.phase !== 'aim' || !!result} onChange={e => setPower(Number(e.target.value) / 100)} /></label>
      <div className="aim-actions">
        {status.phase === 'flight' ? (
          <>
            <button className="primary inline-launch ability" disabled={!status.ability} onClick={() => siege.activate()}>{status.ability ? `Tap to ${AMMO[flyingAmmo].action.toLowerCase()}` : 'In flight…'}</button>
            <button className="secondary" onClick={() => setFast(!fast)}>{fast ? '1×' : '2×'}</button>
          </>
        ) : (
          <button className="primary inline-launch" disabled={!canFire} onClick={() => fire()}>Launch {AMMO[current].name}</button>
        )}
        <button className="icon-button" aria-label="Restart siege" disabled={armoryOpen} onClick={() => freshSiege(false)}>↻</button>
      </div>
    </div>

    {armoryOpen && !peeking && (
      <div className="armory-overlay" role="dialog" aria-modal="true" aria-label="Weapon selection">
        <section className="armory-modal">
          <div className="armory-banner">
            <div>
              <div className="eyebrow">
                {rank ? `${rank.icon} ${rank.title.toUpperCase()} · ` : ''}{campaign ? `CAMPAIGN ${campaign.cleared}/${campaign.total} · ★ ${campaign.stars}/${campaign.maxStars}` : 'WAR CHEST'} · {castle.mutator.toUpperCase()}
              </div>
              <h2>{castle.title}</h2>
              <p className="panel-hint">{castle.subtitle}</p>
            </div>
            <div className="armory-banner-actions">
              {campaign && onOpenMap && <button className="banner-button" onClick={onOpenMap}>Map {campaign.cleared}/{campaign.total}</button>}
              <button className="banner-button" onClick={() => setPeeking(true)}>👁 Scout castle</button>
            </div>
          </div>

          <div className="armory-body">
            <div className="armory-tray-row">
              <div className="armory-budget">
                <span>War chest budget</span>
                <strong>${beltCost}<small> / ${castle.budget}</small></strong>
                <div className="budget-track"><span style={{ width: `${beltCost / castle.budget * 100}%` }} /></div>
              </div>
              <div className="loadout-queue" aria-label="Selected weapons">
                {Array.from({ length: 3 }, (_, i) => {
                  const id = belt[i];
                  return <button key={i} className={`shot-slot ${id ? 'filled' : ''}`} disabled={!id} onClick={() => removeWeapon(i)} aria-label={id ? `Remove slot ${i + 1}: ${AMMO[id].name}` : `Empty slot ${i + 1}`}>
                    <span>{i + 1}</span>
                    {id ? <><img src={`/assets/ammo-${id}.png`} alt={AMMO[id].name} /><i>×</i></> : <b>+</b>}
                  </button>;
                })}
              </div>
            </div>

            <div className="armory-grid" aria-label="Available weapons">
              {AMMO_IDS.map(id => {
                const disabled = belt.length >= 3 || AMMO[id].cost > armoryRemaining;
                return <button key={id} className="ammo-card" onClick={() => addWeapon(id)} disabled={disabled} aria-label={`${AMMO[id].name}, $${AMMO[id].cost}, ${AMMO[id].short}`}>
                  <img src={`/assets/ammo-${id}.png`} alt="" />
                  <span><strong>{AMMO[id].name}</strong><small>{AMMO[id].short}</small></span>
                  <b>${AMMO[id].cost}</b>
                </button>;
              })}
            </div>

            <div className="armory-footer">
              <div className="armory-presets">
                {PRESETS.filter(p => p.cost <= castle.budget).map(preset => (
                  <button key={preset.label} className="secondary" onClick={() => setBelt(preset.belt)}>{preset.label}</button>
                ))}
                {belt.length > 0 && <button className="text-button" onClick={() => setBelt([])}>Clear</button>}
              </div>
              <button className="primary start-siege-button" disabled={!belt.length} onClick={startSiege}>
                {belt.length ? `Start siege · ${belt.length} shot${belt.length > 1 ? 's' : ''} ($${beltCost})` : 'Pick 1–3 weapons to start'}
              </button>
            </div>
          </div>
        </section>
      </div>
    )}
  </div>;
}

export function Replay({ saved, castle, onClose }: { saved: SavedRun; castle: Castle; onClose: () => void }) {
  const [siege, setSiege] = useState(() => new Siege(castle)); const [paused, setPaused] = useState(false), [done, setDone] = useState(false), [fast, setFast] = useState(false);
  useEffect(() => () => siege.dispose(), [siege]);
  const advance = useCallback(() => { if (siege.phase === 'aim' && siege.shots.length < saved.run.shots.length) { const next = saved.run.shots[siege.shots.length]; if (next) siege.fire(next); } }, [saved.run.shots, siege]);
  useEffect(() => { advance(); }, [advance]);
  return <Dialog title={`A siege by ${saved.username}`} onClose={onClose} wide><p className="muted">${saved.result.spent} · {saved.result.score.toLocaleString()} pts · {stars(saved.result.stars)} · Verified input replay</p><Field siege={siege} angle={-12} power={0.8} ammo={siege.shots.at(-1)?.ammo ?? 'iron'} inspect={false} canAim={false} paused={paused} speed={fast ? 2 : 1} replay onStatus={advance} onComplete={() => setDone(true)} /><div className="modal-actions"><button className="secondary" onClick={() => setPaused(!paused)} disabled={done}>{paused ? 'Play replay' : 'Pause replay'}</button><button className="secondary" onClick={() => setFast(!fast)}>{fast ? '1× speed' : '2× speed'}</button>{done && <button className="primary" onClick={() => { setSiege(new Siege(castle)); setDone(false); setPaused(false); }}>Watch again</button>}</div><p role="status">{done ? 'Replay complete. Your turn to find a cheaper way.' : 'Watch the angle, timing and chain reaction.'}</p></Dialog>;
}

type Community = { id: string; castle: Castle; author: string; at: number; votes: number; hasVoted: boolean };
const tools: { label: string; kind: Kind | 'erase'; w: number; h: number }[] = [{ label: 'Wood post', kind: 'wood', w: 20, h: 80 }, { label: 'Wood beam', kind: 'wood', w: 120, h: 20 }, { label: 'Stone', kind: 'stone', w: 80, h: 40 }, { label: 'Glass', kind: 'glass', w: 80, h: 20 }, { label: 'Steel', kind: 'steel', w: 120, h: 20 }, { label: 'TNT', kind: 'tnt', w: 28, h: 40 }, { label: 'Oil', kind: 'oil', w: 28, h: 40 }, { label: 'Guard', kind: 'guard', w: 32, h: 40 }, { label: 'Armor', kind: 'armored', w: 32, h: 40 }, { label: 'Sapper', kind: 'sapper', w: 32, h: 40 }, { label: 'Erase', kind: 'erase', w: 20, h: 20 }];
export function Workshop({ onClose, onPlay, mode }: { onClose: () => void; onPlay: (castle: Community) => void; mode: Bootstrap['mode'] }) {
  const [tab, setTab] = useState<'browse' | 'build'>('browse'), [levels, setLevels] = useState<Community[]>([]), [error, setError] = useState(''), [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Castle>(() => ({ ...dailyCastle('2026-11-26'), id: 'workshop', title: 'My mischievous keep', budget: 100, wind: 0, gravity: 1, mutator: 'Clear skies', background: 'sunny-valley' }));
  const [tool, setTool] = useState(tools[0]!), [testing, setTesting] = useState(false), [proof, setProof] = useState<Run | null>(null), [publishing, setPublishing] = useState(false);
  const [preview, setPreview] = useState(() => new Siege(draft, false));
  useEffect(() => () => preview.dispose(), [preview]);
  useEffect(() => { let current = true; void api<Community[]>('/community').then(data => { if (current) setLevels(data); }).catch(e => { if (current) setError(message(e)); }).finally(() => { if (current) setLoading(false); }); return () => { current = false; }; }, []);
  function edit(next: Castle) { setDraft(next); setProof(null); setError(''); setPreview(new Siege(next, false)); }
  function place(point: Point) {
    if (point.x < 480 || point.x > 1020 || point.y < 100 || point.y > 520) return;
    let pieces: Piece[];
    if (tool.kind === 'erase') { const target = [...draft.pieces].reverse().find(p => Math.abs(p.x - point.x) <= p.w / 2 + 6 && Math.abs(p.y - point.y) <= p.h / 2 + 6); pieces = draft.pieces.filter(p => p !== target); }
    else { if (draft.pieces.length >= 40) { setError('40 pieces is the limit.'); return; } pieces = [...draft.pieces, { id: `p-${crypto.randomUUID().slice(0, 12)}`, kind: tool.kind, x: Math.min(1000, Math.max(480, Math.round(point.x / 20) * 20)), y: Math.min(520 - tool.h / 2, Math.round(point.y / 20) * 20), w: tool.w, h: tool.h, angle: 0 }]; }
    edit({ ...draft, pieces });
  }
  async function publish() { if (!proof) return; setPublishing(true); setError(''); try { const result = await api<{ id: string; castle: Castle }>('/community', { castle: draft, run: proof }); setLevels(old => [{ ...result, author: 'You', at: Date.now(), votes: 0, hasVoted: false }, ...old]); setTab('browse'); setTesting(false); setProof(null); } catch (e) { setError(message(e)); } finally { setPublishing(false); } }
  return <Dialog title="The architect’s workshop" onClose={onClose} wide><div className="tabs"><button className={tab === 'browse' ? 'active' : ''} onClick={() => setTab('browse')}>Community castles</button><button className={tab === 'build' ? 'active' : ''} onClick={() => setTab('build')}>Build a castle</button></div>
    {error && <p className="error" role="alert">{error}</p>}{mode === 'practice' && <p className="practice-note">Local workshop · creations stay in this server session.</p>}
    {tab === 'browse' ? <div className="community-list">{loading ? <p>Opening the castle gates…</p> : !levels.length ? <div className="empty-state"><h3>A kingdom waiting for its first architect.</h3><p>Build a stable castle, prove it can be beaten, then challenge the community.</p><button className="primary" onClick={() => setTab('build')}>Build the first castle</button></div> : levels.map(level => <article className="community-card" key={level.id}><div><h3>{level.castle.title}</h3><p>by {level.author} · {level.castle.pieces.length} pieces</p></div><button className="secondary" disabled={level.hasVoted} onClick={() => { void api<{ votes: number; hasVoted: boolean }>(`/community/${level.id}/vote`, {}).then(vote => setLevels(old => old.map(item => item.id === level.id ? { ...item, ...vote } : item))).catch(e => setError(message(e))); }} aria-label={`Upvote ${level.castle.title}`}>↑ {level.votes}</button><button className="primary" onClick={() => onPlay(level)}>Play castle</button></article>)}</div> : <>
      <label className="title-input">Castle name<input value={draft.title} maxLength={48} onChange={e => { setDraft(old => ({ ...old, title: e.target.value })); setProof(null); }} disabled={testing}/></label>
      {testing ? <><button className="text-button" onClick={() => setTesting(false)}>Back to blueprint</button><Round key={JSON.stringify(draft)} castle={draft} day={dayKey()} mode={mode} verify onProof={setProof} onExitVerify={() => setTesting(false)}/></> : <><p className="muted">Choose a piece, then click the grid. Supports touch the ground at the bottom. A castle must stand on its own and be beaten before publishing.</p><div className="builder-tools">{tools.map(item => <button key={item.label} className={tool.label === item.label ? 'active' : ''} onClick={() => setTool(item)}>{item.label}</button>)}</div><Field siege={preview} angle={-12} power={0.8} ammo="iron" inspect={false} canAim={false} editor onPlace={place}/><div className="modal-actions"><button className="secondary" onClick={() => edit({ ...draft, pieces: draft.pieces.slice(0, -1) })} disabled={!draft.pieces.length}>Undo last piece</button><button className="secondary" onClick={() => edit({ ...draft, pieces: [] })}>Clear blueprint</button><span>{draft.pieces.length}/40 pieces</span><button className="primary" onClick={() => { try { const valid = parseCastle(draft); const check = new Siege(valid); const unstable = check.unstable; check.dispose(); if (unstable) throw new Error('A guard falls before the first shot. Strengthen the supports.'); setDraft(valid); setTesting(true); setError(''); } catch (e) { setError(message(e)); } }}>Test your castle</button></div></>}
      {proof && <div className="publish-bar"><p>Clear verified. Your blueprint is ready to challenge others.</p><button className="primary" disabled={publishing} onClick={() => void publish()}>{publishing ? 'Checking and saving…' : mode === 'practice' ? 'Save practice castle' : 'Publish community castle'}</button></div>}
    </>}
  </Dialog>;
}

export function App() {
  const [data, setData] = useState<Bootstrap | null>(null), [error, setError] = useState(''), [custom, setCustom] = useState<Community | null>(null);
  const [modal, setModal] = useState<'archive' | 'leaderboard' | 'workshop' | null>(null), [board, setBoard] = useState<Ranking[]>([]), [boardLoading, setBoardLoading] = useState(false), [boardError, setBoardError] = useState('');
  const [replay, setReplay] = useState<SavedRun | null>(null), [muted, setMuted] = useState(sound.isMuted());
  async function load(day?: string, challenge?: string) { setError(''); try { const query = new URLSearchParams(); if (day) query.set('day', day); if (challenge) query.set('challenge', challenge); const bootstrap = await api<Bootstrap>('/bootstrap?' + query); setData(bootstrap); setCustom(null); if (bootstrap.mode === 'practice') { const url = new URL(document.URL); url.searchParams.delete('challenge'); if (bootstrap.challenge) url.searchParams.set('challenge', bootstrap.challenge); history.replaceState(null, '', url); } } catch (e) { setError(message(e)); } }
  useEffect(() => { let active = true; const challenge = new URL(document.URL).searchParams.get('challenge'); void api<Bootstrap>('/bootstrap' + (challenge ? '?challenge=' + encodeURIComponent(challenge) : '')).then(bootstrap => { if (active) setData(bootstrap); }).catch(e => { if (active) setError(message(e)); }); return () => { active = false; }; }, []);
  const close = useCallback(() => setModal(null), []), closeReplay = useCallback(() => setReplay(null), []);
  const castle = custom?.castle ?? data?.castle;
  const progress = data?.progress ?? [];
  const clearedCount = progress.filter(item => item.cleared).length;
  const totalStars = progress.reduce((sum, item) => sum + item.stars, 0);
  const maxStars = Math.max(progress.length * 3, 21);
  const campaign = progress.length ? { cleared: clearedCount, total: progress.length, stars: totalStars, maxStars } : undefined;
  const activeRank = currentMilestone(totalStars);
  const nextDay = data ? (progress.find(item => !item.cleared && item.day > data.day) ?? [...progress].reverse().find(item => !item.cleared && item.day !== data.day) ?? null) : null;
  function openBoard() { if (!data) return; setModal('leaderboard'); setBoardLoading(true); setBoardError(''); void api<{ leaderboard: Ranking[] }>(`/board?day=${data.day}${custom ? '&customId=' + custom.id : data.challenge ? '&challenge=' + data.challenge : ''}`).then(response => setBoard(response.leaderboard)).catch(e => setBoardError(message(e))).finally(() => setBoardLoading(false)); }
  async function watch(entry: Ranking) { if (!data) return; setBoardError(''); try { const run = await api<SavedRun>(`/replay/${data.day}/${entry.userId}${custom ? '?customId=' + custom.id : data.challenge ? '?challenge=' + data.challenge : ''}`); if (run.run.version !== VERSION) throw new Error('This replay uses an older physics version.'); setModal(null); setReplay(run); } catch (e) { setBoardError(message(e)); } }
  return <div className="app fullscreen-app">
    <header className="site-header">
      <div className="brand">
        <img src="/assets/ammo-iron.png" alt="" />
        <div className="brand-copy">
          <h1>Topple<span>Daily</span><i>.</i></h1>
          {data && castle && <div className="header-level">
            <span className="daily-badge">{custom ? 'COMMUNITY' : `DAILY SIEGE #${data.number}`}</span>
            <strong>{castle.title}</strong>
            {data.streak > 0 && <span className="streak-chip">🔥 {data.streak}</span>}
          </div>}
        </div>
      </div>
      <nav aria-label="Game navigation">
        {custom && <button className="secondary compact-button" onClick={() => setCustom(null)}>Daily</button>}
        <button className="campaign-pill" aria-label="Archive · Siege campaign map" onClick={() => setModal('archive')}>
          <b>{activeRank ? `${activeRank.icon} ` : ''}{clearedCount}/{progress.length || 7}</b>
          <span className="campaign-stars">★ {totalStars}/{maxStars}</span>
        </button>
        <button aria-label="Hall of fame" onClick={openBoard}>♜ <span>Ranks</span></button>
        <button aria-label="Workshop" onClick={() => setModal('workshop')}>⚒ <span>Build</span></button>
        <button aria-label={muted ? 'Enable sound' : 'Mute sound'} onClick={() => setMuted(sound.toggleMute())}>{muted ? '♫ Off' : '♫ On'}</button>
      </nav>
    </header>
    {error ? <main className="loading-screen" role="alert"><h2>The drawbridge is stuck.</h2><p>{error}</p><button className="primary" onClick={() => void load()}>Try again</button></main> : !data || !castle ? <main className="loading-screen" role="status">Preparing today’s siege…</main> : <main className="stage-main">
      <Round key={VERSION + (custom?.id ?? data.challenge ?? data.day)} castle={castle} day={data.day} best={data.player?.best?.run.version === VERSION ? data.player.best : null} {...(custom ? { customId: custom.id } : {})} mode={data.mode} {...(campaign ? { campaign } : {})} nextDay={nextDay} onSelectDay={day => void load(day)} onOpenMap={() => setModal('archive')} onSaved={saved => { if (!custom) setData(old => old ? { ...old, player: saved.player, leaderboard: saved.leaderboard, streak: saved.streak, progress: saved.progress } : old); }} onLeaderboard={openBoard}/>
    </main>}
    {modal === 'archive' && data && <Dialog title="Seven days of good trouble" onClose={close} wide>
      <div className="campaign-summary">
        <div>
          <strong>{activeRank ? `${activeRank.icon} ${activeRank.title} · ` : ''}{clearedCount} of {progress.length || 7} castles toppled</strong>
          <span>★ {totalStars} / {maxStars} stars · 7 distinct castle blueprints · resets 00:00 UTC</span>
        </div>
        <div className="campaign-bar"><span style={{ width: `${Math.min(100, (totalStars / maxStars) * 100)}%` }} /></div>
        <div className="milestone-track" aria-label="Star milestone unlocks">
          {MILESTONES.map(milestone => {
            const unlocked = totalStars >= milestone.stars;
            return <div key={milestone.stars} className={`milestone-chip ${unlocked ? 'unlocked' : ''}`}>
              <b>{unlocked ? milestone.icon : '🔒'} {milestone.stars}★</b>
              <span>{milestone.title}</span>
            </div>;
          })}
        </div>
      </div>
      <div className="campaign-grid">{progress.map(item => {
        const currentDay = item.day === data.day && !custom;
        const isToday = item.day === data.today;
        return <button key={item.day} className={`campaign-card ${item.cleared ? 'cleared' : ''} ${currentDay ? 'current' : ''}`} onClick={() => { close(); void load(item.day); }}>
          <div className="campaign-card-top">
            <span className="campaign-stage-num">{item.number > 0 ? `SIEGE #${item.number}` : 'ARCHIVE'} · <em>{castleArchetype(item.day)}</em></span>
            {isToday ? <em className="today-tag">TODAY</em> : <span className="campaign-date">{item.day.slice(5)}</span>}
          </div>
          <strong>{item.title}</strong>
          <div className="campaign-card-bottom">
            <span className={`card-stars ${item.cleared ? 'lit' : ''}`}>{stars(item.stars)}</span>
            <span className="card-meta">{item.cleared && item.spent !== null ? `$${item.spent} best` : 'Not cleared'}</span>
            <i>{currentDay ? 'Playing' : item.cleared ? 'Play again' : 'Play'}</i>
          </div>
        </button>;
      })}</div>
    </Dialog>}
    {modal === 'leaderboard' && data && <Dialog title="The hall of fame" onClose={close}><p className="muted">{castle?.title} · verified clears, ranked by score.</p>{boardError && <p className="error" role="alert">{boardError}</p>}{boardLoading ? <p>Checking the royal records…</p> : !board.length ? <div className="empty-state"><h3>The crown is unclaimed.</h3><p>Complete this castle to write the first score.</p></div> : <ol className="leaderboard">{board.map((entry, i) => <li key={entry.userId}><b>{i + 1}</b><div><strong>{entry.username}</strong><span>${entry.spent} · {entry.shots} shot{entry.shots > 1 ? 's' : ''} · {stars(entry.stars)}</span></div><strong>{entry.score.toLocaleString()}</strong><button className="secondary" aria-label={`Watch ${entry.username}'s replay`} onClick={() => void watch(entry)}>▶ Replay</button></li>)}</ol>}</Dialog>}
    {modal === 'workshop' && data && <Workshop onClose={close} mode={data.mode} onPlay={level => { setCustom(level); close(); }}/>}
    {replay && castle && <Replay saved={replay} castle={castle} onClose={closeReplay}/>}
  </div>;
}
const root = document.getElementById('root'); if (root) createRoot(root).render(<App/>);
