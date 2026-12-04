import { Book } from './lib/db';
import { Member } from './lib/member';

/** Short, stable passport number derived from the private member key (FNV-1a), never the key itself. */
export function passportNo(key: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return 'NV' + String(h % 1000000).padStart(6, '0');
}

const fmt = (iso?: string) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase() : '—';
const mrzText = (s: string) => s.toUpperCase().normalize('NFD').replace(/[^A-Z0-9]/g, '<');
const pad = (s: string, n: number) => (s + '<'.repeat(n)).slice(0, n);

export function booksRead(books: Book[] | null) {
  const done = (books ?? []).filter((b) => b.finishedAt);
  const year = new Date().getFullYear();
  return { total: done.length, thisYear: done.filter((b) => new Date(b.finishedAt!).getFullYear() === year).length };
}

/** Reader's passport: the member's data page, styled like a passport biodata page. */
/** Hand-drawn orange underline, in the spirit of the website's "wherever" stroke. */
const Squiggle = () => (
  <svg class="pp-squiggle" viewBox="0 0 200 18" preserveAspectRatio="none" aria-hidden="true">
    <path d="M3 11 C 28 3, 48 16, 74 9 S 122 2, 146 10 S 182 15, 197 6" />
  </svg>
);

// Name style under review: 'sans' (Outfit, the website font) or 'script' (joined cursive).
function readNameStyle(): 'sans' | 'script' {
  try { return localStorage.getItem('nv_pp_name') === 'script' ? 'script' : 'sans'; } catch { return 'sans'; }
}

export function PassportPage({ member, name, books, onUnlink, note }: { member: Member; name: string; books: Book[] | null; onUnlink: () => void; note?: string }) {
  const nameStyle = readNameStyle();
  const status = member.pioneer ? 'Pioneer' : member.status === 'member' ? 'Member' : 'Waitlist';
  const valid = member.pioneer ? 'Lifetime' : member.status === 'member' ? 'Active' : 'Pending';
  const no = passportNo(member.key);
  const { total, thisYear } = booksRead(books);
  const since = member.since?.replace(/-/g, '') ?? '';
  const mrz1 = pad(`P<NOU<<${mrzText(name)}`, 40);
  const mrz2 = pad(`${no}<${mrzText(status).slice(0, 3)}<${since}<${mrzText(member.city || 'ONLINE').slice(0, 10)}<B${String(total).padStart(3, '0')}`, 40);

  return (
    <div class="passport" aria-label="Reader's passport, data page">
      <div class="pp-head">
        <img src="brand/nouveau-wordmark-navy.svg" alt="Nouveau" class="pp-wordmark" />
        <div class="pp-headr">
          <span class="pp-title">Reader's passport</span>
          <span class="pp-meta">Type P · Code NOU · {no}</span>
        </div>
      </div>

      <div class="pp-body">
        <div class="pp-photo" aria-hidden="true">
          <svg viewBox="0 0 90 120" preserveAspectRatio="xMidYMax meet">
            <circle cx="45" cy="46" r="19" />
            <path d="M8 120 C 8 92, 24 76, 45 76 S 82 92, 82 120 Z" />
          </svg>
        </div>
        <dl class="pp-fields">
          <div class="pp-wide"><dt>Name</dt><dd class={`pp-name ${nameStyle}`}><span>{name}<Squiggle /></span></dd></div>
          <div><dt>Status</dt><dd>{status}</dd></div>
          <div><dt>Chapter</dt><dd>{member.city || 'Online'}</dd></div>
          <div><dt>Date of issue</dt><dd>{fmt(member.since)}</dd></div>
          <div><dt>Valid</dt><dd>{valid}</dd></div>
          <div><dt>Books read</dt><dd>{total}</dd></div>
          <div><dt>This year</dt><dd>{thisYear}</dd></div>
        </dl>
      </div>

      <div class="pp-sign">
        <div><span class="pp-sig">{name}</span><span class="pp-siglabel">Holder's signature</span></div>
        <button class="pp-unlink" onClick={onUnlink}>Unlink this device</button>
      </div>

      <div class="pp-mrz" aria-hidden="true"><span>{mrz1}</span><span>{mrz2}</span></div>
      {note && <p class="pp-note">{note}</p>}
    </div>
  );
}
