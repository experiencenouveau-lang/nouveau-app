import { useEffect, useState } from 'preact/hooks';
import { go } from '../lib/router';
import { shrinkPhoto } from '../lib/swappool';
import { Back } from './BookDetail';
import {
  type City, type Here, type Store, cities, claimStore, deliversText, kmText, safeLink, locate, mapsLink, nearestCity, reportStore, save, saved, sortStores, store, storesIn, telLink,
} from '../lib/stores';

const query = () => new URLSearchParams(location.hash.split('?')[1] || '');

function Verified({ long }: { long?: boolean }) {
  return <span class="tag" style={{ background: 'var(--navy)', color: '#fff', flex: 'none' }}>✓ {long ? 'Verified by Nouveau' : 'Verified'}</span>;
}

export function Stores({ sub }: { sub?: string }) {
  if (sub === 'claim') return <ClaimStore />;
  if (sub) return <StorePage id={sub} />;
  return <StoreList />;
}

function StoreList() {
  const [list, setList] = useState<City[] | null>(null);
  const [here, setHere] = useState<Here | null>(null);
  const [city, setCity] = useState<string>(saved().city || '');
  const [stores, setStores] = useState<Store[] | null>(null);
  const [online, setOnline] = useState<Store[]>([]);
  const [credit, setCredit] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState(false);

  const useLocation = async (silent = false) => {
    setNote(silent ? '' : 'Finding bookstores near you…');
    const h = await locate(); save({ asked: true, denied: h === 'denied' });
    if (h && h !== 'denied') {
      setHere(h);
      const near = list && nearestCity(h, list);
      if (near) { setCity(near.city); save({ city: near.city }); setNote(''); }
      else setNote(list ? "We don't have bookstores listed near you yet. Pick a city, or suggest a store." : '');
    } else if (!silent) setNote(h === 'denied' ? 'Location is off for this app. Pick a city instead.' : "We couldn't get your location. Pick a city instead.");
    else setNote('');
  };

  useEffect(() => { cities().then((r) => setList(r.ok ? r.cities : [])).catch(() => { setList([]); setErr(true); }); }, []);
  useEffect(() => { if (list && saved().asked && !saved().denied) useLocation(true); }, [list]);
  useEffect(() => {
    if (city) setStores(null);
    storesIn(city).then((r) => { if (city) setStores(r.ok ? r.stores : []); setOnline(r.ok ? r.online || [] : []); setCredit(r.credit || ''); })
      .catch(() => { if (city) setStores([]); setErr(true); });
  }, [city]);

  const sorted = stores ? sortStores(stores, here) : [];
  const verified = sorted.filter((s) => s.verified), others = sorted.filter((s) => !s.verified);
  const pick = (c: string) => { setCity(c); save({ city: c }); setNote(''); };

  return (
    <div class="page">
      <Back to="/" />
      <p class="eyebrow">Find a bookstore</p>
      <h1 class="h">Bookstores near you</h1>

      <div class="notice" style={{ marginTop: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p class="text" style={{ margin: 0 }}>{here && city ? `Near you, ${city}` : city ? city : 'Where are you?'}</p>
          <p class="small" style={{ margin: '2px 0 0' }}>Your location stays on your phone</p>
        </div>
        <button class="btn btn-sm btn-ghost" onClick={() => useLocation()}>{here ? 'Refresh' : 'Use my location'}</button>
      </div>
      {note && <p class="small" style={{ marginTop: 8 }} role="status">{note}</p>}

      {list && list.length > 0 && (
        <div class="chips" style={{ marginTop: 14 }} role="group" aria-label="City">
          {list.map((c) => <button class="chip" aria-pressed={c.city === city} onClick={() => pick(c.city)}>{c.city}</button>)}
        </div>
      )}
      {err && <p class="small" style={{ marginTop: 12 }}>We couldn't load bookstores. Check your connection and try again.</p>}

      {city && stores === null && <p class="small" style={{ marginTop: 20 }}>Loading…</p>}
      {city && stores && stores.length === 0 && !err && (
        <div class="empty section">
          <p class="h3">No bookstores listed in {city} yet</p>
          <p class="small" style={{ marginTop: 4 }}>{online.length ? 'The online bookstores below deliver to you. ' : ''}Know a good shop? Tell us and we'll add it.</p>
          <div class="actions" style={{ justifyContent: 'flex-start' }}><a class="btn btn-sm" href={`#/stores/claim?city=${encodeURIComponent(city)}`}>Suggest a store</a></div>
        </div>
      )}

      {verified.length > 0 && (
        <section class="section">
          <div class="section-head"><p class="h3" style={{ margin: 0 }}>Verified stores</p><span class="small">{here ? 'Nearest first' : ''}</span></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
            {verified.map((s) => (
              <div class="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <a class="h3" href={`#/stores/${s.id}`} style={{ textDecoration: 'none' }}>{s.name}</a><Verified />
                </div>
                <p class="small" style={{ margin: 0 }}>{[s.area, kmText(s.km), s.hours].filter(Boolean).join(' · ')}</p>
                {(s.bookswap || s.offer || s.pick || s.type === 'both') && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {s.type === 'both' && <span class="tag tag-muted">Delivers</span>}
                    {s.bookswap && <span class="tag tag-muted">BookSwap drop-off</span>}
                    {s.offer && <span class="tag tag-muted">Member offer</span>}
                    {s.pick && <span class="tag tag-muted">Monthly pick in stock</span>}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  <a class="btn btn-sm" style={{ flex: 1 }} href={mapsLink(s)} target="_blank" rel="noopener">Open in Maps</a>
                  <a class="btn btn-sm btn-ghost" style={{ flex: 1 }} href={`#/stores/${s.id}`}>View store</a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {others.length > 0 && (
        <section class="section">
          <div class="section-head"><p class="h3" style={{ margin: 0 }}>Other options</p><span class="small">Not yet verified</span></div>
          <div class="list" style={{ marginTop: 4 }}>
            {others.map((s) => (
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
                <a href={`#/stores/${s.id}`} style={{ flex: 1, minWidth: 0, textDecoration: 'none' }}>
                  <p class="text" style={{ margin: 0 }}>{s.name}</p>
                  <p class="small" style={{ margin: '2px 0 0' }}>{[s.area, kmText(s.km)].filter(Boolean).join(' · ')}</p>
                </a>
                <a class="btn btn-sm btn-ghost" href={mapsLink(s)} target="_blank" rel="noopener">Maps</a>
              </div>
            ))}
          </div>
        </section>
      )}

      {online.length > 0 && (
        <section class="section">
          <div class="section-head"><p class="h3" style={{ margin: 0 }}>Online bookstores</p><span class="small">{city ? `Deliver to ${city}` : 'Deliver nationwide'}</span></div>
          <div class="list" style={{ marginTop: 4 }}>
            {online.map((s) => (
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
                <a href={`#/stores/${s.id}`} style={{ flex: 1, minWidth: 0, textDecoration: 'none' }}>
                  <p class="text" style={{ margin: 0 }}>{s.name}{s.verified && <span class="tag" style={{ background: 'var(--navy)', color: '#fff', marginLeft: 8 }}>✓ Verified</span>}</p>
                  <p class="small" style={{ margin: '2px 0 0' }}>{deliversText(s.delivers)}</p>
                </a>
                {safeLink(s.order) ? <a class="btn btn-sm" href={safeLink(s.order)} target="_blank" rel="noopener nofollow">Order</a> : <a class="btn btn-sm btn-ghost" href={`#/stores/${s.id}`}>View</a>}
              </div>
            ))}
          </div>
        </section>
      )}

      <div class="notice section">
        <p class="h3">Own a bookstore?</p>
        <p class="small" style={{ marginTop: 4 }}>List your shop or online store free, or claim your listing. Verified stores show first to Nouveau members and host clubs.</p>
        <div class="actions" style={{ justifyContent: 'flex-start' }}><a class="btn btn-sm btn-ghost" href={`#/stores/claim${city ? `?city=${encodeURIComponent(city)}` : ''}`}>List or claim your store</a></div>
      </div>
      {credit && <p class="small" style={{ marginTop: 16 }}>Unverified listings: {credit.replace(/^Map data /, 'map data ')}</p>}
    </div>
  );
}

function StorePage({ id }: { id: string }) {
  const [s, setS] = useState<Store | null | false>(null);
  const [credit, setCredit] = useState('');
  const [reporting, setReporting] = useState(false);
  const [text, setText] = useState('');
  const [sent, setSent] = useState('');
  useEffect(() => { store(id).then((r) => { setS(r.ok ? r.store : false); setCredit(r.credit || ''); }).catch(() => setS(false)); }, [id]);
  if (s === null) return <div class="page"><Back to="/stores" /><p class="small">Loading…</p></div>;
  if (s === false) return <div class="page"><Back to="/stores" /><p class="h3">We couldn't find that store</p><p class="small">It may have closed or been removed.</p></div>;
  const send = async () => { const r = await reportStore(s.id, text).catch(() => ({ ok: false, reason: 'Check your connection and try again.' })); setSent(r.ok ? 'Thanks. We\'ll check it.' : r.reason || 'Something went wrong.'); if (r.ok) { setReporting(false); setText(''); } };
  const rows: [string, string][] = ([['Hours', s.hours], ['Delivery', /nationwide/i.test(s.delivers) ? 'Nationwide' : s.delivers], ['Address', s.address && s.area && s.address.toLowerCase().includes(s.area.toLowerCase()) ? s.address : [s.address, s.area].filter(Boolean).join(', ')], ['Sells', s.sells], ['BookSwap', s.bookswap ? 'Drop-off and pick-up point' : '']] as [string, string][]).filter((r) => r[1]);
  return (
    <div class="page">
      <Back to="/stores" />
      {s.photo && <img src={s.photo} alt={`${s.name} shopfront`} style={{ width: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: 16 }} />}
      <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
        {s.verified ? <Verified long /> : <span class="tag tag-muted">Not yet verified</span>}
        <h1 class="h" style={{ margin: 0 }}>{s.name}</h1>
        <p class="small" style={{ margin: 0 }}>{s.type === 'online' ? 'Online bookstore' : [s.area, s.city].filter(Boolean).join(', ')}</p>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
        {s.type !== 'online' && <a class="btn" style={{ flex: 1 }} href={mapsLink(s)} target="_blank" rel="noopener">Open in Maps</a>}
        {safeLink(s.order) && <a class={s.type === 'online' ? 'btn' : 'btn btn-ghost'} style={{ flex: 1 }} href={safeLink(s.order)} target="_blank" rel="noopener nofollow">Order online</a>}
        {s.phone && <a class="btn btn-ghost" style={{ flex: 1 }} href={telLink(s.phone)}>Call store</a>}
      </div>
      {s.offer && (
        <div class="notice section">
          <p class="eyebrow" style={{ margin: 0 }}>For Nouveau members</p>
          <p class="text" style={{ margin: '4px 0 0' }}>{s.offer}. Show your app at the till.</p>
        </div>
      )}
      {rows.length > 0 && (
        <div class="section">
          {rows.map(([k, v]) => (
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
              <span class="small">{k}</span><span class="text" style={{ textAlign: 'right' }}>{v}</span>
            </div>
          ))}
        </div>
      )}
      {s.pick && <div class="section"><p class="h3">This month's pick</p><p class="small" style={{ marginTop: 4 }}>{s.pick.replace(/(\d{4})-(\d{2})-(\d{2})/, (_, y, m, d) => new Date(+y, +m - 1, +d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }))}</p></div>}
      <p class="small section">{s.verified ? "Verified means the owner registered this store and Nouveau checked it. Nouveau doesn't sell books or take payments here." : s.source === 'osm' ? "This listing comes from public map data and hasn't been checked by Nouveau yet." : s.type === 'online' ? "Nouveau hasn't checked this seller yet, so we don't show an order link. Search for them by name if you'd like to buy." : "Nouveau hasn't checked this listing with the store yet."}</p>
      {!s.verified && <a class="link small" href={`#/stores/claim?id=${encodeURIComponent(s.id)}`}>Is this your store? Claim it</a>}
      <div style={{ marginTop: 16 }}>
        {!reporting && <button class="link small" onClick={() => { setReporting(true); setSent(''); }}>Report a problem</button>}
        {reporting && (
          <div class="field">
            <label for="rp">What's wrong? (closed, wrong address, not a bookstore…)</label>
            <textarea id="rp" class="input" rows={3} maxLength={600} value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
            <div class="actions" style={{ justifyContent: 'flex-start' }}>
              <button class="btn btn-sm" disabled={!text.trim()} onClick={send}>Send</button>
              <button class="btn btn-sm btn-ghost" onClick={() => setReporting(false)}>Cancel</button>
            </div>
          </div>
        )}
        {sent && <p class="small" role="status">{sent}</p>}
      </div>
      {credit && <p class="small" style={{ marginTop: 16 }}>{credit}</p>}
    </div>
  );
}

function ClaimStore() {
  const q = query(), claimId = q.get('id') || '';
  const [existing, setExisting] = useState<Store | null>(null);
  const [mode, setMode] = useState<'claim' | 'new'>(claimId ? 'claim' : 'new');
  const [kind, setKind] = useState<'shop' | 'online' | 'both'>('shop');
  const [f, setF] = useState({ delivers: '', order: '', name: '', area: '', city: q.get('city') || '', address: '', phone: '', hours: '', sells: '', ownerName: '', ownerEmail: '', offer: '', website: '' });
  const [swap, setSwap] = useState(false);
  const [discount, setDiscount] = useState(false);
  const [photo, setPhoto] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<'claim' | 'new' | ''>('');
  useEffect(() => { if (claimId) store(claimId).then((r) => { if (r.ok) { setExisting(r.store); setKind(r.store.type || 'shop'); setF((o) => ({ ...o, delivers: r.store.delivers || '', name: r.store.name, area: r.store.area, city: r.store.city, address: r.store.address, hours: r.store.hours })); } }).catch(() => {}); }, [claimId]);
  const set = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });
  const pickPhoto = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return;
    try { setPhoto(await shrinkPhoto(file)); setErr(''); } catch { setErr('That photo didn\'t work. Try a JPEG or PNG.'); }
  };
  const submit = async () => {
    setBusy(true); setErr('');
    try {
      const r = await claimStore({ ...f, storeType: kind, address: kind === 'online' ? '' : f.address, delivers: kind === 'shop' ? '' : f.delivers, order: kind === 'shop' ? '' : f.order, id: mode === 'claim' ? claimId : '', bookswap: kind !== 'online' && swap, offer: discount ? f.offer : '', photo });
      if (r.ok) setDone(mode); else setErr(r.reason || 'Something went wrong.');
    } catch { setErr('Check your connection and try again.'); } finally { setBusy(false); }
  };

  if (done) return (
    <div class="page">
      <p class="eyebrow">Thank you</p>
      <h1 class="h">{done === 'claim' ? 'Claim sent' : 'Store sent'}</h1>
      <p class="text" style={{ marginTop: 8 }}>Nouveau will call the store number to confirm, usually within 3 working days. Once confirmed, the store gets the Verified badge.</p>
      <div class="actions" style={{ justifyContent: 'flex-start' }}><button class="btn" onClick={() => go('/stores')}>Back to bookstores</button></div>
    </div>
  );

  const field = (id: keyof typeof f, label: string, opts: { ph?: string; type?: string; max?: number; auto?: string } = {}) => (
    <div class="field">
      <label for={`c-${id}`}>{label}</label>
      <input id={`c-${id}`} class="input" type={opts.type || 'text'} placeholder={opts.ph} maxLength={opts.max || 120} autocomplete={opts.auto} value={f[id]} onInput={set(id)} />
    </div>
  );
  return (
    <div class="page">
      <Back to="/stores" />
      <p class="eyebrow">Free for bookstores</p>
      <h1 class="h">List or claim your store</h1>
      <p class="small" style={{ marginTop: 6 }}>Readers in Nouveau and its host clubs see bookstores near them. Verified stores show first. No fees, and we don't sell books.</p>
      {claimId && (
        <div class="segmented" role="group" aria-label="Listing type" style={{ marginTop: 16 }}>
          <button class="chip" aria-pressed={mode === 'claim'} onClick={() => setMode('claim')}>Claim my listing</button>
          <button class="chip" aria-pressed={mode === 'new'} onClick={() => setMode('new')}>Add a new store</button>
        </div>
      )}
      {mode === 'claim' && existing && <p class="small" style={{ marginTop: 12 }}>Claiming <strong>{existing.name}</strong>{existing.area ? `, ${existing.area}` : ''}. Correct anything that's out of date; we update the listing after we check.</p>}
      <div class="field">
        <label>Do you have a shop customers can visit?</label>
        <div class="chips" role="group" aria-label="Kind of store">
          <button class="chip" aria-pressed={kind === 'shop'} onClick={() => setKind('shop')}>Yes, a shop</button>
          <button class="chip" aria-pressed={kind === 'online'} onClick={() => setKind('online')}>Online only</button>
          <button class="chip" aria-pressed={kind === 'both'} onClick={() => setKind('both')}>Both</button>
        </div>
      </div>
      {field('name', 'Store name', { max: 80 })}
      {kind !== 'online' && <>
        {field('address', 'Street address', { ph: 'Street and number', max: 160 })}
        <div class="row" style={{ gap: 12 }}>
          <div style={{ flex: 1 }}>{field('area', 'Area', { ph: 'e.g. Wuse 2', max: 60 })}</div>
          {mode === 'new' && <div style={{ flex: 1 }}>{field('city', 'City', { max: 60 })}</div>}
        </div>
      </>}
      {kind !== 'shop' && <>
        {field('delivers', 'Where do you deliver?', { ph: 'Nationwide, or cities: Abuja, Lagos', max: 120 })}
        {field('order', kind === 'online' ? 'Where readers order (shown once verified)' : 'Online order link (optional, shown once verified)', { ph: 'Website, @instagram or WhatsApp number', max: 200 })}
      </>}
      {field('phone', 'Store phone (shown to readers)', { ph: '+234', type: 'tel', max: 30 })}
      {kind !== 'online' && field('hours', 'Opening hours', { ph: 'e.g. Mon to Sat, 9 AM to 7 PM', max: 80 })}
      {field('sells', 'What you sell (optional)', { ph: 'e.g. New, used, children\'s', max: 120 })}
      {field('ownerName', 'Your name (private, for verification only)', { max: 60, auto: 'name' })}
      {field('ownerEmail', 'Your email (private, for verification only)', { type: 'email', max: 120, auto: 'email' })}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, overflow: 'hidden' }}>
        <label for="c-website">Website</label><input id="c-website" tabIndex={-1} autocomplete="off" value={f.website} onInput={set('website')} />
      </div>
      <div class="field">
        <label for="c-photo">{kind === 'online' ? 'Your logo' : 'Shopfront photo'}</label>
        {photo && <img src={photo} alt="Your photo" style={{ width: '100%', maxHeight: 180, objectFit: 'cover', borderRadius: 12 }} />}
        <input id="c-photo" class="input" type="file" accept="image/jpeg,image/png,image/heic,image/webp" onChange={pickPhoto} />
      </div>
      <div class="field">
        <label>Optional extras</label>
        {kind !== 'online' && <label class="row small" style={{ gap: 10 }}><input type="checkbox" checked={swap} onChange={(e) => setSwap((e.target as HTMLInputElement).checked)} /> Be a BookSwap drop-off point</label>}
        <label class="row small" style={{ gap: 10 }}><input type="checkbox" checked={discount} onChange={(e) => setDiscount((e.target as HTMLInputElement).checked)} /> Offer Nouveau members a discount</label>
        {discount && <input class="input" aria-label="Your offer" placeholder="e.g. 10% off any book" maxLength={120} value={f.offer} onInput={set('offer')} />}
      </div>
      {err && <p class="small" role="alert" style={{ color: '#A4521A', marginTop: 12 }}>{err}</p>}
      <div class="actions" style={{ justifyContent: 'flex-start' }}><button class="btn" disabled={busy} onClick={submit}>{busy ? 'Sending…' : 'Send for verification'}</button></div>
      <p class="small" style={{ marginTop: 12 }}>Nouveau calls your number to confirm, usually within 3 working days. You can ask us to edit or remove your listing at any time.</p>
      <p class="small" style={{ marginTop: 6 }}>[Privacy note pending approval]</p>
    </div>
  );
}
