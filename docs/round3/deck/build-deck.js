// CivicVoice finale deck (13 Dec 2026). Run: node deck.js
const path = require('path');
const pptxgen = require('./node_modules/pptxgenjs');
const SKILL = 'C:/Users/Admin/AppData/Local/Claude-Data/anthropicpbc.claude_fnn82j28hfe8t/local-agent-mode-sessions/skills-plugin/a37d0a68-448b-4e08-bf55-1fe94c0b064e/658123ef-9814-4add-9192-f9db8326b068/skills/pptx';
const { applyTheme } = require(SKILL + '/scripts/apply_theme.js');

const ROOT = 'D:/Pravin_Hackathons/civicvoice-kit/civicvoice/docs/round3/deck';
const IMG = (f) => path.join(ROOT, 'img', f);
const OUT = path.join(ROOT, 'CivicVoice-Finale-v14.pptx');

const NAVY = '0E2A47', ORANGE = 'E2731B', INK = '1F2937', MUTED = '5B6472', TINT = 'F3F5F8', LINE = 'D9DEE5', GREEN = '1E7A4C', RED = 'B42318';
const THEME = {
  name: 'CivicVoice',
  headFontFace: 'Calibri', bodyFontFace: 'Calibri',
  colors: { dk1: INK, lt1: 'FFFFFF', dk2: NAVY, lt2: TINT, accent1: ORANGE, accent2: NAVY, accent3: GREEN, accent4: '3B82C4', accent5: RED, accent6: '8A94A6', hlink: '1D5FA8', folHlink: '6B4FA0' },
};

const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5
pres.title = 'CivicVoice - India Runs on Voice finale';
pres.author = 'Pravin';
pres.theme = { headFontFace: 'Calibri', bodyFontFace: 'Calibri' };
const C = pres.SchemeColor;
const W = 13.333, M = 0.6;

pres.defineSlideMaster({
  title: 'DARK', background: { color: NAVY },
  objects: [{ text: { text: 'Independent prototype. Not connected to, or endorsed by, any government.', options: { x: M, y: 6.95, w: 9, h: 0.3, fontSize: 10, color: 'B8C4D6', valign: 'top', isTextBox: true } } }],
});
pres.defineSlideMaster({
  title: 'CONTENT', background: { color: 'FFFFFF' },
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: M, y: 0.35, w: W - 2 * M, h: 0.8, fontSize: 30, bold: true, color: NAVY, valign: 'top', align: 'left', margin: 0 }, text: '' } },
    { text: { text: 'CivicVoice · independent prototype', options: { x: M, y: 7.0, w: 6, h: 0.3, fontSize: 10, color: MUTED, valign: 'top', isTextBox: true } } },
  ],
  slideNumber: { x: W - M - 0.6, y: 7.0, w: 0.6, h: 0.3, fontSize: 10, color: MUTED, align: 'right' },
});

const card = (s, x, y, w, h, fill = TINT) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.12, fill: { color: fill }, line: { color: fill } });
const shot = (s, file, x, y, w) => {
  const h = w * 860 / 1440;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x - 0.04, y: y - 0.04, w: w + 0.08, h: h + 0.08, rectRadius: 0.08, fill: { color: 'FFFFFF' }, line: { color: LINE, width: 1 }, shadow: { type: 'outer', blur: 8, offset: 2, angle: 90, color: '000000', opacity: 0.18 } });
  s.addImage({ path: IMG(file), x, y, w, h });
  return h;
};
const holder = (s, x, y, w, h, label) => {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.1, fill: { color: 'FFF4EA' }, line: { color: ORANGE, width: 1.5, dashType: 'dash' } });
  s.addText(label, { x: x + 0.2, y, w: w - 0.4, h, fontSize: 14, color: ORANGE, bold: true, align: 'center', valign: 'middle', isTextBox: true });
};
const dot = (s, x, y, n, fill = ORANGE) => {
  s.addShape(pres.shapes.OVAL, { x, y, w: 0.42, h: 0.42, fill: { color: fill }, line: { color: fill } });
  s.addText(String(n), { x, y, w: 0.42, h: 0.42, fontSize: 14, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', margin: 0, isTextBox: true });
};
const fs = require('fs');
const find = (base) => ['.png', '.jpg', '.jpeg'].map((e) => IMG(base + e)).find((f) => fs.existsSync(f));
const fit = (s, file, x, y, w, h) => s.addImage({ path: file, x, y, w, h, sizing: { type: 'contain', w, h } });
const src = (s, text) => s.addText(text, { x: M, y: 6.62, w: W - 2 * M, h: 0.3, fontSize: 10, color: MUTED, valign: 'top', isTextBox: true, margin: 0 });


const EMO = 'Segoe UI Emoji';
const icon = (s, x, y, d, e, fill = TINT) => {
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { color: fill } });
  s.addText(e, { x, y, w: d, h: d, fontFace: EMO, fontSize: Math.round(d * 30), align: 'center', valign: 'middle', isTextBox: true, margin: 0 });
};
const tile = (s, x, y, w, h, e, head, sub, col = NAVY) => {
  card(s, x, y, w, h, TINT);
  icon(s, x + (w - 1.0) / 2, y + 0.25, 1.0, e, 'FFFFFF');
  s.addText(head, { x: x + 0.15, y: y + 1.35, w: w - 0.3, h: 0.5, fontSize: 18, bold: true, color: col, align: 'center', valign: 'top', isTextBox: true, margin: 0 });
  if (sub) s.addText(sub, { x: x + 0.15, y: y + 1.85, w: w - 0.3, h: h - 2.0, fontSize: 14, color: MUTED, align: 'center', valign: 'top', isTextBox: true, margin: 0 });
};

// ---------- 1. Title ----------
pres.addSection({ title: 'Opening' });
let s = pres.addSlide({ masterName: 'DARK', sectionTitle: 'Opening' });
// soft voice-wave rings behind the screenshots (the app's own motif)
[[5.2, 'F5B57A', 88], [4.0, 'F5B57A', 82], [2.8, 'E2731B', 70]].forEach(([d, col, tr]) => {
  s.addShape(pres.shapes.OVAL, { x: 9.55 - d / 2, y: 3.6 - d / 2, w: d, h: d, fill: { color: col, transparency: tr }, line: { color: col, transparency: 100 } });
});
s.addText('CivicVoice', { x: M, y: 1.0, w: 6.2, h: 1.15, fontSize: 64, bold: true, color: 'FFFFFF', valign: 'top', isTextBox: true, margin: 0 });
s.addText('Say it. File it. Track it.', { x: M, y: 2.2, w: 6.2, h: 0.6, fontSize: 28, color: 'FFFFFF', valign: 'top', isTextBox: true, margin: 0 });
s.addText('குரல் கொடுங்கள், குறை பதிவாகும்', { x: M, y: 2.8, w: 6.4, h: 0.6, fontSize: 22, bold: true, color: 'F5B57A', valign: 'top', isTextBox: true, margin: 0 });
s.addText('ANY CIVIC PROBLEM, BY VOICE', { x: M, y: 3.85, w: 6.2, h: 0.35, fontSize: 12, bold: true, color: 'B8C4D6', charSpacing: 2, valign: 'top', isTextBox: true, margin: 0 });
[['🛣️', 'Roads'], ['💧', 'Water'], ['🌊', 'Drainage'], ['💡', 'Street lights'], ['🗑️', 'Garbage'], ['⚠️', 'Manholes']].forEach(([e, t], k) => {
  const x = M + k * 0.98;
  s.addShape(pres.shapes.OVAL, { x, y: 4.3, w: 0.8, h: 0.8, fill: { color: '17385C' }, line: { color: '2D5A86', width: 1 } });
  s.addText(e, { x, y: 4.3, w: 0.8, h: 0.8, fontFace: 'Segoe UI Emoji', fontSize: 24, align: 'center', valign: 'middle', isTextBox: true, margin: 0 });
  s.addText(t, { x: x - 0.1, y: 5.15, w: 1.0, h: 0.35, fontSize: 11, color: 'DCE4EF', align: 'center', valign: 'top', isTextBox: true, margin: 0 });
});
s.addText('India Runs on Voice · Finale · 13 Dec 2026   |   Pravin · solo build', { x: M, y: 6.2, w: 6.4, h: 0.35, fontSize: 12, color: 'B8C4D6', valign: 'top', isTextBox: true, margin: 0 });
// two screenshots: English (back) and Tamil (front)
const shotDark = (file, x, y, w, label, top) => {
  const h = w * 860 / 1440;
  const ly = top ? y + 0.7 : y + h - 0.55, lx = top ? x + w - 1.45 : x + 0.15;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x - 0.05, y: y - 0.05, w: w + 0.1, h: h + 0.1, rectRadius: 0.08, fill: { color: 'FFFFFF' }, line: { color: 'FFFFFF' }, shadow: { type: 'outer', blur: 14, offset: 4, angle: 90, color: '000000', opacity: 0.45 } });
  s.addImage({ path: IMG(file), x, y, w, h });
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: lx, y: ly, w: 1.25, h: 0.4, rectRadius: 0.2, fill: { color: ORANGE }, line: { color: ORANGE } });
  s.addText(label, { x: lx, y: ly, w: 1.25, h: 0.4, fontSize: 13, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', isTextBox: true, margin: 0 });
};
shotDark('home-en.png', 7.45, 0.75, 5.3, 'English', true);
shotDark('home-ta.png', 6.75, 3.35, 5.3, 'தமிழ்');
s.addNotes('One line: CivicVoice lets anyone report a civic problem by voice in Tamil, Tanglish or English, and follows it until it is fixed. The two screenshots are the same home page; the tagline switches between Tamil and English. Then go straight to the live demo.');

// ---------- 2. The user ----------
pres.addSection({ title: 'Problem and market' });
s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Problem and market' });
s.addText('Who is it for?', { placeholder: 'title' });
[['👥', 'Everyday people with busy days', 'No time for offices or English forms'],
 ['🗣️', 'Speaks Tamil, English or both', 'Talks the way they normally talk'],
 ['📸', 'Just speak. Add a photo if you like', 'That is it: no form to fill'],
 ['⏳', 'Old or new problems', 'Unresolved for months, or started today'],
 ['📍', 'Knows the landmark, not the ward', 'We find the district and taluk'],
 ['📱', 'Smartphone, weak network', 'Built to work on slow connections']].forEach(([e, t, sub], k) => {
  const y = 1.3 + k * 0.86;
  icon(s, M, y, 0.72, e);
  s.addText(t, { x: M + 0.9, y: y - 0.02, w: 5.4, h: 0.4, fontSize: 18, bold: true, color: INK, valign: 'top', isTextBox: true, margin: 0 });
  s.addText(sub, { x: M + 0.9, y: y + 0.38, w: 5.4, h: 0.32, fontSize: 13, color: MUTED, valign: 'top', isTextBox: true, margin: 0 });
});
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 7.1, y: 1.4, w: 5.63, h: 3.0, rectRadius: 0.25, fill: { color: NAVY }, line: { color: NAVY } });
s.addText('"Street 3-ல street light நேத்து night-ல இருந்து எரியல. பயமா இருக்கு."', { x: 7.45, y: 1.65, w: 4.95, h: 1.6, fontSize: 22, italic: true, color: 'FFFFFF', valign: 'top', isTextBox: true, margin: 0 });
s.addText('"The street light on Street 3 has been off since last night. I feel scared."', { x: 7.45, y: 3.3, w: 4.95, h: 0.9, fontSize: 14, color: 'B8C4D6', valign: 'top', isTextBox: true, margin: 0 });
s.addText('One breath. Two languages. No form.', { x: 7.1, y: 4.6, w: 5.63, h: 0.5, fontSize: 20, bold: true, color: ORANGE, valign: 'top', isTextBox: true, margin: 0 });
icon(s, 7.1, 5.3, 0.6, '👷', 'FFE7D1');
s.addText('Second user: the ward engineer who fixes it', { x: 7.9, y: 5.3, w: 4.8, h: 0.6, fontSize: 16, color: NAVY, bold: true, valign: 'middle', isTextBox: true, margin: 0 });
s.addText('Example user (illustration) · Live for Tamil Nadu first', { x: 7.1, y: 6.05, w: 5.63, h: 0.35, fontSize: 11, italic: true, color: MUTED, valign: 'top', isTextBox: true, margin: 0 });
s.addNotes('Our user is the everyday person in Tamil Nadu with a busy day: no time to visit an office or fill an English form. They speak Tamil, English or both; they just speak, add a photo if they like, and it is filed. It works for a problem that has dragged on for months and for one that started today. They know the landmark, not the ward; we find the district and taluk. Smartphone, but often a weak network. Second user: the ward engineer. The quote is an illustration of how people actually speak.');

// ---------- 3. Real evidence ----------
s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Problem and market' });
s.addText('Two real cases: heard only when it got loud', { placeholder: 'title' });
const REEL = 'https://www.instagram.com/reel/DckdiIrs3OU/';
const caseCard = (x, emoji, head) => {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.3, w: 5.95, h: 4.25, rectRadius: 0.15, fill: { color: 'FFFFFF' }, line: { color: LINE, width: 1 }, shadow: { type: 'outer', blur: 10, offset: 2, angle: 90, color: '000000', opacity: 0.12 } });
  s.addText(emoji + '  ' + head, { x: x + 0.25, y: 1.42, w: 5.5, h: 0.5, fontSize: 19, bold: true, color: NAVY, valign: 'top', isTextBox: true, margin: 0 });
};
// Case 1: Sholinganallur pothole
caseCard(M, '🛣️', 'OMR–Sholinganallur pothole');
{ const b = find('reel-before'), a = find('reel-after');
  [[b, 'BEFORE · 25 Aug', M + 0.25], [a, 'AFTER · 28 Aug', M + 1.95]].forEach(([f, lab, x]) => {
    if (f) s.addImage({ path: f, x, y: 2.05, w: 1.6, h: 2.05, sizing: { type: 'contain', w: 1.6, h: 2.05 }, hyperlink: { url: REEL, tooltip: 'Open the reel' } });
    else holder(s, x, 2.05, 1.6, 2.05, lab);
    s.addText(lab, { x, y: 4.15, w: 1.6, h: 0.3, fontSize: 10, bold: true, color: MUTED, align: 'center', valign: 'top', isTextBox: true, margin: 0 });
  }); }
s.addText('3 days', { x: M + 3.8, y: 2.1, w: 2.0, h: 0.75, fontSize: 38, bold: true, color: ORANGE, valign: 'top', isTextBox: true, margin: 0 });
s.addText('to fix, but only after a big Instagram page posted it', { x: M + 3.8, y: 2.85, w: 2.0, h: 1.2, fontSize: 13, color: INK, valign: 'top', isTextBox: true, margin: 0 });
s.addText('197K views. An ordinary resident posting the same video would not get this reach.', { x: M + 0.25, y: 4.55, w: 5.45, h: 0.85, fontSize: 13, italic: true, color: MUTED, valign: 'top', isTextBox: true, margin: 0 });
// Case 2: Ooty water supply
const X2 = 6.78;
caseCard(X2, '💧', 'Ooty, Manjanakorai: drinking water');
s.addShape(pres.shapes.OVAL, { x: X2 + 0.3, y: 2.1, w: 1.35, h: 1.35, fill: { color: 'E6F0FA' }, line: { color: 'E6F0FA' } });
s.addText('🚰', { x: X2 + 0.3, y: 2.1, w: 1.35, h: 1.35, fontFace: 'Segoe UI Emoji', fontSize: 40, align: 'center', valign: 'middle', isTextBox: true, margin: 0 });
s.addText('Once a month', { x: X2 + 1.9, y: 2.1, w: 3.8, h: 0.75, fontSize: 34, bold: true, color: ORANGE, valign: 'top', isTextBox: true, margin: 0 });
s.addText('water comes, for about an hour', { x: X2 + 1.9, y: 2.85, w: 3.8, h: 0.5, fontSize: 14, color: INK, valign: 'top', isTextBox: true, margin: 0 });
[['📣', 'Complained'], ['⏳', '6 months, no action'], ['✊', 'Protest at municipality']].forEach(([e, t], k) => {
  const x = X2 + 0.25 + k * 1.9;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 3.7, w: 1.6, h: 0.95, rectRadius: 0.1, fill: { color: TINT }, line: { color: TINT } });
  s.addText(e, { x, y: 3.72, w: 1.6, h: 0.45, fontFace: 'Segoe UI Emoji', fontSize: 18, align: 'center', valign: 'middle', isTextBox: true, margin: 0 });
  s.addText(t, { x: x + 0.05, y: 4.15, w: 1.5, h: 0.45, fontSize: 11, bold: true, color: NAVY, align: 'center', valign: 'top', isTextBox: true, margin: 0 });
  if (k < 2) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + 1.63, y: 4.05, w: 0.24, h: 0.24, fill: { color: ORANGE }, line: { color: ORANGE } });
});
s.addText('Residents had to protest to be heard. (DT Next, 24 Apr 2026)', { x: X2 + 0.25, y: 4.8, w: 5.45, h: 0.6, fontSize: 13, italic: true, color: MUTED, valign: 'top', isTextBox: true, margin: 0 });
// Why it matters
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: M, y: 5.72, w: W - 2 * M, h: 0.82, rectRadius: 0.12, fill: { color: NAVY }, line: { color: NAVY } });
s.addText([
  { text: '97.82 lakh petitions', options: { bold: true, color: 'F5B57A' } },
  { text: ' up to Mar 2025: people do complain. What is missing is a way that works ', options: { color: 'FFFFFF' } },
  { text: 'without going viral or protesting. CivicVoice: just speak.', options: { bold: true, color: 'FFFFFF' } },
], { x: M + 0.3, y: 5.72, w: W - 2 * M - 0.6, h: 0.82, fontSize: 15, valign: 'middle', isTextBox: true, margin: 0 });
src(s, 'Sources: instagram.com/reel/DckdiIrs3OU · dtnext.in (Villagers protest against erratic water supply in Ooty, 24 Apr 2026) · TN Public Dept Policy Note 2025-26');
s.addNotes('Two real cases, two different problems (road, water), same story. 1) Sholinganallur, OMR: a big pothole, posted 25 Aug, relaid by 28 Aug, but only because a big Instagram page posted it and it reached 197K views. An ordinary resident would not get that reach. 2) Ooty, Manjanakorai (DT Next, 24 Apr 2026): drinking water once a month for about an hour; six months of complaints with no action; residents had to protest at the municipality office. Then: Tamil Nadu received 97.82 lakh petitions up to 31 Mar 2025, so people do complain; the channel does not work for them. CivicVoice gives every person the reach: speak once, it is filed, tracked and reopened if not fixed. Also, if asked: The News Minute reported Chennai residents saying field staff discouraged complaints on the Namma Chennai app; The Hindu (6 Dec 2026) reports Rs 7.51 crore spent on Ooty Lake cleaning in 2024 while pollution persists.');

// ---------- 4. Market ----------
s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Problem and market' });
s.addText('The opportunity: who gains, and how', { placeholder: 'title' });
const gain = [
  ['👥', 'Citizens', '7.2 crore people in Tamil Nadu', 'Report in one sentence, from where they stand', 'Problems are reported early, not after a protest', ORANGE],
  ['👷', 'Ward engineers', 'Field staff in every ward', 'A clear complaint: problem, place, photo', 'Less back-and-forth, faster fixes', NAVY],
  ['🏛️', 'Local bodies', '38 districts · 317 taluks mapped', 'Every complaint by place, repeats and delays visible', 'Fix the worst spots first; fewer viral escalations', GREEN],
];
gain.forEach(([e, who, scale, get, impact, col], k) => {
  const x = M + k * 4.1;
  card(s, x, 1.35, 3.85, 4.15, TINT);
  icon(s, x + 0.25, 1.55, 0.85, e, 'FFFFFF');
  s.addText(who, { x: x + 1.25, y: 1.55, w: 2.45, h: 0.45, fontSize: 20, bold: true, color: col, valign: 'top', isTextBox: true, margin: 0 });
  s.addText(scale, { x: x + 1.25, y: 2.0, w: 2.45, h: 0.45, fontSize: 12, color: MUTED, valign: 'top', isTextBox: true, margin: 0 });
  s.addText('WHAT THEY GET', { x: x + 0.25, y: 2.7, w: 3.35, h: 0.3, fontSize: 11, bold: true, color: MUTED, charSpacing: 1, valign: 'top', isTextBox: true, margin: 0 });
  s.addText(get, { x: x + 0.25, y: 3.0, w: 3.35, h: 0.8, fontSize: 15, color: INK, valign: 'top', isTextBox: true, margin: 0 });
  s.addText('IMPACT', { x: x + 0.25, y: 3.95, w: 3.35, h: 0.3, fontSize: 11, bold: true, color: MUTED, charSpacing: 1, valign: 'top', isTextBox: true, margin: 0 });
  s.addText(impact, { x: x + 0.25, y: 4.25, w: 3.35, h: 1.0, fontSize: 15, bold: true, color: col, valign: 'top', isTextBox: true, margin: 0 });
});
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: M, y: 5.7, w: W - 2 * M, h: 0.8, rectRadius: 0.12, fill: { color: NAVY }, line: { color: NAVY } });
s.addText([
  { text: 'Proven demand: ', options: { bold: true, color: 'F5B57A' } },
  { text: '97.82 lakh petitions already reached Tamil Nadu (to Mar 2025). CivicVoice makes that first step voice-first.   ', options: { color: 'FFFFFF' } },
  { text: 'Free for citizens; local bodies pay per ward (plan).', options: { color: 'B8C4D6', italic: true } },
], { x: M + 0.3, y: 5.7, w: W - 2 * M - 0.6, h: 0.8, fontSize: 14, valign: 'middle', isTextBox: true, margin: 0 });
src(s, 'Census of India 2011 (7.2 crore) · LGD, lgdirectory.gov.in (districts, taluks) · TN Public Dept Policy Note 2025-26 (97.82 lakh) · Revenue per ward not yet validated');
s.addNotes('The opportunity, by who gains. Citizens (7.2 crore people in TN): report in one sentence where they stand, so problems are reported early instead of after a protest or a viral post. Ward engineers: a clear complaint with problem, place and photo, so less back-and-forth. Local bodies (38 districts and 317 taluks already mapped from LGD): every complaint by place, with repeats and delays visible, so they fix the worst spots first. Demand is proven: 97.82 lakh petitions to Mar 2025. Business: free for citizens; local bodies pay per ward. That is a plan, not traction, and revenue per ward is not validated yet.');

// ---------- 5. Competition ----------
pres.addSection({ title: 'Competitive edge' });
s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Competitive edge' });
s.addText('Today vs CivicVoice', { placeholder: 'title' });
card(s, M, 1.45, 5.85, 4.95, 'F7F1EC');
s.addText('TODAY', { x: M + 0.3, y: 1.6, w: 5, h: 0.4, fontSize: 16, bold: true, color: RED, charSpacing: 2, valign: 'top', isTextBox: true, margin: 0 });
[['📞', 'Call 1100, or log in with OTP and fill a form'], ['❓', 'Nobody checks what you meant'], ['📱', 'Gets fixed only if a post goes viral'], ['🔕', 'Little follow-up after filing']].forEach(([e, t], i) => {
  const y = 2.15 + i * 1.0;
  icon(s, M + 0.3, y, 0.75, e, 'FFFFFF');
  s.addText(t, { x: M + 1.25, y, w: 4.4, h: 0.75, fontSize: 16, color: INK, valign: 'middle', isTextBox: true, margin: 0 });
});
s.addShape(pres.shapes.RIGHT_ARROW, { x: 6.5, y: 3.6, w: 0.5, h: 0.6, fill: { color: ORANGE }, line: { color: ORANGE } });
card(s, 7.15, 1.45, 5.58, 4.95, 'EAF4EE');
s.addText('CIVICVOICE', { x: 7.45, y: 1.6, w: 5, h: 0.4, fontSize: 16, bold: true, color: GREEN, charSpacing: 2, valign: 'top', isTextBox: true, margin: 0 });
[['🗣️', 'Say one sentence in Tamil or English'], ['✅', 'It reads it back; you fix it by voice'], ['📍', 'Landmark → district and taluk'], ['🔁', 'Tracks, and reopens if not fixed']].forEach(([e, t], i) => {
  const y = 2.15 + i * 1.0;
  icon(s, 7.45, y, 0.75, e, 'FFFFFF');
  s.addText(t, { x: 8.4, y, w: 4.1, h: 0.75, fontSize: 16, color: INK, valign: 'middle', isTextBox: true, margin: 0 });
});
src(s, 'Today: CM Helpline 1100 / Mudhalvarin Mugavari portal (cmhelpline.tnega.org), Namma Chennai app (cscl.co.in), social media. CivicVoice is a prototype; it files nothing with any government system.');
s.addNotes('We do not replace 1100 or Namma Chennai. We make the first step possible for people who cannot use a form, and we keep following the complaint. In a partnership CivicVoice could feed these systems.');

// ---------- 6. Why switch / moat / adoption ----------
s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Competitive edge' });
s.addText('Why people switch, and why it is hard to copy', { placeholder: 'title' });
tile(s, M, 1.45, 3.85, 3.0, '⚡', 'Faster', 'Speak at the spot. No typing, no English.', ORANGE);
tile(s, M + 4.1, 1.45, 3.85, 3.0, '🧠', 'Hard to copy', 'Tamil word lists + place data + no-made-up-facts rules', NAVY);
tile(s, M + 8.2, 1.45, 3.85, 3.0, '🚀', 'Adoption plan', 'One ward first, via WhatsApp groups and residents', GREEN);
card(s, M, 4.75, W - 2 * M, 1.65, 'FFF4EA');
s.addText('Target for the first pilot month', { x: M + 0.35, y: 4.9, w: 6, h: 0.4, fontSize: 15, color: MUTED, valign: 'top', isTextBox: true, margin: 0 });
s.addText('100 voice complaints in 1 ward', { x: M + 0.35, y: 5.3, w: 8, h: 0.8, fontSize: 32, bold: true, color: ORANGE, valign: 'top', isTextBox: true, margin: 0 });
s.addText('Target, not a result', { x: 9.3, y: 5.45, w: 3.2, h: 0.5, fontSize: 13, italic: true, color: MUTED, align: 'right', valign: 'top', isTextBox: true, margin: 0 });
s.addNotes('Moat: language data, place data, grounding rules and the miss log, not the model, which we can swap. The 100 complaints is a target, not traction.');

// ---------- 7. How it works ----------
pres.addSection({ title: 'Technical depth' });
s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Technical depth' });
s.addText('How it works', { placeholder: 'title' });
const flow7 = [['🎙️', 'Speak', 'Say "CivicVoice" once'], ['📝', 'Text', 'Sarvam speech-to-text'], ['🧠', 'Understand', 'Rules + place data, AI if unsure'], ['🛡️', 'Check', 'No made-up facts'], ['🔊', 'Reply', 'Sarvam voice, in Tamil']];
flow7.forEach(([e, h, d], i) => {
  const x = M + 0.1 + i * 2.48;
  icon(s, x + 0.35, 1.55, 1.3, e, i === 3 ? 'FFE7D1' : TINT);
  s.addText(h, { x, y: 3.0, w: 2.0, h: 0.45, fontSize: 18, bold: true, color: NAVY, align: 'center', valign: 'top', isTextBox: true, margin: 0 });
  s.addText(d, { x, y: 3.45, w: 2.0, h: 0.8, fontSize: 13, color: MUTED, align: 'center', valign: 'top', isTextBox: true, margin: 0 });
  if (i < 4) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + 2.0, y: 2.05, w: 0.38, h: 0.3, fill: { color: ORANGE }, line: { color: ORANGE } });
});
s.addText([{ text: 'Built by us on top of Sarvam: ', options: { bold: true, color: ORANGE } }, { text: 'voice agent on every page · read-back · compare and correct · talk over it · landmark → LGD place · no-made-up-facts checks · engineer board' }], { x: M, y: 4.3, w: W - 2 * M, h: 0.55, fontSize: 14, color: INK, valign: 'top', isTextBox: true, margin: 0 });
[['100 / 100', 'live checks in Tamil, English, Tanglish'], ['66', 'automated tests'], ['0', 'npm dependencies'], ['1 file', 'per state (config)']].forEach(([big, small], i) => {
  const x = M + i * 3.07;
  card(s, x, 4.95, 2.85, 1.45, TINT);
  s.addText(big, { x: x + 0.2, y: 5.03, w: 2.45, h: 0.7, fontSize: 30, bold: true, color: i === 0 ? GREEN : NAVY, align: 'center', valign: 'top', isTextBox: true, margin: 0 });
  s.addText(small, { x: x + 0.2, y: 5.72, w: 2.45, h: 0.6, fontSize: 13, color: INK, align: 'center', valign: 'top', isTextBox: true, margin: 0 });
});
s.addNotes('What we built ourselves: the whole conversation layer on top of Sarvam: page-aware voice agents on every page, read-back, comparing two descriptions, name check, delete with confirm, reopen, talk-over (barge-in), noise-aware recording, place matching to LGD, and the grounding checks. Edge-case report: docs/round3/EDGE-TEST-REPORT.md (Tamil 38, English 36, Tanglish 14, bad input 12).');

// ---------- 8. Main task by voice ----------
s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Technical depth' });
s.addText('The main task, end to end by voice', { placeholder: 'title' });
const flow = [['02-record.png', '1. Say the problem', 'District, problem and landmark from one sentence; read back in one line'], ['03-review.png', '2. Check and submit', 'Says what is missing; change urgency or name by voice; "submit"'], ['04-status.png', '3. Track and reopen', 'Status line and history; "issue முடியல" reopens it']];
flow.forEach(([f, h, d], i) => {
  const x = M + i * 4.1;
  shot(s, f, x, 1.5, 3.85);
  s.addText(h, { x, y: 4.0, w: 3.85, h: 0.45, fontSize: 18, bold: true, color: NAVY, valign: 'top', isTextBox: true, margin: 0 });
  s.addText(d, { x, y: 4.45, w: 3.85, h: 1.1, fontSize: 14, color: INK, valign: 'top', isTextBox: true, margin: 0 });
});
s.addText('Live demo now; these are screenshots of the same build.', { x: M, y: 5.85, w: 8, h: 0.4, fontSize: 13, italic: true, color: MUTED, valign: 'top', isTextBox: true, margin: 0 });
s.addNotes('Do this live: say CivicVoice once, describe the problem in Tamil, answer yes to the read-back, change urgency by voice on review, submit, then say track my complaints. Strongest feature: the engineer page by Tamil voice.');

// ---------- 9. Engineer side ----------
s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Technical depth' });
s.addText('Engineers update by voice; citizens see proof', { placeholder: 'title' });
{ const w = 7.3, h = w * 529 / 1280;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: M - 0.04, y: 1.5 - 0.04, w: w + 0.08, h: h + 0.08, rectRadius: 0.08, fill: { color: 'FFFFFF' }, line: { color: LINE, width: 1 }, shadow: { type: 'outer', blur: 8, offset: 2, angle: 90, color: '000000', opacity: 0.18 } });
  s.addImage({ path: IMG('05-staff.png'), x: M, y: 1.5, w, h }); }
card(s, 8.2, 1.5, 4.53, 4.4, TINT);
s.addText('Say it in Tamil', { x: 8.45, y: 1.65, w: 4.0, h: 0.45, fontSize: 18, bold: true, color: NAVY, valign: 'top', isTextBox: true, margin: 0 });
s.addText([
  { text: '"முதல் ticket open பண்ணு"', options: { bullet: true, breakLine: true } },
  { text: '"CV 6 வேலை ஆரம்பி"', options: { bullet: true, breakLine: true } },
  { text: '"closed list காட்டு"', options: { bullet: true, breakLine: true } },
  { text: '"Chief Engineer பக்கம்"', options: { bullet: true, breakLine: true } },
  { text: '"முடிஞ்சது" (photo optional)', options: { bullet: true } },
], { x: 8.45, y: 2.15, w: 4.0, h: 2.4, fontSize: 15, color: INK, paraSpaceAfter: 6, valign: 'top', isTextBox: true, margin: 0 });
s.addText('Chief Engineer view shows reopened and over-24-hour tickets, so delays are visible. Demo roles today; email + OTP login is next.', { x: 8.45, y: 4.65, w: 4.0, h: 1.1, fontSize: 14, color: INK, valign: 'top', isTextBox: true, margin: 0 });
s.addNotes('Departments and helplines in config are mock mappings marked verify. Demo roles, no sign-in in the prototype.');

// ---------- 10. Risks ----------
pres.addSection({ title: 'Risks' });
s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Risks' });
s.addText('If something breaks, it still works', { placeholder: 'title' });
const rk10 = [['🔇', 'Speech service down', 'Browser speech + typing'], ['🤖', 'AI wrong or down', 'Rules still fill the form'], ['🔊', 'Noisy street', 'Reads back; fix by voice'], ['💸', 'Cost at scale', 'AI only when unsure'], ['🔒', 'Privacy (DPDP 2023)', 'Consent; no Aadhaar'], ['🏛️', 'State builds its own bot', 'Partner: feed it, serve wards']];
rk10.forEach(([e, r, f], i) => {
  const y = 1.4 + i * 0.84;
  icon(s, M, y, 0.75, e);
  s.addText(r, { x: M + 0.95, y, w: 3.2, h: 0.75, fontSize: 17, bold: true, color: INK, valign: 'middle', isTextBox: true, margin: 0 });
  s.addShape(pres.shapes.RIGHT_ARROW, { x: 4.85, y: y + 0.22, w: 0.45, h: 0.32, fill: { color: GREEN }, line: { color: GREEN } });
  s.addText(f, { x: 5.5, y, w: 3.0, h: 0.75, fontSize: 16, color: GREEN, bold: true, valign: 'middle', isTextBox: true, margin: 0 });
});
card(s, 8.85, 1.45, 3.88, 4.85, 'FFF4EA');
s.addText('Still to learn', { x: 9.1, y: 1.6, w: 3.4, h: 0.45, fontSize: 18, bold: true, color: ORANGE, valign: 'top', isTextBox: true, margin: 0 });
s.addText([
  { text: 'Real elderly voices and dialects', options: { bullet: true, breakLine: true } },
  { text: 'Will a local body connect it?', options: { bullet: true, breakLine: true } },
  { text: 'Cost per complaint at volume', options: { bullet: true, breakLine: true } },
  { text: 'Stopping spam without a login', options: { bullet: true } },
], { x: 9.1, y: 2.15, w: 3.4, h: 3.9, fontSize: 15, color: INK, paraSpaceAfter: 10, valign: 'top', isTextBox: true, margin: 0 });
s.addNotes('Answer straight. Fallbacks are built today: browser speech and the typed box if Sarvam is down; rules if the AI is down; read-back and voice corrections for mishearing. What could kill it: no local body adopting it, and accuracy on real noisy voices. Show the fallback live by turning Wi-Fi off if time allows.');

// ---------- 11. Wispr Flow ----------
s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Risks' });
s.addText('How we used Wispr Flow: we spoke our prompts instead of typing', { placeholder: 'title' });
{ const w = 7.7, h = w * 1008 / 1918;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: M - 0.04, y: 1.45 - 0.04, w: w + 0.08, h: h + 0.08, rectRadius: 0.08, fill: { color: 'FFFFFF' }, line: { color: LINE, width: 1 }, shadow: { type: 'outer', blur: 8, offset: 2, angle: 90, color: '000000', opacity: 0.18 } });
  s.addImage({ path: IMG('wispr-insights.png'), x: M, y: 1.45, w, h });
  s.addText('Wispr Flow Insights on the build laptop, 13 Dec 2026', { x: M, y: 1.5 + h + 0.1, w, h: 0.35, fontSize: 11, italic: true, color: MUTED, valign: 'top', isTextBox: true, margin: 0 }); }
const ws = [['24,959', 'words dictated'], ['221', 'AI prompts spoken (92% of desktop use)'], ['194', 'words per minute']];
ws.forEach(([big, small], k) => {
  const y = 1.45 + k * 1.45;
  card(s, 8.65, y, 4.08, 1.3, TINT);
  s.addText(big, { x: 8.9, y: y + 0.12, w: 3.6, h: 0.6, fontSize: 32, bold: true, color: k === 1 ? ORANGE : NAVY, valign: 'top', isTextBox: true, margin: 0 });
  s.addText(small, { x: 8.9, y: y + 0.72, w: 3.6, h: 0.5, fontSize: 14, color: INK, valign: 'top', isTextBox: true, margin: 0 });
});
s.addText('We spoke our prompts to the coding agent and our test feedback instead of typing them: voice-first, the same way our users will.', { x: 8.65, y: 5.85, w: 4.08, h: 0.75, fontSize: 13, color: INK, valign: 'top', isTextBox: true, margin: 0 });
s.addNotes('Numbers are read from the Wispr Flow Insights screen (Your usage tab): 24,959 words dictated, 221 AI prompts (92%), 194 words per minute, 4-day streak. Say in your own words how you used it.');

// ---------- 12. Roadmap / close ----------
pres.addSection({ title: 'Close' });
s = pres.addSlide({ masterName: 'DARK', sectionTitle: 'Close' });
s.addText('Next 4 years: from complaint form to civic voice layer', { x: M, y: 0.6, w: W - 2 * M, h: 0.8, fontSize: 32, bold: true, color: 'FFFFFF', valign: 'top', isTextBox: true, margin: 0 });
const road = [['Now', 'Tamil + English voice complaints, tracking, reopen, engineer board (demo roles)'], ['Next', 'Logins: citizens by phone number; engineers and senior engineers by email + OTP'], ['Then', 'Complain on behalf of someone else; phone call and WhatsApp voice notes'], ['Later', 'Call back when fixed; group duplicates; more states by config']];
road.forEach(([h, d], i) => {
  const x = M + i * 3.07;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.8, w: 2.85, h: 2.6, rectRadius: 0.12, fill: { color: '17385C' }, line: { color: '17385C' } });
  s.addText(h, { x: x + 0.25, y: 1.95, w: 2.4, h: 0.5, fontSize: 20, bold: true, color: 'F5B57A', valign: 'top', isTextBox: true, margin: 0 });
  s.addText(d, { x: x + 0.25, y: 2.5, w: 2.4, h: 1.8, fontSize: 15, color: 'FFFFFF', valign: 'top', isTextBox: true, margin: 0 });
});
s.addText('Ask: one ward to pilot with, and feedback on the voice flow today.', { x: M, y: 4.9, w: W - 2 * M, h: 0.6, fontSize: 20, color: 'FFFFFF', valign: 'top', isTextBox: true, margin: 0 });
s.addText('Speech, voice and AI providers can be swapped; the trust rules and the language and place data stay.', { x: M, y: 5.5, w: W - 2 * M, h: 0.6, fontSize: 15, color: 'B8C4D6', valign: 'top', isTextBox: true, margin: 0 });
s.addNotes('Close on the long view: channels change (app, phone, WhatsApp), models change, the trust layer and data stay. Thank the jury.');

// ---------- Appendix A: weak network ----------
pres.addSection({ title: 'Appendix' });
s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Appendix' });
s.addText('Appendix: built for a weak network', { placeholder: 'title' });
[['≈ 3 KB/s', 'voice sent while you speak (Opus, 24 kbps)'], ['≈ 28 KB', 'one short spoken reply'], ['≈ 240 KB', 'to open the whole app, once'], ['0', 'apps to install: runs in the browser']].forEach(([big, small], k) => {
  const x = M + k * 3.07;
  card(s, x, 1.35, 2.85, 1.8, TINT);
  s.addText(big, { x: x + 0.2, y: 1.5, w: 2.45, h: 0.75, fontSize: 32, bold: true, color: k === 0 ? ORANGE : NAVY, align: 'center', valign: 'top', isTextBox: true, margin: 0 });
  s.addText(small, { x: x + 0.2, y: 2.3, w: 2.45, h: 0.8, fontSize: 13, color: INK, align: 'center', valign: 'top', isTextBox: true, margin: 0 });
});
[['📝', 'Text is always on screen', 'Voice is a bonus, not a requirement'], ['💾', 'Drafts saved on the phone', 'Nothing is lost if the network drops'], ['🔁', 'Speech fallback', 'If server speech fails, the browser listens'], ['⚡', 'Rules first', 'Most commands need no AI round trip']].forEach(([e, h, d], k) => {
  const x = M + (k % 2) * 6.15, y = 3.45 + Math.floor(k / 2) * 1.35;
  icon(s, x, y, 0.8, e);
  s.addText(h, { x: x + 1.0, y: y + 0.02, w: 4.9, h: 0.4, fontSize: 17, bold: true, color: INK, valign: 'top', isTextBox: true, margin: 0 });
  s.addText(d, { x: x + 1.0, y: y + 0.42, w: 4.9, h: 0.35, fontSize: 13, color: MUTED, valign: 'top', isTextBox: true, margin: 0 });
});
src(s, 'Sizes measured on the local build, 13 Dec 2026. Not yet tested on a real 2G/3G network.');
s.addNotes('How the weak-network promise is implemented: voice is recorded as Opus at 24 kbps (about 3 KB per second); a short spoken reply is about 28 KB; the whole app is about 240 KB on first open and needs no install. Text is always shown, drafts are saved in the browser, the browser speech engine takes over if server speech fails, and the word rules answer most commands without calling the AI. Honest limit: measured sizes, not a field test on 2G/3G.');

// ---------- Appendix B: tested ----------
s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: 'Appendix' });
s.addText('Appendix: tested, and every voice is logged', { placeholder: 'title' });
const areas = ['Page commands', 'Page AI', 'Review edits', 'Yes / no / clear', 'District (LGD)', 'Problem type', 'Compare 1st/2nd', 'Engineer board', 'Bad input', 'Speech round trip'];
const counts = [33, 7, 6, 9, 6, 7, 4, 7, 12, 9];
s.addChart(pres.charts.BAR, [{ name: 'Passed', labels: areas, values: counts }], {
  x: M, y: 1.3, w: 6.3, h: 4.6, barDir: 'bar', chartColors: [GREEN.replace('#', '')],
  showTitle: true, title: '100 / 100 live checks passed (run 2)', titleFontSize: 14, titleColor: NAVY, titleFontFace: '+mn-lt',
  showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 11, dataLabelColor: INK, dataLabelFontFace: '+mn-lt',
  catAxisLabelColor: INK, catAxisLabelFontSize: 11, catAxisLabelFontFace: '+mn-lt', catAxisOrientation: 'maxMin',
  valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, showLegend: false,
});
[['38', 'Tamil'], ['36', 'English'], ['14', 'Tanglish'], ['12', 'bad input']].forEach(([n, l], k) => {
  const x = M + k * 1.58;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 6.0, w: 1.45, h: 0.5, rectRadius: 0.25, fill: { color: TINT }, line: { color: LINE } });
  s.addText([{ text: n + ' ', options: { bold: true, color: NAVY } }, { text: l, options: { color: INK } }], { x, y: 6.0, w: 1.45, h: 0.5, fontSize: 12, align: 'center', valign: 'middle', isTextBox: true, margin: 0 });
});
{ const f = IMG('voice-log.png'); const w = 5.7, h = 3.4;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 7.03 - 0.04, y: 1.45 - 0.04, w: w + 0.08, h: h + 0.08, rectRadius: 0.06, fill: { color: 'FFFFFF' }, line: { color: LINE, width: 1 }, shadow: { type: 'outer', blur: 8, offset: 2, angle: 90, color: '000000', opacity: 0.18 } });
  s.addImage({ path: f, x: 7.03, y: 1.45, w, h, sizing: { type: 'contain', w, h } });
  s.addText('Voice log: every sentence heard and what the app did with it. Misses show in orange, so word lists keep improving.', { x: 7.03, y: 5.0, w, h: 0.8, fontSize: 13, color: INK, valign: 'top', isTextBox: true, margin: 0 }); }
src(s, 'Script: docs/round3/edge-run.js · Report: docs/round3/EDGE-TEST-REPORT.md · Run 1: 99/100 ("Ooty" alone; fixed) · Run 2: 100/100 · Synthetic Sarvam voices, not human speakers');
s.addNotes('Two full runs of 100 live checks against the real server. Run 1 found one bug: "Ooty" alone did not map to The Nilgiris; fixed with place aliases. Run 2 passed 100 of 100. 66 unit tests also pass. The voice log keeps every sentence heard and the decision, so misses can be added to the word lists.');

(async () => {
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log('wrote', OUT);
})();
