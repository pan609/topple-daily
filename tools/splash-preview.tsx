import '../src/client/style.css';
import { createRoot } from 'react-dom/client';
import { FeedCard } from '../src/client/FeedCard.tsx';
import { dailyCastle, dayKey, dayNumber } from '../src/shared/levels.ts';
const day = dayKey(), root = document.getElementById('root');
if (root) createRoot(root).render(<FeedCard castle={dailyCastle(day)} number={dayNumber(day)} onPlay={() => undefined}/>);
