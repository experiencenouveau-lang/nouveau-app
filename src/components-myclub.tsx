import { useState } from 'preact/hooks';
import { MyClub, shareClub } from './lib/leagueclub';
import { Toast } from './components';

/** The member's League club: who they read with, how many are on the app, and the link to bring others in. */
export function MyClubCard({ club, onLeave }: { club: MyClub; onLeave?: () => void }) {
  const [toast, setToast] = useState('');
  const where = [club.city, club.country].filter(Boolean).join(', ');
  async function share() {
    const r = await shareClub(club);
    if (r === 'copied') setToast('Club link copied');
    else if (r === 'failed') setToast("Couldn't share. Ask your club rep for the link.");
  }
  return (
    <div class="card my-club">
      <div class="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <span class="tag">League club</span>
          <p class="h3" style={{ marginTop: 10 }}>{club.name}</p>
          <p class="small" style={{ margin: '2px 0 0' }}>
            {where}{club.joined ? `${where ? ' · ' : ''}${club.joined} on the app` : ''}
          </p>
        </div>
        <div style={{ textAlign: 'right', flex: 'none' }}>
          <p class="h3" style={{ margin: 0 }}>{club.points ?? 0}<span class="small"> pts</span></p>
          {club.title && <span class="tag" style={{ marginTop: 6 }}>{club.title}</span>}
        </div>
      </div>
      <div class="actions" style={{ justifyContent: 'flex-start', marginTop: 18 }}>
        <button class="btn btn-sm" onClick={share}>Invite club members</button>
        <a class="btn btn-sm btn-ghost" href="#/library/league">League table</a>
        {onLeave && <button class="btn btn-sm btn-ghost" onClick={onLeave}>Leave club</button>}
      </div>
      {toast && <Toast text={toast} onDone={() => setToast('')} />}
    </div>
  );
}
