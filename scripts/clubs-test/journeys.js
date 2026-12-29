// Every stakeholder journey through the script, following the links inside each email the way a person would.
// Run: STRICT=1 node journeys.js <script.gs>
process.env.STRICT = '1';
const assert = require('assert');
const { ctx, book, mails, PROPS } = require('./gasmock.js');
const PREVIEW = 'https://preview.example.pages.dev';
PROPS.SITE = PREVIEW;                                   // a test copy of the script points at its own site
const sh = book.sheets[0]; sh.d = [["Timestamp","First name","Email","City","Pioneer","Source","Welcome sent","Confirmation sent","Day 2 sent","App key"]];
const st = book.insertSheet('Settings'); st.d = [['Setting','Value'],['App link',PREVIEW+'/app/'],['Book title','Baba Segi'],['Book author','Lola Shoneyin'],['Clubhouse link','https://clubhouse.com/x'],
  ['Event name','Nouveau: The Return'],['Event date','Sat 30 Jan'],['Event time','2 to 6 PM WAT'],['Event rooms','Abuja, Lagos'],['Event venues','Abuja: TBA | Lagos: TBA'],['RSVP open','Yes'],['Check-in code','DOOR-2027X'],['Stats code','STATS-2027X'],
  ['',''],['Session date','Session','Time'],['Sun 13 Dec','Silent reading','8:45 PM WAT']];
const F = p => ctx.doPost({ parameter: p });
const P = d => JSON.parse(ctx.doPost({ parameter: {}, postData: { type: 'text/plain', contents: JSON.stringify(d) } }).t);
const G = p => JSON.parse(ctx.doGet({ parameter: p }).t);
const last = re => { const m = mails.filter(x => re.test(x[0].subject || '')); return m[m.length - 1] && m[m.length - 1][0]; };
const links = m => [...new Set(((m.htmlBody || '') + ' ' + (m.body || '')).match(/https?:\/\/[^\s"'<>)]+/g) || [])];
const problems = [];
// A link that acts on this script's data must open this environment's site, never the live one.
function checkLinks(label, m) {
  links(m).forEach(u => {
    if (/league-review|badge\.html|#member=|#club=|\/app\//.test(u) && !u.startsWith(PREVIEW)) problems.push(`${label}: ${u}`);
  });
}

// 1. Visitor signs up on the home page -> welcome email with the app link
F({ name: 'Amaka', email: 'amaka@x.com', city: 'Abuja', pioneer: 'No' });
let m = mails[mails.length - 1][0]; checkLinks('welcome', m);
const memberLink = links(m).find(u => u.includes('#member='));
assert(memberLink, 'welcome email carries a personal app link');
const key = memberLink.split('#member=')[1];
assert.equal(G({ action: 'profile', key }).ok, true, 'member link signs in');
// signing up again resends access, no duplicate row
F({ name: 'Amaka', email: 'Amaka@x.com', city: 'Abuja' }); assert.equal(sh.d.length, 2);
// email-code sign-in from the app
G({ action: 'sendlink', email: 'amaka@x.com' }); m = mails[mails.length - 1][0]; checkLinks('sign-in code', m);
const code = ((m.body || '').match(/\b(\d{6})\b/) || [])[1]; assert(code, 'sign-in email has a 6-digit code');
assert.equal(G({ action: 'verify', email: 'amaka@x.com', code }).ok, true, 'code verifies');

// 2. Event: RSVP -> ticket; door check-in; owner counts
F({ action: 'rsvp', name: 'Amaka', email: 'amaka@x.com', room: 'Abuja' });
m = last(/You're in/); assert(m, 'ticket email'); checkLinks('ticket', m);
F({ action: 'rsvp', name: 'Amaka', email: 'amaka@x.com', room: 'Abuja' }); assert(last(/ticket again/), 'repeat RSVP resends the ticket');
let r = P({ type: 'checkin', code: 'DOOR-2027X', op: 'list' }); assert.equal(r.list.length, 1);
assert(P({ type: 'checkin', code: 'DOOR-2027X', op: 'in', ticket: r.list[0].ticket }).list[0].in, 'check-in');
assert.equal(P({ type: 'summary', code: 'STATS-2027X' }).ok, true, 'owner counts');

// 3. League: club rep signs up -> owner email -> review page -> approve -> invite -> members join -> League table
F({ action: 'league', club: 'Beta Reads', country: 'Netherlands', city: 'The Hague', members: '240', format: 'In person', reads: 'own', league: 'later', contact_name: 'Victor Moses', contact_email: 'victor@x.com' });
assert.equal(book.getSheetByName('League clubs').d[1][10], 'Meets: In person · Reads: own books · League: not now', 'reading style and League interest kept');
assert(last(/Thank you|received|League/i), 'rep gets a confirmation');
const ownerMail = last(/League sign-up: Beta Reads/); assert(ownerMail, 'owner gets the review email'); checkLinks('owner review', ownerMail);
const reviewUrl = links(ownerMail).find(u => u.includes('league-review'));
assert(reviewUrl.startsWith(PREVIEW + '/league-review.html#t='), 'review button opens this environment: ' + reviewUrl);
const t = reviewUrl.split('#t=')[1];
r = G({ action: 'review', t }); assert.equal(r.ok, true); assert.equal(r.status, 'Pending');
r = P({ type: 'decide', t, d: 'approve' }); assert.equal(r.status, 'Approved'); assert.equal(r.invited, true, 'invite sent on approval');
assert.equal(P({ type: 'decide', t, d: 'decline' }).already, true, 'a decided club is not decided again');
const invite = last(/is in the Nouveau League/); assert(invite, 'rep gets the members link'); checkLinks('invite', invite);
const clubLink = links(invite).find(u => u.includes('#club=')); assert(clubLink, 'invite has a #club= link');
const clubCode = clubLink.split('#club=')[1];
assert.equal(G({ action: 'club', code: clubCode }).ok, true, 'club link resolves');
assert.equal(P({ type: 'clubjoin', code: clubCode, device: 'a'.repeat(32), name: 'Kemi' }).ok, true, 'member joins');
const lg = G({ action: 'content' }).league; assert.equal(lg.length, 1); assert.equal(lg[0].joined, 1, 'League table counts the member');
assert(!JSON.stringify(lg).includes('@'), 'no contact emails in the public League');
// decline path
F({ action: 'league', club: 'Nope Club', country: 'Ghana', contact_name: 'Ama', contact_email: 'ama@x.com' });
const t2 = links(last(/League sign-up: Nope Club/)).find(u => u.includes('league-review')).split('#t=')[1];
assert.equal(P({ type: 'decide', t: t2, d: 'decline' }).status, 'Declined'); checkLinks('declined', last(/League|Nouveau/));
// approved by hand in the sheet, then the daily run
F({ action: 'league', club: 'Hand Club', country: 'Kenya', contact_name: 'Wanjiru', contact_email: 'w@x.com' });
const lt = book.getSheetByName('League clubs'); const hr = lt.d.findIndex(x => x[1] === 'Hand Club');
lt.d[hr][11] = 'Approved'; ctx.sendLeagueInvites_();
assert(lt.d[hr][12] && lt.d[hr][14], 'daily run gives the hand-approved club a code and sends the invite');
// a second sign-up with the same club name
const before = mails.length; F({ action: 'league', club: 'beta reads', country: 'Netherlands', contact_name: 'X', contact_email: 'x@x.com' });
console.log('duplicate club sign-up emails sent:', mails.length - before);

// Outreach: the app leads, the League is optional
assert(/free app/.test(ctx.outreachText_('Reading Room', false)) && /optional/.test(ctx.outreachText_('Reading Room', false)), 'outreach leads with the app');
assert(!/Founders' Cup in February, as soon as three/.test(ctx.outreachHtml_('Reading Room', false)), 'old League-first wording gone');
// 4. Badge and pioneer links in every email sent
mails.forEach((x, i) => checkLinks('mail ' + i + ' ' + x[0].subject, x[0]));
if (problems.length) { console.log('LINKS TO THE WRONG SITE:\n' + [...new Set(problems)].join('\n')); process.exit(1); }
console.log('JOURNEYS OK', mails.length, 'emails checked');
