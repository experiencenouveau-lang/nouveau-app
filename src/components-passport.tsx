import { useEffect, useRef, useState } from 'preact/hooks';
import { Book, getPhoto, savePhoto } from './lib/db';
import { trackEvent } from './lib/track';
import { Member } from './lib/member';
import { chapterFor } from './lib/clubapi';

/** Short, stable passport number derived from the private member key (FNV-1a), never the key itself. */
export function passportNo(key: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return 'NV' + String(h % 1000000).padStart(6, '0');
}

/** Makes a small passport photo: 3:4, 300×400 JPEG, cropped from the centre (slightly high, where faces usually are). */
export async function makePassportPhoto(file: File): Promise<string> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const W = 300, H = 400, target = W / H;
  let sw = bmp.width, sh = bmp.height, sx = 0, sy = 0;
  if (sw / sh > target) { sw = Math.round(sh * target); sx = Math.round((bmp.width - sw) / 2); }
  else { sh = Math.round(sw / target); sy = Math.round((bmp.height - sh) * 0.3); }
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d')!; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, W, H);
  bmp.close?.();
  let q = 0.82, url = c.toDataURL('image/jpeg', q);
  while (url.length > 60000 && q > 0.5) { q -= 0.08; url = c.toDataURL('image/jpeg', q); }   // keep it light for syncing
  return url;
}

export function usePhoto() {
  const [p, setP] = useState('');
  useEffect(() => {
    const load = () => getPhoto().then((x) => setP(x.data));
    load(); window.addEventListener('nv:photo', load);
    return () => window.removeEventListener('nv:photo', load);
  }, []);
  return p;
}

/** The photo box: the silhouette until the member adds a picture; tap to add, change or remove. */
function PhotoBox({ editable }: { editable: boolean }) {
  const photo = usePhoto();
  const input = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function pick(f?: File) {
    if (!f) return;
    setBusy(true); setErr('');
    try { await savePhoto(await makePassportPhoto(f)); trackEvent('photo_added'); }
    catch { setErr("That picture couldn't be used. Try a JPEG or PNG photo."); }
    setBusy(false);
  }
  const inner = photo
    ? <img src={photo} alt="Passport photo" />
    : (
      <svg viewBox="0 0 90 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <circle cx="45" cy="46" r="19" />
        <path d="M8 120 C 8 92, 24 76, 45 76 S 82 92, 82 120 Z" />
      </svg>
    );
  if (!editable) return <div class="pp-photo">{inner}</div>;
  return (
    <div class="pp-photo-wrap">
      <button type="button" class={`pp-photo pp-photo-btn${photo ? ' has-photo' : ''}`} aria-label={photo ? 'Change or remove your passport photo' : 'Add a passport photo'}
        disabled={busy} onClick={() => (photo ? setMenu(!menu) : input.current?.click())}>
        {inner}
        {!photo && <span class="pp-add" aria-hidden="true">{busy ? '…' : '+'}</span>}
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { pick((e.target as HTMLInputElement).files?.[0]); (e.target as HTMLInputElement).value = ''; }} />
      {menu && (
        <div class="pp-menu" role="menu">
          <button role="menuitem" onClick={() => { setMenu(false); input.current?.click(); }}>Change photo</button>
          <button role="menuitem" onClick={() => { setMenu(false); savePhoto(''); trackEvent('photo_removed'); }}>Remove photo</button>
        </div>
      )}
      {err && <p class="pp-err" role="status">{err}</p>}
    </div>
  );
}

const fmt = (iso?: string) => { const d = iso ? new Date(iso) : null; return d && !isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase() : '—'; };
const mrzText = (s: string) => s.toUpperCase().normalize('NFD').replace(/[^A-Z0-9]/g, '<');
const pad = (s: string, n: number) => (s + '<'.repeat(n)).slice(0, n);

export function booksRead(books: Book[] | null) {
  // A book counts once it has been finished at least once, so a reread never lowers the total.
  const finishes = (b: Book) => [...(b.pastFinishes ?? []), ...(b.finishedAt ? [b.finishedAt] : [])];
  const done = (books ?? []).filter((b) => finishes(b).length > 0);
  const year = new Date().getFullYear();
  return { total: done.length, thisYear: done.filter((b) => finishes(b).some((t) => new Date(t).getFullYear() === year)).length };
}

/** Reader's passport: the member's data page, styled like a passport biodata page. */
/** Hand-drawn orange underline, traced from the owner's own pen stroke (tapered ends). */
const STROKE = "M3.1 61.3 L5.9 60.7 L9.3 59.9 L13.3 59.0 L17.9 57.9 L22.8 56.7 L28.0 55.4 L33.4 54.1 L39.0 52.8 L44.5 51.4 L50.0 50.1 L55.3 48.8 L60.4 47.5 L65.3 46.3 L70.1 45.1 L75.0 43.9 L79.9 42.7 L84.8 41.5 L89.7 40.3 L94.6 39.1 L99.7 37.9 L104.7 36.7 L109.9 35.5 L115.1 34.4 L120.5 33.2 L126.0 32.1 L131.7 31.0 L137.5 29.9 L143.4 28.8 L149.4 27.7 L155.5 26.6 L161.5 25.5 L167.5 24.5 L173.4 23.5 L179.2 22.5 L184.9 21.6 L190.4 20.7 L195.8 19.9 L201.3 19.1 L206.7 18.3 L212.0 17.5 L217.3 16.8 L222.5 16.1 L227.6 15.5 L232.5 14.9 L237.3 14.3 L241.8 13.8 L246.2 13.2 L250.3 12.8 L254.2 12.3 L258.0 11.9 L261.5 11.5 L264.9 11.2 L268.2 10.9 L271.2 10.6 L274.1 10.4 L276.9 10.2 L279.4 10.0 L281.8 9.8 L284.0 9.7 L286.1 9.7 L287.9 9.6 L289.5 9.7 L291.0 9.7 L292.2 9.8 L293.3 9.9 L294.1 10.0 L294.8 10.2 L295.3 10.3 L295.7 10.5 L295.9 10.6 L295.9 10.6 L295.9 10.5 L295.7 10.2 L295.6 9.5 L295.7 9.0 L295.8 8.8 L295.7 8.9 L295.4 9.2 L294.9 9.6 L294.3 10.1 L293.5 10.7 L292.6 11.3 L291.6 12.1 L290.5 12.9 L289.2 13.9 L287.6 15.0 L285.9 16.2 L283.9 17.6 L281.9 19.0 L279.7 20.4 L277.6 21.9 L275.5 23.3 L273.5 24.7 L271.7 25.9 L270.0 27.1 L268.7 28.0 L267.5 28.9 L266.3 29.6 L265.3 30.3 L264.3 30.9 L263.3 31.5 L262.5 32.1 L261.8 32.6 L261.1 33.1 L260.5 33.6 L259.8 34.5 L259.6 36.2 L260.5 37.7 L261.5 38.3 L262.4 38.5 L263.2 38.6 L264.0 38.6 L265.0 38.5 L266.0 38.4 L267.2 38.2 L268.6 38.0 L270.1 37.8 L271.9 37.6 L273.9 37.4 L276.2 37.1 L278.8 36.9 L281.6 36.6 L284.7 36.3 L288.0 35.9 L291.6 35.6 L295.3 35.2 L299.2 34.8 L303.2 34.3 L307.3 33.9 L311.5 33.5 L315.8 33.0 L320.1 32.6 L324.8 32.1 L329.9 31.6 L335.4 31.1 L341.1 30.5 L347.0 29.9 L352.8 29.3 L358.5 28.7 L363.9 28.2 L368.9 27.6 L373.3 27.1 L377.1 26.7 L380.0 26.3 L380.0 25.7 L377.0 25.8 L373.2 26.0 L368.8 26.2 L363.8 26.5 L358.4 26.8 L352.7 27.2 L346.8 27.6 L340.9 28.0 L335.2 28.3 L329.6 28.7 L324.5 29.1 L319.9 29.4 L315.5 29.7 L311.2 30.0 L307.0 30.4 L302.9 30.7 L298.8 31.0 L294.9 31.3 L291.2 31.6 L287.7 31.9 L284.3 32.2 L281.2 32.4 L278.4 32.7 L275.8 32.9 L273.5 33.1 L271.4 33.2 L269.6 33.4 L268.0 33.6 L266.7 33.8 L265.5 33.9 L264.5 34.0 L263.8 34.0 L263.3 34.0 L263.0 34.0 L263.1 34.0 L263.5 34.3 L264.1 35.3 L264.0 36.5 L263.8 36.8 L264.0 36.6 L264.4 36.3 L265.0 35.9 L265.8 35.5 L266.7 34.9 L267.7 34.3 L268.9 33.6 L270.1 32.8 L271.3 32.0 L272.7 31.0 L274.4 29.9 L276.2 28.7 L278.2 27.4 L280.3 26.0 L282.5 24.6 L284.7 23.1 L286.7 21.7 L288.7 20.4 L290.6 19.2 L292.2 18.0 L293.5 17.1 L294.6 16.2 L295.6 15.5 L296.6 14.9 L297.4 14.3 L298.1 13.7 L298.8 13.2 L299.4 12.6 L300.0 11.9 L300.5 11.0 L300.8 9.8 L300.7 8.5 L300.1 7.5 L299.5 6.7 L298.8 6.2 L298.0 5.7 L297.1 5.4 L296.2 5.1 L295.1 4.8 L294.0 4.7 L292.7 4.5 L291.2 4.4 L289.7 4.3 L287.9 4.3 L285.9 4.3 L283.8 4.4 L281.5 4.5 L279.1 4.6 L276.5 4.7 L273.7 4.9 L270.8 5.2 L267.7 5.4 L264.4 5.7 L261.0 6.0 L257.4 6.4 L253.6 6.8 L249.7 7.2 L245.6 7.7 L241.2 8.2 L236.6 8.8 L231.8 9.3 L226.9 9.9 L221.8 10.6 L216.6 11.3 L211.2 12.0 L205.9 12.8 L200.5 13.6 L195.0 14.4 L189.6 15.3 L184.0 16.2 L178.3 17.2 L172.5 18.2 L166.6 19.3 L160.6 20.4 L154.5 21.5 L148.5 22.7 L142.5 23.9 L136.6 25.1 L130.7 26.3 L125.0 27.5 L119.5 28.8 L114.1 30.0 L108.9 31.2 L103.7 32.5 L98.6 33.8 L93.6 35.1 L88.7 36.5 L83.8 37.8 L78.9 39.1 L74.1 40.5 L69.3 41.8 L64.4 43.1 L59.6 44.5 L54.6 45.8 L49.3 47.3 L43.9 48.8 L38.4 50.4 L32.9 51.9 L27.5 53.4 L22.3 54.9 L17.5 56.3 L13.0 57.6 L9.0 58.8 L5.6 59.8 L2.9 60.7 Z";
const Squiggle = () => (
  <svg class="pp-squiggle" viewBox="0 0 384 66" preserveAspectRatio="none" aria-hidden="true"><path d={STROKE} /></svg>
);

export function PassportPage({ member, name, books, onUnlink, note }: { member: Member; name: string; books: Book[] | null; onUnlink: () => void; note?: string }) {
  const status = member.pioneer ? 'Pioneer' : member.status === 'member' ? 'Member' : 'Waitlist';
  const valid = member.pioneer ? 'Lifetime' : member.status === 'member' ? 'Active' : 'Pending';
  const no = passportNo(member.key);
  const chapter = chapterFor(member.city)?.city ?? 'Online';
  const { total, thisYear } = booksRead(books);
  const since = member.since?.replace(/-/g, '') ?? '';
  const mrz1 = pad(`P<NOU<<${mrzText(name)}`, 40);
  const mrz2 = pad(`${no}<${mrzText(status).slice(0, 3)}<${since}<${mrzText(chapter).slice(0, 10)}<B${String(total).padStart(3, '0')}`, 40);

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
        <PhotoBox editable={!!onUnlink} />
        <dl class="pp-fields">
          <div class="pp-wide"><dt>Name</dt><dd class="pp-name"><span>{name}<Squiggle /></span></dd></div>
          <div><dt>Status</dt><dd>{status}</dd></div>
          <div><dt>Chapter</dt><dd>{chapter}</dd></div>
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
