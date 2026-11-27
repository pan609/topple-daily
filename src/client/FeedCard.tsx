import type { MouseEvent } from 'react';
import type { Castle, Piece } from '../shared/types.ts';
const sprite = (kind: string) => ({ wood: 'beam-wood', stone: 'block-stone', glass: 'block-glass', steel: 'beam-steel', ice: 'block-frozen', tnt: 'barrel-tnt', oil: 'barrel-oil', guard: 'guard-smug', armored: 'guard-armored', sapper: 'guard-sapper' })[kind] ?? 'block-stone';
function PieceArt({ piece }: { piece: Piece }) {
  const vertical = (piece.kind === 'wood' || piece.kind === 'steel') && piece.h > piece.w;
  const w = vertical ? piece.h : piece.w, h = vertical ? piece.w : piece.h;
  return <g transform={`translate(${piece.x} ${piece.y}) rotate(${piece.angle + (vertical ? 90 : 0)})`}><image data-kind={piece.kind} data-vertical={vertical || undefined} href={`/assets/${sprite(piece.kind)}.png`} x={-w / 2} y={-h / 2} width={w} height={h} preserveAspectRatio="none"/></g>;
}
export function FeedCard({ castle, number, onPlay }: { castle: Castle; number: number; onPlay: (event: MouseEvent<HTMLButtonElement>) => void }) {
  return <div className="splash"><div className="splash-art" style={{ backgroundImage: `url(/assets/bg-${castle.background}.webp)` }}><svg className="splash-scene" viewBox="0 0 1100 620" preserveAspectRatio="xMaxYMax meet" aria-hidden="true"><image href="/assets/catapult-base.png" x="161" y="422" width="147" height="103"/>{castle.pieces.map(piece => <PieceArt key={piece.id} piece={piece}/>)}</svg></div><section><p className="eyebrow">TOPPLE DAILY · SIEGE #{number}</p><h1>{castle.title}</h1><p>One castle. Three shots. How cheaply can you bring it down?</p><button className="primary" onClick={onPlay}>Play today’s siege</button><span>A new castle every day · No two plans alike</span></section></div>;
}
