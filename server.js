const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const GH_TOKEN = process.env['FFX-G'] || process.env.FFX_G || '';
const GH_REPO = (process.env['FFX-REPO'] || process.env.FFX_REPO || process.env.RENDER_GIT_REPO_SLUG || '').trim();
const GH_BRANCH = (process.env['FFX-BRANCH'] || process.env.FFX_BRANCH || 'ffx-data').trim();
const GH_API = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '');
const GH_DIR = 'ffx-data';
const USE_GH = !!GH_TOKEN;

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;

const ADMIN_PASSWORD = process.env['FFX-PASS'] || process.env.FFX_PASS || '';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT_DIR, 'data'));
// One-time safe migration: preserve existing local Site Editor config/uploads
// when a Render Persistent Disk is mounted at a new DATA_DIR.
(function migrateLegacyData() {
  const legacy = path.resolve(path.join(ROOT_DIR, 'data'));
  if (DATA_DIR === legacy || !fs.existsSync(path.join(legacy, 'config.json')) || fs.existsSync(path.join(DATA_DIR, 'config.json'))) return;
  function copyMissing(src, dst) {
    fs.mkdirSync(dst, { recursive: true });
    fs.readdirSync(src, { withFileTypes: true }).forEach(function (entry) {
      const a = path.join(src, entry.name), b = path.join(dst, entry.name);
      if (entry.isDirectory()) copyMissing(a, b);
      else if (!fs.existsSync(b)) fs.copyFileSync(a, b);
    });
  }
  try { copyMissing(legacy, DATA_DIR); console.log('Existing ARiYAN data copied to DATA_DIR'); }
  catch (e) { console.error('Could not migrate existing ARiYAN data:', e.message); }
})();
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const SESSION_MS = 12 * 60 * 60 * 1000;
// Customer login sessions use the same 12-hour lifetime as admin sessions.
const CUSTOMER_SESSION_MS = SESSION_MS;
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon'
};

const BLOCKED_NAMES = new Set(['server.js', 'package.json', 'package-lock.json', 'admin.html']);

const DEFAULT_PACKAGES = [
  { label: '200 FF LIKE- প্রতিদিন ১ আইডিতে ১বার', name: '200 FF LIKE', price: 30 },
  { label: '3000 FF LIKE- 15 দিন এ পাবেন', name: '3000 FF LIKE', price: 450 },
  { label: '6000 FF LIKE- 30 দিন এ পাবেন', name: '6000 FF LIKE', price: 900 },
  { label: '12000 FF LIKE- 60 দিন এ পাবেন', name: '12000 FF LIKE', price: 1800 }
];

const DEFAULT_BANNERS = ['default:Banner 1.jpg', 'default:Banner 2.jpg', 'default:Banner 3.jpg'];
const DEFAULT_QUICK = [
  { label: 'WhatsApp', url: '' },
  { label: 'Telegram', url: '' },
  { label: 'Join Group', url: '' },
  { label: 'YouTube', url: '' },
  { label: 'Email', url: '' }
];
const MAX_BANNERS = 10;

const PRODUCTS = [
  { key: 'ff',  view: 'ffView',  hash: 'ff-likes',         grid: 'pkGrid',    img: 'ffBanner' },
  { key: 'uid', view: 'uidView', hash: 'uid-topup',        grid: 'uidPkGrid', img: 'uid' },
  { key: 'wm',  view: 'wmView',  hash: 'weekly-monthly',   grid: 'wmPkGrid',  img: 'wm' },
  { key: 'wl',  view: 'wlView',  hash: 'weekly-lite',      grid: 'wlPkGrid',  img: 'wl' },
  { key: 'lu',  view: 'luView',  hash: 'level-up-pass',    grid: 'luPkGrid',  img: 'lu' },
  { key: 'in',  view: 'inView',  hash: 'indonesia-server', grid: 'inPkGrid',  img: 'in' },
  { key: 'uc',  view: 'ucView',  hash: 'uid-checker',      grid: null,        img: 'uc' }
];

const IMAGES = {
  logo:     { file: 'Main logo.jpg',          prefix: 'logo' },
  ffBanner: { file: 'FF LIKES.jpg',           prefix: 'ff-banner' },
  uid:      { file: 'UID TOPUP (BD).jpg',     prefix: 'img-uid' },
  wm:       { file: 'WEEKLYMONTHLY.jpg',      prefix: 'img-wm' },
  wl:       { file: 'WEEKLY LITE.jpg',        prefix: 'img-wl' },
  lu:       { file: 'LEVEL UP PASS.jpg',      prefix: 'img-lu' },
  in:       { file: 'INDONESIA SERVER.jpg',   prefix: 'img-in' },
  uc:       { file: 'uid checker.jpg',        prefix: 'img-uc' },
  pop:      { file: 'Notification.jpg',       prefix: 'img-pop' }
};
const IMG_KEYS = Object.keys(IMAGES);

const TEXTS = [
  { id: 'siteName', label: 'Website name', def: 'Nickname', max: 40 },
  { id: 'adminBrandName', label: 'Shared brand name (Admin header, sidebar and page title)', def: 'AURA ARIYAN X TOPUP', max: 80 },
  { id: 'sec1', label: 'Home section title (top)', def: 'FREE FIRE TOPUP', max: 60, wrap: ['<em>', '</em>'] },
  { id: 'sec2', label: 'Home section title (UID Checker)', def: 'UID CHECKER', max: 60, wrap: ['<em>', '</em>'] },
  { id: 'pop', label: 'Popup message', def: 'সবথেকে কম দামে টপ করার জন্য সেরা ওয়েবসাইট\n১০০% বিশ্বস্ত ও দ্রুত ডেলিভারিতে\nঅর্ডার করুন নিশ্চিন্তে 🥰', max: 400, multi: true },
  { id: 'hours', label: 'Support hours', def: 'সকাল ৮টা থেকে রাত ১২টা', max: 60 },
  { id: 'connectTitle', label: 'Stay Connected title', def: 'STAY CONNECTED', max: 40 },
  { id: 'connectSub', label: 'Stay Connected message', def: 'কোন সমস্যায় পড়লে হোয়াটসঅ্যাপ এ যোগাযোগ করবেন। তাহলে দ্রুত সমাধান পেয়ে যাবেন।', max: 300, multi: true },
  { id: 'supportTitle', label: 'Support Center title', def: 'SUPPORT CENTER', max: 40 },
  { id: 'waHelpLabel', label: 'WhatsApp HelpLine label', def: 'WhatsApp HelpLine', max: 40 },
  { id: 'tgHelpLabel', label: 'Telegram HelpLine label', def: 'Telegram HelpLine', max: 40 },
  { id: 'contactPhone', label: 'Personal contact phone number', def: '', max: 30 },

  { id: 'warn', label: 'Footer warning', def: '১৮ বছরের নিচে অভিভাবকের অনুমতি ছাড়া অর্ডার করা সম্পূর্ণ নিষিদ্ধ।', max: 300, multi: true },
  { id: 'dlTitle', label: 'App download title', def: 'DOWNLOAD OUR MOBILE APP', max: 60 },
  { id: 'playUrl', label: 'Google Play link', def: '', max: 300, url: true },
  { id: 'howOrderUrl', label: 'How to Order video link (all packages)', def: '', max: 500, url: true },
  { id: 'redeemCodeUrl', label: 'My Codes Redeem Code link', def: '', max: 500, url: true },
  { id: 'acctWelcomeTitle', label: 'Account Welcome title', def: 'Welcome Back', max: 80 },
  { id: 'acctWelcomeSub', label: 'Account Welcome subtitle', def: 'Welcome to your account dashboard', max: 160 },
  { id: 'acctLoginTitle', label: 'Login title', def: 'Sign in to continue', max: 80 },
  { id: 'acctLoginSub', label: 'Login subtitle', def: 'Access your account securely', max: 160 },
  { id: 'acctGoogleText', label: 'Google login text', def: 'Continue with Google', max: 80 },
  { id: 'acctForgotText', label: 'Forgot password text', def: 'Forgot Password?', max: 80 },
  { id: 'acctRegisterTitle', label: 'Registration title', def: 'Create an account', max: 80 },
  { id: 'acctRegisterSub', label: 'Registration subtitle', def: 'Enter your details to get started', max: 160 },
  { id: 'acctGoogleSub', label: 'Google sign-in subtitle', def: 'Quick and secure sign in', max: 100 },
  { id: 'acctEmailPlaceholder', label: 'Email placeholder', def: 'Enter your email', max: 100 },
  { id: 'acctNameLabel', label: 'Registration name label', def: 'Full name', max: 60 },
  { id: 'acctNamePlaceholder', label: 'Registration name placeholder', def: 'Enter your full name', max: 100 },
  { id: 'acctPhoneLabel', label: 'Registration phone label', def: 'Phone number', max: 60 },
  { id: 'acctPhonePlaceholder', label: 'Registration phone placeholder', def: 'Enter phone number', max: 100 },
  { id: 'acctPasswordPlaceholder', label: 'Registration password placeholder', def: 'Create password', max: 100 },
  { id: 'acctLoginPasswordPlaceholder', label: 'Login password placeholder', def: 'Enter your password', max: 100 },
  { id: 'acctConfirmLabel', label: 'Confirm password label', def: 'Confirm password', max: 60 },
  { id: 'acctConfirmPlaceholder', label: 'Confirm password placeholder', def: 'Repeat password', max: 100 },
  { id: 'acctRegisterDivider', label: 'Registration divider text', def: 'OR REGISTER WITH DETAILS', max: 100 },
  { id: 'acctEmailDivider', label: 'Login divider text', def: 'OR CONTINUE WITH EMAIL', max: 100 },
  { id: 'acctRegisterButton', label: 'Registration button text', def: 'Create Account', max: 80 },
  { id: 'acctAlreadyText', label: 'Already account text', def: 'Already have an account? Sign in', max: 120 },
  { id: 'acctNewUserText', label: 'New user prompt', def: 'New user AURA ARiYAN X Topup?', max: 80 },
  { id: 'acctFastTitle', label: 'Fast feature title', def: 'Fast', max: 60 },
  { id: 'acctFastSub', label: 'Fast feature subtitle', def: 'Instant access', max: 100 },
  { id: 'acctSecureTitle', label: 'Secure feature title', def: 'Secure', max: 60 },
  { id: 'acctSecureSub', label: 'Secure feature subtitle', def: 'Safe login', max: 100 },
  { id: 'acctTrustedTitle', label: 'Trusted feature title', def: 'Trusted', max: 60 },
  { id: 'acctTrustedSub', label: 'Trusted feature subtitle', def: 'Easy & reliable', max: 100 },
  { id: 'acctSafeTitle', label: 'Safety note title', def: 'Your data is safe', max: 80 },
  { id: 'acctSafeSub', label: 'Safety note subtitle', def: 'Secure authentication protects your account.', max: 160 },
  { id: 'acctCreateText', label: 'Create account text', def: 'Create an account', max: 80 },
  { id: 'acctEmailLabel', label: 'Email label', def: 'Email address', max: 60 },
  { id: 'acctPasswordLabel', label: 'Password label', def: 'Password', max: 60 },
  { id: 'acctSignInText', label: 'Sign in button text', def: 'Sign In', max: 60 },
  { id: 'acctProfileSub', label: 'My Account subtitle', def: 'Your account overview and activity', max: 160 },
  { id: 'acctVerifiedText', label: 'Verified account badge', def: 'Verified Account', max: 80 },
  { id: 'acctRankTitle', label: 'Rank section title', def: 'CURRENT RANK', max: 80 },
  { id: 'acctRankSub', label: 'Rank section subtitle', def: 'Your membership level', max: 160 },
  { id: 'acctRankJourney', label: 'Rank Journey title', def: 'Rank Journey', max: 80 },
  { id: 'acctRankBronze', label: 'Bronze Rank label', def: 'Bronze', max: 40 },
  { id: 'acctRankSilver', label: 'Silver Rank label', def: 'Silver', max: 40 },
  { id: 'acctRankGold', label: 'Gold Rank label', def: 'Gold', max: 40 },
  { id: 'acctRankPlatinum', label: 'Platinum Rank label', def: 'Platinum', max: 40 },
  { id: 'acctRankDiamond', label: 'Diamond Rank label', def: 'Diamond', max: 40 },
  { id: 'acctRankHeroic', label: 'Heroic Rank label', def: 'Heroic', max: 40 },
  { id: 'acctRankMaster', label: 'Master Rank label', def: 'Master', max: 40 },
  { id: 'acctRankGrandMaster', label: 'Grand Master Rank label', def: 'Grand Master', max: 40 }
];

function emptyAccountSupport() {
  return {
    social: [
      { label: 'WhatsApp', url: '' }, { label: 'Telegram', url: '' },
      { label: 'YouTube', url: '' }, { label: 'Group', url: '' },
      { label: 'Email', url: '' }, { label: 'Phone', url: '' }
    ],
    helplines: [
      { label: 'WhatsApp HelpLine', url: '' },
      { label: 'Telegram HelpLine', url: '' }
    ],
    legal: [
      { label: 'About Us', url: '' }, { label: 'Terms & Conditions', url: '' },
      { label: 'Privacy Policy', url: '' }, { label: 'Refund & Return Policy', url: '' },
      { label: 'Help Center', url: '' }
    ]
  };
}
function emptyCfg() { return { logo: null, ffBanner: null, banners: null, quick: null, images: null, prod: null, texts: null, accountSupport: null, paymentSettings: null, categories: [], customProducts: [] }; }
function sanitizePaymentSettings(input) {
  const x = input && typeof input === 'object' ? input : {};
  const out = {};
  ['bkashNumber','nagadNumber','walletBkashNumber','walletNagadNumber','instantBkashNumber','instantNagadNumber'].forEach(k => { const v=String(x[k]||'').replace(/[^0-9+]/g,'').slice(0,20); if(v) out[k]=v; });
  ['walletLogoUrl','instantLogoUrl','bkashLogoUrl','nagadLogoUrl','addMoneyBannerUrl','facebookUrl','youtubeUrl','howToVideoUrl',
   'tileSendUrl','tileRechargeUrl','tileCashoutUrl','tilePaymentUrl',
   'tilesBannerUrl','bkashTilesBannerUrl','nagadTilesBannerUrl',
   'bkashTileSendUrl','bkashTileRechargeUrl','bkashTileCashoutUrl','bkashTilePaymentUrl',
   'nagadTileSendUrl','nagadTileRechargeUrl','nagadTileCashoutUrl','nagadTilePaymentUrl'
  ].forEach(k => { const raw=String(x[k]||'').trim(); if(raw.startsWith('/uploads/')) { out[k]=raw.slice(0,300); return; } const v=cleanUrl(raw); if(v) out[k]=v; });
  ['walletLogoFile','instantLogoFile'].forEach(k => { const v=String(x[k]||''); if(SAFE_FILE.test(v)) out[k]=v; });
  // Multi-line instruction rules (plain text, max 4000 chars)
  ['bkashInstructions','nagadInstructions'].forEach(k => {
    let t = String(x[k] || '').replace(/\r/g, '').slice(0, 4000).trim();
    if (t) out[k] = t;
  });
  // Short editable labels on payment detail page (per method)
  ['paymentSelectText','trxIdTitle','bkashPaymentSelectText','nagadPaymentSelectText','bkashPaymentClickText','nagadPaymentClickText'].forEach(k => {
    let t = String(x[k] || '').replace(/\r/g, '').slice(0, 120).trim();
    if (t) out[k] = t;
  });
  return out;
}
function sanitizeAccountSupport(input) {
  const d = emptyAccountSupport(), src = input && typeof input === 'object' ? input : {};
  function rows(key, count, emailIndex, phoneIndex) {
    const arr = Array.isArray(src[key]) ? src[key] : [];
    return d[key].map(function (def, i) {
      const x = arr[i] || {};
      let url = String(x.url == null ? '' : x.url).trim().slice(0, 300);
      if (url) {
        if (i === emailIndex) url = cleanEmailLink(url);
        else if (i === phoneIndex) {
          const tel = url.replace(/^tel:/i, '').replace(/[^0-9+]/g, '').slice(0, 20);
          if (!tel) throw new Error('Phone number ঠিক নেই');
          url = 'tel:' + tel;
        } else url = cleanUrl(url);
      }
      return { label: String(x.label == null ? def.label : x.label).trim().slice(0, 60), url: url };
    });
  }
  return {
    social: rows('social', 6, 4, 5),
    helplines: rows('helplines', 2, -1, -1),
    legal: rows('legal', 5, -1, -1)
  };
}
let config = emptyCfg();
function imgGet(c, k) { return (k === 'logo' || k === 'ffBanner') ? c[k] : ((c.images && c.images[k]) || null); }
function imgSet(next, k, v) {
  if (k === 'logo' || k === 'ffBanner') { next[k] = v; return; }
  const m = Object.assign({}, next.images || {});
  if (v) m[k] = v; else delete m[k];
  next.images = Object.keys(m).length ? m : null;
}
function uploadedFiles(c) {
  const out = [c.logo, c.ffBanner].concat(Array.isArray(c.banners) ? c.banners : []);
  if (c.images && typeof c.images === 'object') Object.keys(c.images).forEach(function (k) { out.push(c.images[k]); });
  return out.filter(isUploaded);
}
let renderCache = null;
let cfgVersion = 0;

const SAFE_FILE = /^[a-z0-9._-]+$/i;

function sanitizePackages(list) {
  if (!Array.isArray(list)) throw new Error('প্যাকেজ লিস্ট ঠিক নেই');
  if (list.length < 1) throw new Error('কমপক্ষে ১টি প্যাকেজ রাখতে হবে');
  if (list.length > 40) throw new Error('সর্বোচ্চ ৪০টি প্যাকেজ রাখা যাবে');
  return list.map(function (p, i) {
    const label = String((p && p.label) || '').trim().slice(0, 140);
    let name = String((p && p.name) || '').trim().slice(0, 100);
    const price = Number(p && p.price);
    if (!label) throw new Error('প্যাকেজ ' + (i + 1) + ': নাম/বিবরণ ফাঁকা');
    if (!Number.isFinite(price) || price < 0 || price > 10000000) throw new Error('প্যাকেজ ' + (i + 1) + ': প্রাইস ঠিক নেই');
    if (!name) name = label;
    return { label: label, name: name, price: Math.round(price * 100) / 100 };
  });
}

function safeCatalogId(v) { return String(v || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40); }
function safeCatalogImage(v) { const x=String(v||'').trim().slice(0,500); return !x || /^(https?:\/\/|\/[^\/])/i.test(x) ? x : ''; }
function sanitizeCategories(list) {
  if (!Array.isArray(list) || list.length > 40) throw new Error('সর্বোচ্চ ৪০টি ক্যাটাগরি রাখা যাবে');
  const seen = new Set();
  return list.map(function (c, i) {
    const id = safeCatalogId(c && c.id) || ('cat_' + (i + 1));
    if (seen.has(id)) throw new Error('ক্যাটাগরি ID ডুপ্লিকেট'); seen.add(id);
    const name = String(c && c.name || '').trim().slice(0, 60);
    if (!name) throw new Error('ক্যাটাগরির নাম দিন');
    return { id:id, name:name, icon:safeCatalogImage(c && c.icon), enabled:c.enabled !== false, sortOrder:i };
  });
}
function sanitizeCustomProducts(list) {
  if (!Array.isArray(list) || list.length > 300) throw new Error('সর্বোচ্চ ৩০০টি প্রোডাক্ট রাখা যাবে');
  const seen = new Set();
  return list.map(function (p, i) {
    const key = safeCatalogId(p && p.key);
    if (!/^cp_[a-zA-Z0-9_-]{4,36}$/.test(key) || seen.has(key)) throw new Error('প্রোডাক্ট ID ঠিক নেই'); seen.add(key);
    const categoryId = safeCatalogId(p && p.categoryId), name = String(p && p.name || '').trim().slice(0,80);
    if (!name || !categoryId) throw new Error('প্রোডাক্টের নাম ও ক্যাটাগরি আবশ্যক');
    return { key:key, categoryId:categoryId, name:name, title:String(p.title || name).trim().slice(0,80), image:safeCatalogImage(p.image), pill:String(p.pill || '').trim().slice(0,60), server:String(p.server || 'BD').trim().slice(0,40), packages:(function(){const a=sanitizePackages(p.packages||[]);if(a.some(x=>x.price<=0))throw new Error('নতুন প্রোডাক্টের প্যাকেজের দাম ০-এর বেশি হতে হবে');return a})(), rules:Array.isArray(p.rules)?p.rules.map(x=>String(x||'').trim().slice(0,300)).filter(Boolean).slice(0,20):[], enabled:p.enabled !== false, sortOrder:i };
  });
}

function sanitizeProd(c) {
  const o = {};
  if (!c || typeof c !== 'object') return o;
  ['name', 'title', 'pill'].forEach(function (k) { if (typeof c[k] === 'string' && c[k].trim()) o[k] = c[k].trim().slice(0, 80); });
  if (c.packages) o.packages = sanitizePackages(c.packages);
  if (Array.isArray(c.rules)) o.rules = c.rules.map(function (x) { return String(x == null ? '' : x).trim().slice(0, 300); }).filter(Boolean).slice(0, 20);
  return o;
}

function sanitizeBanners(list) {
  if (!Array.isArray(list)) throw new Error('ব্যানার লিস্ট ঠিক নেই');
  if (list.length < 1) throw new Error('কমপক্ষে ১টি ব্যানার রাখতে হবে');
  if (list.length > MAX_BANNERS) throw new Error('সর্বোচ্চ ' + MAX_BANNERS + 'টি ব্যানার রাখা যাবে');
  return list.map(function (e) {
    e = String(e);
    if (DEFAULT_BANNERS.indexOf(e) !== -1 || SAFE_FILE.test(e)) return e;
    throw new Error('ব্যানারের নাম ঠিক নেই');
  });
}

function cleanUrl(u) {
  u = String(u == null ? '' : u).trim().slice(0, 300);
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  if (!/^https?:\/\/[^\s<>"']+$/i.test(u)) throw new Error('লিংক ঠিক নেই');
  return u;
}

function cleanEmailLink(u) {
  u = String(u == null ? '' : u).trim().slice(0, 254);
  if (!u) return '';
  if (/^mailto:/i.test(u)) u = u.slice(7);
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(u)) throw new Error('Email ঠিকানা ঠিক নেই');
  return 'mailto:' + u;
}

function sanitizeQuick(list) {
  if (!Array.isArray(list) || (list.length !== 4 && list.length !== 5)) throw new Error('বাটনের তথ্য ঠিক নেই');
  return list.map(function (q, i) {
    return {
      label: String((q && q.label) || '').trim().slice(0, 30) || DEFAULT_QUICK[i].label,
      url: i === 4 ? cleanEmailLink(q && q.url) : cleanUrl(q && q.url)
    };
  });
}

function bannerSrc(e) {
  return e.indexOf('default:') === 0 ? '/' + encodeURI(e.slice(8)) : '/uploads/' + e;
}
function bannerList() { return config.banners || DEFAULT_BANNERS; }
function isUploaded(e) { return typeof e === 'string' && e.indexOf('default:') !== 0 && SAFE_FILE.test(e); }

function loadLocal() {
  config = emptyCfg();
  try {
    const j = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    if (typeof j.logo === 'string' && SAFE_FILE.test(j.logo) && fs.existsSync(path.join(UPLOAD_DIR, j.logo))) config.logo = j.logo;
    if (typeof j.ffBanner === 'string' && SAFE_FILE.test(j.ffBanner) && fs.existsSync(path.join(UPLOAD_DIR, j.ffBanner))) config.ffBanner = j.ffBanner;
    if (j.images && typeof j.images === 'object') {
      const im = {};
      IMG_KEYS.forEach(function (k) {
        const n = j.images[k];
        if (k !== 'logo' && k !== 'ffBanner' && typeof n === 'string' && SAFE_FILE.test(n) && fs.existsSync(path.join(UPLOAD_DIR, n))) im[k] = n;
      });
      if (Object.keys(im).length) config.images = im;
    }
    const pr = {};
    if (j.prod && typeof j.prod === 'object') {
      PRODUCTS.forEach(function (p) {
        if (!j.prod[p.key]) return;
        try { const c = sanitizeProd(j.prod[p.key]); if (Object.keys(c).length) pr[p.key] = c; } catch (e) {}
      });
    }
    if (j.ffPackages) { try { pr.ff = Object.assign({}, pr.ff, { packages: sanitizePackages(j.ffPackages) }); } catch (e) {} }
    if (Object.keys(pr).length) config.prod = pr;
    if (j.texts && typeof j.texts === 'object') {
      const tx = {};
      TEXTS.forEach(function (t) { if (typeof j.texts[t.id] === 'string' && j.texts[t.id].trim()) tx[t.id] = j.texts[t.id].trim().slice(0, t.max); });
      if (Object.keys(tx).length) config.texts = tx;
    }
    if (j.banners) {
      const b = sanitizeBanners(j.banners).filter(function (e) { return !isUploaded(e) || fs.existsSync(path.join(UPLOAD_DIR, e)); });
      config.banners = b.length ? b : null;
    }
    if (j.quick) config.quick = sanitizeQuick(j.quick);
    if (j.accountSupport) { try { config.accountSupport = sanitizeAccountSupport(j.accountSupport); } catch (e) {} }
    if (j.paymentSettings) { try { config.paymentSettings = sanitizePaymentSettings(j.paymentSettings); } catch (e) {} }
    if (Array.isArray(j.categories)) { try { config.categories = sanitizeCategories(j.categories); } catch (e) {} }
    if (Array.isArray(j.customProducts)) { try { config.customProducts = sanitizeCustomProducts(j.customProducts); } catch (e) {} }
  } catch (e) {}
  cfgVersion++;
  renderCache = null;
}

function writeLocalConfig(obj) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const tmp = CONFIG_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, CONFIG_FILE);
}

const storage = { mode: USE_GH ? 'github' : 'local', ok: !USE_GH, error: null, repo: GH_REPO, branch: GH_BRANCH };
const shas = {};
let chain = Promise.resolve();
function enqueue(fn) { const run = chain.then(fn); chain = run.catch(function () {}); return run; }

function encPath(p) { return p.split('/').map(encodeURIComponent).join('/'); }
function contentsUrl(p) { return '/repos/' + GH_REPO + '/contents/' + encPath(p); }

async function gh(method, urlPath, body, accept) {
  const headers = {
    'Authorization': 'Bearer ' + GH_TOKEN,
    'Accept': accept || 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'ffx-admin'
  };
  if (body) headers['Content-Type'] = 'application/json';
  try {
    return await fetch(GH_API + urlPath, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  } catch (e) {
    throw new Error('GitHub এর সাথে যোগাযোগ করা যাচ্ছে না, একটু পরে আবার চেষ্টা করুন');
  }
}

function ghErr(status) {
  if (status === 401) return new Error('GitHub টোকেন (FFX-G) ঠিক নেই বা মেয়াদ শেষ');
  if (status === 403) return new Error('GitHub: অনুমতি নেই বা রেট লিমিট। টোকেনে Contents → Read and write দিন');
  if (status === 404) return new Error('GitHub: repo (' + GH_REPO + ') পাওয়া যায়নি বা টোকেনের এই repo তে অ্যাক্সেস নেই');
  return new Error('GitHub সমস্যা (' + status + ')');
}

async function ensureBranch() {
  const b = await gh('GET', '/repos/' + GH_REPO + '/branches/' + encodeURIComponent(GH_BRANCH));
  if (b.ok) return;
  if (b.status !== 404) throw ghErr(b.status);

  const rp = await gh('GET', '/repos/' + GH_REPO);
  if (!rp.ok) throw ghErr(rp.status);
  const def = (await rp.json()).default_branch;
  const ref = await gh('GET', '/repos/' + GH_REPO + '/git/ref/heads/' + encodeURIComponent(def));
  if (!ref.ok) throw ghErr(ref.status);
  const sha = (await ref.json()).object.sha;
  const mk = await gh('POST', '/repos/' + GH_REPO + '/git/refs', { ref: 'refs/heads/' + GH_BRANCH, sha: sha });
  if (!mk.ok && mk.status !== 422) throw ghErr(mk.status);
}

async function ghPut(p, buf, msg) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const body = { message: msg, content: buf.toString('base64'), branch: GH_BRANCH };
    if (shas[p]) body.sha = shas[p];
    const r = await gh('PUT', contentsUrl(p), body);
    if (r.ok) { shas[p] = (await r.json()).content.sha; return; }
    if (attempt === 0 && (r.status === 409 || r.status === 422)) {
      const g = await gh('GET', contentsUrl(p) + '?ref=' + encodeURIComponent(GH_BRANCH));
      if (g.ok) shas[p] = (await g.json()).sha; else delete shas[p];
      continue;
    }
    throw ghErr(r.status);
  }
  throw new Error('GitHub এ সেভ করা যায়নি, আবার চেষ্টা করুন');
}

async function ghDelete(p, msg) {
  const g = await gh('GET', contentsUrl(p) + '?ref=' + encodeURIComponent(GH_BRANCH));
  if (g.status === 404) return;
  if (!g.ok) throw ghErr(g.status);
  const sha = (await g.json()).sha;
  const r = await gh('DELETE', contentsUrl(p), { message: msg, sha: sha, branch: GH_BRANCH });
  delete shas[p];
  if (!r.ok && r.status !== 404) throw ghErr(r.status);
}

async function ghDownload(p) {
  const r = await gh('GET', contentsUrl(p) + '?ref=' + encodeURIComponent(GH_BRANCH), null, 'application/vnd.github.raw+json');
  if (!r.ok) throw ghErr(r.status);
  return Buffer.from(await r.arrayBuffer());
}

let retryTimer = null;
async function initStorage() {
  loadLocal();
  if (!USE_GH) return;
  if (!GH_REPO) {
    storage.ok = false;
    storage.error = 'repo নাম পাওয়া যায়নি। Render Environment এ FFX-REPO = username/repo দিন';
    return;
  }
  try {
    await ensureBranch();
    const r = await gh('GET', contentsUrl(GH_DIR + '/config.json') + '?ref=' + encodeURIComponent(GH_BRANCH));
    if (r.ok) {
      const j = await r.json();
      shas[GH_DIR + '/config.json'] = j.sha;
      const remote = JSON.parse(Buffer.from(j.content, 'base64').toString('utf8'));
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      const remoteFiles = uploadedFiles(remote);
      for (const n of remoteFiles) {
        if (typeof n === 'string' && SAFE_FILE.test(n) && !fs.existsSync(path.join(UPLOAD_DIR, n))) {
          fs.writeFileSync(path.join(UPLOAD_DIR, n), await ghDownload(GH_DIR + '/uploads/' + n));
        }
      }
      writeLocalConfig(remote);
      loadLocal();
    } else if (r.status === 404) {

      if (Object.keys(config).some(function (k) { return config[k]; })) {
        await enqueue(async function () {
          const localFiles = uploadedFiles(config);
          for (const n of localFiles) {
            await ghPut(GH_DIR + '/uploads/' + n, fs.readFileSync(path.join(UPLOAD_DIR, n)), 'Initial sync');
          }
          await ghPut(GH_DIR + '/config.json', Buffer.from(JSON.stringify(config, null, 2)), 'Initial sync');
        });
      }
    } else {
      throw ghErr(r.status);
    }
    storage.ok = true;
    storage.error = null;
  } catch (e) {
    storage.ok = false;
    storage.error = e.message || 'GitHub সংযোগ হয়নি';
    console.log('GitHub init error:', storage.error);
    if (!retryTimer) {
      retryTimer = setTimeout(function () { retryTimer = null; ready = initStorage(); }, 30000);
      retryTimer.unref();
    }
  }
}

async function commit(next, msg, add, del) {
  if (USE_GH && !storage.ok) throw new Error('GitHub এর সাথে এখনো সংযোগ হয়নি। উপরের "আবার চেষ্টা করুন" চাপুন।');
  if (USE_GH) {
    await enqueue(async function () {
      const done = [];
      try {
        for (const f of add) { await ghPut(GH_DIR + '/uploads/' + f.name, f.buf, msg); done.push(f.name); }
        await ghPut(GH_DIR + '/config.json', Buffer.from(JSON.stringify(next, null, 2)), msg);
      } catch (e) {
        for (const n of done) { try { await ghDelete(GH_DIR + '/uploads/' + n, 'Rollback'); } catch (_) {} }
        throw e;
      }
    });
  }
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  add.forEach(function (f) { fs.writeFileSync(path.join(UPLOAD_DIR, f.name), f.buf); });
  writeLocalConfig(next);
  config = next;
  cfgVersion++;
  renderCache = null;
  del.forEach(function (n) {
    removeUpload(n);
    if (USE_GH) enqueue(function () { return ghDelete(GH_DIR + '/uploads/' + n, 'Remove old image'); }).catch(function () {});
  });
}

let ready = initStorage();

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function packagesHtml(list) {
  return list.map(function (p) {
    return '        <button type="button" class="pk" data-name="' + esc(p.name) + '" data-price="' + esc(p.price) +
      '"><span>' + esc(p.label) + '</span><b>BDT ' + esc(p.price) + '</b></button>';
  }).join('\n');
}

function unesc(s) { return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'); }
function stripTags(s) { return String(s).replace(/<[^>]+>/g, ''); }
function jsStr(s) { return JSON.stringify(String(s)).replace(/</g, '\\u003c'); }
function parseDefaults(html) {
  const out = {};
  PRODUCTS.forEach(function (p) {
    const d = { name: '', title: '', pill: '', packages: [], rules: [] };
    const cm = html.match(new RegExp('data-open="' + p.hash + '"[^>]*>[\\s\\S]*?<p>([\\s\\S]*?)</p>'));
    if (cm) d.name = unesc(stripTags(cm[1])).trim();
    const s = html.indexOf('<main class="wrap" id="' + p.view + '"');
    const e = s < 0 ? -1 : html.indexOf('</main>', s);
    if (s >= 0 && e > s) {
      const seg = html.slice(s, e);
      let m = seg.match(/<h1>([\s\S]*?)<\/h1>/); if (m) d.title = unesc(stripTags(m[1])).trim();
      m = seg.match(/<span class="pv-pill">(?:<svg[\s\S]*?<\/svg>)?([\s\S]*?)<\/span>/); if (m) d.pill = unesc(m[1]).trim();
      const gm = p.grid && seg.match(new RegExp('<div class="pk-grid" id="' + p.grid + '">([\\s\\S]*?)</div>'));
      if (gm) {
        const re = /<button[^>]*class="pk"[^>]*data-name="([^"]*)"[^>]*data-price="([^"]*)"[^>]*>\s*<span>([\s\S]*?)<\/span>/g; let b;
        while ((b = re.exec(gm[1]))) d.packages.push({ label: unesc(b[3]).trim(), name: unesc(b[1]), price: Number(b[2]) });
      }
      const rm = seg.match(/<ul class="rl">([\s\S]*?)<\/ul>/);
      if (rm) { const re = /<li>([\s\S]*?)<\/li>/g; let b; while ((b = re.exec(rm[1]))) d.rules.push(unesc(stripTags(b[1])).trim()); }
    }
    out[p.key] = d;
  });
  return out;
}
let defCache = { mtime: 0, v: null };
function getDefaults() {
  try {
    const f = path.join(ROOT_DIR, 'FFX.html');
    const st = fs.statSync(f);
    if (!defCache.v || defCache.mtime !== st.mtimeMs) defCache = { mtime: st.mtimeMs, v: parseDefaults(fs.readFileSync(f, 'utf8')) };
    return defCache.v;
  } catch (e) { return {}; }
}

function applyProducts(html) {
  const P = config.prod || {};
  PRODUCTS.forEach(function (p) {
    const c = P[p.key];
    if (!c) return;
    if (c.name) html = html.replace(new RegExp('(data-open="' + p.hash + '"[^>]*>[\\s\\S]*?<p>)[\\s\\S]*?(</p>)'), function (m, a, b) { return a + esc(c.name) + b; });
    const s = html.indexOf('<main class="wrap" id="' + p.view + '"');
    const e = s < 0 ? -1 : html.indexOf('</main>', s);
    if (s < 0 || e < 0) return;
    let seg = html.slice(s, e);
    if (c.title) seg = seg.replace(/(<h1>)[\s\S]*?(<\/h1>)/, function (m, a, b) { return a + esc(c.title) + b; });
    if (c.pill) seg = seg.replace(/(<span class="pv-pill">(?:<svg[\s\S]*?<\/svg>)?)[\s\S]*?(<\/span>)/, function (m, a, b) { return a + esc(c.pill) + b; });
    if (c.packages && p.grid) seg = seg.replace(new RegExp('(<div class="pk-grid" id="' + p.grid + '">)[\\s\\S]*?(</div>)'), function (m, a, b) { return a + '\n' + packagesHtml(c.packages) + '\n      ' + b; });
    if (c.rules) seg = seg.replace(/(<ul class="rl">)[\s\S]*?(<\/ul>)/, function (m, a, b) { return a + '\n' + c.rules.map(function (r) { return '        <li>' + esc(r) + '</li>'; }).join('\n') + '\n      ' + b; });
    html = html.slice(0, s) + seg + html.slice(e);
  });
  return html;
}

function applyTexts(html, inj) {
  const T = config.texts || {};
  if (T.siteName) {
    const v = esc(T.siteName);
    html = html.split('<title>Nickname</title>').join('<title>' + v + '</title>')
      .split('data-site-name>Nickname<').join('data-site-name>' + v + '<')
      .split('alt="Nickname"').join('alt="' + v + '"')
      .split("(typeof website_name !== 'undefined'").join("(window.__SITE ? window.__SITE : typeof website_name !== 'undefined'");
    inj.push('window.__SITE = ' + jsStr(T.siteName) + ';');
  }
  if (T.pop) {
    html = html.split("(typeof notification_text !== 'undefined'").join("(window.__POP ? window.__POP : typeof notification_text !== 'undefined'");
    inj.push('window.__POP = ' + jsStr(T.pop) + ';');
    html = html.replace(/(<p id="popText">)[\s\S]*?(<\/p>)/, function (m, a, b) { return a + esc(T.pop).split(/\r?\n/).join('<br>') + b; });
  }
  TEXTS.forEach(function (t) {
    if (!T[t.id] || t.id === 'siteName' || t.id === 'pop' || t.id === 'playUrl' || t.url) return;
    const w = t.wrap || ['>', '<'];
    html = html.split(w[0] + t.def + w[1]).join(w[0] + esc(T[t.id]) + w[1]);
  });
  if (T.hours) html = html.split(TEXTS.filter(function (t) { return t.id === 'hours'; })[0].def).join(esc(T.hours));
  // Apply Stay Connected / Support Center texts (data-tx markers)
  ['connectTitle','connectSub','supportTitle','waHelpLabel','tgHelpLabel','hours'].forEach(function (id) {
    var defEntry = TEXTS.filter(function (t) { return t.id === id; })[0];
    if (!defEntry) return;
    var val = (T[id] != null && String(T[id]).trim()) ? String(T[id]).trim() : defEntry.def;
    // Replace inner content of data-tx="id">...</ >
    var re = new RegExp('(data-tx="' + id + '">)([\\s\\S]*?)(</)', 'g');
    html = html.replace(re, function (_m, a, _old, c) { return a + esc(val).replace(/\n/g, '<br>') + c; });
  });

  if (T.playUrl) html = html.replace('<a class="play" href="#">', '<a class="play" href="' + esc(T.playUrl) + '" target="_blank" rel="noopener noreferrer">');
  inj.push('window.__REDEEM_CODE_URL = ' + jsStr(T.redeemCodeUrl || '') + ';');
  if (T.howOrderUrl) {
    // Share the configured URL with each package script. Those scripts set the
    // anchor href during initialization, so a server-only href replacement is
    // otherwise overwritten by their legacy HOWTO_URL = '#' value.
    inj.push('window.__HOW_ORDER_URL = ' + jsStr(T.howOrderUrl) + ';');
    html = html.replace(/(<a class="how" id="(?:uidHow|wmHow|wlHow|luHow|inHow)") href="#"/g, '$1 href="' + esc(T.howOrderUrl) + '" target="_blank" rel="noopener noreferrer"');
  }
  return html;
}

function applySiteConfig(html) {
  const inj = [];

  if (config.banners) {
    const slides = config.banners.map(function (e, i) {
      return '      <div class="slide"><img src="' + esc(bannerSrc(e)) + '" alt="Banner ' + (i + 1) + '" draggable="false" decoding="async"></div>';
    }).join('\n');
    const dots = config.banners.map(function (e, i) { return '<i' + (i === 0 ? ' class="on"' : '') + '></i>'; }).join('');
    html = html.replace(/(<div class="track" id="track">)[\s\S]*?(<\/div>\s*<div class="dots" id="dots">)[\s\S]*?(<\/div>)/, function (m, a, b, c) {
      return a + '\n' + slides + '\n    ' + b + dots + c;
    });
  }

  if (config.quick) {
    const icons = ['wa', 'tg', 'grp', 'yt'], keys = ['whatsapp-link', 'telegram-channel', 'telegram-group', 'youtube-channel'], small = ['Chat', 'Support', 'Group', 'Channel'];
    const items = config.quick.slice(0, 4).map(function (x, i) {
      return '    <a class="q" href="#" data-link="' + keys[i] + '"><span class="ic"><svg class="f"><use href="#' + icons[i] + '"/></svg></span><span><small>' + small[i] + '</small><b>' + esc(x.label) + '</b></span></a>';
    }).join('\n');
    html = html.replace(/(<div class="quick">)[\s\S]*?(<\/div>)/, function (m, a, b) { return a + '\n' + items + '\n  ' + b; });
    const L = { wa: config.quick[0].url, tgCh: config.quick[1].url, tgGrp: config.quick[2].url, yt: config.quick[3].url, email: (config.quick[4] && config.quick[4].url) || '' };
    if (L.tgCh || L.tgGrp || L.yt || L.wa || L.email) {
      inj.push('window.__LINKS = ' + JSON.stringify(L).replace(/</g, '\\u003c') + ';');
      html = html.split("bindLinks('[data-link=\"telegram-channel\"]', validTgCh);").join("bindLinks('[data-link=\"telegram-channel\"]', (window.__LINKS && window.__LINKS.tgCh) || validTgCh);");
      html = html.split("bindLinks('[data-link=\"telegram-group\"]', validTgGrp);").join("bindLinks('[data-link=\"telegram-group\"]', (window.__LINKS && window.__LINKS.tgGrp) || validTgGrp);");
      html = html.split("bindLinks('[data-link=\"youtube-channel\"]', validYtCh);").join("bindLinks('[data-link=\"youtube-channel\"]', (window.__LINKS && window.__LINKS.yt) || validYtCh);");
      html = html.split("bindLinks('[data-link=\"whatsapp-link\"]', validWa);").join("bindLinks('[data-link=\"whatsapp-link\"]', (window.__LINKS && window.__LINKS.wa) || validWa);");
      html = html.split("bindLinks('[data-link=\"whatsapp-helpline\"]', validWa);").join("bindLinks('[data-link=\"whatsapp-helpline\"]', (window.__LINKS && window.__LINKS.wa) || validWa);");
    }
  }
  // My Account Stay Connected / Support Center uses its own independent links.
  // These data attributes deliberately do not use the homepage's shared data-link bindings.
  const AS = sanitizeAccountSupport(config.accountSupport || emptyAccountSupport());
  function setAccountAnchor(attr, rows) {
    rows.forEach(function (item, i) {
      const re = new RegExp('(<a\\b[^>]*' + attr + '="' + i + '"[^>]*)(>)');
      html = html.replace(re, function (_m, before, close) {
        const isLegal = attr === 'data-acct-legal';
        const href = isLegal ? '#policy-' + ['about','terms','privacy','refund','help'][i] : (item.url || '#');
        const disabled = !isLegal && !item.url ? ' aria-disabled="true" style="pointer-events:none;opacity:.65"' : '';
        return before.replace(/\s+href="[^"]*"/, '') + ' href="' + esc(href) + '"' +
          (!isLegal && item.url && !/^tel:/i.test(item.url) ? ' target="_blank" rel="noopener noreferrer"' : '') + disabled + close;
      });
      const labelRe = new RegExp('(<a\\b[^>]*' + attr + '="' + i + '"[^>]*>)([\\s\\S]*?)(</a>)');
      html = html.replace(labelRe, function (_m, a, body, c) {
        if (attr === 'data-acct-social') return a + body + c;
        if (attr === 'data-acct-helpline') return a + body.replace(/(<span>)[\s\S]*?(<\/span>)/, '$1' + esc(item.label) + '$2') + c;
        return a + esc(item.label) + c;
      });
    });
  }
  setAccountAnchor('data-acct-social', AS.social);
  setAccountAnchor('data-acct-helpline', AS.helplines);
  setAccountAnchor('data-acct-legal', AS.legal);

  const personalPhone = (config.texts && config.texts.contactPhone) || '';
  if (personalPhone) {
    const tel = personalPhone.replace(/[^0-9+]/g, '').slice(0, 20);
    inj.push('window.__PERSONAL_PHONE = ' + JSON.stringify(tel).replace(/</g, '\\u003c') + ';');
  }
  html = applyProducts(html);
  html = applyTexts(html, inj);
  if (inj.length) html = html.replace('window.ACCOUNT_CONFIG = window.ACCOUNT_CONFIG || {};', function (m) { return m + '\n' + inj.join('\n'); });
  return html;
}

function getHomePage(cb) {
  const file = path.join(ROOT_DIR, 'FFX.html');
  fs.stat(file, function (err, st) {
    if (err || !st.isFile()) return cb(null);
    if (renderCache && renderCache.mtime === st.mtimeMs && renderCache.cfgVersion === cfgVersion) return cb(renderCache);
    fs.readFile(file, 'utf8', function (e2, html) {
      if (e2) return cb(null);
      IMG_KEYS.forEach(function (k) {
        const f = imgGet(config, k);
        if (f) html = html.split(IMAGES[k].file).join('/uploads/' + f);
      });
      html = applySiteConfig(html);
      const raw = Buffer.from(html, 'utf8');
      zlib.gzip(raw, function (e3, gz) {
        renderCache = { mtime: st.mtimeMs, cfgVersion: cfgVersion, raw: raw, gz: e3 ? null : gz };
        cb(renderCache);
      });
    });
  });
}

function sendHome(req, res) {
  getHomePage(function (page) {
    if (!page) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const headers = {
      'Content-Type': MIME_TYPES['.html'],
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*',
      'Vary': 'Accept-Encoding'
    };
    const wantsGzip = page.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (wantsGzip) headers['Content-Encoding'] = 'gzip';
    res.writeHead(200, headers);
    res.end(wantsGzip ? page.gz : page.raw);
  });
}

const SECRET = crypto.createHash('sha256').update('ffx-admin-secret:' + (ADMIN_PASSWORD || 'ffx-default-admin')).digest();
const CUSTOMER_SECRET = crypto.createHash('sha256').update('ffx-customer-secret:' + (process.env.CUSTOMER_SECRET || ADMIN_PASSWORD || 'ffx-default-customer')).digest();

function safeEq(a, b) {
  const A = crypto.createHash('sha256').update(String(a)).digest();
  const B = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(A, B);
}
function sign(exp) { return crypto.createHmac('sha256', SECRET).update(String(exp)).digest('hex'); }
function makeToken() { const exp = Date.now() + SESSION_MS; return { token: exp + '.' + sign(exp), expires: exp }; }
function checkToken(t) {
  if (!ADMIN_PASSWORD || typeof t !== 'string') return false;
  const parts = t.split('.');
  if (parts.length !== 2 || !/^\d+$/.test(parts[0])) return false;
  if (Number(parts[0]) < Date.now()) return false;
  return safeEq(parts[1], sign(parts[0]));
}
function isAuthed(req) {
  const h = req.headers['authorization'] || '';
  return checkToken(h.startsWith('Bearer ') ? h.slice(7).trim() : '');
}

const LOCK_MS = 15 * 60 * 1000;
const fails = new Map();
let globalFails = { n: 0, first: Date.now() };
function clientIp(req) {
  return ((req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || 'unknown';
}
function lockedFor(ip) {
  const now = Date.now();
  if (now - globalFails.first > LOCK_MS) globalFails = { n: 0, first: now };
  if (globalFails.n >= 40) return LOCK_MS - (now - globalFails.first);
  const f = fails.get(ip);
  if (!f) return 0;
  if (now - f.first > LOCK_MS) { fails.delete(ip); return 0; }
  return f.n >= 5 ? LOCK_MS - (now - f.first) : 0;
}
function recordFail(ip) {
  const f = fails.get(ip);
  if (!f || Date.now() - f.first > LOCK_MS) fails.set(ip, { n: 1, first: Date.now() });
  else f.n++;
  globalFails.n++;
}
setInterval(function () {
  const now = Date.now();
  fails.forEach(function (v, k) { if (now - v.first > LOCK_MS) fails.delete(k); });
}, 5 * 60 * 1000).unref();


// -------------------------------------------------------
// Customer accounts, manual wallet deposits and orders
// -------------------------------------------------------
const CUSTOMER_DB = path.join(DATA_DIR, 'customers.json');
const SUPABASE_URL = String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || '';
const USE_SUPABASE = !!(SUPABASE_URL && SUPABASE_SECRET_KEY);
const CUSTOMER_DEFAULTS = { users: [], deposits: [], orders: [], transactions: [], orderPayments: [], smsEvents: [] };
let customerDB = Object.assign({}, CUSTOMER_DEFAULTS);
let customerSaveQueue = Promise.resolve();
function supabaseRequest(method, query, body) {
  return new Promise(function (resolve, reject) {
    const url = new URL(SUPABASE_URL + '/rest/v1/ariyan_app_data' + query);
    const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const req = https.request(url, { method: method, headers: {
      apikey: SUPABASE_SECRET_KEY,
      Authorization: 'Bearer ' + SUPABASE_SECRET_KEY,
      Accept: 'application/json',
      ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}),
      ...(method === 'POST' ? { Prefer: 'resolution=merge-duplicates,return=minimal' } : {})
    } }, function (res) {
      let raw = ''; res.setEncoding('utf8');
      res.on('data', function (chunk) { raw += chunk; });
      res.on('end', function () {
        if (res.statusCode < 200 || res.statusCode >= 300) return reject(new Error('Supabase Database error (' + res.statusCode + '): ' + raw.slice(0, 500)));
        let parsed = null; try { parsed = raw ? JSON.parse(raw) : null; } catch (_) {}
        resolve(parsed);
      });
    });
    req.setTimeout(15000, function () { req.destroy(new Error('Supabase connection timeout')); });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
}
async function initCustomerDB() {
  if (!USE_SUPABASE) throw new Error('Render Environment-এ SUPABASE_URL এবং SUPABASE_SECRET_KEY সেট করুন');
  const rows = await supabaseRequest('GET', '?id=eq.customers&select=payload', undefined);
  if (rows && rows.length && rows[0].payload && typeof rows[0].payload === 'object') {
    customerDB = Object.assign({}, CUSTOMER_DEFAULTS, rows[0].payload);
  } else {
    customerDB = Object.assign({}, CUSTOMER_DEFAULTS);
    await supabaseRequest('POST', '?on_conflict=id', { id: 'customers', payload: customerDB, updated_at: new Date().toISOString() });
  }
  ensurePublicCustomerIds();
  await customerSaveQueue;
  console.log('Customer accounts storage: Supabase connected');
}
function autoApproveSmsMatchedPayment(match, event) {
  // Test-only demo SMS must always wait for a human Admin approval.
  if (event && event.testOnly) return false;
  // Automatic approval based on SMS metadata and one exact pending website match.
  // This is not provider-side settlement verification.
  if (!match || !event || event.autoApprovedAt) return false;
  const now = new Date().toISOString();
  if (match.type === 'deposit') {
    const d = customerDB.deposits.find(x => x.id === match.id);
    if (!d || d.status !== 'pending') return false;
    const u = customerDB.users.find(x => x.id === d.userId);
    if (!u) return false;
    u.balance = Math.round((Number(u.balance || 0) + Number(d.amount)) * 100) / 100;
    d.status = 'approved'; d.reviewedAt = now; d.approvedBy = 'sms_reader_auto';
    customerDB.transactions.push({ id: newId('txn'), userId: u.id, type: 'deposit', amount: d.amount,
      description: d.method + ' deposit auto-approved by SMS match', depositId: d.id, createdAt: now });
  } else if (match.type === 'order_payment') {
    const op = customerDB.orderPayments.find(x => x.id === match.id);
    if (!op || op.status !== 'pending') return false;
    const order = { id: nextOrderId(), userId: op.userId, email: op.email, product: op.product,
      productName: op.productName || op.product, packageName: op.packageName, price: op.price,
      playerId: op.playerId, server: op.server, status: 'completed', paymentStatus: 'approved',
      paymentMethod: op.method, paymentTrxId: op.trxId, deliveryMethod: 'unassigned', supplierId: '',
      supplierOrderId: '', deliveryNote: '', createdAt: now };
    customerDB.orders.push(order);
    customerDB.transactions.push({ id: newId('txn'), userId: op.userId, type: 'purchase', amount: -op.price,
      description: op.product + ' - ' + op.packageName + ' (SMS auto-approved Instant Pay)', orderId: order.id, createdAt: now });
    op.status = 'approved'; op.orderId = order.id; op.reviewedAt = now; op.approvedBy = 'sms_reader_auto';
  } else return false;
  event.status = 'auto_approved'; event.autoApprovedAt = now;
  event.autoApprovedPaymentType = match.type; event.autoApprovedPaymentId = match.id;
  return true;
}
function smsPaymentTimeMatches(payment, event) {
  // Match by the original SMS receipt time, not by delayed server upload time.
  // This allows offline-queued SMS to be processed after connectivity returns,
  // while still requiring the SMS and pending payment to be within five minutes.
  const paymentTime = Date.parse(payment && payment.createdAt || '');
  const smsTime = Date.parse(event && event.receivedAt || '');
  return Number.isFinite(paymentTime) && Number.isFinite(smsTime) && Math.abs(paymentTime - smsTime) <= 5 * 60 * 1000;
}
function refreshSmsMatchForPendingPayment(payment, type) {
  if (!payment || payment.status !== 'pending') return;
  const event = (customerDB.smsEvents || []).find(x => x.method === payment.method && x.trxId === payment.trxId && ['unmatched','amount_mismatch','needs_manual_verification'].includes(x.status));
  if (!event || Math.abs(Number(event.amount) - Number(type === 'deposit' ? payment.amount : payment.price)) >= 0.001 || !smsPaymentTimeMatches(payment, event)) return;
  const sameTrxCount = [
    ...customerDB.deposits.filter(x => x.status === 'pending' && x.method === event.method && x.trxId === event.trxId),
    ...customerDB.orderPayments.filter(x => x.status === 'pending' && x.method === event.method && x.trxId === event.trxId)
  ].length;
  const exactCount = [
    ...customerDB.deposits.filter(x => x.status === 'pending' && x.method === event.method && x.trxId === event.trxId && Math.abs(Number(x.amount) - Number(event.amount)) < 0.001),
    ...customerDB.orderPayments.filter(x => x.status === 'pending' && x.method === event.method && x.trxId === event.trxId && Math.abs(Number(x.price) - Number(event.amount)) < 0.001)
  ].length;
  if (exactCount !== 1 || sameTrxCount !== 1) { event.status = 'ambiguous_match'; return; }
  event.status = 'matched_pending_admin_verification';
  event.matchedPaymentType = type === 'deposit' ? 'deposit' : 'order_payment';
  event.matchedPaymentId = payment.id;
  event.matchedUserId = payment.userId;
  event.matchedAt = new Date().toISOString();
  if (event.testOnly) payment.testOnly = true;
  autoApproveSmsMatchedPayment({ type: type === 'deposit' ? 'deposit' : 'order_payment', id: payment.id, userId: payment.userId }, event);
}
function saveCustomerDB() {
  const snapshot = JSON.parse(JSON.stringify(customerDB));
  if (USE_SUPABASE) {
    customerSaveQueue = customerSaveQueue.catch(function () {}).then(function () {
      return supabaseRequest('POST', '?on_conflict=id', { id: 'customers', payload: snapshot, updated_at: new Date().toISOString() });
    });
    return customerSaveQueue;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = CUSTOMER_DB + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, CUSTOMER_DB);
  return Promise.resolve();
}
// Stable, unique five-digit public customer ID (kept separate from the private auth ID).
function ensurePublicCustomerIds() {
  const used = new Set(customerDB.users.map(u => String(u.publicId || '')).filter(v => /^\d{5}$/.test(v)));
  let changed = false;
  customerDB.users.forEach(u => {
    if (!/^\d{5}$/.test(String(u.publicId || '')) || customerDB.users.some(v => v !== u && v.publicId === u.publicId)) {
      let id;
      do { id = String(10000 + crypto.randomInt(0, 90000)); } while (used.has(id));
      u.publicId = id; used.add(id); changed = true;
    }
  });
  if (changed) saveCustomerDB();
}
ready = Promise.all([ready, initCustomerDB()]);
function customerToken(userId) {
  const exp = Date.now() + CUSTOMER_SESSION_MS;
  const payload = userId + '.' + exp;
  const sig = crypto.createHmac('sha256', CUSTOMER_SECRET).update('customer:' + payload).digest('hex');
  return payload + '.' + sig;
}
function customerFromRequest(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  const a = token.split('.');
  if (a.length !== 3 || !/^\d+$/.test(a[1]) || Number(a[1]) < Date.now()) return null;
  const expected = crypto.createHmac('sha256', CUSTOMER_SECRET).update('customer:' + a[0] + '.' + a[1]).digest('hex');
  if (!safeEq(a[2], expected)) return null;
  const user = customerDB.users.find(u => u.id === a[0]) || null;
  if (!user) return null;
  if (user.banned && user.banUntil && new Date(user.banUntil).getTime() <= Date.now()) {
    user.banned=false; user.banUntil=null; user.banReason=''; user.statusUpdatedAt=new Date().toISOString(); saveCustomerDB();
  }
  return user;
}
function publicUser(u) {
  if (!/^\d{5}$/.test(String(u.publicId || ''))) {
    const used = new Set(customerDB.users.filter(x => x !== u).map(x => String(x.publicId || '')));
    let id; do { id = String(10000 + crypto.randomInt(0, 90000)); } while (used.has(id));
    u.publicId = id; saveCustomerDB();
  }
  return { id:u.id, userId:u.publicId, email:u.email, name:u.name, phone:u.phone || '', balance:u.balance, createdAt:u.createdAt, emailVerified:true, avatar:u.avatar || '', banned:!!u.banned, banUntil:u.banUntil || null, banReason:u.banReason || '', lastDevice:u.lastDevice || null, lastLoginAt:u.lastLoginAt || null };
}
function newId(prefix) { return prefix + '_' + crypto.randomBytes(9).toString('hex'); }
function nextOrderId() {
  let max = 100000;
  for (const o of (customerDB.orders || [])) {
    const n = parseInt(String(o.id || '').replace(/\D/g, ''), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return String(max + 1);
}
function cleanDeviceInfo(v) {
  const d = v && typeof v === 'object' ? v : {};
  return {
    deviceName:String(d.deviceName || '').slice(0,100),
    model:String(d.model || '').slice(0,100),
    brand:String(d.brand || '').slice(0,60),
    platform:String(d.platform || '').slice(0,80),
    userAgent:String(d.userAgent || '').slice(0,300)
  };
}
function activeBanMessage(u) {
  const until=u.banUntil ? new Date(u.banUntil) : null;
  const remaining=until ? Math.max(0,until.getTime()-Date.now()) : null;
  return {error:'এই অ্যাকাউন্টটি Admin দ্বারা সাময়িকভাবে বন্ধ করা হয়েছে।',banned:true,banReason:u.banReason||'Admin দ্বারা সাময়িকভাবে বন্ধ',banNotice:u.banNotice||'Your account has been suspended by the administrator.',banUntil:u.banUntil||null,remainingMs:remaining};
}
function cleanEmail(v) { return String(v || '').trim().toLowerCase().slice(0, 190); }
function passHash(pass, salt) { return crypto.scryptSync(String(pass), salt, 64).toString('hex'); }
// Password recovery OTPs are short-lived, single-use, and kept only in server memory.
const passwordRecovery = new Map();
function recoveryDigest(value) { return crypto.createHmac('sha256', CUSTOMER_SECRET).update(String(value)).digest('hex'); }
function sendRecoveryEmail(to, code) {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  const from = String(process.env.RESET_EMAIL_FROM || '').trim();
  if (!apiKey || !from) return Promise.reject(new Error('Password recovery email is not configured. Set RESEND_API_KEY and RESET_EMAIL_FROM in Render Environment.'));
  const payload = JSON.stringify({
    from, to: [to], subject: 'AURA ARiYAN X Topup — Password Reset OTP',
    html: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#172033"><h2 style="color:#245fc2">AURA ARiYAN X Topup</h2><p>Your password recovery code is:</p><div style="font-size:32px;font-weight:800;letter-spacing:8px;background:#eef3ff;border-radius:12px;padding:18px;text-align:center;color:#245fc2">' + code + '</div><p>This code expires in <b>60 seconds</b>. You can use it only once. If you did not request this, ignore this email.</p></div>'
  });
  return new Promise(function(resolve, reject) {
    const request = https.request({ hostname:'api.resend.com', path:'/emails', method:'POST', headers:{ 'Authorization':'Bearer '+apiKey, 'Content-Type':'application/json', 'Content-Length':Buffer.byteLength(payload) } }, function(response) {
      let raw=''; response.setEncoding('utf8'); response.on('data', chunk => raw += chunk);
      response.on('end', function() {
        if (response.statusCode < 200 || response.statusCode >= 300) return reject(new Error('Email provider rejected the recovery email ('+response.statusCode+').'));
        resolve(true);
      });
    });
    request.on('error', reject); request.setTimeout(12000, function(){ request.destroy(new Error('Email provider timeout')); }); request.end(payload);
  });
}

function validPass(pass) { return typeof pass === 'string' && pass.length >= 8 && pass.length <= 128; }
function userTransactions(userId) { return customerDB.transactions.filter(t => t.userId === userId).slice(-100).reverse(); }
function adminRequired(req) { return isAuthed(req); }

function decodeJwtPayload(idToken) {
  try {
    const part = String(idToken || '').split('.')[1];
    if (!part) return {};
    const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return JSON.parse(json || '{}');
  } catch (e) { return {}; }
}
function makeGoogleOAuthState(){
  const payload=Buffer.from(JSON.stringify({t:Date.now(),n:crypto.randomBytes(24).toString('hex')})).toString('base64url');
  const sig=crypto.createHmac('sha256',CUSTOMER_SECRET).update('google-oauth:'+payload).digest('hex');
  return payload+'.'+sig;
}
function verifyGoogleOAuthState(state){
  try{
    const parts=String(state||'').split('.');if(parts.length!==2)return false;
    const expected=crypto.createHmac('sha256',CUSTOMER_SECRET).update('google-oauth:'+parts[0]).digest();
    const actual=Buffer.from(parts[1],'hex');if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return false;
    const data=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));
    return !!(data&&Number.isFinite(data.t)&&Date.now()-data.t>=0&&Date.now()-data.t<=10*60*1000&&typeof data.n==='string');
  }catch(e){return false}
}
function googleOAuthRedirectUri(req) {
  const configured = String(process.env.GOOGLE_REDIRECT_URI || '').trim();
  if (configured) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return proto + '://' + host + '/auth/google/callback';
}
function googleExchangeCode(code, redirectUri) {
  return new Promise(function(resolve,reject){
    const clientId=String(process.env.GOOGLE_CLIENT_ID||'').trim();
    const clientSecret=String(process.env.GOOGLE_CLIENT_SECRET||'').trim();
    if(!clientId||!clientSecret)return reject(new Error('Render-এ GOOGLE_CLIENT_ID ও GOOGLE_CLIENT_SECRET সেট করতে হবে'));
    const body=new URLSearchParams({code,client_id:clientId,client_secret:clientSecret,redirect_uri:redirectUri,grant_type:'authorization_code'}).toString();
    const req=https.request({hostname:'oauth2.googleapis.com',path:'/token',method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','Content-Length':Buffer.byteLength(body)}},function(r){let data='';r.setEncoding('utf8');r.on('data',c=>data+=c);r.on('end',function(){let parsed={};try{parsed=JSON.parse(data||'{}')}catch(_){}if(r.statusCode!==200||!parsed.id_token)return reject(new Error(parsed.error_description||parsed.error||'Google OAuth code exchange failed'));resolve(parsed.id_token)})});
    req.on('error',reject);req.write(body);req.end();
  });
}
function googleLoginHtml(token,user){
  const safeToken=JSON.stringify(token).replace(/</g,'\\u003c');
  const safeUser=JSON.stringify(user).replace(/</g,'\\u003c');
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Google Login</title></head><body style="font-family:Arial,sans-serif;background:#f0f3ff;text-align:center;padding:40px;color:#24324a">Google Login সফল হয়েছে, ফিরিয়ে নেওয়া হচ্ছে…<script>try{localStorage.setItem("ariyan_customer_token",'+safeToken+');localStorage.setItem("ariyan_customer_user",'+safeUser+')}catch(e){}location.replace("/")</script></body></html>';
}
async function handleGoogleOAuth(req,res,pathname){
  const clientId=String(process.env.GOOGLE_CLIENT_ID||'').trim();
  if(!clientId){res.writeHead(503,{'Content-Type':'text/plain; charset=utf-8'});return res.end('Google Login কনফিগার করা নেই।')}
  const redirectUri=googleOAuthRedirectUri(req);
  if(req.method==='GET'&&pathname==='/auth/google/start'){
    const state=makeGoogleOAuthState();
    const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id',clientId);url.searchParams.set('redirect_uri',redirectUri);url.searchParams.set('response_type','code');url.searchParams.set('scope','openid email profile');url.searchParams.set('state',state);url.searchParams.set('prompt','select_account');
    res.writeHead(302,{'Location':url.toString(),'Cache-Control':'no-store'});return res.end();
  }
  if(req.method==='GET'&&pathname==='/auth/google/callback'){
    const u=new URL(req.url,'https://local.invalid');const state=u.searchParams.get('state')||'',code=u.searchParams.get('code')||'',err=u.searchParams.get('error');
    const stateOk=verifyGoogleOAuthState(state);
    if(!stateOk||err||!code){res.writeHead(400,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end('<meta charset="utf-8"><p>Google Login বাতিল হয়েছে বা state যাচাই ব্যর্থ হয়েছে। আবার চেষ্টা করুন।</p><a href="/">ফিরে যান</a>')}
    try{
      const idToken=await googleExchangeCode(code,redirectUri);const claims=await googleTokenInfo(idToken);
      const email=cleanEmail(claims.email),verified=claims.email_verified===true||claims.email_verified==='true',issuerOk=claims.iss==='accounts.google.com'||claims.iss==='https://accounts.google.com';
      if(claims.aud!==clientId||!verified||!issuerOk||!email)throw new Error('Google অ্যাকাউন্ট যাচাই করা যায়নি');
      let user=customerDB.users.find(x=>x.email===email);
      if(!user){user={id:newId('usr'),email,name:String(claims.name||email.split('@')[0]).trim().slice(0,70),googleSub:String(claims.sub||''),avatar:String(claims.picture||'').slice(0,1000),salt:'',password:'',balance:0,createdAt:new Date().toISOString()};customerDB.users.push(user)}
      else{user.googleSub=String(claims.sub||user.googleSub||'');if(claims.picture)user.avatar=String(claims.picture).slice(0,1000);if(claims.name)user.name=String(claims.name).trim().slice(0,70)}
      if(user.banned&&user.banUntil&&new Date(user.banUntil).getTime()<=Date.now()){user.banned=false;user.banUntil=null;user.banReason=''}
      if(user.banned){
        const until=user.banUntil?new Date(user.banUntil).getTime():0;
        const notice=String(user.banNotice||'Your account has been suspended by the administrator.').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
        const reason=String(user.banReason||'Admin দ্বারা সাময়িকভাবে বন্ধ').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
        const html=`<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Account Suspended</title><body style="margin:0;background:#081225;color:#172033;font-family:Arial;min-height:100vh;display:grid;place-items:center;padding:18px;box-sizing:border-box"><main style="background:white;border-radius:22px;padding:26px 22px;max-width:440px;width:100%;text-align:center;box-sizing:border-box;box-shadow:0 24px 80px #0008"><div style="font-size:48px">⛔</div><h2 style="margin:10px 0;color:#b42335;font-size:25px">ACCOUNT SUSPENDED</h2><p style="color:#53627a;line-height:1.6;margin:8px 0 16px">${notice}</p><p style="background:#fff1f2;border:1px solid #fecdd3;padding:12px;border-radius:12px;text-align:left"><b style="display:block;color:#9f1239;font-size:12px;margin-bottom:5px">REASON</b><span>${reason}</span></p><div id="banCountdown" style="margin:18px 0;padding:15px;background:#f1f5f9;border-radius:12px"><small style="display:block;color:#64748b;font-weight:700;margin-bottom:6px">TIME REMAINING</small><strong id="clock" style="font-size:23px;color:#172554;font-variant-numeric:tabular-nums">${until?'Loading…':'PERMANENT SUSPENSION'}</strong></div><button onclick="location.href='/'" style="width:100%;background:#1d4ed8;color:white;border:0;padding:14px;border-radius:12px;font-weight:bold">LOG OUT</button></main><script>var end=${until};function tick(){if(!end)return;var x=Math.max(0,end-Date.now()),d=Math.floor(x/86400000),h=Math.floor(x%86400000/3600000),m=Math.floor(x%3600000/60000),s=Math.floor(x%60000/1000);document.getElementById('clock').textContent=d+'d '+h+'h '+m+'m '+s+'s remaining';if(x<=0)location.href='/'}tick();setInterval(tick,1000)</script></body></html>`;
        res.writeHead(403,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(html)
      }
      await saveCustomerDB();const token=customerToken(user.id),pub=publicUser(user);res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'"});return res.end(googleLoginHtml(token,pub));
    }catch(e){res.writeHead(400,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end('<meta charset="utf-8"><p>Google Login ব্যর্থ হয়েছে: '+String(e.message||'').replace(/[<>]/g,'')+'</p><a href="/auth/google/start">আবার চেষ্টা করুন</a>')}
  }
  res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Not found');
}

function googleTokenInfo(idToken) {
  return new Promise(function (resolve, reject) {
    const local = decodeJwtPayload(idToken);
    const url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken);
    https.get(url, function (response) {
      let data = '';
      response.setEncoding('utf8');
      response.on('data', function (chunk) { data += chunk; });
      response.on('end', function () {
        let parsed = {};
        try { parsed = JSON.parse(data || '{}'); } catch (_) {}
        if (response.statusCode !== 200) return reject(new Error('Google পরিচয় যাচাই করা যায়নি'));
        // Prefer tokeninfo, fill picture/name from JWT if missing
        if (!parsed.picture && local.picture) parsed.picture = local.picture;
        if (!parsed.name && local.name) parsed.name = local.name;
        if (!parsed.email && local.email) parsed.email = local.email;
        resolve(parsed);
      });
    }).on('error', function () { reject(new Error('Google সার্ভারে সংযোগ করা যায়নি')); });
  });
}

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function readBody(req, limit) {
  return new Promise(function (resolve, reject) {
    let size = 0; const chunks = [];
    req.on('data', function (c) {
      size += c.length;
      if (size > limit) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', function () { resolve(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', reject);
  });
}

async function readJson(req, limit) {
  const txt = await readBody(req, limit || 64 * 1024);
  try { return JSON.parse(txt || '{}'); } catch (e) { throw new Error('bad_json'); }
}

function currentView() {
  const defs = getDefaults();
  const images = {};
  IMG_KEYS.forEach(function (k) {
    const f = imgGet(config, k);
    images[k] = { src: f ? '/uploads/' + f : null, def: '/' + IMAGES[k].file, custom: !!f };
  });
  const P = config.prod || {}, T = config.texts || {};
  const savedQuick = Array.isArray(config.quick) ? config.quick : DEFAULT_QUICK;
  const visibleQuick = savedQuick.slice(0, 5);
  while (visibleQuick.length < 5) visibleQuick.push(DEFAULT_QUICK[visibleQuick.length]);
  return {
    images: images,
    categories: (config.categories || []).map(function(c){return Object.assign({},c)}),
    customProducts: (config.customProducts || []).map(function(p){return Object.assign({},p,{packages:p.packages.map(x=>Object.assign({},x))})}),
    products: PRODUCTS.map(function (p) {
      const c = P[p.key] || {}, d = defs[p.key] || { name: '', title: '', pill: '', packages: [], rules: [] };
      return {
        key: p.key, img: p.img, hasGrid: !!p.grid, hasRules: d.rules.length > 0 || !!c.rules,
        name: c.name || d.name, title: c.title || d.title, pill: c.pill || d.pill,
        packages: c.packages || d.packages, rules: c.rules || d.rules,
        defaults: d, anyCustom: Object.keys(c).length > 0,
        custom: { packages: !!c.packages, rules: !!c.rules }
      };
    }),
    texts: TEXTS.map(function (t) {
      return { id: t.id, label: t.label, def: t.def, value: T[t.id] || t.def, custom: !!T[t.id], multi: !!t.multi, url: !!t.url, max: t.max };
    }),
    banners: bannerList().map(function (e) { return { id: e, src: bannerSrc(e), isDefault: !isUploaded(e) }; }),
    bannersCustom: !!config.banners,
    quick: visibleQuick,
    quickCustom: !!config.quick,
    accountSupport: sanitizeAccountSupport(config.accountSupport || emptyAccountSupport()),
    adminProfilePicture: config.adminProfilePicture ? '/uploads/' + config.adminProfilePicture : '',
    paymentSettings: (function(){ const ps=Object.assign({bkashNumber:'',nagadNumber:'',walletLogoUrl:'',instantLogoUrl:'',bkashLogoUrl:'',nagadLogoUrl:'',addMoneyBannerUrl:'',facebookUrl:'',youtubeUrl:'',howToVideoUrl:''}, config.paymentSettings || {}); if(ps.walletLogoFile) ps.walletLogoUrl='/uploads/'+ps.walletLogoFile; if(ps.instantLogoFile) ps.instantLogoUrl='/uploads/'+ps.instantLogoFile; return ps; })(),
    maxBanners: MAX_BANNERS,
    storage: { mode: storage.mode, ok: storage.ok, error: storage.error, repo: storage.repo, branch: storage.branch },
    persistent: USE_GH || !!process.env.DATA_DIR
  };
}

function detectImage(buf) {
  if (buf.length > 12 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return 'png';
  if (buf.length > 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'jpg';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function removeUpload(name) {
  if (name && SAFE_FILE.test(name)) fs.unlink(path.join(UPLOAD_DIR, name), function () {});
}

async function handleApi(req, res, pathname) {
  try {

    // Public, privacy-safe homepage feed: latest 10 orders and lifetime-spend leaderboard.
    if (req.method === 'GET' && pathname === '/api/public/home-stats') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const usersById = new Map((customerDB.users || []).map(u => [u.id, u]));
      const latest = (customerDB.orders || []).slice().sort((a,b) =>
        Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0)
      ).slice(0, 10).map(o => {
        const u = usersById.get(o.userId) || {};
        return {
          name: String(u.name || 'Player').slice(0, 60),
          avatar: String(u.avatar || '').slice(0, 1000),
          packageName: String(o.packageName || o.product || 'Top Up').slice(0, 100),
          price: Number(o.price || 0),
          status: String(o.status || 'pending').slice(0, 30),
          createdAt: o.createdAt || ''
        };
      });
      const spend = new Map();
      (customerDB.orders || []).forEach(o => {
        if (!o.userId || String(o.status || '').toLowerCase() === 'rejected') return;
        spend.set(o.userId, (spend.get(o.userId) || 0) + Number(o.price || 0));
      });
      const leaderboard = Array.from(spend.entries()).map(([userId, total]) => {
        const u = usersById.get(userId) || {};
        return {
          name: String(u.name || 'Player').slice(0, 60),
          avatar: String(u.avatar || '').slice(0, 1000),
          points: Math.round(total * 100) / 100,
          specialTitle: String(u.specialTitle || u.gangRole || u.roleTitle || (u.gangMaster === true ? 'Gang Master' : '') || '').replace(/[<>]/g, '').trim().slice(0, 40)
        };
      }).sort((a,b) => b.points - a.points).slice(0, 10);
      return sendJson(res, 200, { recentOrders: latest, totalOrders: (customerDB.orders || []).length, leaderboard });
    }

    if (req.method === 'GET' && pathname === '/api/site-branding') {
      const logoFile = imgGet(config, 'logo');
      return sendJson(res, 200, { logo: logoFile ? '/uploads/' + logoFile : '/Main%20logo.jpg', policyBrandName: String(config.policyBrandName || 'AURA ARiYAN X TOPUP') });
    }
    if (req.method === 'GET' && pathname === '/api/account-ui-texts') {
      const T = config.texts || {}; const out = {};
      TEXTS.filter(function(x){ return x.id.indexOf('acct') === 0; }).forEach(function(x){ out[x.id] = T[x.id] || x.def; });
      return sendJson(res, 200, out);
    }
    if (req.method === 'GET' && pathname === '/api/auth/config') {
      return sendJson(res, 200, { googleClientId: process.env.GOOGLE_CLIENT_ID || '' });
    }
    if (req.method === 'POST' && pathname === '/api/auth/google') {
      const b = await readJson(req, 16384);
      const credential = String(b.credential || '');
      const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
      if (!clientId) return sendJson(res, 503, { error: 'Google Login এখনো কনফিগার করা হয়নি। Render-এ GOOGLE_CLIENT_ID সেট করুন।' });
      if (!credential || credential.length > 10000) return sendJson(res, 400, { error: 'Google credential পাওয়া যায়নি' });
      let claims;
      try { claims = await googleTokenInfo(credential); }
      catch (e) { return sendJson(res, 401, { error: e.message || 'Google Login যাচাই ব্যর্থ হয়েছে' }); }
      const email = cleanEmail(claims.email);
      const verified = claims.email_verified === true || claims.email_verified === 'true';
      const issuerOk = claims.iss === 'accounts.google.com' || claims.iss === 'https://accounts.google.com';
      if (claims.aud !== clientId || !verified || !issuerOk || !email) {
        return sendJson(res, 401, { error: 'Google অ্যাকাউন্ট যাচাই করা যায়নি' });
      }
      let u = customerDB.users.find(function (x) { return x.email === email; });
      if (!u) {
        u = { id:newId('usr'), email:email, name:String(claims.name || email.split('@')[0]).trim().slice(0,70),
          googleSub:String(claims.sub || ''), avatar:String(claims.picture || '').slice(0,1000), salt:'', password:'', balance:0, createdAt:new Date().toISOString(), lastDevice:cleanDeviceInfo({deviceName:req.headers['sec-ch-ua-platform']||req.headers['user-agent']||'Unknown device',model:req.headers['sec-ch-ua-model']||'',platform:req.headers['sec-ch-ua-platform']||'',userAgent:req.headers['user-agent']||''}), lastLoginAt:new Date().toISOString() };
        customerDB.users.push(u);
      } else {
        // Verified Google email links to the existing account; wallet and password stay unchanged.
        u.googleSub = String(claims.sub || u.googleSub || '');
        if (claims.picture) u.avatar = String(claims.picture).slice(0,1000);
        if (claims.name) u.name = String(claims.name).trim().slice(0,70);
      }
      if (u.banned && u.banUntil && new Date(u.banUntil).getTime() <= Date.now()) { u.banned=false; u.banUntil=null; u.banReason=''; }
      if (u.banned) return sendJson(res, 403, activeBanMessage(u));
      await saveCustomerDB();
      return sendJson(res, 200, { token:customerToken(u.id), user:publicUser(u) });
    }
    if (req.method === 'GET' && pathname === '/api/payment-info') { const ps=Object.assign({},config.paymentSettings||{}); if(ps.walletLogoFile) ps.walletLogoUrl='/uploads/'+ps.walletLogoFile; if(ps.instantLogoFile) ps.instantLogoUrl='/uploads/'+ps.instantLogoFile; ps.walletLogoUrl='/wallet.jpg?v=20261127'; ps.bkashLogoUrl='/bkash-main-logo.jpg?v=20261127'; ps.nagadLogoUrl='/nagad-main-logo.jpg?v=20261127'; ps.bkashTilesBannerUrl='/nagad-send-money.jpg?v=20261127'; ps.nagadTilesBannerUrl='/bkash-send-money.jpg?v=20261127'; ps.addMoneyBannerUrl='/wallet.jpg?v=20261127'; return sendJson(res, 200, { bkash: ps.walletBkashNumber || '', nagad: ps.walletNagadNumber || '', instantBkash: ps.instantBkashNumber || '', instantNagad: ps.instantNagadNumber || '', settings: Object.assign({bkashLogoUrl:'',nagadLogoUrl:'',walletLogoUrl:'',instantLogoUrl:'',addMoneyBannerUrl:'',facebookUrl:'',youtubeUrl:'',howToVideoUrl:'',tileSendUrl:'',tileRechargeUrl:'',tileCashoutUrl:'',tilePaymentUrl:'',tilesBannerUrl:'',bkashTilesBannerUrl:'',nagadTilesBannerUrl:'',bkashInstructions:'',nagadInstructions:'',paymentSelectText:'পেমেন্ট (Payment) নির্বাচন করুন',trxIdTitle:'ট্রানজেকশন আইডি দিন',bkashPaymentSelectText:'পেমেন্ট (Payment) নির্বাচন করুন',nagadPaymentSelectText:'পেমেন্ট (Payment) নির্বাচন করুন',bkashPaymentClickText:'পেমেন্ট-এ ক্লিক করুন।',nagadPaymentClickText:'পেমেন্ট-এ ক্লিক করুন।'},ps), instructions: 'নম্বর ও পেমেন্টের ধরন নিশ্চিত করে টাকা পাঠান। Transaction ID জমা দিন। Admin যাচাই না করা পর্যন্ত ব্যালেন্স যোগ হবে না।' }); }
    if (req.method === 'POST' && pathname === '/api/auth/password/otp/request') {
      const body = await readJson(req, 4096), email = cleanEmail(body.email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(res, 400, { error:'একটি সঠিক Email Address লিখুন।' });
      const user = customerDB.users.find(x => x.email === email);
      // Do not reveal whether an email is registered.
      if (!user) return sendJson(res, 200, { message:'যদি এই Email-এ অ্যাকাউন্ট থাকে, OTP পাঠানো হয়েছে।' });
      const previous = passwordRecovery.get(email);
      if (previous && previous.sentAt && Date.now() - previous.sentAt < 60000) {
        const wait = Math.ceil((60000 - (Date.now() - previous.sentAt)) / 1000);
        return sendJson(res, 429, { error:'নতুন OTP পাঠানোর আগে '+wait+' সেকেন্ড অপেক্ষা করুন।', retryAfter:wait });
      }
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      try { await sendRecoveryEmail(email, code); }
      catch (error) { console.error('Password recovery email failed:', error.message); return sendJson(res, 503, { error:'এই মুহূর্তে OTP পাঠানো যাচ্ছে না। Email service সেটআপ যাচাই করুন।' }); }
      passwordRecovery.set(email, { codeHash:recoveryDigest(code), expiresAt:Date.now()+60000, attempts:0, sentAt:Date.now(), resetHash:'', resetExpiresAt:0 });
      return sendJson(res, 200, { message:'আপনার Email-এ ৬ সংখ্যার OTP পাঠানো হয়েছে।', expiresIn:60 });
    }
    if (req.method === 'POST' && pathname === '/api/auth/password/otp/verify') {
      const body = await readJson(req, 4096), email = cleanEmail(body.email), code = String(body.code || '').trim();
      const record = passwordRecovery.get(email);
      if (!record) return sendJson(res, 400, { error:'OTP অনুরোধটি পাওয়া যায়নি। নতুন OTP নিন।' });
      if (record.attempts >= 3) return sendJson(res, 429, { error:'৩ বার ভুল OTP দেওয়া হয়েছে। OTP বাতিল হয়েছে। নতুন OTP পাঠান।', attemptsLeft:0 });
      if (Date.now() > record.expiresAt) { passwordRecovery.delete(email); return sendJson(res, 400, { error:'OTP-এর সময় শেষ। নতুন OTP পাঠান।' }); }
      if (!/^\d{6}$/.test(code) || !safeEq(recoveryDigest(code), record.codeHash)) {
        record.attempts++;
        if (record.attempts >= 3) { record.codeHash=''; return sendJson(res, 429, { error:'৩ বার ভুল OTP দেওয়া হয়েছে। OTP বাতিল হয়েছে। নতুন OTP পাঠান।', attemptsLeft:0 }); }
        return sendJson(res, 400, { error:'OTP সঠিক নয়। আবার চেষ্টা করুন।', attemptsLeft:3-record.attempts });
      }
      const resetToken = crypto.randomBytes(32).toString('hex');
      record.codeHash=''; record.resetHash=recoveryDigest(resetToken); record.resetExpiresAt=Date.now()+5*60*1000; record.verified=true;
      return sendJson(res, 200, { message:'OTP যাচাই সফল হয়েছে।', resetToken });
    }
    if (req.method === 'POST' && pathname === '/api/auth/password/reset') {
      const body = await readJson(req, 8192), email = cleanEmail(body.email), resetToken = String(body.resetToken || ''), password = String(body.password || '');
      const record = passwordRecovery.get(email);
      if (!record || !record.verified || !record.resetHash || Date.now() > record.resetExpiresAt || !safeEq(recoveryDigest(resetToken), record.resetHash)) return sendJson(res, 400, { error:'Password reset session শেষ হয়েছে। আবার OTP যাচাই করুন।' });
      if (!validPass(password)) return sendJson(res, 400, { error:'নতুন Password কমপক্ষে ৮ অক্ষরের হতে হবে।' });
      const user = customerDB.users.find(x => x.email === email);
      if (!user) { passwordRecovery.delete(email); return sendJson(res, 400, { error:'অ্যাকাউন্ট পাওয়া যায়নি।' }); }
      const salt = crypto.randomBytes(16).toString('hex'); user.salt=salt; user.password=passHash(password, salt);
      await saveCustomerDB(); passwordRecovery.delete(email);
      return sendJson(res, 200, { message:'Password সফলভাবে পরিবর্তন হয়েছে। এখন নতুন Password দিয়ে Login করুন।' });
    }

    if (req.method === 'POST' && pathname === '/api/auth/register') {
      const b = await readJson(req, 8192);
      const email = cleanEmail(b.email), name = String(b.name || '').trim().slice(0, 70), phone = String(b.phone || '').trim().slice(0, 24);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(res, 400, { error: 'Please enter a valid email address.' });
      if (!validPass(b.password)) return sendJson(res, 400, { error: 'Password must be at least 8 characters.' });
      if (!phone || !/^[+0-9() .-]{7,24}$/.test(phone)) return sendJson(res, 400, { error: 'Enter a valid phone number.' });
      if (customerDB.users.some(u => u.email === email)) return sendJson(res, 409, { error: 'An account with this email already exists.' });
      const salt = crypto.randomBytes(16).toString('hex');
      const now=new Date().toISOString(); const u = { id:newId('usr'), email, name:name || email.split('@')[0], phone, salt, password:passHash(b.password, salt), balance:0, createdAt:now, lastDevice:cleanDeviceInfo(b.device), lastLoginAt:now };
      customerDB.users.push(u); await saveCustomerDB();
      return sendJson(res, 201, { token:customerToken(u.id), user:publicUser(u) });
    }
    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const b = await readJson(req, 8192), email = cleanEmail(b.email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !validPass(b.password)) return sendJson(res, 401, { error:'Invalid email or password.' });
      const u = customerDB.users.find(x => x.email === email);
      if (!u || !u.salt || !u.password || !safeEq(passHash(b.password, u.salt), u.password)) return sendJson(res, 401, { error:'Invalid email or password.' });
      if (u.banned && u.banUntil && new Date(u.banUntil).getTime() <= Date.now()) { u.banned=false; u.banUntil=null; u.banReason=''; }
      if (u.banned) return sendJson(res,403,activeBanMessage(u));
      u.lastDevice=cleanDeviceInfo(b.device); u.lastLoginAt=new Date().toISOString(); await saveCustomerDB();
      return sendJson(res, 200, { token:customerToken(u.id), user:publicUser(u) });
    }
    // Authenticated SMS Reader diagnostics. These routes never create payment records,
    // wallet credits, deposits, orders, or SMS events.
    if (req.method === 'GET' && pathname === '/api/device/health') {
      const configured = String(process.env.SMS_READER_DEVICE_TOKEN || '');
      const auth = String(req.headers.authorization || '');
      const supplied = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!configured || !supplied || !safeEq(supplied, configured)) {
        return sendJson(res, 401, { success: false, error: 'SMS Reader device not authorized' });
      }
      return sendJson(res, 200, {
        success: true,
        service: 'ARIYANTOPUP SMS Reader API',
        authenticated: true,
        paymentIngestionEnabled: true,
        serverTime: new Date().toISOString(),
        testOnly: true
      });
    }
    if (req.method === 'POST' && pathname === '/api/device/test') {
      const configured = String(process.env.SMS_READER_DEVICE_TOKEN || '');
      const auth = String(req.headers.authorization || '');
      const supplied = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!configured || !supplied || !safeEq(supplied, configured)) {
        return sendJson(res, 401, { success: false, error: 'SMS Reader device not authorized' });
      }
      const b = await readJson(req, 2048);
      const testId = String(b.testId || '').trim();
      if (!/^TEST-[A-Za-z0-9-]{6,64}$/.test(testId)) {
        return sendJson(res, 400, { success: false, error: 'Invalid test identifier' });
      }
      return sendJson(res, 200, {
        success: true,
        testReceived: true,
        testId,
        message: 'Test request received. No payment, wallet, order, or SMS event was created.',
        serverTime: new Date().toISOString(),
        testOnly: true
      });
    }
    // Fixed demo SMS fixtures for owner testing only. Arbitrary IDs/amounts are rejected.
    // Demo events can match only a pending package order and can never auto-approve.
    if (req.method === 'POST' && pathname === '/api/device/demo-payment-sms') {
      const configured = String(process.env.SMS_READER_DEVICE_TOKEN || '');
      const auth = String(req.headers.authorization || '');
      const supplied = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!configured || !supplied || !safeEq(supplied, configured)) return sendJson(res, 401, { error: 'SMS Reader device not authorized' });
      const b = await readJson(req, 2048);
      const fixtures = {
        'TEST-BKASH-01': { method: 'bKash', amount: 50 },
        'TEST-BKASH-02': { method: 'bKash', amount: 100 },
        'TEST-BKASH-03': { method: 'bKash', amount: 200 },
        'TEST-NAGAD-01': { method: 'Nagad', amount: 300 },
        'TEST-NAGAD-02': { method: 'Nagad', amount: 500 },
        'TEST-NAGAD-03': { method: 'Nagad', amount: 1000 }
      };
      const trxId = String(b.trxId || '').trim().toUpperCase();
      const fixture = fixtures[trxId];
      if (!fixture || String(b.method || '') !== fixture.method || Number(b.amount) !== fixture.amount) {
        return sendJson(res, 400, { success: false, error: 'এই ডেমো Transaction ID, মাধ্যম বা Amount তালিকার সঙ্গে মেলেনি।' });
      }
      const prior = (customerDB.smsEvents || []).find(x => x.trxId === trxId && x.testOnly);
      if (prior) return sendJson(res, 200, { success: true, duplicate: true, testOnly: true, event: prior, message: 'এই Demo TrxID আগে পাঠানো হয়েছে।' });
      const now = new Date().toISOString();
      const event = { id: newId('smsdemo'), method: fixture.method, trxId, amount: fixture.amount,
        sender: 'DEMO-SMS', receivedAt: now, receivedByServerAt: now, status: 'unmatched', testOnly: true };
      customerDB.smsEvents.push(event);
      if (customerDB.smsEvents.length > 500) customerDB.smsEvents.splice(0, customerDB.smsEvents.length - 500);
      await saveCustomerDB();
      return sendJson(res, 201, { success: true, testOnly: true, event, message: 'Demo SMS সার্ভারে এসেছে। Website checkout-এ Demo Test Mode চালু করে এই TrxID দিয়ে Test Order সম্পন্ন করুন।'  });
    }
    // Merchant-side SMS Reader ingestion. This endpoint stores only parsed payment metadata,
    // never the SMS body, OTPs, PINs, or unrelated message content.
    if (req.method === 'POST' && pathname === '/api/device/payment-sms') {
      const configured = String(process.env.SMS_READER_DEVICE_TOKEN || '');
      const auth = String(req.headers.authorization || '');
      const supplied = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!configured || !supplied || !safeEq(supplied, configured)) return sendJson(res, 401, { error: 'SMS Reader device not authorized' });
      const b = await readJson(req, 4096);
      const method = String(b.method || '');
      const trxId = String(b.trxId || '').trim().toUpperCase();
      const amount = Number(b.amount);
      const timestamp = Number(b.timestamp);
      const sender = String(b.sender || '').trim();
      // Fail closed: automatic approval is disabled until the exact legitimate
      // sender IDs/shortcodes are configured in Render environment.
      const allowedSenders = String(process.env.SMS_READER_ALLOWED_SENDERS || '').split(',').map(x => x.trim()).filter(Boolean);
      if (!['bKash', 'Nagad'].includes(method) || !/^[A-Z0-9-]{6,30}$/.test(trxId) || !Number.isFinite(amount) || amount <= 0 || amount > 500000 || !Number.isFinite(timestamp) || timestamp < Date.now() - 90 * 86400000 || timestamp > Date.now() + 5 * 60000 || !sender) {
        return sendJson(res, 400, { error: 'Invalid payment SMS metadata' });
      }
      if (!allowedSenders.includes(sender)) {
        const priorBlocked = customerDB.smsEvents.find(x => x.method === method && x.trxId === trxId);
        if (priorBlocked) return sendJson(res, 200, { success: true, duplicate: true, autoApproved: false, event: priorBlocked, message: 'Sender is not allowlisted; payment remains pending.' });
        const blockedEvent = { id: newId('sms'), method, trxId, amount: Math.round(amount * 100) / 100, sender, receivedAt: new Date(timestamp).toISOString(), receivedByServerAt: new Date().toISOString(), status: 'sender_not_allowlisted' };
        customerDB.smsEvents.push(blockedEvent);
        if (customerDB.smsEvents.length > 500) customerDB.smsEvents.splice(0, customerDB.smsEvents.length - 500);
        await saveCustomerDB();
        return sendJson(res, 200, { success: true, autoApproved: false, event: blockedEvent, message: 'Sender is not allowlisted; payment remains pending.' });
      }
      const normalizedAmount = Math.round(amount * 100) / 100;
      const existingEvent = customerDB.smsEvents.find(x => x.method === method && x.trxId === trxId);
      // Match only against one pending record with exact method, TrxID and amount.
      const exactCandidates = [
        ...customerDB.deposits.filter(x => x.status === 'pending' && x.method === method && x.trxId === trxId && Math.abs(Number(x.amount) - normalizedAmount) < 0.001 && Math.abs(Date.parse(x.createdAt || '') - timestamp) <= 5 * 60 * 1000).map(x => ({ type: 'deposit', id: x.id, userId: x.userId })),
        ...customerDB.orderPayments.filter(x => x.status === 'pending' && x.method === method && x.trxId === trxId && Math.abs(Number(x.price) - normalizedAmount) < 0.001 && Math.abs(Date.parse(x.createdAt || '') - timestamp) <= 5 * 60 * 1000).map(x => ({ type: 'order_payment', id: x.id, userId: x.userId }))
      ];
      const trxCandidates = [
        ...customerDB.deposits.filter(x => x.status === 'pending' && x.method === method && x.trxId === trxId).map(x => ({ type: 'deposit', id: x.id, userId: x.userId })),
        ...customerDB.orderPayments.filter(x => x.status === 'pending' && x.method === method && x.trxId === trxId).map(x => ({ type: 'order_payment', id: x.id, userId: x.userId }))
      ];
      const match = exactCandidates.length === 1 && trxCandidates.length === 1 ? exactCandidates[0] : null;
      const timeCandidates = [
        ...customerDB.deposits.filter(x => x.status === 'pending' && x.method === method && x.trxId === trxId),
        ...customerDB.orderPayments.filter(x => x.status === 'pending' && x.method === method && x.trxId === trxId)
      ];
      const timeMatchedCandidates = timeCandidates.filter(x => Math.abs(Date.parse(x.createdAt || '') - timestamp) <= 5 * 60 * 1000);
      const matchStatus = exactCandidates.length > 1 || (exactCandidates.length === 1 && trxCandidates.length > 1) ? 'ambiguous_match' : match ? 'matched_pending_admin_verification' : timeCandidates.length && !timeMatchedCandidates.length ? 'time_mismatch' : trxCandidates.length ? 'amount_mismatch' : 'unmatched';
      if (existingEvent) {
        // Repeated delivery must never create another event. Refresh a previously unmatched event
        // if the customer submitted their pending payment after the original SMS arrived.
        if (['unmatched','needs_manual_verification','amount_mismatch'].includes(existingEvent.status) && match) {
          existingEvent.status = matchStatus;
          existingEvent.matchedPaymentType = match.type;
          existingEvent.matchedPaymentId = match.id;
          existingEvent.matchedUserId = match.userId;
          existingEvent.matchedAt = new Date().toISOString();
          autoApproveSmsMatchedPayment(match, existingEvent);
          await saveCustomerDB();
          return sendJson(res, 200, { success: true, duplicate: true, event: existingEvent, autoApproved: existingEvent.status === 'auto_approved', message: existingEvent.status === 'auto_approved' ? 'SMS matched and payment auto-approved.' : 'Existing SMS matched; payment remains pending.' });
        }
        return sendJson(res, 200, { success: true, duplicate: true, event: existingEvent, message: 'এই TrxID আগে গ্রহণ করা হয়েছে; দ্বিতীয়বার প্রসেস হবে না।' });
      }
      const event = { id: newId('sms'), method, trxId, amount: normalizedAmount,
        receivedAt: new Date(timestamp).toISOString(), receivedByServerAt: new Date().toISOString(), sender, status: matchStatus };
      if (match) {
        event.matchedPaymentType = match.type;
        event.matchedPaymentId = match.id;
        event.matchedUserId = match.userId;
        event.matchedAt = new Date().toISOString();
        autoApproveSmsMatchedPayment(match, event);
      }
      customerDB.smsEvents.push(event);
      if (customerDB.smsEvents.length > 500) customerDB.smsEvents.splice(0, customerDB.smsEvents.length - 500);
      await saveCustomerDB();
      return sendJson(res, 201, { success: true, event, autoApproved: event.status === 'auto_approved', message: event.status === 'auto_approved' ? 'SMS matched and payment auto-approved.' : 'SMS metadata received; no payment was approved.' });
    }
    if (pathname.startsWith('/api/customer/')) {
      const u = customerFromRequest(req);
      if (!u) return sendJson(res, 401, { error:'প্রথমে লগইন করুন' });
      if (u.banned) return sendJson(res, 403, activeBanMessage(u));
      if (req.method === 'GET' && pathname === '/api/customer/me') return sendJson(res, 200, { user:publicUser(u) });
      if (req.method === 'POST' && pathname === '/api/customer/device-info') { const b=await readJson(req,8192); const d=cleanDeviceInfo(b.device); if(d.deviceName||d.model||d.brand||d.platform||d.userAgent){u.lastDevice=d;await saveCustomerDB()} return sendJson(res,200,{ok:true,lastDevice:u.lastDevice||null}); }
      if (req.method === 'GET' && pathname === '/api/customer/orders') return sendJson(res, 200, { orders:customerDB.orders.filter(x=>x.userId===u.id).slice(-100).reverse() });
      if (req.method === 'GET' && pathname === '/api/customer/transactions') return sendJson(res, 200, { transactions:userTransactions(u.id) });
      if (req.method === 'POST' && pathname === '/api/customer/deposits') {
        const b = await readJson(req, 8192), amount = Number(b.amount), method = String(b.method || ''), trx = String(b.trxId || '').trim().toUpperCase();
        if (!Number.isFinite(amount) || amount < 10 || amount > 50000) return sendJson(res, 400, { error:'১০ থেকে ৫০,০০০ টাকার মধ্যে পরিমাণ দিন' });
        if (!['bKash','Nagad'].includes(method)) return sendJson(res, 400, { error:'পেমেন্ট মাধ্যম নির্বাচন করুন' });
        if (!/^[A-Z0-9-]{6,30}$/.test(trx)) return sendJson(res, 400, { error:'সঠিক Transaction ID দিন' });
        if (customerDB.deposits.some(d=>d.trxId===trx && d.method===method) || customerDB.orderPayments.some(d=>d.trxId===trx && d.method===method) || (customerDB.transactions||[]).some(t=>String(t.testTrxId||'')===trx)) return sendJson(res, 409, { error:'এই Transaction ID আগে জমা হয়েছে' });
        const d = { id:newId('dep'), userId:u.id, email:u.email, amount:Math.round(amount*100)/100, method, trxId:trx, status:'pending', createdAt:new Date().toISOString() };
        customerDB.deposits.push(d); refreshSmsMatchForPendingPayment(d, 'deposit'); await saveCustomerDB(); return sendJson(res, 201, { deposit:d, message:d.status==='approved'?'SMS মিলে যাওয়ায় Add Money স্বয়ংক্রিয়ভাবে Approved হয়েছে':'পেমেন্ট SMS-এর অপেক্ষায় Pending আছে' });
      }
      // Customer-triggered demo checkout. Only the six fixed demo TrxIDs can use this route.
      // It creates a visibly TEST-ONLY completed order and never contacts suppliers or credits a wallet.
      if (req.method === 'POST' && pathname === '/api/customer/test-order-payments') {
        const b = await readJson(req, 8192);
        const product = String(b.product || b.key || '').slice(0, 40);
        const packageName = String(b.packageName || '').slice(0, 100);
        const price = Number(b.price);
        const playerId = String(b.playerId || '').trim().slice(0, 40);
        const serverName = String(b.server || '').trim().slice(0, 40);
        const method = String(b.method || '');
        const trxId = String(b.trxId || '').trim().toUpperCase();
        const demoFixtures = {
          'TEST-BKASH-01': 'bKash', 'TEST-BKASH-02': 'bKash', 'TEST-BKASH-03': 'bKash',
          'TEST-NAGAD-01': 'Nagad', 'TEST-NAGAD-02': 'Nagad', 'TEST-NAGAD-03': 'Nagad'
        };
        if (demoFixtures[trxId] !== method) return sendJson(res, 400, { error: 'এই Test Transaction ID ও Payment Method মেলেনি। SMS Reader থেকে Demo SMS আগে সার্ভারে পাঠান।' });
        const demoEvent = (customerDB.smsEvents || []).find(x => x.trxId === trxId && x.method === method && x.testOnly === true);
        if (!demoEvent) return sendJson(res, 409, { error: 'এই Demo SMS সার্ভারে পাওয়া যায়নি। SMS Reader থেকে Demo SMS Sync করুন।' });
        const customDef = (config.customProducts || []).find(x => x.key === product && x.enabled !== false && (config.categories || []).some(c => c.id === x.categoryId && c.enabled !== false));
        const productDef = PRODUCTS.find(x => x.key === product) || customDef;
        const productCfg = (config.prod || {})[product] || {};
        const validPackages = customDef ? customDef.packages : (productCfg.packages || (getDefaults()[product] || {}).packages || []);
        const validPackage = validPackages.find(x => x.name === packageName && Math.abs(Number(x.price) - price) < 0.001);
        if (!productDef || !validPackage || !Number.isFinite(price) || price <= 0 || !playerId) return sendJson(res, 400, { error: 'সক্রিয় Product, Package, Price বা Player UID সঠিক নয়।' });
        const prior = (customerDB.orders || []).find(x => x.testOnly && x.paymentTrxId === trxId && x.userId === u.id && x.product === product && x.packageName === packageName && x.playerId === playerId);
        if (prior) return sendJson(res, 200, { success: true, duplicate: true, testOnly: true, order: prior, message: 'এই একই Demo Order আগে তৈরি হয়েছে।' });
        const now = new Date().toISOString();
        const order = { id: nextOrderId(), userId: u.id, email: u.email, product, productName: productDef.name || product,
          packageName, price: Math.round(price * 100) / 100, playerId, server: serverName, status: 'completed',
          paymentStatus: 'test_approved', paymentMethod: method, paymentTrxId: trxId, deliveryMethod: 'test',
          supplierId: '', supplierOrderId: '', deliveryNote: 'DEMO TEST ONLY — Order completed in test mode. No real payment was verified and no supplier/game top-up was sent.',
          testOnly: true, createdAt: now, updatedAt: now, completedAt: now };
        customerDB.orders.push(order);
        customerDB.transactions.push({ id: newId('txn'), userId: u.id, type: 'purchase', amount: 0,
          description: 'DEMO TEST ORDER ONLY — ' + product + ' / ' + packageName + ' — ' + trxId,
          orderId: order.id, testTrxId: trxId, testOnly: true, createdAt: now });
        demoEvent.lastTestOrderAt = now;
        demoEvent.testOrderCount = Number(demoEvent.testOrderCount || 0) + 1;
        demoEvent.status = 'test_order_completed';
        await saveCustomerDB();
        return sendJson(res, 201, { success: true, testOnly: true, order, message: 'Test Order Completed হয়েছে। কোনো আসল টাকা কাটা বা Game Top-up পাঠানো হয়নি।' });
      }
      if (req.method === 'POST' && pathname === '/api/customer/order-payments') {
        const b=await readJson(req,8192), product=String(b.product||b.key||'').slice(0,20), packageName=String(b.packageName||'').slice(0,100), price=Number(b.price), playerId=String(b.playerId||'').trim().slice(0,40), server=String(b.server||'').slice(0,40), method=String(b.method||''), trx=String(b.trxId||'').trim().toUpperCase();
        const customDef=(config.customProducts||[]).find(x=>x.key===product&&x.enabled!==false&&(config.categories||[]).some(c=>c.id===x.categoryId&&c.enabled!==false)), productDef=PRODUCTS.find(x=>x.key===product)||customDef, productCfg=(config.prod||{})[product]||{}, validPackages=customDef?customDef.packages:(productCfg.packages||(getDefaults()[product]||{}).packages||[]), validPackage=validPackages.find(x=>x.name===packageName&&Math.abs(Number(x.price)-price)<0.001);
        if(!productDef||!validPackage||!Number.isFinite(price)||price<=0||!playerId) return sendJson(res,400,{error:'প্যাকেজ, দাম বা Player UID সঠিক নয়'});
        if(!['bKash','Nagad'].includes(method)) return sendJson(res,400,{error:'শুধু bKash অথবা Nagad নির্বাচন করুন'});
        if(!/^[A-Z0-9-]{6,30}$/.test(trx)) return sendJson(res,400,{error:'সঠিক Transaction ID দিন'});
        const used=customerDB.deposits.some(d=>d.trxId===trx&&d.method===method)||customerDB.orderPayments.some(d=>d.trxId===trx&&d.method===method)||(customerDB.transactions||[]).some(t=>String(t.testTrxId||'')===trx);
        if(used) return sendJson(res,409,{error:'এই Transaction ID আগে জমা হয়েছে'});
        const reqPay={id:newId('opay'),userId:u.id,email:u.email,product,productName:productDef.name||product,packageName,price:Math.round(price*100)/100,playerId,server,method,trxId:trx,status:'pending',createdAt:new Date().toISOString()};
        customerDB.orderPayments.push(reqPay); refreshSmsMatchForPendingPayment(reqPay, 'order_payment'); await saveCustomerDB(); return sendJson(res,201,{payment:reqPay,message:reqPay.status==='approved'?'SMS মিলে যাওয়ায় অর্ডার স্বয়ংক্রিয়ভাবে Approved হয়েছে':'পেমেন্ট SMS-এর অপেক্ষায় Pending আছে'});
      }
      if (req.method === 'POST' && pathname === '/api/customer/orders') {
        const b = await readJson(req, 8192), product = String(b.product||b.key||'').slice(0,20), packageName = String(b.packageName||'').slice(0,100), price = Number(b.price), playerId = String(b.playerId||'').trim().slice(0,40), server = String(b.server||'').slice(0,40);
        const customDef=(config.customProducts||[]).find(x=>x.key===product&&x.enabled!==false&&(config.categories||[]).some(c=>c.id===x.categoryId&&c.enabled!==false));
        const productDef = PRODUCTS.find(x=>x.key===product) || customDef;
        const productCfg = (config.prod||{})[product] || {};
        const validPackages = customDef ? customDef.packages : (productCfg.packages || (getDefaults()[product]||{}).packages || []);
        const validPackage = validPackages.find(x=>x.name===packageName && Math.abs(Number(x.price)-price)<0.001);
        if (!productDef || !validPackage || !Number.isFinite(price) || price <= 0 || !playerId) return sendJson(res,400,{error:'প্যাকেজ বা দাম সঠিক নয়। পেজ রিফ্রেশ করে আবার চেষ্টা করুন'});
        if (u.balance < price) return sendJson(res,400,{error:'ওয়ালেটে পর্যাপ্ত ব্যালেন্স নেই'});
        u.balance = Math.round((u.balance-price)*100)/100;
        const o={id:nextOrderId(),userId:u.id,email:u.email,product,productName:productDef.name||product,packageName,price,playerId,server,status:'pending',deliveryMethod:'unassigned',supplierId:'',supplierOrderId:'',deliveryNote:'',createdAt:new Date().toISOString()};
        customerDB.orders.push(o); customerDB.transactions.push({id:newId('txn'),userId:u.id,type:'purchase',amount:-price,description:product+' - '+packageName,orderId:o.id,createdAt:new Date().toISOString()});
        await saveCustomerDB(); return sendJson(res,201,{order:o,user:publicUser(u)});
      }
    }
    if (pathname.startsWith('/api/admin/')) {
      // Admin customer/payment/order endpoints are protected by the existing admin session.
      if (req.method==='GET' && pathname==='/api/admin/sms-events') {
        if (!adminRequired(req)) return sendJson(res,401,{error:'Admin লগইন করুন'});
        return sendJson(res,200,{smsEvents:(customerDB.smsEvents||[]).slice(-500).reverse(),configured:!!process.env.SMS_READER_DEVICE_TOKEN});
      }
      if (req.method==='GET' && pathname==='/api/admin/suppliers') {
        if (!adminRequired(req)) return sendJson(res,401,{error:'Admin লগইন করুন'});
        const suppliers = [];
        for (let i=1;i<=5;i++) {
          const name=String(process.env['SUPPLIER_'+i+'_NAME']||'').trim();
          if (name) suppliers.push({id:'supplier_'+i,name,configured:!!process.env['SUPPLIER_'+i+'_API_KEY'],apiReady:false});
        }
        return sendJson(res,200,{suppliers,apiIntegration:'awaiting_supplier_documentation',message:'Supplier API-এর নির্দিষ্ট documentation ও অনুমোদিত credentials না পাওয়া পর্যন্ত live API order বন্ধ থাকবে।'});
      }
      if (req.method==='POST' && pathname==='/api/admin/order-delivery') {
        if (!adminRequired(req)) return sendJson(res,401,{error:'Admin লগইন করুন'});
        const b=await readJson(req,8192), o=customerDB.orders.find(x=>x.id===b.id);
        if(!o) return sendJson(res,404,{error:'Order পাওয়া যায়নি'});
        if(!['pending','processing'].includes(o.status)) return sendJson(res,409,{error:'শুধু চলমান Order-এর Delivery Method পরিবর্তন করা যাবে'});
        const method=String(b.deliveryMethod||'');
        if(!['manual','api'].includes(method)) return sendJson(res,400,{error:'Manual অথবা API নির্বাচন করুন'});
        if(method==='api') return sendJson(res,409,{error:'Supplier API এখনো সংযুক্ত নয়। Supplier-এর API Documentation ও অনুমোদিত credentials পাওয়ার পর Integration চালু হবে। আপাতত Manual নির্বাচন করুন।'});
        o.deliveryMethod='manual';
        o.supplierId='';
        o.deliveryNote=String(b.note||'').trim().slice(0,300);
        o.deliveryMethodUpdatedAt=new Date().toISOString();
        await saveCustomerDB();
        return sendJson(res,200,{success:true,order:o,message:'Manual Delivery নির্বাচন করা হয়েছে'});
      }
      if (['/api/admin/deposits','/api/admin/orders','/api/admin/users','/api/admin/order-payments'].includes(pathname) && req.method==='GET') {
        if (!adminRequired(req)) return sendJson(res,401,{error:'Admin লগইন করুন'});
        if (pathname.endsWith('/deposits')) return sendJson(res,200,{deposits:customerDB.deposits.slice(-300).reverse()});
        if (pathname.endsWith('/orders')) return sendJson(res,200,{orders:customerDB.orders.slice(-300).reverse()});
        if (pathname.endsWith('/order-payments')) return sendJson(res,200,{orderPayments:customerDB.orderPayments.slice(-300).reverse()});
        let expired=false; customerDB.users.forEach(u=>{if(u.banned&&u.banUntil&&new Date(u.banUntil).getTime()<=Date.now()){u.banned=false;u.banUntil=null;u.banReason='';u.statusUpdatedAt=new Date().toISOString();expired=true;}});
        if(expired) await saveCustomerDB();
        const orderedUsers = customerDB.users.slice().sort((a,b) => String(a.createdAt||'').localeCompare(String(b.createdAt||'')) || String(a.id).localeCompare(String(b.id)));
        return sendJson(res,200,{total:orderedUsers.length,users:orderedUsers.map((u,i) => Object.assign(publicUser(u), {accountNo:i+1}))});
      }
      if (req.method==='POST' && pathname==='/api/admin/user-status') {
        if (!adminRequired(req)) return sendJson(res,401,{error:'Admin লগইন করুন'});
        const b=await readJson(req,4096), u=customerDB.users.find(x=>x.id===String(b.id||''));
        if(!u) return sendJson(res,404,{error:'অ্যাকাউন্ট পাওয়া যায়নি'});
        if(!['ban','unban'].includes(String(b.action||''))) return sendJson(res,400,{error:'ভুল action'});
        const now=new Date();
        if (b.action==='ban') {
          const minutes=Number(b.durationMinutes||0);
          let until=null;
          if (b.permanent===true) until=null;
          else if (b.expiresAt) { const t=new Date(b.expiresAt); if(!Number.isFinite(t.getTime()) || t.getTime()<=now.getTime()) return sendJson(res,400,{error:'ভবিষ্যতের সঠিক Ban শেষের সময় দিন'}); until=t.toISOString(); }
          else if (Number.isFinite(minutes) && minutes>0 && minutes<=5256000) until=new Date(now.getTime()+minutes*60000).toISOString();
          else return sendJson(res,400,{error:'Ban-এর মেয়াদ নির্বাচন করুন'});
          u.banned=true; u.banUntil=until; u.banReason=String(b.reason||'Admin দ্বারা সাময়িকভাবে বন্ধ').trim().slice(0,240); u.banNotice=String(b.banNotice||'Your account has been suspended by the administrator.').trim().slice(0,240)||'Your account has been suspended by the administrator.';
        } else { u.banned=false; u.banUntil=null; u.banReason=''; }
        u.statusUpdatedAt = now.toISOString();
        await saveCustomerDB();
        return sendJson(res,200,{success:true,user:publicUser(u),message:u.banned?'অ্যাকাউন্ট Ban করা হয়েছে':'অ্যাকাউন্ট Unban করা হয়েছে'});
      }
      if (req.method==='POST' && (pathname==='/api/admin/deposit-action' || pathname==='/api/admin/order-action')) {
        if (!adminRequired(req)) return sendJson(res,401,{error:'Admin লগইন করুন'});
        const b=await readJson(req,8192), action=String(b.action||'');
        if (pathname.endsWith('deposit-action')) {
          const d=customerDB.deposits.find(x=>x.id===b.id); if(!d) return sendJson(res,404,{error:'Deposit পাওয়া যায়নি'});
          if(d.status!=='pending') return sendJson(res,409,{error:'এই Deposit আগে প্রসেস করা হয়েছে'});
          if(action==='approve') { const u=customerDB.users.find(x=>x.id===d.userId); if(!u) return sendJson(res,404,{error:'User পাওয়া যায়নি'}); u.balance=Math.round((u.balance+d.amount)*100)/100; d.status='approved'; customerDB.transactions.push({id:newId('txn'),userId:u.id,type:'deposit',amount:d.amount,description:d.method+' deposit approved',depositId:d.id,createdAt:new Date().toISOString()}); }
          else if(action==='reject') d.status='rejected'; else return sendJson(res,400,{error:'ভুল action'});
          d.reviewedAt=new Date().toISOString(); await saveCustomerDB(); return sendJson(res,200,{success:true,deposit:d});
        }
        if (pathname.endsWith('order-action') && String(b.id||'').startsWith('opay_')) {
          const op=customerDB.orderPayments.find(x=>x.id===b.id); if(!op) return sendJson(res,404,{error:'Order payment পাওয়া যায়নি'});
          if(op.status!=='pending') return sendJson(res,409,{error:'এই পেমেন্ট আগে প্রসেস করা হয়েছে'});
          if(action==='approve') {
            const now=new Date().toISOString(), isTest=!!op.testOnly;
            const o={id:nextOrderId(),userId:op.userId,email:op.email,product:op.product,productName:op.productName||op.product,packageName:op.packageName,price:op.price,playerId:op.playerId,server:op.server,status:isTest?'completed':'pending',paymentStatus:'approved',paymentMethod:op.method,paymentTrxId:op.trxId,deliveryMethod:isTest?'test':'unassigned',supplierId:'',supplierOrderId:'',deliveryNote:isTest?'DEMO TEST ONLY — Admin approved the demo payment. No supplier request or real game top-up was sent.':'',testOnly:isTest,createdAt:now,updatedAt:now,completedAt:isTest?now:undefined};
            customerDB.orders.push(o);
            customerDB.transactions.push({id:newId('txn'),userId:op.userId,type:'purchase',amount:-op.price,description:op.product+' - '+op.packageName+(isTest?' (DEMO TEST ONLY)':' (Instant Pay)'),orderId:o.id,testOnly:isTest,createdAt:now});
            op.status='approved'; op.orderId=o.id; op.reviewedAt=now; op.approvedBy=isTest?'admin_demo_test':'admin';
          }
          else if(action==='reject') op.status='rejected'; else return sendJson(res,400,{error:'ভুল action'});
          op.reviewedAt=new Date().toISOString(); await saveCustomerDB(); return sendJson(res,200,{success:true,orderPayment:op});
        }
        const o=customerDB.orders.find(x=>x.id===b.id); if(!o) return sendJson(res,404,{error:'Order পাওয়া যায়নি'});
        if (!['pending','processing'].includes(o.status)) return sendJson(res,409,{error:'এই Order ইতিমধ্যে শেষ/বাতিল হয়েছে'});
        if (action==='processing' && o.status!=='pending') return sendJson(res,409,{error:'Order ইতিমধ্যে Processing অবস্থায় আছে'});
        if (action==='delivered' && o.status!=='processing') return sendJson(res,409,{error:'আগে Order Processing করুন'});
        if (!['processing','delivered','rejected'].includes(action)) return sendJson(res,400,{error:'ভুল status'});
        if(action==='rejected') { const u=customerDB.users.find(x=>x.id===o.userId); if(u){u.balance=Math.round((u.balance+o.price)*100)/100;customerDB.transactions.push({id:newId('txn'),userId:u.id,type:'refund',amount:o.price,description:'Order refund '+o.id,orderId:o.id,createdAt:new Date().toISOString()});} }
        o.status=action; o.updatedAt=new Date().toISOString(); await saveCustomerDB(); return sendJson(res,200,{success:true,order:o});
      }
    }

    if (req.method === 'POST' && pathname === '/api/admin/login') {
      if (!ADMIN_PASSWORD) return sendJson(res, 503, { error: 'Render এ FFX-PASS সেট করা নেই। Environment এ FFX-PASS যোগ করে আবার Deploy করুন।' });
      const ip = clientIp(req);
      const wait = lockedFor(ip);
      if (wait > 0) return sendJson(res, 429, { error: 'অনেকবার ভুল হয়েছে। ' + Math.ceil(wait / 60000) + ' মিনিট পরে আবার চেষ্টা করুন।' });
      const body = await readJson(req, 4096);
      if (typeof body.password === 'string' && safeEq(body.password, ADMIN_PASSWORD)) {
        fails.delete(ip);
        const t = makeToken();
        return sendJson(res, 200, { token: t.token, expires: t.expires });
      }
      recordFail(ip);
      await new Promise(function (r) { setTimeout(r, 500); });
      return sendJson(res, 401, { error: 'পাসওয়ার্ড ঠিক নেই' });
    }

    if (req.method === 'GET' && pathname === '/api/public-catalog') {
      return sendJson(res, 200, { categories:(config.categories||[]).filter(c=>c.enabled!==false), products:(config.customProducts||[]).filter(p=>p.enabled!==false) });
    }

    if (!pathname.startsWith('/api/admin/')) return sendJson(res, 404, { error: 'Not found' });
    if (!isAuthed(req)) return sendJson(res, 401, { error: 'লগইন করুন' });

    if (req.method === 'GET' && pathname === '/api/admin/config') {
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/catalog') {
      const body=await readJson(req,256*1024);
      const categories=sanitizeCategories(body.categories||[]);
      const customProducts=sanitizeCustomProducts(body.products||[]);
      const categoryIds=new Set(categories.map(c=>c.id));
      if(customProducts.some(p=>!categoryIds.has(p.categoryId))) return sendJson(res,400,{error:'প্রতিটি প্রোডাক্টকে একটি বিদ্যমান ক্যাটাগরিতে রাখতে হবে'});
      await commit(Object.assign({},config,{categories:categories,customProducts:customProducts}),'Update dynamic categories and products',[],[]);
      return sendJson(res,200,currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/payment-image') {
      const body = await readJson(req, Math.ceil(MAX_UPLOAD_BYTES * 1.4) + 1024);
      const kindMap = {
        wallet: 'walletLogoFile', instant: 'instantLogoFile',
        bkashLogo: 'bkashLogoUrl', nagadLogo: 'nagadLogoUrl',
        tileSend: 'tileSendUrl', tileRecharge: 'tileRechargeUrl',
        tileCashout: 'tileCashoutUrl', tilePayment: 'tilePaymentUrl',
        tilesBanner: 'tilesBannerUrl', bkashTilesBanner: 'bkashTilesBannerUrl', nagadTilesBanner: 'nagadTilesBannerUrl'
      };
      const key = kindMap[body.kind];
      if (!key) return sendJson(res,400,{error:'ভুল ছবির ধরন'});
      const m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl||''));
      if(!m) return sendJson(res,400,{error:'শুধু PNG, JPG বা WEBP ছবি দিন'});
      const buf=Buffer.from(m[2],'base64'); if(buf.length>MAX_UPLOAD_BYTES) return sendJson(res,413,{error:'ছবি ৩MB এর বেশি বড়'});
      const ext=detectImage(buf); if(!ext) return sendJson(res,400,{error:'ছবিটা ঠিক নেই'});
      const fname='payment-'+String(body.kind).replace(/[^a-zA-Z0-9_-]/g,'')+'-'+Date.now()+'.'+ext;
      const ps=Object.assign({},config.paymentSettings||{});
      const old = ps[key] && String(ps[key]).startsWith('/uploads/') ? String(ps[key]).slice(9) : (ps[key+'File']||'');
      if (key.endsWith('File')) { ps[key]=fname; }
      else { ps[key]='/uploads/'+fname; }
      await commit(Object.assign({},config,{paymentSettings:ps}),'Update '+body.kind+' payment artwork',[{name:fname,buf:buf}], old?[old]:[]);
      return sendJson(res,200,currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/policy-brand-name') {
      const body = await readJson(req, 4096);
      const name = String(body.name || '').trim().replace(/[<>]/g, '').slice(0, 80);
      if (!name) return sendJson(res, 400, { error: 'Brand name cannot be empty' });
      await commit(Object.assign({}, config, { policyBrandName: name }), 'Update shared policy brand name', [], []);
      return sendJson(res, 200, { success: true, name: name });
    }

    if (req.method === 'POST' && pathname === '/api/admin/payment-settings') {
      const body=await readJson(req,16384), clean=sanitizePaymentSettings(body.settings||{}), old=config.paymentSettings||{}; ['walletLogoFile','instantLogoFile'].forEach(k=>{if(old[k]&&!clean[k])clean[k]=old[k]}); const next=Object.assign({},config,{paymentSettings:clean});
      await commit(next,'Update ARIYANTOPUP payment settings',[],[]);
      return sendJson(res,200,{success:true,paymentSettings:currentView().paymentSettings});
    }

    if (req.method === 'POST' && pathname === '/api/admin/packages') {
      const body = await readJson(req, 128 * 1024);
      const cur = Object.assign({}, (config.prod || {}).ff, { packages: body.packages });
      const prod = Object.assign({}, config.prod, { ff: sanitizeProd(cur) });
      await commit(Object.assign({}, config, { prod: prod }), 'Update FF Like packages', [], []);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/product') {
      const body = await readJson(req, 128 * 1024);
      const p = PRODUCTS.filter(function (x) { return x.key === body.key; })[0];
      if (!p) return sendJson(res, 400, { error: 'প্রোডাক্ট পাওয়া যায়নি' });
      const patch = (body.patch && typeof body.patch === 'object') ? body.patch : {};
      const cur = Object.assign({}, (config.prod || {})[p.key]);
      ['name', 'title', 'pill', 'packages', 'rules'].forEach(function (f) {
        if (!(f in patch)) return;
        if (patch[f] === null || patch[f] === '') delete cur[f]; else cur[f] = patch[f];
      });
      const clean = sanitizeProd(cur);
      const prod = Object.assign({}, config.prod);
      if (Object.keys(clean).length) prod[p.key] = clean; else delete prod[p.key];
      await commit(Object.assign({}, config, { prod: Object.keys(prod).length ? prod : null }), 'Update product ' + p.key, [], []);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/texts') {
      const body = await readJson(req, 32 * 1024);
      const T = Object.assign({}, config.texts);
      Object.keys(body.texts || {}).forEach(function (id) {
        const t = TEXTS.filter(function (x) { return x.id === id; })[0];
        if (!t) throw new Error('ভুল ফিল্ড');
        let v = String(body.texts[id] == null ? '' : body.texts[id]).trim().slice(0, t.max);
        if (t.url) v = cleanUrl(v);
        if (v) T[id] = v; else delete T[id];
      });
      await commit(Object.assign({}, config, { texts: Object.keys(T).length ? T : null }), 'Update texts', [], []);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/upload') {
      const body = await readJson(req, Math.ceil(MAX_UPLOAD_BYTES * 1.4) + 1024);
      if (IMG_KEYS.indexOf(body.kind) === -1) return sendJson(res, 400, { error: 'ভুল ধরন' });
      const kind = IMAGES[body.kind];
      const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl || ''));
      if (!m) return sendJson(res, 400, { error: 'শুধু PNG, JPG বা WEBP ছবি দিন' });
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > MAX_UPLOAD_BYTES) return sendJson(res, 413, { error: 'ছবি ৩MB এর বেশি বড়' });
      const ext = detectImage(buf);
      if (!ext) return sendJson(res, 400, { error: 'ছবিটা ঠিক নেই' });
      const fname = kind.prefix + '-' + Date.now() + '.' + ext;
      const old = imgGet(config, body.kind);
      const next = Object.assign({}, config);
      imgSet(next, body.kind, fname);
      await commit(next, 'Update ' + kind.prefix, [{ name: fname, buf: buf }], old ? [old] : []);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/profile-picture') {
      if (!adminRequired(req)) return sendJson(res,401,{error:'Admin লগইন করুন'});
      const body=await readJson(req,Math.ceil(MAX_UPLOAD_BYTES*1.4)+1024);
      const m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl||''));
      if(!m) return sendJson(res,400,{error:'শুধু PNG, JPG বা WEBP ছবি দিন'});
      const buf=Buffer.from(m[2],'base64');
      if(buf.length>MAX_UPLOAD_BYTES) return sendJson(res,413,{error:'ছবি ৩MB-এর বেশি বড়'});
      const ext=detectImage(buf); if(!ext) return sendJson(res,400,{error:'ছবিটি সঠিক নয়'});
      const fname='admin-profile-'+Date.now()+'.'+ext, old=config.adminProfilePicture||'';
      const next=Object.assign({},config,{adminProfilePicture:fname});
      await commit(next,'Update admin profile picture',[{name:fname,buf:buf}],old?[old]:[]);
      return sendJson(res,200,{success:true,adminProfilePicture:'/uploads/'+fname});
    }

    if (req.method === 'POST' && pathname === '/api/admin/account-support') {
      const body = await readJson(req, 16 * 1024);
      const next = Object.assign({}, config, { accountSupport: sanitizeAccountSupport(body.accountSupport) });
      await commit(next, 'Update account support links', [], []);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/quick') {
      const body = await readJson(req, 8 * 1024);
      const next = Object.assign({}, config, { quick: sanitizeQuick(body.items) });
      await commit(next, 'Update quick buttons', [], []);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/banner') {
      const body = await readJson(req, Math.ceil(MAX_UPLOAD_BYTES * 1.4) + 1024);
      const act = body.action;
      const list = bannerList().slice();
      const add = [], del = [];
      const idx = Number(body.index);
      const readImg = function () {
        const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl || ''));
        if (!m) throw new Error('শুধু PNG, JPG বা WEBP ছবি দিন');
        const buf = Buffer.from(m[2], 'base64');
        if (buf.length > MAX_UPLOAD_BYTES) throw new Error('ছবি ৩MB এর বেশি বড়');
        const ext = detectImage(buf);
        if (!ext) throw new Error('ছবিটা ঠিক নেই');
        return { name: 'banner-' + Date.now() + '-' + Math.floor(Math.random() * 10000) + '.' + ext, buf: buf };
      };
      const okIdx = function (i) { return Number.isInteger(i) && i >= 0 && i < list.length; };
      if (act === 'add') {
        if (list.length >= MAX_BANNERS) throw new Error('সর্বোচ্চ ' + MAX_BANNERS + 'টি ব্যানার রাখা যাবে');
        const f = readImg(); add.push(f); list.push(f.name);
      } else if (act === 'replace') {
        if (!okIdx(idx)) throw new Error('ব্যানার পাওয়া যায়নি');
        const f = readImg(); add.push(f);
        const old = list[idx]; list[idx] = f.name;
        if (isUploaded(old)) del.push(old);
      } else if (act === 'delete') {
        if (list.length <= 1) throw new Error('কমপক্ষে ১টি ব্যানার রাখতে হবে');
        if (!okIdx(idx)) throw new Error('ব্যানার পাওয়া যায়নি');
        const old = list.splice(idx, 1)[0];
        if (isUploaded(old)) del.push(old);
      } else if (act === 'move') {
        const to = idx + (body.dir === 'up' ? -1 : 1);
        if (!okIdx(idx) || to < 0 || to >= list.length) throw new Error('সরানো যাচ্ছে না');
        const t = list[idx]; list[idx] = list[to]; list[to] = t;
      } else {
        throw new Error('ভুল কাজ');
      }
      const next = Object.assign({}, config, { banners: list });
      await commit(next, 'Update banners', add, del);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/reset') {
      const body = await readJson(req, 4096);
      const next = Object.assign({}, config);
      let del = [];
      if (body.kind === 'packages' || body.kind === 'product') {
        const key = body.kind === 'packages' ? 'ff' : body.key;
        const prod = Object.assign({}, config.prod);
        if (body.kind === 'packages') { const c = Object.assign({}, prod.ff); delete c.packages; if (Object.keys(c).length) prod.ff = c; else delete prod.ff; }
        else delete prod[key];
        next.prod = Object.keys(prod).length ? prod : null;
      } else if (body.kind === 'text') {
        const T = Object.assign({}, config.texts); delete T[body.id];
        next.texts = Object.keys(T).length ? T : null;
      } else if (body.kind === 'quick') {
        next.quick = null;
      } else if (body.kind === 'banners') {
        del = (config.banners || []).filter(isUploaded);
        next.banners = null;
      } else {
        if (IMG_KEYS.indexOf(body.kind) === -1) return sendJson(res, 400, { error: 'ভুল ধরন' });
        const old = imgGet(config, body.kind);
        if (old) del = [old];
        imgSet(next, body.kind, null);
      }
      await commit(next, 'Reset ' + String(body.kind), [], del);
      return sendJson(res, 200, currentView());
    }

    if (req.method === 'POST' && pathname === '/api/admin/resync') {
      ready = initStorage();
      await ready;
      return sendJson(res, 200, currentView());
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (e) {
    if (e && e.message === 'too_large') return sendJson(res, 413, { error: 'ডাটা অনেক বড়' });
    if (e && e.message === 'bad_json') return sendJson(res, 400, { error: 'ভুল ডাটা' });
    return sendJson(res, 400, { error: (e && e.message) || 'কিছু একটা সমস্যা হয়েছে' });
  }
}

const server = http.createServer((req, res) => {
  ready.then(function () { handle(req, res); }).catch(function () {
    try { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('500 Internal Server Error'); } catch (e) {}
  });
});

function handle(req, res) {
  let pathname;
  try {
    pathname = decodeURI(req.url.split('?')[0]);
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('400 Bad Request');
  }

  if (pathname === '/auth/google/start' || pathname === '/auth/google/callback') {
    return handleGoogleOAuth(req, res, pathname);
  }

  if (pathname.startsWith('/api/')) {
    return handleApi(req, res, pathname);
  }

  if (pathname === '/admin' || pathname === '/admin/') {
    const f = path.join(ROOT_DIR, 'admin.html');
    return fs.readFile(f, function (err, data) {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('admin.html পাওয়া যায়নি');
      }
      res.writeHead(200, {
        'Content-Type': MIME_TYPES['.html'],
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer'
      });
      res.end(data);
    });
  }

  if (pathname === '/customer.js') {
    const f = path.join(ROOT_DIR, 'customer.js');
    return fs.readFile(f, 'utf8', function (err, source) {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('customer.js পাওয়া যায়নি');
      }
      const accountText = {};
      TEXTS.forEach(function (t) {
        if (t.id.indexOf('acct') === 0 && config.texts && config.texts[t.id]) accountText[t.id] = config.texts[t.id];
      });
      const prefix = 'window.__ACCOUNT_TEXTS = ' + JSON.stringify(accountText).replace(/</g, '\\u003c') + ';\n';
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(prefix + source);
    });
  }

  if (pathname.startsWith('/uploads/')) {
    const name = pathname.slice('/uploads/'.length);
    if (!SAFE_FILE.test(name)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    return serveFile(path.join(UPLOAD_DIR, name), res, 'public, max-age=31536000, immutable');
  }

  if (pathname === '/' || pathname === '' || pathname === '/index.html' || pathname === '/FFX.html') {
    return sendHome(req, res);
  }

  const filePath = path.normalize(path.join(ROOT_DIR, pathname));
  const rel = path.relative(ROOT_DIR, filePath);
  const base = path.basename(filePath).toLowerCase();
  const insideData = filePath === DATA_DIR || filePath.startsWith(DATA_DIR + path.sep);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('403 Forbidden');
  }
  if (insideData || BLOCKED_NAMES.has(base) || base.startsWith('.') || rel.split(path.sep).some(function (p) { return p === 'node_modules' || p.startsWith('.'); })) {
    return sendHome(req, res);
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {

      return sendHome(req, res);
    }
    serveFile(filePath, res, 'public, max-age=3600');
  });
}

function serveFile(filePath, res, cache) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  const stream = fs.createReadStream(filePath);
  stream.on('open', () => {
    res.setHeader('Content-Type', contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', cache || 'public, max-age=3600');
    stream.pipe(res);
  });
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
    } else {
      res.end();
    }
  });
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
  if (!ADMIN_PASSWORD) console.log('⚠️  FFX-PASS সেট করা নেই — /admin লগইন বন্ধ থাকবে');
  console.log(USE_GH ? 'Storage: GitHub (' + (GH_REPO || '?') + ' @ ' + GH_BRANCH + ')' : 'Storage: লোকাল (FFX-G সেট করা নেই)');
  console.log('Customer DB: Supabase');
});
