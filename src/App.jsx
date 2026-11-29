import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Home,
  BarChart2,
  Plus,
  BookOpen,
  Award,
  Play,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Search,
  Link2,
  Check,
  X,
  Eye,
  EyeOff,
  Layers,
  ArrowRight,
  ArrowLeftRight,
  Info,
  CheckCircle2,
  Clock,
  FileText,
  BookmarkCheck,
  Sparkles,
  Calendar,
  FolderOpen,
  Cloud,
  CloudOff,
  Download,
  Upload,
  LogOut,
  Mail,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  Trash2,
  Database,
  Keyboard
} from 'lucide-react';

// ============================================================================
// 1. SUPABASE CLIENT (PREVIEW-SAFE), CONSTANTS, UUID & ARABIC NORMALIZATION
// ============================================================================

// Baca konfigurasi Supabase secara aman tanpa warning es2015 (mendukung window config & process.env)
function getSupabaseConfig() {
  const winCfg =
    typeof window !== 'undefined' && window.__RECALLBRIDGE_CONFIG__
      ? window.__RECALLBRIDGE_CONFIG__
      : {};
  const procEnv = typeof process !== 'undefined' && process.env ? process.env : {};
  return {
    url: winCfg.supabaseUrl || procEnv.VITE_SUPABASE_URL || procEnv.REACT_APP_SUPABASE_URL || '',
    anonKey:
      winCfg.supabaseAnonKey ||
      procEnv.VITE_SUPABASE_ANON_KEY ||
      procEnv.REACT_APP_SUPABASE_ANON_KEY ||
      ''
  };
}

const { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY } = getSupabaseConfig();

// Gunakan createClient dari window.supabase (dimuat lewat main.jsx di Vite atau CDN)
const supabaseCreateClient =
  typeof window !== 'undefined' &&
  window.supabase &&
  typeof window.supabase.createClient === 'function'
    ? window.supabase.createClient
    : null;

const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && supabaseCreateClient);
const supabase = isSupabaseConfigured ? supabaseCreateClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const STORAGE_KEY = 'recallbridge_v1_6_data';
const AUTH_STORAGE_KEY = 'recallbridge_v1_6_auth';
const NUDGE_DISMISSED_KEY = 'recallbridge_v1_6_nudge_dismissed';

// Generator UUID v4 aman untuk PostgreSQL & browser lama
function generateUUID() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatSupabaseUser(user) {
  if (!user) return null;
  const email = user.email || '';
  const metaName =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    email
      .split('@')[0]
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase()) ||
    'Pembelajar';
  const initials =
    metaName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('') || 'RB';

  return {
    id: user.id,
    name: metaName,
    email,
    initials,
    provider: user.app_metadata?.provider === 'google' ? 'Google' : 'Email OTP',
    lastSyncedAt: `${getTodayISO()} · ${getCurrentTimeHHMM()}`
  };
}

// Tarik seluruh data 7 tabel milik pengguna dari Supabase PostgreSQL
async function pullAllUserData() {
  if (!supabase) return createEmptyData();
  const [kitabsRes, conceptsRes, promptsRes, linksRes, statesRes, logsRes, casesRes] =
    await Promise.all([
      supabase.from('kitabs').select('*').is('deleted_at', null),
      supabase.from('concepts').select('*').is('deleted_at', null),
      supabase.from('recall_prompts').select('*').is('deleted_at', null),
      supabase.from('concept_links').select('*').is('deleted_at', null),
      supabase.from('review_states').select('*'),
      supabase.from('review_logs').select('*').order('reviewed_at', { ascending: false }),
      supabase.from('post_exam_cases').select('*').is('deleted_at', null)
    ]);

  const kitabs = (kitabsRes.data || []).map((k) => ({
    id: k.id,
    name: k.name,
    category: k.category || 'Umum',
    color_hex: k.color_hex || '#4E7A51',
    default_direction: k.default_direction || 'auto',
    is_active: k.is_active !== false
  }));

  const concepts = (conceptsRes.data || []).map((c) => ({
    id: c.id,
    kitab_id: c.kitab_id,
    pembahasan: c.chapter || 'Pembahasan Umum',
    title: c.title,
    core_summary: c.core_summary,
    arabic_text: c.arabic_text || '',
    translation_note: c.translation_note || '',
    feynman_note: c.feynman_note || '',
    script_direction: c.script_direction || 'ltr',
    normalized_search_text: c.normalized_search_text || normalizeArabic(c.title),
    stage: c.stage || 'active',
    retention_score: Number(c.retention_score ?? 65),
    created_at: (c.created_at || getTodayISO()).slice(0, 10)
  }));

  const recallPrompts = (promptsRes.data || []).map((p) => ({
    id: p.id,
    concept_id: p.concept_id,
    prompt_text: p.prompt_text,
    prompt_type: p.prompt_type || 'recall',
    hide_diacritics_in_prompt: Boolean(p.hide_diacritics_in_prompt),
    times_used: Number(p.times_used ?? 0)
  }));

  const conceptLinks = (linksRes.data || []).map((l) => ({
    id: l.id,
    source_concept_id: l.source_concept_id,
    target_concept_id: l.target_concept_id,
    relation_note: l.relation_note,
    created_at: (l.created_at || getTodayISO()).slice(0, 10)
  }));

  const reviewStates = (statesRes.data || []).map((rs) => ({
    id: rs.id,
    concept_id: rs.concept_id,
    interval_days: Number(rs.interval_days ?? 1),
    ease_factor: Number(rs.ease_factor ?? 2.5),
    streak: Number(rs.streak ?? 0),
    due_date: (rs.due_date || getTodayISO()).slice(0, 10),
    last_reviewed_at: rs.last_reviewed_at ? String(rs.last_reviewed_at).slice(0, 10) : null,
    backlog_debt: Number(rs.backlog_debt ?? 0)
  }));

  const reviewLogs = (logsRes.data || []).map((l) => {
    const dt = l.reviewed_at ? new Date(l.reviewed_at) : new Date();
    return {
      id: l.id,
      concept_id: l.concept_id,
      rating: l.rating,
      recall_response: l.recall_response || '',
      reviewed_at: toISODate(dt),
      reviewed_time: `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`,
      next_interval_days: Number(l.next_interval_days ?? 1)
    };
  });

  const postExamCases = (casesRes.data || []).map((cs) => ({
    id: cs.id,
    concept_id: cs.concept_id,
    case_prompt: cs.case_prompt,
    application_note: cs.application_note || '',
    last_completed_at: cs.last_completed_at ? String(cs.last_completed_at).slice(0, 10) : null,
    due_date: (cs.due_date || getTodayISO()).slice(0, 10)
  }));

  return {
    kitabs,
    concepts,
    recallPrompts,
    conceptLinks,
    reviewStates,
    reviewLogs,
    postExamCases
  };
}

// Unggah / sinkronkan seluruh data lokal ke Supabase (Upsert 7 tabel)
async function pushLocalDataToCloud(userId, localData) {
  if (!supabase || !userId) return;

  if (localData.kitabs?.length) {
    await supabase.from('kitabs').upsert(
      localData.kitabs.map((k) => ({
        id: k.id,
        user_id: userId,
        name: k.name,
        color_hex: k.color_hex || '#4E7A51',
        default_direction: k.default_direction || 'auto',
        is_active: k.is_active !== false
      }))
    );
  }

  if (localData.concepts?.length) {
    await supabase.from('concepts').upsert(
      localData.concepts.map((c) => ({
        id: c.id,
        user_id: userId,
        kitab_id: c.kitab_id,
        chapter: c.pembahasan || 'Pembahasan Umum',
        title: c.title,
        core_summary: c.core_summary,
        arabic_text: c.arabic_text || null,
        translation_note: c.translation_note || null,
        feynman_note: c.feynman_note || null,
        script_direction: c.script_direction || 'ltr',
        normalized_search_text: c.normalized_search_text || '',
        stage: c.stage || 'active',
        retention_score: c.retention_score ?? 65
      }))
    );
  }

  if (localData.recallPrompts?.length) {
    await supabase.from('recall_prompts').upsert(
      localData.recallPrompts.map((p) => ({
        id: p.id,
        user_id: userId,
        concept_id: p.concept_id,
        prompt_text: p.prompt_text,
        prompt_type: p.prompt_type || 'recall',
        hide_diacritics_in_prompt: Boolean(p.hide_diacritics_in_prompt),
        times_used: p.times_used ?? 0
      }))
    );
  }

  if (localData.conceptLinks?.length) {
    await supabase.from('concept_links').upsert(
      localData.conceptLinks.map((l) => ({
        id: l.id,
        user_id: userId,
        source_concept_id: l.source_concept_id,
        target_concept_id: l.target_concept_id,
        relation_note: l.relation_note
      }))
    );
  }

  if (localData.reviewStates?.length) {
    await supabase.from('review_states').upsert(
      localData.reviewStates.map((rs) => ({
        id: rs.id,
        user_id: userId,
        concept_id: rs.concept_id,
        interval_days: rs.interval_days ?? 1,
        ease_factor: rs.ease_factor ?? 2.5,
        streak: rs.streak ?? 0,
        due_date: rs.due_date,
        last_reviewed_at: rs.last_reviewed_at ? `${rs.last_reviewed_at}T12:00:00Z` : null,
        backlog_debt: rs.backlog_debt ?? 0
      }))
    );
  }

  if (localData.reviewLogs?.length) {
    await supabase.from('review_logs').upsert(
      localData.reviewLogs.map((l) => ({
        id: l.id,
        user_id: userId,
        concept_id: l.concept_id,
        rating: l.rating,
        recall_response: l.recall_response || '',
        reviewed_at: `${l.reviewed_at}T${l.reviewed_time || '12:00'}:00Z`,
        next_interval_days: l.next_interval_days ?? 1
      }))
    );
  }

  if (localData.postExamCases?.length) {
    await supabase.from('post_exam_cases').upsert(
      localData.postExamCases.map((cs) => ({
        id: cs.id,
        user_id: userId,
        concept_id: cs.concept_id,
        case_prompt: cs.case_prompt,
        application_note: cs.application_note || null,
        last_completed_at: cs.last_completed_at ? `${cs.last_completed_at}T12:00:00Z` : null,
        due_date: cs.due_date
      }))
    );
  }
}

const DAILY_CAP = 12;
const CAP_DUE = 8;
const CAP_NEW = 2;
const CAP_POST_EXAM = 2;

const KITAB_COLOR_PALETTE = [
  { hex: '#4E7A51', label: 'Lumut' },
  { hex: '#B87B28', label: 'Amber' },
  { hex: '#4D6B82', label: 'Sabak' },
  { hex: '#7A5463', label: 'Plum' },
  { hex: '#B85443', label: 'Terakota' },
  { hex: '#596B5E', label: 'Zaitun' }
];

function createEmptyData() {
  return {
    kitabs: [],
    concepts: [],
    recallPrompts: [],
    conceptLinks: [],
    reviewStates: [],
    reviewLogs: [],
    postExamCases: []
  };
}

function toISODate(date) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(baseDate, days) {
  const d = typeof baseDate === 'string' ? new Date(baseDate + 'T00:00:00') : new Date(baseDate);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

function getTodayISO() {
  return toISODate(new Date());
}

function getCurrentTimeHHMM() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function formatReadableDate(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short'
  });
}

function formatDueLabel(dueDateISO) {
  const today = getTodayISO();
  if (!dueDateISO) return 'Belum terjadwal';
  const diffMs = new Date(dueDateISO + 'T00:00:00') - new Date(today + 'T00:00:00');
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return `Terlambat ${Math.abs(diffDays)} hari`;
  if (diffDays === 0) return 'Hari ini';
  if (diffDays === 1) return 'Besok';
  return `${diffDays} hari lagi`;
}

// Menghapus tanda harakat (fathah, kasrah, dammah, sukun, tasydid, tanwin, dagger alif, dll.)
function stripHarakat(text = '') {
  return text.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
}

// Normalisasi pencarian Arab tahan variasi huruf & harakat
function normalizeArabic(text = '') {
  if (!text) return '';
  return stripHarakat(text)
    .replace(/\u0640/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase()
    .trim();
}

function hasArabicScript(text = '') {
  return /[\u0600-\u06FF]/.test(text);
}

function countSentences(text = '') {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned
    .split(/[.!?؟\n]+/)
    .map((s) => s.trim())
    .filter(Boolean).length;
}

function buildAutoRecallPrompt(title = '') {
  const cleanTitle = title.trim();
  if (!cleanTitle) return '';
  return `Jelaskan konsep "${cleanTitle}" dengan bahasamu sendiri dan bagaimana penerapannya?`;
}

// ============================================================================
// 2. SPACED REPETITION ENGINE (PRD v1.1 SECTION 6.1 & 6.2)
// ============================================================================

function scheduleNextReview(state, rating, stage) {
  const next = { ...state };

  if (rating === 'blurry') {
    next.interval_days = 1;
    next.streak = 0;
    next.ease_factor = Math.max(1.3, Number((next.ease_factor - 0.2).toFixed(2)));
    next.backlog_debt = (next.backlog_debt || 0) + 1;
  } else if (rating === 'partial') {
    if (next.interval_days <= 1) {
      next.interval_days = 3;
    } else {
      next.interval_days = Math.min(14, Math.round(next.interval_days * 1.5));
    }
    next.ease_factor = Math.max(1.3, Number((next.ease_factor - 0.05).toFixed(2)));
    next.backlog_debt = Math.max(0, (next.backlog_debt || 0) - 1);
  } else if (rating === 'strong') {
    if (next.streak === 0) {
      next.interval_days = 1;
    } else if (next.streak === 1) {
      next.interval_days = 3;
    } else if (next.streak === 2) {
      next.interval_days = 7;
    } else {
      next.interval_days = Math.round(next.interval_days * next.ease_factor);
    }

    if (stage === 'post_exam') {
      next.interval_days = Math.max(next.interval_days, 21);
    }

    next.streak = (next.streak || 0) + 1;
    next.ease_factor = Math.min(2.6, Number((next.ease_factor + 0.1).toFixed(2)));
    next.backlog_debt = Math.max(0, (next.backlog_debt || 0) - 1);
  }

  const today = getTodayISO();
  next.last_reviewed_at = today;
  next.due_date = addDays(today, next.interval_days);
  return next;
}

function computeUpdatedRetention(currentScore, rating) {
  if (rating === 'strong') return Math.min(98, Math.max(currentScore + 8, 82));
  if (rating === 'partial') return Math.min(85, Math.max(55, currentScore + 2));
  return Math.max(32, currentScore - 15);
}

function buildDailyQueue(concepts, reviewStates, filterKitabId = 'all', filterMode = 'all') {
  const today = getTodayISO();
  const stateMap = new Map(reviewStates.map((rs) => [rs.concept_id, rs]));

  const eligible = concepts.filter((c) => {
    if (filterMode === 'post_exam' && c.stage !== 'post_exam') return false;
    if (filterKitabId !== 'all' && c.kitab_id !== filterKitabId) return false;
    return true;
  });

  const duePool = [];
  const newPool = [];
  const postExamPool = [];

  eligible.forEach((concept) => {
    const rs = stateMap.get(concept.id);
    if (!rs) return;
    if (rs.last_reviewed_at === today) return;

    const isOverdue = rs.due_date < today;
    const isDueToday = rs.due_date === today;
    const isNew = !rs.last_reviewed_at && rs.streak === 0;

    if (concept.stage === 'post_exam') {
      if (isOverdue || isDueToday) {
        postExamPool.push({ concept, rs, isOverdue, category: 'post_exam' });
      }
    } else if (isNew && (isOverdue || isDueToday)) {
      newPool.push({ concept, rs, isOverdue, category: 'new' });
    } else if (isOverdue || isDueToday) {
      duePool.push({ concept, rs, isOverdue, category: 'due' });
    }
  });

  // Overdue Triage: prioritaskan terlambat -> retensi terendah -> backlog_debt tertinggi
  const triageSort = (a, b) => {
    if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
    if (a.concept.retention_score !== b.concept.retention_score) {
      return a.concept.retention_score - b.concept.retention_score;
    }
    return (b.rs.backlog_debt || 0) - (a.rs.backlog_debt || 0);
  };

  duePool.sort(triageSort);
  newPool.sort(triageSort);
  postExamPool.sort(triageSort);

  const selected = [
    ...duePool.slice(0, CAP_DUE),
    ...newPool.slice(0, CAP_NEW),
    ...postExamPool.slice(0, CAP_POST_EXAM)
  ].slice(0, DAILY_CAP);

  // Interleaving: hindari dua konsep berurutan dari kitab yang sama bila tersedia kitab lain
  const interleaved = [];
  const remaining = [...selected];

  while (remaining.length > 0) {
    const lastKitabId =
      interleaved.length > 0 ? interleaved[interleaved.length - 1].concept.kitab_id : null;
    let pickIdx = remaining.findIndex((item) => item.concept.kitab_id !== lastKitabId);
    if (pickIdx === -1) pickIdx = 0;
    interleaved.push(remaining[pickIdx]);
    remaining.splice(pickIdx, 1);
  }

  return interleaved;
}

// ============================================================================
// 3. DEMO DATA GENERATOR (ILMU SYAR'I — 5 KITAB, 6 KONSEP, 3 JEMBATAN ILMU)
// ============================================================================

function createDemoSyariData() {
  const today = getTodayISO();
  const yesterday = addDays(today, -1);
  const twoDaysAgo = addDays(today, -2);
  const threeDaysAgo = addDays(today, -3);
  const in1Day = addDays(today, 1);
  const in2Days = addDays(today, 2);
  const in3Days = addDays(today, 3);

  const kAjurrumiyyah = generateUUID();
  const kWaraqat = generateUUID();
  const kSafinah = generateUUID();
  const kBalaghah = generateUUID();
  const kTafsir = generateUUID();

  const cBaJar = generateUUID();
  const cWudhu = generateUUID();
  const cAmru = generateUUID();
  const cSiwak = generateUUID();
  const cTaqdim = generateUUID();
  const cIyyaka = generateUUID();

  const kitabs = [
    {
      id: kAjurrumiyyah,
      name: 'Al-Ajurrumiyyah',
      category: 'Nahwu',
      color_hex: '#4E7A51',
      default_direction: 'rtl',
      is_active: true
    },
    {
      id: kWaraqat,
      name: 'Al-Waraqat',
      category: 'Ushul Fiqh',
      color_hex: '#B87B28',
      default_direction: 'rtl',
      is_active: true
    },
    {
      id: kSafinah,
      name: 'Safinatun Najah',
      category: 'Fiqh',
      color_hex: '#4D6B82',
      default_direction: 'rtl',
      is_active: true
    },
    {
      id: kBalaghah,
      name: 'Al-Balaghah Al-Wadihah',
      category: 'Balaghah',
      color_hex: '#7A5463',
      default_direction: 'rtl',
      is_active: true
    },
    {
      id: kTafsir,
      name: 'Tafsir Al-Muyassar',
      category: 'Tafsir',
      color_hex: '#596B5E',
      default_direction: 'rtl',
      is_active: true
    }
  ];

  const rawConcepts = [
    {
      id: cBaJar,
      kitab_id: kAjurrumiyyah,
      pembahasan: 'Bab Huruf Jar',
      title: "Makna Huruf Jar Ba' (Tab'idh vs Ilshaq)",
      core_summary:
        "Huruf jar ba' (بِ) memiliki beberapa makna utama dalam bahasa Arab, di antaranya tab'idh (sebagian) dan ilshaq (menempel menyeluruh). Penentuan makna huruf ba' sangat bergantung pada konteks kata kerja yang menyertainya. Perbedaan makna ini berdampak langsung saat menafsirkan ayat hukum.",
      arabic_text: 'مِنْ مَعَانِي البَاءِ الجَارَّةِ: التَّبْعِيضُ وَالإِلْصَاقُ بِحَسَبِ السِّيَاقِ.',
      translation_note:
        "Di antara makna huruf ba' jar adalah tab'idh (sebagian) dan ilshaq (menempel/menyeluruh) sesuai konteks.",
      feynman_note:
        "Satu huruf pendek 'bi' bisa mengubah cakupan tindakan—apakah cukup menyentuh sebagian atau harus mengenai seluruh permukaan.",
      script_direction: 'mixed',
      stage: 'active',
      retention_score: 54,
      created_at: threeDaysAgo
    },
    {
      id: cWudhu,
      kitab_id: kSafinah,
      pembahasan: 'Fashl Fardhu Wudhu',
      title: 'Batas Mengusap Kepala Saat Wudhu',
      core_summary:
        "Dalam mazhab Syafi'i, fardhu wudhu keempat adalah mengusap sebagian kepala walau hanya sedikit kulit atau rambut di batas kepala. Ketentuan ini diambil dari pemaknaan huruf ba' pada ayat wudhu sebagai tab'idh. Adapun mazhab lain seperti Malikiyah mewajibkan seluruh kepala karena memaknainya sebagai ilshaq.",
      arabic_text: 'وَامْسَحُوا بِرُءُوسِكُمْ — فَيَكْفِي مَسْحُ بَعْضِ الرَّأْسِ عِنْدَ الشَّافِعِيَّةِ.',
      translation_note:
        "Dan usaplah kepala kalian (QS. Al-Ma'idah: 6) — maka cukup mengusap sebagian kepala menurut Syafi'iyah.",
      feynman_note:
        'Beda hukum fikih antar mazhab di sini bukan soal selera, melainkan lahir langsung dari perbedaan membaca satu huruf Nahwu.',
      script_direction: 'mixed',
      stage: 'active',
      retention_score: 76,
      created_at: threeDaysAgo
    },
    {
      id: cAmru,
      kitab_id: kWaraqat,
      pembahasan: 'Bab Al-Amr wan Nahy',
      title: 'Al-Amru Yaqtadhil Wujub',
      core_summary:
        'Kaidah asal dari suatu bentuk perintah (amr) dalam syariat adalah menunjukkan hukum wajib. Hukum perintah tersebut baru bergeser menjadi sunnah atau mubah apabila terdapat qarinah (dalil pemaling) yang sahih. Kaidah ini menjadi kunci utama saat menyimpulkan hukum dari redaksi hadits.',
      arabic_text: 'الأَصْلُ فِي الأَمْرِ الوُجُوبُ إِلَّا مَا دَلَّ الدَّلِيلُ عَلَى خِلَافِهِ.',
      translation_note:
        'Hukum asal pada perintah adalah wajib, kecuali ada dalil yang menunjukkan selainnya.',
      feynman_note:
        'Setiap ada kalimat perintah dari Nabi, status default-nya wajib—baru turun jadi sunnah kalau ada bukti pemalingnya.',
      script_direction: 'mixed',
      stage: 'post_exam',
      retention_score: 88,
      created_at: addDays(today, -18)
    },
    {
      id: cSiwak,
      kitab_id: kSafinah,
      pembahasan: 'Fashl Sunnah Wudhu & Shalat',
      title: 'Hukum Bersiwak Sebelum Shalat',
      core_summary:
        'Bersiwak sebelum shalat hukumnya sunnah muakkadah meskipun redaksi haditsnya menggunakan bentuk perintah. Ulama memalingkannya dari wajib ke sunnah karena sabda Nabi "seandainya tidak memberatkan umatku" menjadi qarinah pemaling. Ini contoh penerapan langsung kaidah amr dari Ushul Fiqh.',
      arabic_text: 'لَوْلَا أَنْ أَشُقَّ عَلَى أُمَّتِي لَأَمَرْتُهُمْ بِالسِّوَاكِ عِنْدَ كُلِّ صَلَاةٍ.',
      translation_note:
        'Seandainya tidak memberatkan umatku, niscaya aku perintahkan mereka bersiwak pada setiap shalat.',
      feynman_note:
        'Ucapan "seandainya tidak memberatkan" adalah tanda bahwa Nabi sengaja tidak mewajibkannya.',
      script_direction: 'mixed',
      stage: 'active',
      retention_score: 72,
      created_at: twoDaysAgo
    },
    {
      id: cTaqdim,
      kitab_id: kBalaghah,
      pembahasan: "Ilmu Ma'ani — Al-Qashr",
      title: "Taqdim Ma Haqquhut Ta'khir (Pengkhususan)",
      core_summary:
        "Mendahulukan unsur kalimat yang asalnya di belakang—seperti mendahulukan maf'ul bih sebelum fi'il—berfungsi memberi makna qashr atau hashr (pengkhususan). Susunan ini bukan sekadar variasi gaya bahasa, melainkan membatasi tindakan hanya pada objek yang didahulukan.",
      arabic_text: 'تَقْدِيمُ مَا حَقُّهُ التَّأْخِيرُ يُفِيدُ الحَصْرَ وَالِاخْتِصَاصَ.',
      translation_note:
        'Mendahulukan unsur yang seharusnya di belakang memberikan faedah pembatasan dan pengkhususan.',
      feynman_note:
        'Memindah objek ke depan kalimat berfungsi seperti menambahkan kata "hanya" yang sangat tegas.',
      script_direction: 'mixed',
      stage: 'post_exam',
      retention_score: 91,
      created_at: addDays(today, -20)
    },
    {
      id: cIyyaka,
      kitab_id: kTafsir,
      pembahasan: 'Surah Al-Fatihah',
      title: "Tafsir Iyyaka Na'budu wa Iyyaka Nasta'in",
      core_summary:
        "Pada ayat 'Iyyaka na'budu', dhamir objek 'iyyaka' didahulukan sebelum kata kerja 'na'budu' untuk menegaskan tauhid uluhiyyah. Maknanya bukan sekadar 'kami menyembah-Mu', melainkan 'hanya kepada-Mu semata kami beribadah dan memohon pertolongan'.",
      arabic_text: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ — أَيْ نَخُصُّكَ وَحْدَكَ بِالعِبَادَةِ وَالِاسْتِعَانَةِ.',
      translation_note:
        'Hanya kepada-Mu kami menyembah dan hanya kepada-Mu kami memohon pertolongan — yakni kami mengkhususkan Engkau semata.',
      feynman_note:
        'Tanpa ilmu Balaghah, ayat ini terbaca seperti pernyataan biasa; dengan kaidah taqdim, terasa langsung penegasan tauhidnya.',
      script_direction: 'mixed',
      stage: 'active',
      retention_score: 84,
      created_at: yesterday
    }
  ];

  const kitabNameMap = new Map(kitabs.map((k) => [k.id, k.name]));

  const concepts = rawConcepts.map((c) => ({
    ...c,
    normalized_search_text: normalizeArabic(
      `${c.title} ${c.pembahasan} ${kitabNameMap.get(c.kitab_id) || ''} ${c.core_summary} ${c.arabic_text} ${c.translation_note}`
    )
  }));

  const recallPrompts = [
    {
      id: generateUUID(),
      concept_id: cBaJar,
      prompt_text:
        "Apa perbedaan makna tab'idh dan ilshaq pada huruf jar ba' (بِ), dan mengapa penting dalam memahami dalil?",
      prompt_type: 'recall',
      hide_diacritics_in_prompt: true,
      times_used: 2
    },
    {
      id: generateUUID(),
      concept_id: cWudhu,
      prompt_text:
        "Mengapa mazhab Syafi'i mencukupkan mengusap sebagian kepala saat wudhu sementara mazhab lain mewajibkan seluruhnya?",
      prompt_type: 'recall',
      hide_diacritics_in_prompt: true,
      times_used: 1
    },
    {
      id: generateUUID(),
      concept_id: cAmru,
      prompt_text:
        'Apa hukum asal dari suatu bentuk perintah (amr) dalam Ushul Fiqh, dan kapan hukumnya bisa berubah?',
      prompt_type: 'recall',
      hide_diacritics_in_prompt: true,
      times_used: 3
    },
    {
      id: generateUUID(),
      concept_id: cSiwak,
      prompt_text:
        'Mengapa hukum bersiwak sebelum shalat adalah sunnah muakkadah padahal redaksinya berbentuk perintah?',
      prompt_type: 'recall',
      hide_diacritics_in_prompt: true,
      times_used: 1
    },
    {
      id: generateUUID(),
      concept_id: cTaqdim,
      prompt_text:
        "Apa efek makna yang dihasilkan ketika maf'ul bih didahulukan sebelum fi'il dalam Ilmu Ma'ani?",
      prompt_type: 'recall',
      hide_diacritics_in_prompt: true,
      times_used: 3
    },
    {
      id: generateUUID(),
      concept_id: cIyyaka,
      prompt_text:
        "Mengapa lafaz 'iyyaka' didahulukan sebelum 'na'budu' pada Surah Al-Fatihah ayat 5?",
      prompt_type: 'recall',
      hide_diacritics_in_prompt: true,
      times_used: 1
    }
  ];

  const conceptLinks = [
    {
      id: generateUUID(),
      source_concept_id: cBaJar,
      target_concept_id: cWudhu,
      relation_note:
        "Perbedaan fikih tentang batas mengusap kepala saat wudhu berakar langsung dari perbedaan memaknai huruf ba' (tab'idh vs ilshaq) dalam Nahwu.",
      created_at: threeDaysAgo
    },
    {
      id: generateUUID(),
      source_concept_id: cAmru,
      target_concept_id: cSiwak,
      relation_note:
        'Kaidah Ushul Fiqh tentang qarinah pemaling perintah menjelaskan mengapa siwak berstatus sunnah meski disebut dalam konteks perintah.',
      created_at: twoDaysAgo
    },
    {
      id: generateUUID(),
      source_concept_id: cTaqdim,
      target_concept_id: cIyyaka,
      relation_note:
        "Kaidah taqdim ma haqquhut ta'khir di Balaghah melahirkan makna pengkhususan ibadah ('hanya kepada-Mu') dalam tafsir Al-Fatihah.",
      created_at: yesterday
    }
  ];

  const reviewStates = [
    {
      id: generateUUID(),
      concept_id: cBaJar,
      interval_days: 3,
      ease_factor: 2.1,
      streak: 1,
      due_date: yesterday,
      last_reviewed_at: threeDaysAgo,
      backlog_debt: 1
    },
    {
      id: generateUUID(),
      concept_id: cSiwak,
      interval_days: 1,
      ease_factor: 2.4,
      streak: 0,
      due_date: today,
      last_reviewed_at: null,
      backlog_debt: 0
    },
    {
      id: generateUUID(),
      concept_id: cAmru,
      interval_days: 21,
      ease_factor: 2.5,
      streak: 4,
      due_date: today,
      last_reviewed_at: addDays(today, -21),
      backlog_debt: 0
    },
    {
      id: generateUUID(),
      concept_id: cWudhu,
      interval_days: 3,
      ease_factor: 2.4,
      streak: 2,
      due_date: in1Day,
      last_reviewed_at: twoDaysAgo,
      backlog_debt: 0
    },
    {
      id: generateUUID(),
      concept_id: cIyyaka,
      interval_days: 4,
      ease_factor: 2.5,
      streak: 2,
      due_date: in2Days,
      last_reviewed_at: yesterday,
      backlog_debt: 0
    },
    {
      id: generateUUID(),
      concept_id: cTaqdim,
      interval_days: 24,
      ease_factor: 2.6,
      streak: 5,
      due_date: in3Days,
      last_reviewed_at: addDays(today, -20),
      backlog_debt: 0
    }
  ];

  const reviewLogs = [
    {
      id: generateUUID(),
      concept_id: cIyyaka,
      rating: 'strong',
      recall_response: "Iyyaka didahulukan sebelum na'budu untuk makna hashr (hanya kepada-Mu).",
      reviewed_at: yesterday,
      reviewed_time: '20:45',
      next_interval_days: 4
    },
    {
      id: generateUUID(),
      concept_id: cWudhu,
      rating: 'partial',
      recall_response: "Syafi'iyah cukup sebagian kepala karena huruf ba' bermakna tab'idh.",
      reviewed_at: twoDaysAgo,
      reviewed_time: '08:10',
      next_interval_days: 3
    },
    {
      id: generateUUID(),
      concept_id: cBaJar,
      rating: 'blurry',
      recall_response: "Sempat tertukar antara makna tab'idh dan ilshaq pada huruf ba'.",
      reviewed_at: threeDaysAgo,
      reviewed_time: '06:55',
      next_interval_days: 1
    }
  ];

  const postExamCases = [
    {
      id: generateUUID(),
      concept_id: cAmru,
      case_prompt:
        'Analisis perintah Nabi ﷺ untuk mencuci tangan tiga kali saat bangun tidur sebelum memasukkannya ke bejana: apakah hukumnya wajib atau sunnah, dan apa qarinah-nya?',
      application_note:
        'Mayoritas ulama menghukuminya sunnah muakkadah bagi selain yang bangun dari tidur malam, sementara Hanabilah mewajibkannya khusus setelah tidur malam karena ada larangan tegas menyertainya.',
      last_completed_at: addDays(today, -14),
      due_date: today
    },
    {
      id: generateUUID(),
      concept_id: cTaqdim,
      case_prompt:
        "Temukan satu ayat Al-Qur'an lain selain Al-Fatihah yang menggunakan kaidah taqdim maf'ul bih untuk makna pengkhususan, lalu jelaskan efek maknanya.",
      application_note:
        "Pada QS. Al-Baqarah: 172 (وَاشْكُرُوا لِلَّهِ إِنْ كُنْتُمْ إِيَّاهُ تَعْبُدُونَ), lafaz 'iyyahu' didahulukan sebelum 'ta'budun' untuk menegaskan bahwa penyembahan hanya ditujukan kepada Allah semata.",
      last_completed_at: addDays(today, -10),
      due_date: addDays(today, 11)
    }
  ];

  return {
    kitabs,
    concepts,
    recallPrompts,
    conceptLinks,
    reviewStates,
    reviewLogs,
    postExamCases
  };
}

// ============================================================================
// 4. REUSABLE UI SUB-COMPONENTS (PAPER-FIRST, ANTI-SLOP)
// ============================================================================

function ArabicBlock({ text, hideHarakat = false, className = '' }) {
  if (!text) return null;
  const display = hideHarakat ? stripHarakat(text) : text;
  return (
    <div
      dir="rtl"
      lang="ar"
      className={`arabic-reading-block rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-5 py-4 text-right text-[#1A1918] ${className}`}
    >
      {display}
    </div>
  );
}

function RetentionBadge({ score }) {
  if (score >= 80) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF5EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#4E7A51]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#4E7A51]" />
        Melekat Kuat · {score}%
      </span>
    );
  }
  if (score >= 60) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF5E6] px-2.5 py-0.5 text-[11px] font-semibold text-[#B87B28]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#B87B28]" />
        Paham Sebagian · {score}%
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FCEEEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#B85443]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#B85443]" />
      Masih Kabur · {score}%
    </span>
  );
}

function RatingPill({ rating }) {
  if (rating === 'strong') {
    return (
      <span className="shrink-0 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#EDF5EE] text-[#4E7A51]">
        Melekat Kuat
      </span>
    );
  }
  if (rating === 'partial') {
    return (
      <span className="shrink-0 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FDF5E6] text-[#B87B28]">
        Paham Sebagian
      </span>
    );
  }
  return (
    <span className="shrink-0 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FCEEEB] text-[#B85443]">
      Masih Kabur
    </span>
  );
}

function RetentionDot({ score }) {
  const color = score >= 80 ? 'bg-[#4E7A51]' : score >= 60 ? 'bg-[#B87B28]' : 'bg-[#B85443]';
  return <span className={`w-2 h-2 rounded-full shrink-0 ${color}`} />;
}

function ProgressRing({ completed, total }) {
  const radius = 34;
  const stroke = 7;
  const normalizedRadius = radius - stroke / 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const pct = total > 0 ? Math.min(1, completed / total) : 0;
  const strokeDashoffset = circumference - pct * circumference;

  return (
    <div className="relative flex items-center justify-center w-[80px] h-[80px] shrink-0">
      <svg height="80" width="80" className="-rotate-90">
        <circle
          stroke="#C8DEC0"
          fill="transparent"
          strokeWidth={stroke}
          r={normalizedRadius}
          cx="40"
          cy="40"
        />
        <circle
          stroke="#2D4A2D"
          fill="transparent"
          strokeWidth={stroke}
          strokeDasharray={`${circumference} ${circumference}`}
          style={{ strokeDashoffset, transition: 'stroke-dashoffset 0.5s ease' }}
          strokeLinecap="round"
          r={normalizedRadius}
          cx="40"
          cy="40"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[15px] font-bold text-[#1A1918] leading-none">
          {completed}/{total}
        </span>
        <span className="text-[10px] font-medium text-[#2D4A2D] mt-0.5">selesai</span>
      </div>
    </div>
  );
}

function FilterPill({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 px-3.5 py-1.5 rounded-full text-[12px] font-semibold transition-colors border ${
        active
          ? 'bg-[#1A1918] text-[#FAF8F5] border-[#1A1918]'
          : 'bg-[#FFFFFF] text-[#6B6760] border-[#EAE6DF] hover:border-[#CFCAC0]'
      }`}
    >
      {label}
    </button>
  );
}

function NavTabButton({ icon: Icon, label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors ${
        active ? 'text-[#2D4A2D]' : 'text-[#8C877E] hover:text-[#1A1918]'
      }`}
    >
      <Icon className={`w-5 h-5 ${active ? 'stroke-[2.2]' : 'stroke-[1.75]'}`} />
      <span className={`text-[11px] ${active ? 'font-semibold' : 'font-medium'}`}>{label}</span>
    </button>
  );
}

function InfoSheet({ title, children, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#1A1918]/35 md:backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[17px] font-bold text-[#1A1918]">{title}</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] flex items-center justify-center text-[#6B6760] hover:text-[#1A1918]"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ContextualEmptyCard({ icon: Icon, title, description, onOpenCapture, onLoadDemo }) {
  return (
    <div className="max-w-lg mx-auto rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-7 text-center space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-[#EDF5EE] text-[#4E7A51] flex items-center justify-center mx-auto">
        <Icon className="w-5 h-5" />
      </div>
      <div className="space-y-1.5">
        <h2 className="text-[17px] font-bold text-[#1A1918]">{title}</h2>
        <p className="text-[13.5px] text-[#6B6760] leading-relaxed max-w-sm mx-auto">
          {description}
        </p>
      </div>
      <div className="flex flex-col sm:flex-row gap-2.5 pt-2 justify-center">
        <button
          onClick={onOpenCapture}
          className="py-3 px-5 rounded-2xl bg-[#2D4A2D] hover:bg-[#233B23] text-[#FAF8F5] text-[13.5px] font-semibold transition-colors"
        >
          + Tangkap Konsep
        </button>
        <button
          onClick={onLoadDemo}
          className="py-3 px-5 rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] hover:border-[#4E7A51] text-[#1A1918] text-[13px] font-semibold transition-colors"
        >
          Muat Data Demo (Ilmu Syar&apos;i)
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 5. MAIN APPLICATION COMPONENT (RESPONSIVE SHELL: MOBILE, TABLET, DESKTOP)
// ============================================================================

export default function App() {
  const [data, setData] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.kitabs) && Array.isArray(parsed.concepts)) {
          return parsed;
        }
      }
    } catch (e) {
      // Abaikan error localStorage dan mulai kosong
    }
    return createEmptyData();
  });

  const [authUser, setAuthUser] = useState(() => {
    try {
      const savedAuth = localStorage.getItem(AUTH_STORAGE_KEY);
      if (savedAuth) return JSON.parse(savedAuth);
    } catch (e) {
      // Abaikan error storage
    }
    return null;
  });

  const [nudgeDismissed, setNudgeDismissed] = useState(() => {
    try {
      return localStorage.getItem(NUDGE_DISMISSED_KEY) === 'true';
    } catch (e) {
      return false;
    }
  });

  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingCloudMigrationUser, setPendingCloudMigrationUser] = useState(null);
  const skipNextAutoSyncRef = useRef(false);

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState('beranda');
  const [selectedKitabFilter, setSelectedKitabFilter] = useState('all');
  const [selectedModeFilter, setSelectedModeFilter] = useState('all');
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(getTodayISO());

  // Modals & Notifications
  const [showCaptureModal, setShowCaptureModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showTriageSheet, setShowTriageSheet] = useState(false);
  const [activeSessionQueue, setActiveSessionQueue] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      // Ignore quota errors
    }
  }, [data]);

  useEffect(() => {
    try {
      if (authUser) {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authUser));
      } else {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch (e) {
      // Ignore auth storage errors
    }
  }, [authUser]);

  // Real Supabase Auth Listener (aktif otomatis saat VITE_SUPABASE_* terpasang)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    let mounted = true;
    const syncOnSession = async (session) => {
      if (!mounted) return;
      if (!session?.user) {
        setAuthUser(null);
        return;
      }

      const formatted = formatSupabaseUser(session.user);
      setAuthUser(formatted);

      try {
        setIsSyncing(true);
        const cloudData = await pullAllUserData();
        if (!mounted) return;

        const hasCloudData = cloudData.concepts.length > 0 || cloudData.kitabs.length > 0;
        const hasLocalData = data.concepts.length > 0 || data.kitabs.length > 0;

        if (!hasCloudData && hasLocalData) {
          setPendingCloudMigrationUser(formatted);
          setShowProfileModal(true);
        } else if (hasCloudData) {
          skipNextAutoSyncRef.current = true;
          setData(cloudData);
        }
      } catch (err) {
        // Fallback aman ke data lokal jika offline
      } finally {
        if (mounted) setIsSyncing(false);
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) syncOnSession(session);
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      syncOnSession(session);
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  // Background Auto-Sync ke Supabase (debounced) setiap kali data berubah saat login
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !authUser?.id || pendingCloudMigrationUser) return;
    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setIsSyncing(true);
        await pushLocalDataToCloud(authUser.id, data);
        setAuthUser((prev) =>
          prev ? { ...prev, lastSyncedAt: `${getTodayISO()} · ${getCurrentTimeHHMM()}` } : null
        );
      } catch (e) {
        // Biarkan tetap aman di localStorage jika koneksi terputus
      } finally {
        setIsSyncing(false);
      }
    }, 900);

    return () => clearTimeout(timer);
  }, [data, authUser?.id, pendingCloudMigrationUser]);

  const handleDismissNudge = () => {
    setNudgeDismissed(true);
    try {
      localStorage.setItem(NUDGE_DISMISSED_KEY, 'true');
    } catch (e) {
      // Ignore
    }
  };

  const triggerToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? '' : prev));
    }, 3400);
  };

  // Lookup Maps
  const kitabMap = useMemo(() => new Map(data.kitabs.map((k) => [k.id, k])), [data.kitabs]);
  const reviewStateMap = useMemo(
    () => new Map(data.reviewStates.map((rs) => [rs.concept_id, rs])),
    [data.reviewStates]
  );
  const conceptMap = useMemo(() => new Map(data.concepts.map((c) => [c.id, c])), [data.concepts]);

  const todayISO = getTodayISO();

  const reviewedTodayCount = useMemo(() => {
    const uniqueToday = new Set(
      data.reviewLogs.filter((l) => l.reviewed_at === todayISO).map((l) => l.concept_id)
    );
    return uniqueToday.size;
  }, [data.reviewLogs, todayISO]);

  const allDailyQueue = useMemo(
    () => buildDailyQueue(data.concepts, data.reviewStates, 'all', 'all'),
    [data.concepts, data.reviewStates]
  );

  const filteredDailyQueue = useMemo(
    () =>
      buildDailyQueue(
        data.concepts,
        data.reviewStates,
        selectedKitabFilter,
        selectedModeFilter
      ),
    [data.concepts, data.reviewStates, selectedKitabFilter, selectedModeFilter]
  );

  const overdueItems = useMemo(() => {
    return data.reviewStates
      .filter((rs) => rs.due_date < todayISO && rs.last_reviewed_at !== todayISO)
      .map((rs) => ({ rs, concept: conceptMap.get(rs.concept_id) }))
      .filter((x) => x.concept);
  }, [data.reviewStates, conceptMap, todayISO]);

  const strongCount = useMemo(
    () => data.concepts.filter((c) => c.retention_score >= 80).length,
    [data.concepts]
  );

  const postExamCount = useMemo(
    () => data.concepts.filter((c) => c.stage === 'post_exam').length,
    [data.concepts]
  );

  const startSession = (conceptIds) => {
    if (!conceptIds || conceptIds.length === 0) {
      triggerToast('Tidak ada materi di antrean saat ini.');
      return;
    }
    setActiveSessionQueue(conceptIds);
  };

  const handleCompleteReview = (conceptId, rating, recallResponse) => {
    setData((prev) => {
      const targetConcept = prev.concepts.find((c) => c.id === conceptId);
      const targetState = prev.reviewStates.find((rs) => rs.concept_id === conceptId);
      if (!targetConcept || !targetState) return prev;

      const updatedState = scheduleNextReview(targetState, rating, targetConcept.stage);
      const updatedRetention = computeUpdatedRetention(targetConcept.retention_score, rating);

      const newLog = {
        id: generateUUID(),
        concept_id: conceptId,
        rating,
        recall_response: recallResponse.trim(),
        reviewed_at: getTodayISO(),
        reviewed_time: getCurrentTimeHHMM(),
        next_interval_days: updatedState.interval_days
      };

      return {
        ...prev,
        concepts: prev.concepts.map((c) =>
          c.id === conceptId ? { ...c, retention_score: updatedRetention } : c
        ),
        reviewStates: prev.reviewStates.map((rs) =>
          rs.concept_id === conceptId ? updatedState : rs
        ),
        reviewLogs: [newLog, ...prev.reviewLogs]
      };
    });
  };

  const handleTogglePostExam = (conceptId) => {
    setData((prev) => {
      const target = prev.concepts.find((c) => c.id === conceptId);
      if (!target) return prev;
      const nextStage = target.stage === 'post_exam' ? 'active' : 'post_exam';
      const today = getTodayISO();

      return {
        ...prev,
        concepts: prev.concepts.map((c) =>
          c.id === conceptId ? { ...c, stage: nextStage } : c
        ),
        reviewStates: prev.reviewStates.map((rs) => {
          if (rs.concept_id !== conceptId) return rs;
          if (nextStage === 'post_exam') {
            const nextInterval = Math.max(rs.interval_days, 14);
            return {
              ...rs,
              interval_days: nextInterval,
              due_date: addDays(today, nextInterval)
            };
          }
          return rs;
        })
      };
    });
    triggerToast('Status Pasca-Ujian diperbarui.');
  };

  const handleDeleteConcept = (conceptId) => {
    setData((prev) => ({
      ...prev,
      concepts: prev.concepts.filter((c) => c.id !== conceptId),
      recallPrompts: prev.recallPrompts.filter((p) => p.concept_id !== conceptId),
      reviewStates: prev.reviewStates.filter((rs) => rs.concept_id !== conceptId),
      reviewLogs: prev.reviewLogs.filter((l) => l.concept_id !== conceptId),
      conceptLinks: prev.conceptLinks.filter(
        (lnk) => lnk.source_concept_id !== conceptId && lnk.target_concept_id !== conceptId
      ),
      postExamCases: prev.postExamCases.filter((cs) => cs.concept_id !== conceptId)
    }));
    triggerToast('Konsep berhasil dihapus.');
  };

  const handleAddConcept = (payload) => {
    const today = getTodayISO();
    const conceptId = generateUUID();
    const dueDate = payload.practiceNow ? today : addDays(today, 1);

    let kitabId = payload.kitabId;
    let kitabName = kitabMap.get(kitabId)?.name || '';
    let updatedKitabs = data.kitabs;

    if (payload.newKitabName && payload.newKitabName.trim()) {
      const newKitabId = generateUUID();
      kitabId = newKitabId;
      kitabName = payload.newKitabName.trim();
      updatedKitabs = [
        ...data.kitabs,
        {
          id: newKitabId,
          name: kitabName,
          category: payload.newKitabCategory?.trim() || 'Umum',
          color_hex: payload.newKitabColor || '#4E7A51',
          default_direction: payload.newKitabDirection || 'auto',
          is_active: true
        }
      ];
    }

    const pembahasanClean = payload.pembahasan?.trim() || 'Pembahasan Umum';
    const titleClean = payload.title.trim();

    const newConcept = {
      id: conceptId,
      kitab_id: kitabId,
      pembahasan: pembahasanClean,
      title: titleClean,
      core_summary: payload.coreSummary.trim(),
      arabic_text: payload.arabicText.trim(),
      translation_note: payload.translationNote.trim(),
      feynman_note: payload.feynmanNote.trim(),
      script_direction: payload.scriptDirection,
      normalized_search_text: normalizeArabic(
        `${titleClean} ${pembahasanClean} ${kitabName} ${payload.coreSummary} ${payload.arabicText} ${payload.translationNote}`
      ),
      stage: payload.isPostExam ? 'post_exam' : 'active',
      retention_score: 65,
      created_at: today
    };

    const resolvedPromptText =
      payload.recallPrompt.trim() || buildAutoRecallPrompt(titleClean);

    const newPrompt = {
      id: generateUUID(),
      concept_id: conceptId,
      prompt_text: resolvedPromptText,
      prompt_type: 'recall',
      hide_diacritics_in_prompt: Boolean(payload.hideDiacritics),
      times_used: 0
    };

    const newReviewState = {
      id: generateUUID(),
      concept_id: conceptId,
      interval_days: payload.isPostExam ? 14 : 1,
      ease_factor: 2.5,
      streak: 0,
      due_date: payload.isPostExam && !payload.practiceNow ? addDays(today, 14) : dueDate,
      last_reviewed_at: null,
      backlog_debt: 0
    };

    const newLinks = [...data.conceptLinks];
    if (payload.linkedConceptId && payload.relationNote.trim()) {
      newLinks.unshift({
        id: generateUUID(),
        source_concept_id: conceptId,
        target_concept_id: payload.linkedConceptId,
        relation_note: payload.relationNote.trim(),
        created_at: today
      });
    }

    setData((prev) => ({
      ...prev,
      kitabs: updatedKitabs,
      concepts: [newConcept, ...prev.concepts],
      recallPrompts: [newPrompt, ...prev.recallPrompts],
      reviewStates: [newReviewState, ...prev.reviewStates],
      conceptLinks: newLinks
    }));

    setShowCaptureModal(false);
    triggerToast(
      payload.practiceNow
        ? 'Konsep disimpan dan langsung masuk antrean hari ini.'
        : 'Konsep tersimpan. Jadwal ulasan pertama: besok (+1 hari).'
    );
  };

  const handleAddPostExamCase = (conceptId, casePrompt, applicationNote) => {
    const today = getTodayISO();
    const newCase = {
      id: generateUUID(),
      concept_id: conceptId,
      case_prompt: casePrompt.trim(),
      application_note: applicationNote.trim(),
      last_completed_at: applicationNote.trim() ? today : null,
      due_date: addDays(today, 21)
    };
    setData((prev) => ({
      ...prev,
      postExamCases: [newCase, ...prev.postExamCases]
    }));
    triggerToast('Kasus terapan ditambahkan ke siklus pemeliharaan.');
  };

  const handleCompletePostExamCase = (caseId, applicationNote) => {
    const today = getTodayISO();
    const nextDue = addDays(today, 24);
    setData((prev) => ({
      ...prev,
      postExamCases: prev.postExamCases.map((item) =>
        item.id === caseId
          ? {
              ...item,
              application_note: applicationNote.trim(),
              last_completed_at: today,
              due_date: nextDue
            }
          : item
      )
    }));
    triggerToast('Latihan kasus selesai. Pemeliharaan berikutnya dalam 24 hari.');
  };

  const handleLoadDemoData = () => {
    const demo = createDemoSyariData();
    setData(demo);
    setSelectedKitabFilter('all');
    setSelectedModeFilter('all');
    setSelectedCalendarDate(getTodayISO());
    setWeekOffset(0);
    triggerToast("Data demo Ilmu Syar'i (5 kitab & 6 konsep) berhasil dimuat.");
  };

  const handleClearAllData = () => {
    setData(createEmptyData());
    setSelectedKitabFilter('all');
    setSelectedModeFilter('all');
    setSelectedCalendarDate(getTodayISO());
    setWeekOffset(0);
    triggerToast('Semua data telah dikosongkan.');
  };

  const handleExportJSON = () => {
    try {
      const backupPayload = {
        app: 'RecallBridge',
        version: '1.5',
        exported_at: new Date().toISOString(),
        data
      };
      const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
        type: 'application/json'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `recallbridge-backup-${getTodayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      triggerToast('Cadangan JSON berhasil diunduh.');
    } catch (e) {
      triggerToast('Gagal mengekspor cadangan JSON.');
    }
  };

  const handleImportJSON = (parsed) => {
    try {
      const candidate = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      if (
        !candidate ||
        !Array.isArray(candidate.kitabs) ||
        !Array.isArray(candidate.concepts)
      ) {
        return {
          ok: false,
          message: 'Format JSON tidak sesuai struktur RecallBridge.'
        };
      }

      const normalizedImport = {
        kitabs: candidate.kitabs || [],
        concepts: candidate.concepts || [],
        recallPrompts: Array.isArray(candidate.recallPrompts) ? candidate.recallPrompts : [],
        conceptLinks: Array.isArray(candidate.conceptLinks) ? candidate.conceptLinks : [],
        reviewStates: Array.isArray(candidate.reviewStates) ? candidate.reviewStates : [],
        reviewLogs: Array.isArray(candidate.reviewLogs) ? candidate.reviewLogs : [],
        postExamCases: Array.isArray(candidate.postExamCases) ? candidate.postExamCases : []
      };

      setData(normalizedImport);
      setSelectedKitabFilter('all');
      setSelectedModeFilter('all');
      setSelectedCalendarDate(getTodayISO());
      setWeekOffset(0);
      triggerToast(`Berhasil mengimpor ${normalizedImport.concepts.length} konsep.`);
      return {
        ok: true,
        message: `Berhasil memulihkan ${normalizedImport.kitabs.length} kitab dan ${normalizedImport.concepts.length} konsep.`
      };
    } catch (e) {
      return {
        ok: false,
        message: 'Terjadi kesalahan saat memproses berkas JSON.'
      };
    }
  };

  const handleFinishLogin = async (pendingProfile, migrationMode) => {
    const nowTime = `${getTodayISO()} · ${getCurrentTimeHHMM()}`;
    const targetUser = {
      ...pendingProfile,
      lastSyncedAt: nowTime
    };

    if (migrationMode === 'fresh') {
      skipNextAutoSyncRef.current = true;
      setData(createEmptyData());
    } else if (isSupabaseConfigured && supabase && pendingProfile?.id) {
      try {
        setIsSyncing(true);
        await pushLocalDataToCloud(pendingProfile.id, data);
      } catch (e) {
        triggerToast('Gagal mengunggah ke cloud, data tetap aman secara lokal.');
      } finally {
        setIsSyncing(false);
      }
    }

    setPendingCloudMigrationUser(null);
    setAuthUser(targetUser);
    triggerToast(
      migrationMode === 'merge'
        ? 'Berhasil masuk. Catatan lokal telah digabungkan & disinkronkan.'
        : 'Berhasil masuk dengan ruang belajar baru.'
    );
  };

  const handleManualSync = async () => {
    if (!authUser || isSyncing) return;
    setIsSyncing(true);
    try {
      if (isSupabaseConfigured && supabase && authUser.id) {
        await pushLocalDataToCloud(authUser.id, data);
        const refreshed = await pullAllUserData();
        if (refreshed.concepts.length > 0 || refreshed.kitabs.length > 0) {
          skipNextAutoSyncRef.current = true;
          setData(refreshed);
        }
        setAuthUser((prev) =>
          prev ? { ...prev, lastSyncedAt: `${getTodayISO()} · ${getCurrentTimeHHMM()}` } : null
        );
        triggerToast('Semua catatan telah tersinkron dengan Supabase.');
      } else {
        await new Promise((r) => setTimeout(r, 600));
        setAuthUser((prev) =>
          prev ? { ...prev, lastSyncedAt: `${getTodayISO()} · ${getCurrentTimeHHMM()}` } : null
        );
        triggerToast('Sinkronisasi selesai (Mode Lokal / Pratinjau).');
      }
    } catch (e) {
      triggerToast('Gagal menyinkronkan. Periksa koneksi internetmu.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLogout = async () => {
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.auth.signOut();
      } catch (e) {
        // Ignore signOut network errors
      }
    }
    setPendingCloudMigrationUser(null);
    setAuthUser(null);
    triggerToast('Keluar dari akun. Kembali ke Mode Tamu (Lokal).');
  };

  const showLoginNudge = !authUser && data.concepts.length >= 2 && !nudgeDismissed;

  const sidebarNavItems = [
    {
      id: 'beranda',
      label: 'Beranda',
      icon: Home,
      badge: allDailyQueue.length > 0 ? allDailyQueue.length : null
    },
    {
      id: 'peta',
      label: 'Peta Ilmu',
      icon: BookOpen,
      badge: data.concepts.length > 0 ? data.concepts.length : null
    },
    {
      id: 'pasca_ujian',
      label: 'Pasca-Ujian',
      icon: Award,
      badge: postExamCount > 0 ? postExamCount : null
    },
    {
      id: 'statistik',
      label: 'Statistik',
      icon: BarChart2,
      badge: null
    }
  ];

  return (
    <div className="min-h-screen w-full bg-[#FAF8F5] text-[#1A1918] flex">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');

        body {
          font-family: 'Plus Jakarta Sans', 'IBM Plex Sans Arabic', -apple-system, BlinkMacSystemFont, sans-serif;
          background-color: #FAF8F5;
          color: #1A1918;
          -webkit-font-smoothing: antialiased;
        }

        .arabic-reading-block {
          font-family: 'Amiri', 'IBM Plex Sans Arabic', serif;
          font-size: 1.32rem;
          line-height: 2.18;
          direction: rtl;
          unicode-bidi: isolate;
          text-align: right;
          font-feature-settings: "kern" 1, "liga" 1, "mark" 1, "mkmk" 1;
        }

        .arabic-input {
          font-family: 'Amiri', 'IBM Plex Sans Arabic', serif;
          font-size: 1.28rem;
          line-height: 2.18;
          direction: rtl;
          unicode-bidi: isolate;
          text-align: right;
        }

        .ltr-isolated {
          direction: ltr;
          unicode-bidi: isolate;
          text-align: left;
        }

        .bar-hatched {
          background-image: repeating-linear-gradient(
            -45deg,
            #ECEAE4,
            #ECEAE4 3px,
            #F7F5F0 3px,
            #F7F5F0 7px
          );
        }

        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>

      {/* ====================================================================
          PERSISTENT LEFT SIDEBAR (LAPTOP / DESKTOP >= 1024px)
      ==================================================================== */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-[#F4F1EA] border-r border-[#EAE6DF] z-30">
        {/* Brand Header */}
        <div className="px-5 pt-6 pb-5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#2D4A2D] text-[#FAF8F5] flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[16px] font-bold tracking-tight text-[#1A1918] leading-tight">
              RecallBridge
            </div>
            <div className="text-[11.5px] text-[#6B6760] font-medium">
              Retensi &amp; Jembatan Ilmu
            </div>
          </div>
        </div>

        {/* Primary Action Button */}
        <div className="px-4 pb-5">
          <button
            onClick={() => setShowCaptureModal(true)}
            className="w-full py-3 px-4 rounded-2xl bg-[#2D4A2D] hover:bg-[#233B23] active:scale-[0.99] transition-all text-[#FAF8F5] text-[13.5px] font-semibold flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Tangkap Konsep</span>
          </button>
        </div>

        {/* Sidebar Navigation Links */}
        <nav aria-label="Navigasi Desktop" className="flex-1 px-3 space-y-1 overflow-y-auto">
          {sidebarNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-[13.5px] transition-colors ${
                  isActive
                    ? 'bg-[#FFFFFF] text-[#1A1918] font-bold border border-[#EAE6DF]'
                    : 'text-[#6B6760] hover:bg-[#ECE8DF]/70 hover:text-[#1A1918] font-medium border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`w-[18px] h-[18px] ${
                      isActive ? 'text-[#2D4A2D] stroke-[2.2]' : 'text-[#7C776F]'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {item.badge !== null && (
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      isActive
                        ? 'bg-[#E4F0D5] text-[#2D4A2D]'
                        : 'bg-[#EAE6DF] text-[#6B6760]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Pinned User Profile & Sync Card */}
        <div className="p-3.5 border-t border-[#EAE6DF]">
          <button
            onClick={() => setShowProfileModal(true)}
            className="w-full rounded-2xl bg-[#FFFFFF] border border-[#EAE6DF] hover:border-[#CFCAC0] p-3 flex items-center gap-3 text-left transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-[#EDF5EE] border border-[#D4E4D5] flex items-center justify-center text-[#4E7A51] font-bold text-[12.5px] shrink-0">
              {authUser?.initials || 'TM'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-bold text-[#1A1918] truncate">
                {authUser ? authUser.name : 'Mode Tamu'}
              </div>
              <div className="flex items-center gap-1 text-[11px] text-[#6B6760]">
                {authUser ? (
                  <>
                    <Cloud className={`w-3 h-3 text-[#4E7A51] ${isSyncing ? 'animate-pulse' : ''}`} />
                    <span className="text-[#4E7A51] font-medium">
                      {isSyncing ? 'Menyinkron...' : 'Tersinkron'}
                    </span>
                  </>
                ) : (
                  <>
                    <CloudOff className="w-3 h-3" />
                    <span>Penyimpanan Lokal</span>
                  </>
                )}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#8C877E] shrink-0" />
          </button>
        </div>
      </aside>

      {/* ====================================================================
          MAIN CONTENT WRAPPER
      ==================================================================== */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 min-h-screen">
        {/* Calm Toast Notification */}
        {toastMessage && (
          <div className="fixed top-4 right-4 left-4 sm:left-auto sm:right-6 z-50 sm:w-[380px] rounded-2xl bg-[#1A1918] text-[#FAF8F5] px-4 py-3 text-[13px] font-medium flex items-center justify-between gap-2 border border-[#2F2E2C]">
            <span className="leading-snug">{toastMessage}</span>
            <button
              onClick={() => setToastMessage('')}
              className="text-[#A8A39B] hover:text-white p-1"
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Mobile & Tablet Top Bar (< 1024px) */}
        <header className="lg:hidden sticky top-0 z-20 bg-[#FAF8F5]/95 backdrop-blur-sm border-b border-[#EAE6DF]/70 px-5 md:px-7 py-3.5">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
            <button
              onClick={() => setShowProfileModal(true)}
              className="flex items-center gap-3 text-left group min-w-0"
              aria-label="Buka Profil dan Akun"
            >
              <div className="w-10 h-10 shrink-0 rounded-full bg-[#EDF5EE] border border-[#D4E4D5] group-hover:border-[#4E7A51] transition-colors flex items-center justify-center text-[#4E7A51] font-bold text-[13.5px]">
                {authUser?.initials || 'TM'}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-[#6B6760] font-medium leading-tight">
                  Assalamu&apos;alaikum,
                </p>
                <div className="flex items-center gap-1">
                  <span className="text-[15px] font-bold tracking-tight text-[#1A1918] leading-tight truncate">
                    {authUser ? authUser.name : 'Mode Tamu'}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#8C877E] shrink-0" />
                </div>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setShowProfileModal(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-semibold border transition-colors ${
                  authUser
                    ? 'bg-[#EDF5EE] border-[#CFE0D1] text-[#4E7A51]'
                    : 'bg-[#FFFFFF] border-[#EAE6DF] text-[#6B6760] hover:text-[#1A1918]'
                }`}
              >
                {authUser ? (
                  <>
                    <Cloud className={`w-3.5 h-3.5 ${isSyncing ? 'animate-pulse' : ''}`} />
                    <span>{isSyncing ? 'Menyinkron...' : 'Tersinkron'}</span>
                  </>
                ) : (
                  <>
                    <CloudOff className="w-3.5 h-3.5" />
                    <span>Lokal</span>
                  </>
                )}
              </button>

              {data.concepts.length > 0 && (
                <button
                  onClick={() => setShowTriageSheet(true)}
                  aria-label="Info Triage Tunggakan"
                  className="relative w-9 h-9 rounded-full bg-[#FFFFFF] border border-[#EAE6DF] flex items-center justify-center text-[#1A1918] hover:bg-[#FAF8F5] transition-colors"
                >
                  <Info className="w-[17px] h-[17px]" />
                  {overdueItems.length > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#B85443] text-white text-[10px] font-bold flex items-center justify-center">
                      {overdueItems.length}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Scrollable Area */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-5 md:px-7 lg:px-10 pt-5 lg:pt-8 pb-28 lg:pb-12">
          {activeTab === 'beranda' && (
            <BerandaScreen
              data={data}
              authUser={authUser}
              showLoginNudge={showLoginNudge}
              onDismissNudge={handleDismissNudge}
              kitabMap={kitabMap}
              conceptMap={conceptMap}
              allDailyQueue={allDailyQueue}
              filteredDailyQueue={filteredDailyQueue}
              reviewedTodayCount={reviewedTodayCount}
              overdueItems={overdueItems}
              strongCount={strongCount}
              selectedKitabFilter={selectedKitabFilter}
              setSelectedKitabFilter={setSelectedKitabFilter}
              selectedModeFilter={selectedModeFilter}
              setSelectedModeFilter={setSelectedModeFilter}
              weekOffset={weekOffset}
              setWeekOffset={setWeekOffset}
              selectedCalendarDate={selectedCalendarDate}
              setSelectedCalendarDate={setSelectedCalendarDate}
              onStartSession={startSession}
              onOpenTriage={() => setShowTriageSheet(true)}
              onOpenProfile={() => setShowProfileModal(true)}
              onOpenCapture={() => setShowCaptureModal(true)}
              onLoadDemo={handleLoadDemoData}
            />
          )}

          {activeTab === 'peta' && (
            <PetaIlmuScreen
              data={data}
              kitabMap={kitabMap}
              reviewStateMap={reviewStateMap}
              conceptMap={conceptMap}
              onStartSingle={(id) => startSession([id])}
              onTogglePostExam={handleTogglePostExam}
              onDeleteConcept={handleDeleteConcept}
              onOpenCapture={() => setShowCaptureModal(true)}
              onLoadDemo={handleLoadDemoData}
            />
          )}

          {activeTab === 'pasca_ujian' && (
            <PascaUjianScreen
              data={data}
              kitabMap={kitabMap}
              reviewStateMap={reviewStateMap}
              onStartSingle={(id) => startSession([id])}
              onAddCase={handleAddPostExamCase}
              onCompleteCase={handleCompletePostExamCase}
              onOpenCapture={() => setShowCaptureModal(true)}
              onLoadDemo={handleLoadDemoData}
            />
          )}

          {activeTab === 'statistik' && (
            <StatistikScreen
              data={data}
              overdueItems={overdueItems}
              onBack={() => setActiveTab('beranda')}
              onOpenCapture={() => setShowCaptureModal(true)}
              onLoadDemo={handleLoadDemoData}
            />
          )}
        </main>

        {/* Mobile & Tablet Bottom Navigation Bar (< 1024px) */}
        {!activeSessionQueue && (
          <nav
            aria-label="Navigasi Utama"
            className="lg:hidden fixed bottom-0 inset-x-0 bg-[#FFFFFF]/95 backdrop-blur-sm border-t border-[#EAE6DF] px-3 pt-2 pb-4 z-30"
          >
            <div className="max-w-lg mx-auto grid grid-cols-5 items-center">
              <NavTabButton
                icon={Home}
                label="Beranda"
                active={activeTab === 'beranda'}
                onClick={() => setActiveTab('beranda')}
              />
              <NavTabButton
                icon={BookOpen}
                label="Peta Ilmu"
                active={activeTab === 'peta'}
                onClick={() => setActiveTab('peta')}
              />

              {/* Center Prominent Round Moss Button: + Tangkap Konsep */}
              <div className="flex justify-center">
                <button
                  onClick={() => setShowCaptureModal(true)}
                  aria-label="Tangkap Konsep Baru"
                  className="w-[52px] h-[52px] -mt-5 rounded-full bg-[#2D4A2D] hover:bg-[#233B23] active:scale-95 transition-all text-[#FAF8F5] flex items-center justify-center border-4 border-[#FAF8F5]"
                >
                  <Plus className="w-6 h-6 stroke-[2.4]" />
                </button>
              </div>

              <NavTabButton
                icon={Award}
                label="Pasca-Ujian"
                active={activeTab === 'pasca_ujian'}
                onClick={() => setActiveTab('pasca_ujian')}
              />
              <NavTabButton
                icon={BarChart2}
                label="Statistik"
                active={activeTab === 'statistik'}
                onClick={() => setActiveTab('statistik')}
              />
            </div>
          </nav>
        )}
      </div>

      {/* Modal 1: Capture & Cross-Link (+ Tangkap Konsep) */}
      {showCaptureModal && (
        <CaptureConceptModal
          kitabs={data.kitabs}
          concepts={data.concepts}
          kitabMap={kitabMap}
          onClose={() => setShowCaptureModal(false)}
          onSave={handleAddConcept}
        />
      )}

      {/* Modal 2: Distraction-Free Active Recall & Feynman Session */}
      {activeSessionQueue && (
        <ActiveRecallModal
          queueIds={activeSessionQueue}
          concepts={data.concepts}
          kitabs={data.kitabs}
          recallPrompts={data.recallPrompts}
          conceptLinks={data.conceptLinks}
          reviewStates={data.reviewStates}
          onCompleteReview={handleCompleteReview}
          onClose={() => setActiveSessionQueue(null)}
        />
      )}

      {/* Modal 3: Profil, Login Tenang & Cadangan JSON */}
      {showProfileModal && (
        <ProfileAccountModal
          authUser={authUser}
          pendingCloudMigrationUser={pendingCloudMigrationUser}
          isSyncing={isSyncing}
          localStats={{
            kitabs: data.kitabs.length,
            concepts: data.concepts.length,
            links: data.conceptLinks.length
          }}
          onClose={() => setShowProfileModal(false)}
          onFinishLogin={handleFinishLogin}
          onManualSync={handleManualSync}
          onLogout={handleLogout}
          onExportJSON={handleExportJSON}
          onImportJSON={handleImportJSON}
          onLoadDemo={handleLoadDemoData}
          onClearAll={handleClearAllData}
        />
      )}

      {/* Sheet: Overdue Triage Info */}
      {showTriageSheet && (
        <InfoSheet
          title="Triage Tunggakan Ramah"
          onClose={() => setShowTriageSheet(false)}
        >
          <p className="text-[14px] text-[#6B6760] leading-relaxed">
            RecallBridge membatasi antrean maksimal{' '}
            <strong className="text-[#1A1918]">12 item per hari</strong> (maks. 8 ulasan jatuh
            tempo, 2 konsep baru, dan 2 pemeliharaan pasca-ujian) agar ritme belajarmu tetap
            tenang tanpa kelelahan.
          </p>
          <div className="mt-4 rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] p-4">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[#6B6760]">
              Status Tunggakan Saat Ini
            </div>
            {overdueItems.length === 0 ? (
              <p className="text-[14px] text-[#4E7A51] font-medium mt-1.5">
                Tidak ada tunggakan. Semua materi berada di jalur yang sehat.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                <p className="text-[13px] text-[#1A1918]">
                  Ada <strong>{overdueItems.length} materi</strong> yang lewat jadwal dan sudah
                  diprioritaskan di bagian atas antrean berdasarkan skor retensi terendah. Sisa
                  tunggakan dicicil besok tanpa penalti.
                </p>
                {overdueItems.map(({ concept, rs }) => (
                  <div
                    key={concept.id}
                    className="flex items-center justify-between text-[13px] py-1.5 border-t border-[#EAE6DF]"
                  >
                    <span className="font-medium text-[#1A1918]">{concept.title}</span>
                    <span className="text-[12px] text-[#B85443] font-medium">
                      {formatDueLabel(rs.due_date)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </InfoSheet>
      )}
    </div>
  );
}

// ============================================================================
// 6. SCREEN 1: BERANDA (DESKTOP 2-COL | TABLET & MOBILE ADAPTIVE)
// ============================================================================

function BerandaScreen({
  data,
  authUser,
  showLoginNudge,
  onDismissNudge,
  kitabMap,
  conceptMap,
  allDailyQueue,
  filteredDailyQueue,
  reviewedTodayCount,
  overdueItems,
  strongCount,
  selectedKitabFilter,
  setSelectedKitabFilter,
  selectedModeFilter,
  setSelectedModeFilter,
  weekOffset,
  setWeekOffset,
  selectedCalendarDate,
  setSelectedCalendarDate,
  onStartSession,
  onOpenTriage,
  onOpenProfile,
  onOpenCapture,
  onLoadDemo
}) {
  const todayISO = getTodayISO();
  const isEmpty = data.concepts.length === 0;
  const totalQuotaForToday = Math.min(DAILY_CAP, reviewedTodayCount + allDailyQueue.length);

  const reviewedDatesSet = useMemo(
    () => new Set(data.reviewLogs.map((l) => l.reviewed_at)),
    [data.reviewLogs]
  );

  const upcomingDueDatesSet = useMemo(() => {
    const set = new Set();
    data.reviewStates.forEach((rs) => {
      if (rs.due_date > todayISO) {
        set.add(rs.due_date);
      }
    });
    return set;
  }, [data.reviewStates, todayISO]);

  const weekDays = useMemo(() => {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + diffToMon + weekOffset * 7);

    const labels = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

    return labels.map((label, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const iso = toISODate(d);
      return {
        label,
        dayNum: d.getDate(),
        iso,
        isToday: iso === todayISO,
        hasCompletedReview: reviewedDatesSet.has(iso),
        hasUpcomingDue: upcomingDueDatesSet.has(iso)
      };
    });
  }, [weekOffset, reviewedDatesSet, upcomingDueDatesSet, todayISO]);

  const monthHeader = useMemo(() => {
    const midDate = new Date(weekDays[3].iso + 'T00:00:00');
    return midDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  }, [weekDays]);

  const isViewingPast = selectedCalendarDate < todayISO;
  const isViewingFuture = selectedCalendarDate > todayISO;
  const isViewingToday = selectedCalendarDate === todayISO;

  const pastDateLogs = useMemo(() => {
    if (!isViewingPast) return [];
    return data.reviewLogs
      .filter((log) => log.reviewed_at === selectedCalendarDate)
      .map((log) => ({
        log,
        concept: conceptMap.get(log.concept_id)
      }))
      .filter((item) => item.concept);
  }, [isViewingPast, data.reviewLogs, selectedCalendarDate, conceptMap]);

  const futureDateScheduled = useMemo(() => {
    if (!isViewingFuture) return [];
    return data.reviewStates
      .filter((rs) => rs.due_date === selectedCalendarDate)
      .map((rs) => ({
        rs,
        concept: conceptMap.get(rs.concept_id)
      }))
      .filter((item) => item.concept);
  }, [isViewingFuture, data.reviewStates, selectedCalendarDate, conceptMap]);

  const handleReturnToToday = () => {
    setWeekOffset(0);
    setSelectedCalendarDate(todayISO);
  };

  if (isEmpty) {
    return (
      <div className="max-w-2xl mx-auto space-y-5 pt-2 lg:pt-6">
        <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-6 sm:p-8 space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#E4F0D5] text-[#2D4A2D] flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <h1 className="text-[22px] sm:text-[26px] font-bold tracking-tight text-[#1A1918] leading-snug">
              Ruang belajarmu siap diisi
            </h1>
            <p className="text-[14px] text-[#6B6760] leading-relaxed">
              Catat inti materi per kitab (maks. 5 kalimat), simpan teks Arab berharakat dengan
              terjemahan terpisah, dan biarkan <strong className="text-[#1A1918]">RecallBridge</strong>{' '}
              menjaganya tetap melekat lewat <em>active recall</em> berjarak—nyaman di HP, tablet,
              maupun laptop.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              onClick={onOpenCapture}
              className="flex-1 py-3.5 px-5 rounded-2xl bg-[#2D4A2D] hover:bg-[#233B23] active:scale-[0.99] transition-all text-[#FAF8F5] text-[14px] font-semibold flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Tangkap Konsep Pertama</span>
            </button>

            <button
              onClick={onLoadDemo}
              className="flex-1 py-3.5 px-5 rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] hover:border-[#4E7A51] text-[#1A1918] text-[13.5px] font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Database className="w-4 h-4 text-[#4E7A51]" />
              <span>Muat Data Demo (Ilmu Syar&apos;i)</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="rounded-3xl bg-[#E4F0D5]/55 border border-[#D1E3BC] p-4 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#2D4A2D]">
              1 · Catat Ringkas
            </div>
            <p className="text-[13px] text-[#334A33] leading-relaxed">
              Simpan konsep per <strong>Kitab → Pembahasan</strong> tanpa harus login dulu.
            </p>
          </div>
          <div className="rounded-3xl bg-[#E4F0D5]/55 border border-[#D1E3BC] p-4 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#2D4A2D]">
              2 · Jembatan Ilmu
            </div>
            <p className="text-[13px] text-[#334A33] leading-relaxed">
              Tautkan antar-kitab (mis. Nahwu ↔ Fiqh) agar pemahaman saling menguatkan.
            </p>
          </div>
          <div className="rounded-3xl bg-[#E4F0D5]/55 border border-[#D1E3BC] p-4 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#2D4A2D]">
              3 · Ritme Tenang
            </div>
            <p className="text-[13px] text-[#334A33] leading-relaxed">
              Maksimal <strong>12 item/hari</strong> dengan jadwal otomatis dan mode pasca-ujian.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Desktop Page Header */}
      <div className="hidden lg:flex items-center justify-between">
        <div>
          <p className="text-[12.5px] text-[#6B6760] font-medium">
            Assalamu&apos;alaikum, {authUser ? authUser.name : 'Mode Tamu'}
          </p>
          <h1 className="text-[24px] font-bold tracking-tight text-[#1A1918]">
            Beranda Retensi Harian
          </h1>
        </div>
        <button
          onClick={onOpenTriage}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FFFFFF] border border-[#EAE6DF] hover:border-[#CFCAC0] text-[12.5px] font-semibold text-[#1A1918] transition-colors"
        >
          <Info className="w-4 h-4 text-[#6B6760]" />
          <span>Triage Tunggakan</span>
          {overdueItems.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#FCEEEB] text-[#B85443] text-[11px] font-bold">
              {overdueItems.length}
            </span>
          )}
        </button>
      </div>

      {/* Responsive 2-Column Layout on Desktop (60% Left / 40% Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (60% on lg: col-span-7): Sage Hero Card + Queue / Date Panel */}
        <div className="lg:col-span-7 space-y-5">
          {/* Hero Progress Card (Soft Sage #E4F0D5) */}
          <section className="rounded-3xl bg-[#E4F0D5] border border-[#D1E3BC] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#2D4A2D]">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Kuota Harian · Maks {DAILY_CAP}</span>
                </div>
                <h2 className="text-[21px] sm:text-[23px] font-bold text-[#1A1918] leading-snug">
                  Progres Retensi Hari Ini
                </h2>
                <p className="text-[12.5px] text-[#3A543A]">
                  {allDailyQueue.length === 0
                    ? 'Semua antrean hari ini sudah selesai. Ilmu terjaga dengan tenang.'
                    : `${allDailyQueue.length} materi siap diulas lintas kitab (±10 menit)`}
                </p>
              </div>

              <ProgressRing
                completed={reviewedTodayCount}
                total={Math.max(1, totalQuotaForToday)}
              />
            </div>

            {allDailyQueue.length > 0 && (
              <button
                onClick={() => onStartSession(allDailyQueue.map((item) => item.concept.id))}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#2D4A2D] hover:bg-[#233B23] active:scale-[0.99] transition-all text-[#FAF8F5] font-semibold text-[13.5px] flex items-center justify-between"
              >
                <span>Mulai Sesi Ulas ({allDailyQueue.length} materi)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </section>

          {/* Contextual Panel for Past or Future Selected Date */}
          {!isViewingToday && (
            <section className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B6760]">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{isViewingPast ? 'Riwayat Ulasan' : 'Jadwal Jatuh Tempo'}</span>
                  </div>
                  <h3 className="text-[16px] font-bold text-[#1A1918] capitalize mt-0.5">
                    {formatReadableDate(selectedCalendarDate)}
                  </h3>
                </div>

                <button
                  onClick={handleReturnToToday}
                  className="shrink-0 px-3.5 py-1.5 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] hover:border-[#4E7A51] text-[12px] font-semibold text-[#4E7A51] transition-colors"
                >
                  Kembali ke Hari Ini
                </button>
              </div>

              {isViewingPast && (
                <div className="space-y-2.5">
                  {pastDateLogs.length === 0 ? (
                    <div className="rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-4 py-5 text-center">
                      <p className="text-[13px] text-[#6B6760]">
                        Belum ada catatan ulasan pada tanggal ini. Ritme tenang tanpa penalti tetap
                        terjaga.
                      </p>
                    </div>
                  ) : (
                    pastDateLogs.map(({ log, concept }) => {
                      const kitab = kitabMap.get(concept.kitab_id);
                      return (
                        <div
                          key={log.id}
                          className="rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] p-3.5 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="text-[11px] font-medium text-[#6B6760] truncate">
                              {kitab?.name} · {concept.pembahasan}
                            </div>
                            <div className="text-[14px] font-bold text-[#1A1918] leading-snug">
                              {concept.title}
                            </div>
                            <div className="text-[11.5px] text-[#6B6760]">
                              Diulas pukul {log.reviewed_time || '—'} · Interval berikutnya{' '}
                              {log.next_interval_days} hari
                            </div>
                          </div>
                          <RatingPill rating={log.rating} />
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {isViewingFuture && (
                <div className="space-y-2.5">
                  {futureDateScheduled.length === 0 ? (
                    <div className="rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-4 py-5 text-center">
                      <p className="text-[13px] text-[#6B6760]">
                        Belum ada materi yang jatuh tempo pada tanggal ini.
                      </p>
                    </div>
                  ) : (
                    futureDateScheduled.map(({ rs, concept }) => {
                      const kitab = kitabMap.get(concept.kitab_id);
                      return (
                        <div
                          key={rs.id}
                          className="rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="text-[11px] font-medium text-[#6B6760] truncate">
                              {kitab?.name} · {concept.pembahasan}
                            </div>
                            <div className="text-[14px] font-bold text-[#1A1918] leading-snug">
                              {concept.title}
                            </div>
                            <RetentionBadge score={concept.retention_score} />
                          </div>
                          <button
                            onClick={() => onStartSession([concept.id])}
                            className="shrink-0 px-3.5 py-1.5 rounded-full bg-[#FFFFFF] border border-[#EAE6DF] hover:bg-[#EDF5EE] hover:border-[#C5D8C7] hover:text-[#4E7A51] text-[12px] font-semibold text-[#1A1918] transition-colors"
                          >
                            Ulas Awal
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </section>
          )}

          {/* Today's Interleaved Queue View */}
          {isViewingToday && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[15.5px] font-bold text-[#1A1918]">Antrean Hari Ini</h3>
                <span className="text-[11.5px] font-medium text-[#6B6760]">
                  Interleaving Lintas Kitab
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                <FilterPill
                  label="Semua"
                  active={selectedKitabFilter === 'all' && selectedModeFilter === 'all'}
                  onClick={() => {
                    setSelectedKitabFilter('all');
                    setSelectedModeFilter('all');
                  }}
                />
                <FilterPill
                  label="Pasca-Ujian"
                  active={selectedModeFilter === 'post_exam'}
                  onClick={() => {
                    setSelectedKitabFilter('all');
                    setSelectedModeFilter(
                      selectedModeFilter === 'post_exam' ? 'all' : 'post_exam'
                    );
                  }}
                />
                {data.kitabs.map((kitab) => (
                  <FilterPill
                    key={kitab.id}
                    label={kitab.name}
                    active={selectedKitabFilter === kitab.id && selectedModeFilter === 'all'}
                    onClick={() => {
                      setSelectedModeFilter('all');
                      setSelectedKitabFilter(selectedKitabFilter === kitab.id ? 'all' : kitab.id);
                    }}
                  />
                ))}
              </div>

              <div className="space-y-3">
                {filteredDailyQueue.length === 0 ? (
                  <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-6 text-center space-y-2">
                    <div className="w-10 h-10 rounded-full bg-[#EDF5EE] text-[#4E7A51] flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <p className="text-[15px] font-semibold text-[#1A1918]">
                      Antrean hari ini sudah bersih
                    </p>
                    <p className="text-[13px] text-[#6B6760]">
                      Ketuk tanggal mendatang di kalender jika ingin mengulas awal, atau tambah
                      konsep baru.
                    </p>
                  </div>
                ) : (
                  filteredDailyQueue.map(({ concept, rs, isOverdue, category }) => {
                    const kitab = kitabMap.get(concept.kitab_id);
                    return (
                      <div
                        key={concept.id}
                        className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] hover:border-[#D3CEC5] transition-colors p-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6B6760] bg-[#FAF8F5] border border-[#EAE6DF] px-2 py-0.5 rounded-full">
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: kitab?.color_hex || '#4E7A51' }}
                              />
                              {kitab?.name || 'Kitab'}
                            </span>
                            {isOverdue && (
                              <span className="text-[11px] font-semibold text-[#B85443] bg-[#FCEEEB] px-2 py-0.5 rounded-full">
                                {formatDueLabel(rs.due_date)}
                              </span>
                            )}
                            {category === 'new' && !isOverdue && (
                              <span className="text-[11px] font-semibold text-[#B87B28] bg-[#FDF5E6] px-2 py-0.5 rounded-full">
                                Baru
                              </span>
                            )}
                            {concept.stage === 'post_exam' && (
                              <span className="text-[11px] font-semibold text-[#4E7A51] bg-[#EDF5EE] px-2 py-0.5 rounded-full">
                                Pasca-Ujian
                              </span>
                            )}
                          </div>

                          <div>
                            <h4 className="text-[15px] font-bold text-[#1A1918] truncate">
                              {concept.title}
                            </h4>
                            <p className="text-[12px] text-[#6B6760] truncate">
                              {concept.pembahasan}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 text-[12px] text-[#6B6760]">
                            <RetentionBadge score={concept.retention_score} />
                            {concept.arabic_text && (
                              <span className="text-[11px] text-[#6B6760] font-medium">· Arab</span>
                            )}
                          </div>
                        </div>

                        <button
                          onClick={() => onStartSession([concept.id])}
                          aria-label={`Latih ${concept.title}`}
                          className="w-10 h-10 shrink-0 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] hover:bg-[#EDF5EE] hover:border-[#C5D8C7] hover:text-[#4E7A51] transition-colors flex items-center justify-center text-[#1A1918]"
                        >
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}
        </div>

        {/* RIGHT COLUMN (40% on lg: col-span-5): Calendar, Stat Cards & Login Nudge */}
        <div className="lg:col-span-5 space-y-5">
          {/* Interactive Weekly Calendar Strip */}
          <section className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[15px] font-bold text-[#1A1918] capitalize">{monthHeader}</h3>
                <div className="flex items-center gap-3 mt-0.5 text-[10.5px] text-[#6B6760]">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#4E7A51]" />
                    Selesai diulas
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#B87B28]" />
                    Jadwal mendatang
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setWeekOffset((w) => w - 1)}
                  aria-label="Pekan sebelumnya"
                  className="w-7 h-7 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] flex items-center justify-center text-[#6B6760] hover:text-[#1A1918]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setWeekOffset((w) => w + 1)}
                  aria-label="Pekan berikutnya"
                  className="w-7 h-7 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] flex items-center justify-center text-[#6B6760] hover:text-[#1A1918]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {weekDays.map((day) => {
                const isSelected = day.iso === selectedCalendarDate;
                return (
                  <button
                    key={day.iso}
                    onClick={() => setSelectedCalendarDate(day.iso)}
                    className={`flex flex-col items-center py-2 rounded-2xl transition-colors border ${
                      isSelected
                        ? 'bg-[#E4F0D5] border-[#C6D9B8] text-[#1A1918]'
                        : day.isToday
                        ? 'bg-[#FAF8F5] border-[#EAE6DF] text-[#1A1918]'
                        : 'border-transparent hover:bg-[#FAF8F5] text-[#6B6760]'
                    }`}
                  >
                    <span className="text-[11px] font-medium mb-1">{day.label}</span>
                    <span
                      className={`text-[13px] ${
                        isSelected || day.isToday ? 'font-bold text-[#1A1918]' : 'font-medium'
                      }`}
                    >
                      {String(day.dayNum).padStart(2, '0')}
                    </span>

                    <div className="mt-1.5 h-1.5 flex items-center justify-center gap-1">
                      {day.hasCompletedReview && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#4E7A51]" />
                      )}
                      {day.hasUpcomingDue && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#B87B28]" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2 Compact Side-by-Side Stat Cards */}
          <section className="grid grid-cols-2 gap-3.5">
            <button
              onClick={onOpenTriage}
              className="text-left rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] hover:border-[#D3CEC5] transition-colors p-4 flex flex-col justify-between min-h-[116px]"
            >
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#6B6760] leading-snug">
                  Antrean
                  <br />
                  Hari Ini
                </span>
                <span className="w-8 h-8 rounded-full bg-[#FDF5E6] text-[#B87B28] flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[24px] font-bold text-[#1A1918] leading-none">
                    {allDailyQueue.length}
                  </span>
                  <span className="text-[12px] text-[#6B6760]">lintas kitab</span>
                </div>
                {overdueItems.length > 0 && (
                  <span className="inline-block mt-1 text-[10.5px] font-semibold text-[#B85443]">
                    {overdueItems.length} prioritas triage
                  </span>
                )}
              </div>
            </button>

            <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 flex flex-col justify-between min-h-[116px]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#6B6760] leading-snug">
                  Melekat
                  <br />
                  Kuat
                </span>
                <span className="w-8 h-8 rounded-full bg-[#EDF5EE] text-[#4E7A51] flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[24px] font-bold text-[#1A1918] leading-none">
                    {strongCount}
                  </span>
                  <span className="text-[12px] text-[#6B6760]">dari {data.concepts.length}</span>
                </div>
                <span className="inline-block mt-1 text-[10.5px] font-medium text-[#4E7A51]">
                  retensi ≥ 80%
                </span>
              </div>
            </div>
          </section>

          {/* Natural Login Nudge (Mode Tamu dengan >= 2 konsep) */}
          {showLoginNudge && (
            <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <CloudOff className="w-4 h-4 text-[#6B6760] shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p className="text-[12.5px] text-[#59554F] leading-relaxed">
                    Catatanmu tersimpan di perangkat ini. Masuk agar aman dan bisa dibuka di HP,
                    tablet, maupun laptop.
                  </p>
                  <button
                    onClick={onOpenProfile}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#EDF5EE] text-[#4E7A51] text-[11.5px] font-semibold hover:bg-[#DCE9DD] transition-colors"
                  >
                    <span>Masuk / Cadangkan</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <button
                onClick={onDismissNudge}
                aria-label="Tutup pengingat"
                className="p-1 text-[#8C877E] hover:text-[#1A1918] shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 7. SCREEN 2: PETA ILMU (MASTER-DETAIL SPLIT VIEW ON TABLET/DESKTOP)
// ============================================================================

function PetaIlmuScreen({
  data,
  kitabMap,
  reviewStateMap,
  conceptMap,
  onStartSingle,
  onTogglePostExam,
  onDeleteConcept,
  onOpenCapture,
  onLoadDemo
}) {
  const [subMode, setSubMode] = useState('arsip');
  const [query, setQuery] = useState('');
  const [selectedKitabId, setSelectedKitabId] = useState(null);
  const [openPembahasan, setOpenPembahasan] = useState({});
  const [readingConceptId, setReadingConceptId] = useState(null);
  const [mobileShowReader, setMobileShowReader] = useState(false);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState(null);
  const [bridgeKitabFilter, setBridgeKitabFilter] = useState('all');

  // Auto-select first concept for the Desktop/Tablet split view when data loads
  useEffect(() => {
    if (data.concepts.length > 0 && (!readingConceptId || !conceptMap.has(readingConceptId))) {
      setReadingConceptId(data.concepts[0].id);
    } else if (data.concepts.length === 0) {
      setReadingConceptId(null);
      setMobileShowReader(false);
    }
  }, [data.concepts, readingConceptId, conceptMap]);

  const searchResults = useMemo(() => {
    const normQ = normalizeArabic(query);
    if (!normQ) return [];
    return data.concepts.filter((c) => c.normalized_search_text.includes(normQ));
  }, [data.concepts, query]);

  const linkCountMap = useMemo(() => {
    const map = new Map();
    data.conceptLinks.forEach((l) => {
      map.set(l.source_concept_id, (map.get(l.source_concept_id) || 0) + 1);
      map.set(l.target_concept_id, (map.get(l.target_concept_id) || 0) + 1);
    });
    return map;
  }, [data.conceptLinks]);

  const filteredBridges = useMemo(() => {
    if (bridgeKitabFilter === 'all') return data.conceptLinks;
    return data.conceptLinks.filter((lnk) => {
      const src = conceptMap.get(lnk.source_concept_id);
      const tgt = conceptMap.get(lnk.target_concept_id);
      return src?.kitab_id === bridgeKitabFilter || tgt?.kitab_id === bridgeKitabFilter;
    });
  }, [data.conceptLinks, bridgeKitabFilter, conceptMap]);

  const openConceptInReader = (conceptId) => {
    setReadingConceptId(conceptId);
    setConfirmingDeleteId(null);
    setMobileShowReader(true);
  };

  if (data.concepts.length === 0) {
    return (
      <div className="space-y-5">
        <header>
          <h1 className="text-[22px] lg:text-[24px] font-bold text-[#1A1918]">Peta Ilmu</h1>
          <p className="text-[13px] text-[#6B6760]">
            Arsip kitab terstruktur &amp; jembatan keterkaitan lintas disiplin
          </p>
        </header>
        <ContextualEmptyCard
          icon={BookOpen}
          title="Rak kitab masih kosong"
          description="Setiap konsep yang kamu tangkap akan tersusun otomatis dalam rak Kitab → Pembahasan dan siap ditautkan lewat Jembatan Ilmu."
          onOpenCapture={onOpenCapture}
          onLoadDemo={onLoadDemo}
        />
      </div>
    );
  }

  const activeConcept = readingConceptId ? conceptMap.get(readingConceptId) : null;
  const activeKitab = activeConcept ? kitabMap.get(activeConcept.kitab_id) : null;
  const activeRs = activeConcept ? reviewStateMap.get(activeConcept.id) : null;
  const activeLinks = activeConcept
    ? data.conceptLinks
        .filter(
          (l) =>
            l.source_concept_id === activeConcept.id || l.target_concept_id === activeConcept.id
        )
        .map((l) => {
          const otherId =
            l.source_concept_id === activeConcept.id ? l.target_concept_id : l.source_concept_id;
          const otherConcept = conceptMap.get(otherId);
          const otherKitab = otherConcept ? kitabMap.get(otherConcept.kitab_id) : null;
          return { ...l, otherConcept, otherKitab };
        })
    : [];

  // Reusable Reader Pane
  const renderReaderPane = () => {
    if (!activeConcept) {
      return (
        <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-10 text-center space-y-2">
          <BookOpen className="w-8 h-8 text-[#A49E94] mx-auto" />
          <p className="text-[14.5px] font-semibold text-[#1A1918]">Pilih konsep untuk dibaca</p>
          <p className="text-[13px] text-[#6B6760]">
            Ketuk salah satu konsep di daftar kiri untuk membuka Lembar Baca berharakat lengkap.
          </p>
        </div>
      );
    }

    return (
      <article className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EAE6DF]">
          <button
            onClick={() => {
              setMobileShowReader(false);
              setConfirmingDeleteId(null);
            }}
            className="md:hidden inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#6B6760] hover:text-[#1A1918]"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>

          <div className="hidden md:flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#6B6760]">
            <FileText className="w-3.5 h-3.5" />
            <span>Lembar Baca</span>
          </div>

          <button
            onClick={() => onStartSingle(activeConcept.id)}
            className="px-4 py-1.5 rounded-full bg-[#2D4A2D] hover:bg-[#233B23] text-[#FAF8F5] text-[12px] font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Ulas Sekarang</span>
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold text-[#6B6760]">
            <span className="inline-flex items-center gap-1.5 bg-[#FAF8F5] border border-[#EAE6DF] px-2.5 py-0.5 rounded-full">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: activeKitab?.color_hex || '#4E7A51' }}
              />
              {activeKitab?.name}
            </span>
            <span>›</span>
            <span>{activeConcept.pembahasan}</span>
          </div>

          <h2 className="text-[20px] sm:text-[22px] font-bold text-[#1A1918] leading-snug">
            {activeConcept.title}
          </h2>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <RetentionBadge score={activeConcept.retention_score} />
            <span className="text-[12px] text-[#6B6760]">
              · Jadwal: {formatDueLabel(activeRs?.due_date)}
            </span>
          </div>
        </div>

        {activeConcept.arabic_text && (
          <div className="space-y-2.5">
            <ArabicBlock text={activeConcept.arabic_text} />
            {activeConcept.translation_note && (
              <div className="ltr-isolated rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-4 py-3 text-[13.5px] text-[#59554F] leading-relaxed">
                <span className="font-semibold text-[#1A1918]">Terjemahan: </span>
                {activeConcept.translation_note}
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6B6760]">
            Ringkasan Inti
          </div>
          <p className="ltr-isolated text-[14.5px] text-[#1A1918] leading-relaxed">
            {activeConcept.core_summary}
          </p>
        </div>

        {activeConcept.feynman_note && (
          <div className="pt-4 border-t border-[#EAE6DF] space-y-1.5">
            <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6B6760]">
              Catatan Feynman
            </div>
            <p className="text-[13.5px] text-[#4F4B45] italic leading-relaxed">
              “{activeConcept.feynman_note}”
            </p>
          </div>
        )}

        {activeLinks.length > 0 && (
          <div className="pt-4 border-t border-[#EAE6DF] space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#4E7A51]">
              <Link2 className="w-3.5 h-3.5" />
              <span>Jembatan Ilmu ({activeLinks.length})</span>
            </div>

            {activeLinks.map((lnk) => (
              <button
                key={lnk.id}
                onClick={() => lnk.otherConcept && openConceptInReader(lnk.otherConcept.id)}
                className="w-full text-left rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] hover:border-[#4E7A51] p-3.5 space-y-1 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-bold text-[#1A1918]">
                    {lnk.otherConcept?.title}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#4E7A51] shrink-0" />
                </div>
                <div className="text-[11px] font-semibold text-[#6B6760]">
                  {lnk.otherKitab?.name} · {lnk.otherConcept?.pembahasan}
                </div>
                <p className="text-[12.5px] text-[#59554F] leading-relaxed pt-0.5">
                  {lnk.relation_note}
                </p>
              </button>
            ))}
          </div>
        )}

        <div className="pt-4 border-t border-[#EAE6DF] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12.5px] text-[#6B6760]">
              Status:{' '}
              <strong className="text-[#1A1918]">
                {activeConcept.stage === 'post_exam' ? 'Pasca-Ujian' : 'Aktif'}
              </strong>
            </span>
            <button
              onClick={() => onTogglePostExam(activeConcept.id)}
              className="text-[12.5px] font-semibold text-[#4E7A51] underline underline-offset-2"
            >
              {activeConcept.stage === 'post_exam'
                ? 'Kembalikan ke Aktif'
                : 'Pindahkan ke Pasca-Ujian'}
            </button>
          </div>

          {confirmingDeleteId === activeConcept.id ? (
            <div className="rounded-2xl bg-[#FCEEEB] border border-[#EED3CB] p-3.5 space-y-2.5">
              <p className="text-[12.5px] text-[#9A4B3A] font-medium">
                Hapus konsep ini beserta riwayat ulasannya?
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    onDeleteConcept(activeConcept.id);
                    setMobileShowReader(false);
                    setConfirmingDeleteId(null);
                  }}
                  className="flex-1 py-2 rounded-xl bg-[#B85443] text-[#FAF8F5] text-[12px] font-semibold"
                >
                  Ya, Hapus
                </button>
                <button
                  onClick={() => setConfirmingDeleteId(null)}
                  className="px-4 py-2 rounded-xl bg-[#FFFFFF] text-[#1A1918] text-[12px] font-semibold"
                >
                  Batal
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setConfirmingDeleteId(activeConcept.id)}
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#B85443] hover:underline"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Konsep</span>
            </button>
          )}
        </div>
      </article>
    );
  };

  // Left Pane: Search + Switcher + Kitab Shelf / Pembahasan Accordion / Bridges
  const renderMasterPane = () => {
    const selectedKitab = selectedKitabId ? kitabMap.get(selectedKitabId) : null;
    const kitabConcepts = selectedKitabId
      ? data.concepts.filter((c) => c.kitab_id === selectedKitabId)
      : [];
    const groupedPembahasan = Object.entries(
      kitabConcepts.reduce((acc, c) => {
        const key = c.pembahasan || 'Pembahasan Umum';
        if (!acc[key]) acc[key] = [];
        acc[key].push(c);
        return acc;
      }, {})
    );

    const toggleBab = (bab) => {
      setOpenPembahasan((prev) => ({ ...prev, [bab]: prev[bab] === false ? true : false }));
    };

    return (
      <div className="space-y-4">
        {/* Arabic-Normalized Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#6B6760] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            dir="auto"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kitab, bab, atau Arab gundul (mis. باء, امر, siwak)..."
            className="w-full rounded-2xl bg-[#FFFFFF] border border-[#EAE6DF] pl-10 pr-10 py-3 text-[13.5px] text-[#1A1918] placeholder:text-[#9A958C] focus:outline-none focus:border-[#4E7A51]"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6B6760] p-1"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {query.trim() ? (
          <div className="space-y-2.5">
            <div className="text-[12px] font-semibold text-[#6B6760]">
              Hasil pencarian ({searchResults.length})
            </div>
            {searchResults.length === 0 ? (
              <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-6 text-center text-[13px] text-[#6B6760]">
                Tidak ditemukan catatan yang cocok.
              </div>
            ) : (
              searchResults.map((c) => {
                const kitab = kitabMap.get(c.kitab_id);
                const isSelected = readingConceptId === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => openConceptInReader(c.id)}
                    className={`w-full text-left rounded-3xl border p-4 flex items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-[#EDF5EE]/70 border-[#4E7A51]'
                        : 'bg-[#FFFFFF] border-[#EAE6DF] hover:border-[#CFCAC0]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-[11px] font-semibold text-[#6B6760]">
                        {kitab?.name} · {c.pembahasan}
                      </div>
                      <div className="text-[14px] font-bold text-[#1A1918] truncate">
                        {c.title}
                      </div>
                      <RetentionBadge score={c.retention_score} />
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#6B6760] shrink-0" />
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <>
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#EFECE6] border border-[#E4DFD6]">
              <button
                onClick={() => setSubMode('arsip')}
                className={`py-2 rounded-xl text-[12.5px] font-semibold transition-colors ${
                  subMode === 'arsip'
                    ? 'bg-[#FFFFFF] text-[#1A1918]'
                    : 'text-[#6B6760] hover:text-[#1A1918]'
                }`}
              >
                Arsip Kitab ({data.kitabs.length})
              </button>
              <button
                onClick={() => setSubMode('jembatan')}
                className={`py-2 rounded-xl text-[12.5px] font-semibold transition-colors ${
                  subMode === 'jembatan'
                    ? 'bg-[#FFFFFF] text-[#1A1918]'
                    : 'text-[#6B6760] hover:text-[#1A1918]'
                }`}
              >
                Jembatan Ilmu ({data.conceptLinks.length})
              </button>
            </div>

            {subMode === 'arsip' && !selectedKitabId && (
              <div className="space-y-3">
                {data.kitabs.map((kitab) => {
                  const items = data.concepts.filter((c) => c.kitab_id === kitab.id);
                  const babCount = new Set(items.map((i) => i.pembahasan)).size;
                  const avgScore =
                    items.length > 0
                      ? Math.round(items.reduce((s, i) => s + i.retention_score, 0) / items.length)
                      : 0;

                  return (
                    <button
                      key={kitab.id}
                      onClick={() => setSelectedKitabId(kitab.id)}
                      className="w-full text-left rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] hover:border-[#CFCAC0] p-4 space-y-3 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: kitab.color_hex || '#4E7A51' }}
                            />
                            <span className="text-[11px] font-semibold text-[#4E7A51]">
                              {kitab.category}
                            </span>
                          </div>
                          <h3 className="text-[15.5px] font-bold text-[#1A1918] truncate">
                            {kitab.name}
                          </h3>
                          <p className="text-[12px] text-[#6B6760]">
                            {babCount} pembahasan · {items.length} konsep
                          </p>
                        </div>
                        <div className="w-8 h-8 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] flex items-center justify-center text-[#6B6760] shrink-0">
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-[#6B6760]">
                          <span>Rata-rata penguasaan</span>
                          <span className="font-semibold text-[#1A1918]">{avgScore}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#EFECE6] overflow-hidden">
                          <div
                            style={{ width: `${avgScore}%` }}
                            className="h-full rounded-full bg-[#4E7A51]"
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {subMode === 'arsip' && selectedKitabId && (
              <div className="space-y-3.5">
                <button
                  onClick={() => setSelectedKitabId(null)}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#6B6760] hover:text-[#1A1918]"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Semua Rak Kitab</span>
                </button>

                <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4E7A51] bg-[#EDF5EE] px-2.5 py-0.5 rounded-full">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: selectedKitab?.color_hex || '#4E7A51' }}
                    />
                    {selectedKitab?.category || 'Kitab'}
                  </span>
                  <h2 className="text-[18px] font-bold text-[#1A1918] pt-1">
                    {selectedKitab?.name}
                  </h2>
                  <p className="text-[12px] text-[#6B6760]">
                    {groupedPembahasan.length} pembahasan · {kitabConcepts.length} konsep
                  </p>
                </div>

                <div className="space-y-2.5">
                  {groupedPembahasan.map(([bab, items]) => {
                    const isOpen = openPembahasan[bab] !== false;
                    return (
                      <div
                        key={bab}
                        className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] overflow-hidden"
                      >
                        <button
                          onClick={() => toggleBab(bab)}
                          className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#FAF8F5] transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FolderOpen className="w-4 h-4 text-[#6B6760] shrink-0" />
                            <span className="text-[13.5px] font-bold text-[#1A1918] truncate">
                              {bab}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[11.5px] font-semibold text-[#6B6760]">
                              {items.length}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-[#6B6760] transition-transform ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </div>
                        </button>

                        {isOpen && (
                          <div className="border-t border-[#EAE6DF] divide-y divide-[#EAE6DF]">
                            {items.map((concept) => {
                              const linksCount = linkCountMap.get(concept.id) || 0;
                              const isSelected = readingConceptId === concept.id;
                              return (
                                <button
                                  key={concept.id}
                                  onClick={() => openConceptInReader(concept.id)}
                                  className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors ${
                                    isSelected ? 'bg-[#EDF5EE]/80' : 'hover:bg-[#FAF8F5]'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <RetentionDot score={concept.retention_score} />
                                    <span
                                      className={`text-[13.5px] truncate ${
                                        isSelected
                                          ? 'font-bold text-[#2D4A2D]'
                                          : 'font-semibold text-[#1A1918]'
                                      }`}
                                    >
                                      {concept.title}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0 text-[#6B6760]">
                                    {linksCount > 0 && (
                                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#4E7A51]">
                                        <Link2 className="w-3 h-3" />
                                        {linksCount}
                                      </span>
                                    )}
                                    <ChevronRight className="w-4 h-4 text-[#A49E94]" />
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {subMode === 'jembatan' && (
              <div className="space-y-3.5">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  <FilterPill
                    label="Semua Kitab"
                    active={bridgeKitabFilter === 'all'}
                    onClick={() => setBridgeKitabFilter('all')}
                  />
                  {data.kitabs.map((k) => (
                    <FilterPill
                      key={k.id}
                      label={k.name}
                      active={bridgeKitabFilter === k.id}
                      onClick={() => setBridgeKitabFilter(k.id)}
                    />
                  ))}
                </div>

                {filteredBridges.length === 0 ? (
                  <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-6 text-center text-[13px] text-[#6B6760]">
                    Belum ada jembatan ilmu untuk filter kitab ini.
                  </div>
                ) : (
                  filteredBridges.map((lnk) => {
                    const src = conceptMap.get(lnk.source_concept_id);
                    const tgt = conceptMap.get(lnk.target_concept_id);
                    const srcKitab = src ? kitabMap.get(src.kitab_id) : null;
                    const tgtKitab = tgt ? kitabMap.get(tgt.kitab_id) : null;

                    return (
                      <div
                        key={lnk.id}
                        className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 space-y-3"
                      >
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => src && openConceptInReader(src.id)}
                            className="flex-1 text-left rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] hover:border-[#4E7A51] p-2.5 transition-colors min-w-0"
                          >
                            <div className="text-[10.5px] font-semibold text-[#4E7A51] truncate">
                              {srcKitab?.name}
                            </div>
                            <div className="text-[12.5px] font-bold text-[#1A1918] line-clamp-2 leading-snug mt-0.5">
                              {src?.title}
                            </div>
                          </button>

                          <span className="w-7 h-7 rounded-full bg-[#EDF5EE] text-[#4E7A51] flex items-center justify-center shrink-0">
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                          </span>

                          <button
                            onClick={() => tgt && openConceptInReader(tgt.id)}
                            className="flex-1 text-left rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] hover:border-[#4E7A51] p-2.5 transition-colors min-w-0"
                          >
                            <div className="text-[10.5px] font-semibold text-[#4E7A51] truncate">
                              {tgtKitab?.name}
                            </div>
                            <div className="text-[12.5px] font-bold text-[#1A1918] line-clamp-2 leading-snug mt-0.5">
                              {tgt?.title}
                            </div>
                          </button>
                        </div>

                        <p className="text-[12.5px] text-[#4A4742] leading-relaxed pl-3 border-l-2 border-[#C8D9C7]">
                          {lnk.relation_note}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-[20px] lg:text-[24px] font-bold text-[#1A1918]">Peta Ilmu</h1>
          <p className="text-[13px] text-[#6B6760]">
            Arsip kitab terstruktur &amp; jembatan keterkaitan lintas disiplin
          </p>
        </div>
      </header>

      {/* Master-Detail Split View on md+ (40% Left / 60% Right) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div className={`md:col-span-5 ${mobileShowReader ? 'hidden md:block' : 'block'}`}>
          {renderMasterPane()}
        </div>

        <div
          className={`md:col-span-7 md:sticky md:top-6 ${
            mobileShowReader ? 'block' : 'hidden md:block'
          }`}
        >
          {renderReaderPane()}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 8. SCREEN 3: PASCA-UJIAN (2-COL GRID ON TABLET & DESKTOP)
// ============================================================================

function PascaUjianScreen({
  data,
  kitabMap,
  reviewStateMap,
  onStartSingle,
  onAddCase,
  onCompleteCase,
  onOpenCapture,
  onLoadDemo
}) {
  const postExamConcepts = useMemo(
    () => data.concepts.filter((c) => c.stage === 'post_exam'),
    [data.concepts]
  );

  const [showNewCaseForm, setShowNewCaseForm] = useState(false);
  const [selectedConceptId, setSelectedConceptId] = useState(postExamConcepts[0]?.id || '');
  const [casePrompt, setCasePrompt] = useState('');
  const [applicationNote, setApplicationNote] = useState('');
  const [editingCaseId, setEditingCaseId] = useState(null);
  const [editingResponse, setEditingResponse] = useState('');

  if (data.concepts.length === 0) {
    return (
      <div className="space-y-5">
        <header>
          <h1 className="text-[20px] lg:text-[24px] font-bold text-[#1A1918]">Mode Pasca-Ujian</h1>
          <p className="text-[13px] text-[#6B6760]">
            Siklus pemeliharaan 14–30 hari &amp; latihan kasus terapan
          </p>
        </header>
        <ContextualEmptyCard
          icon={Award}
          title="Belum ada materi pasca-ujian"
          description="Setelah ujian selesai, pindahkan konsep ke Mode Pasca-Ujian agar tetap hidup lewat ulasan ringan 14–30 hari dan kasus penerapan nyata."
          onOpenCapture={onOpenCapture}
          onLoadDemo={onLoadDemo}
        />
      </div>
    );
  }

  const handleSaveNewCase = (e) => {
    e.preventDefault();
    if (!selectedConceptId || !casePrompt.trim()) return;
    onAddCase(selectedConceptId, casePrompt, applicationNote);
    setCasePrompt('');
    setApplicationNote('');
    setShowNewCaseForm(false);
  };

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] lg:text-[24px] font-bold text-[#1A1918]">Mode Pasca-Ujian</h1>
          <p className="text-[13px] text-[#6B6760]">
            Siklus pemeliharaan 14–30 hari &amp; latihan kasus terapan
          </p>
        </div>
        {postExamConcepts.length > 0 && (
          <button
            onClick={() => {
              if (!selectedConceptId && postExamConcepts[0]) {
                setSelectedConceptId(postExamConcepts[0].id);
              }
              setShowNewCaseForm((v) => !v);
            }}
            className="shrink-0 px-4 py-2 rounded-full bg-[#2D4A2D] hover:bg-[#233B23] text-[#FAF8F5] text-[12.5px] font-semibold transition-colors"
          >
            + Tambah Kasus
          </button>
        )}
      </header>

      {showNewCaseForm && (
        <form
          onSubmit={handleSaveNewCase}
          className="max-w-2xl rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[14.5px] font-bold text-[#1A1918]">Tambah Kasus Penerapan Nyata</h3>
            <button
              type="button"
              onClick={() => setShowNewCaseForm(false)}
              className="text-[#6B6760]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-semibold text-[#6B6760]">Konsep Pasca-Ujian</label>
            <select
              value={selectedConceptId}
              onChange={(e) => setSelectedConceptId(e.target.value)}
              className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-3.5 py-2.5 text-[13.5px] text-[#1A1918]"
            >
              {postExamConcepts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-semibold text-[#6B6760]">
              Skenario / Pertanyaan Kasus
            </label>
            <textarea
              rows={2}
              value={casePrompt}
              onChange={(e) => setCasePrompt(e.target.value)}
              placeholder="Misal: Terapkan kaidah ini pada contoh ayat atau masalah fikih kontemporer..."
              className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-3.5 py-2.5 text-[13.5px] text-[#1A1918] focus:outline-none focus:border-[#4E7A51]"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-semibold text-[#6B6760]">
              Catatan Penerapan (Opsional)
            </label>
            <textarea
              rows={2}
              value={applicationNote}
              onChange={(e) => setApplicationNote(e.target.value)}
              placeholder="Tuliskan analisis atau jawaban kasusmu..."
              className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-3.5 py-2.5 text-[13.5px] text-[#1A1918] focus:outline-none focus:border-[#4E7A51]"
            />
          </div>

          <button
            type="submit"
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-[#2D4A2D] text-[#FAF8F5] text-[13.5px] font-semibold"
          >
            Simpan Kasus
          </button>
        </form>
      )}

      {/* 2-Column Responsive Grid on Tablet & Desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <section className="space-y-3">
          <h2 className="text-[15px] font-bold text-[#1A1918]">
            Materi Terpelihara ({postExamConcepts.length})
          </h2>
          {postExamConcepts.length === 0 ? (
            <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 text-[13px] text-[#6B6760]">
              Belum ada konsep berstatus Pasca-Ujian. Buka konsep di Peta Ilmu untuk menandainya
              setelah ujian selesai.
            </div>
          ) : (
            <div className="space-y-3">
              {postExamConcepts.map((c) => {
                const kitab = kitabMap.get(c.kitab_id);
                const rs = reviewStateMap.get(c.id);
                return (
                  <div
                    key={c.id}
                    className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 flex items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <span className="text-[11px] font-semibold text-[#6B6760]">
                        {kitab?.name} · Siklus {rs?.interval_days || 21} hari
                      </span>
                      <h3 className="text-[15px] font-bold text-[#1A1918] truncate">{c.title}</h3>
                      <div className="flex flex-wrap items-center gap-2">
                        <RetentionBadge score={c.retention_score} />
                        <span className="text-[11.5px] text-[#6B6760]">
                          {formatDueLabel(rs?.due_date)}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => onStartSingle(c.id)}
                      className="shrink-0 px-3.5 py-2 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] text-[12px] font-semibold text-[#1A1918] hover:bg-[#EDF5EE] hover:text-[#4E7A51] transition-colors"
                    >
                      Ulas
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-[15px] font-bold text-[#1A1918]">Bank Kasus Terapan</h2>
          {data.postExamCases.length === 0 ? (
            <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 text-[13px] text-[#6B6760]">
              Belum ada kasus terapan. Tambahkan kasus untuk menguji konsep pada skenario nyata.
            </div>
          ) : (
            <div className="space-y-3">
              {data.postExamCases.map((item) => {
                const concept = data.concepts.find((c) => c.id === item.concept_id);
                const isEditing = editingCaseId === item.id;

                return (
                  <div
                    key={item.id}
                    className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#4E7A51] bg-[#EDF5EE] px-2.5 py-0.5 rounded-full">
                        {concept?.title || 'Konsep'}
                      </span>
                      <span className="text-[11.5px] text-[#6B6760]">
                        Berikutnya: {formatDueLabel(item.due_date)}
                      </span>
                    </div>

                    <p className="text-[14px] font-semibold text-[#1A1918] leading-snug">
                      {item.case_prompt}
                    </p>

                    {isEditing ? (
                      <div className="space-y-2.5 pt-1">
                        <textarea
                          rows={3}
                          dir="auto"
                          value={editingResponse}
                          onChange={(e) => setEditingResponse(e.target.value)}
                          placeholder="Tuliskan penerapan atau analisis terbarumu..."
                          className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] p-3 text-[13.5px] text-[#1A1918] focus:outline-none focus:border-[#4E7A51]"
                        />
                        <div className="flex gap-2">
                          <button
                            onClick={() => {
                              onCompleteCase(item.id, editingResponse);
                              setEditingCaseId(null);
                            }}
                            className="flex-1 py-2.5 rounded-xl bg-[#2D4A2D] text-[#FAF8F5] text-[13px] font-semibold"
                          >
                            Simpan &amp; Selesai
                          </button>
                          <button
                            onClick={() => setEditingCaseId(null)}
                            className="px-4 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] text-[13px] font-medium text-[#6B6760]"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {item.application_note && (
                          <div className="rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] p-3.5 text-[13px] text-[#4A4742] leading-relaxed">
                            {item.application_note}
                          </div>
                        )}
                        <button
                          onClick={() => {
                            setEditingCaseId(item.id);
                            setEditingResponse(item.application_note || '');
                          }}
                          className="w-full py-2.5 rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] hover:bg-[#EDF5EE] hover:text-[#4E7A51] text-[13px] font-semibold text-[#1A1918] transition-colors flex items-center justify-center gap-1.5"
                        >
                          <FileText className="w-4 h-4" />
                          Kerjakan / Perbarui Kasus
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ============================================================================
// 9. SCREEN 4: STATISTIK (2-COL DASHBOARD ON TABLET & DESKTOP)
// ============================================================================

function StatistikScreen({ data, overdueItems, onBack, onOpenCapture, onLoadDemo }) {
  const avgRetention = useMemo(() => {
    if (data.concepts.length === 0) return 0;
    const sum = data.concepts.reduce((acc, c) => acc + c.retention_score, 0);
    return Math.round(sum / data.concepts.length);
  }, [data.concepts]);

  const memoryDist = useMemo(() => {
    const strong = data.concepts.filter((c) => c.retention_score >= 80).length;
    const partial = data.concepts.filter(
      (c) => c.retention_score >= 60 && c.retention_score < 80
    ).length;
    const blurry = data.concepts.filter((c) => c.retention_score < 60).length;
    return { strong, partial, blurry };
  }, [data.concepts]);

  const weeklyBars = useMemo(() => {
    const today = new Date();
    const todayISO = getTodayISO();
    const dayLabels = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

    return Array.from({ length: 7 }, (_, offset) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - offset));
      const iso = toISODate(d);
      const logsForDay = data.reviewLogs.filter((l) => l.reviewed_at === iso).length;
      const pct = logsForDay > 0 ? Math.min(100, Math.round((logsForDay / 3) * 100)) : 0;
      return {
        label: dayLabels[d.getDay()],
        iso,
        pct,
        count: logsForDay,
        isToday: iso === todayISO
      };
    });
  }, [data.reviewLogs]);

  const kitabMastery = useMemo(() => {
    return data.kitabs.map((kitab) => {
      const items = data.concepts.filter((c) => c.kitab_id === kitab.id);
      const avg =
        items.length > 0
          ? Math.round(items.reduce((acc, c) => acc + c.retention_score, 0) / items.length)
          : 0;
      return { kitab, count: items.length, avg };
    });
  }, [data.kitabs, data.concepts]);

  const activeDaysCount = useMemo(
    () => weeklyBars.filter((b) => b.count > 0).length,
    [weeklyBars]
  );

  if (data.concepts.length === 0) {
    return (
      <div className="space-y-5">
        <header className="flex items-center justify-between lg:justify-start">
          <button
            onClick={onBack}
            aria-label="Kembali ke Beranda"
            className="lg:hidden w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#EAE6DF] flex items-center justify-center text-[#1A1918]"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[18px] lg:text-[24px] font-bold text-[#1A1918]">Statistik Retensi</h1>
          <div className="w-10 lg:hidden" />
        </header>
        <ContextualEmptyCard
          icon={BarChart2}
          title="Belum ada data statistik"
          description="Grafik 7 hari terakhir, sebaran status memori, dan progres penguasaan per kitab akan muncul setelah kamu mulai mencatat dan mengulas."
          onOpenCapture={onOpenCapture}
          onLoadDemo={onLoadDemo}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between lg:justify-start">
        <button
          onClick={onBack}
          aria-label="Kembali ke Beranda"
          className="lg:hidden w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#EAE6DF] flex items-center justify-center text-[#1A1918]"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-[18px] lg:text-[24px] font-bold text-[#1A1918]">Statistik Retensi</h1>
          <p className="hidden lg:block text-[13px] text-[#6B6760]">
            Ringkasan konsistensi mingguan, distribusi status memori, dan penguasaan per kitab
          </p>
        </div>
        <div className="w-10 lg:hidden" />
      </header>

      {/* 2-Column Dashboard Grid on Tablet & Desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        {/* Left: Hero Retention + 7-Day Activity Bar Chart + Bento Metrics */}
        <div className="space-y-5">
          <section className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 sm:p-6">
            <div className="text-[13px] font-medium text-[#6B6760]">Rata-rata Retensi</div>
            <div className="flex items-baseline justify-between mt-1">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[36px] font-bold tracking-tight text-[#1A1918] leading-none">
                  {avgRetention}%
                </span>
                <span className="text-[13px] font-medium text-[#6B6760]">skor</span>
              </div>
              <span className="text-[12px] font-medium text-[#6B6760]">Target: 85%</span>
            </div>

            <div className="mt-6 grid grid-cols-7 gap-2.5 items-end h-[180px]">
              {weeklyBars.map((bar) => {
                const barHeight = Math.max(10, Math.round((bar.pct / 100) * 120));
                return (
                  <div key={bar.iso} className="flex flex-col items-center h-full justify-end">
                    <span className="text-[10px] font-semibold text-[#6B6760] mb-1.5">
                      {bar.pct > 0 ? `${bar.pct}%` : '—'}
                    </span>
                    <div className="w-full max-w-[28px] h-[124px] rounded-full bar-hatched flex items-end overflow-hidden p-[2px]">
                      {bar.pct > 0 && (
                        <div
                          style={{ height: `${barHeight}px` }}
                          className={`w-full rounded-full transition-all duration-500 ${
                            bar.isToday ? 'bg-[#4E7A51]' : 'bg-[#B9D3BC]'
                          }`}
                        />
                      )}
                    </div>
                    <span
                      className={`text-[11px] mt-2 ${
                        bar.isToday ? 'font-bold text-[#1A1918]' : 'font-medium text-[#6B6760]'
                      }`}
                    >
                      {bar.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3.5">
            <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-[#EDF5EE] text-[#4E7A51] flex items-center justify-center">
                  <Check className="w-3.5 h-3.5" />
                </span>
                <span className="text-[12px] font-semibold text-[#6B6760]">Konsistensi</span>
              </div>
              <div className="flex items-baseline gap-1 pt-1">
                <span className="text-[22px] font-bold text-[#1A1918]">{activeDaysCount}</span>
                <span className="text-[12px] text-[#6B6760]">/ 7 hari aktif</span>
              </div>
            </div>

            <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-[#FDF5E6] text-[#B87B28] flex items-center justify-center">
                  <BookmarkCheck className="w-3.5 h-3.5" />
                </span>
                <span className="text-[12px] font-semibold text-[#6B6760]">Jembatan Ilmu</span>
              </div>
              <div className="flex items-baseline gap-1 pt-1">
                <span className="text-[22px] font-bold text-[#1A1918]">
                  {data.conceptLinks.length}
                </span>
                <span className="text-[12px] text-[#6B6760]">tautan aktif</span>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Retention Distribution + Kitab Mastery + Overdue Summary */}
        <div className="space-y-5">
          <section className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 space-y-3">
            <div className="text-[14px] font-bold text-[#1A1918]">Sebaran Status Memori</div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-[#EDF5EE] p-3.5 text-center">
                <div className="text-[22px] font-bold text-[#4E7A51]">{memoryDist.strong}</div>
                <div className="text-[11px] font-semibold text-[#3C5C42]">Melekat Kuat</div>
              </div>
              <div className="rounded-2xl bg-[#FDF5E6] p-3.5 text-center">
                <div className="text-[22px] font-bold text-[#B87B28]">{memoryDist.partial}</div>
                <div className="text-[11px] font-semibold text-[#8E5F20]">Paham Sebagian</div>
              </div>
              <div className="rounded-2xl bg-[#FCEEEB] p-3.5 text-center">
                <div className="text-[22px] font-bold text-[#B85443]">{memoryDist.blurry}</div>
                <div className="text-[11px] font-semibold text-[#914336]">Masih Kabur</div>
              </div>
            </div>
          </section>

          <section className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 space-y-3.5">
            <div className="text-[14px] font-bold text-[#1A1918]">Penguasaan per Kitab</div>
            <div className="space-y-3">
              {kitabMastery.map(({ kitab, count, avg }) => (
                <div key={kitab.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#1A1918] truncate pr-2">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: kitab.color_hex || '#4E7A51' }}
                      />
                      <span className="truncate">{kitab.name}</span>
                      <span className="text-[11px] font-normal text-[#6B6760]">({count})</span>
                    </span>
                    <span className="font-bold text-[#1A1918] shrink-0">{avg}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#EFECE6] overflow-hidden">
                    <div
                      style={{ width: `${avg}%`, backgroundColor: kitab.color_hex || '#4E7A51' }}
                      className="h-full rounded-full transition-all duration-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-[#FCEEEB] text-[#B85443] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[13.5px] font-bold text-[#1A1918]">
                Tunggakan ({overdueItems.length} item)
              </div>
              <p className="text-[12px] text-[#6B6760]">
                {overdueItems.length === 0
                  ? 'Ritme belajar terjaga tenang tanpa tunggakan.'
                  : 'Dicicil bertahap dalam kuota harian tanpa penalti.'}
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 10. MODAL: TANGKAP & TAUTKAN KONSEP (RESPONSIVE DIALOG MAX-W-2XL ON MD+)
// ============================================================================

function CaptureConceptModal({ kitabs, concepts, kitabMap, onClose, onSave }) {
  const [title, setTitle] = useState('');
  const [kitabId, setKitabId] = useState(kitabs[0]?.id || '');
  const [isCreatingKitab, setIsCreatingKitab] = useState(kitabs.length === 0);
  const [newKitabName, setNewKitabName] = useState('');
  const [newKitabCategory, setNewKitabCategory] = useState('');
  const [newKitabColor, setNewKitabColor] = useState(KITAB_COLOR_PALETTE[0].hex);
  const [newKitabDirection, setNewKitabDirection] = useState('auto');

  const [pembahasan, setPembahasan] = useState('');
  const [scriptDirection, setScriptDirection] = useState('auto');
  const [coreSummary, setCoreSummary] = useState('');
  const [arabicText, setArabicText] = useState('');
  const [translationNote, setTranslationNote] = useState('');
  const [recallPrompt, setRecallPrompt] = useState('');
  const [promptHintMsg, setPromptHintMsg] = useState('');
  const [feynmanNote, setFeynmanNote] = useState('');
  const [hideDiacritics, setHideDiacritics] = useState(true);
  const [isPostExam, setIsPostExam] = useState(false);
  const [practiceNow, setPracticeNow] = useState(true);

  const [linkSearch, setLinkSearch] = useState('');
  const [linkedConceptId, setLinkedConceptId] = useState('');
  const [relationNote, setRelationNote] = useState('');

  const sentenceCount = countSentences(coreSummary);
  const exceedsSentenceLimit = sentenceCount > 5;

  const existingPembahasanList = useMemo(() => {
    if (isCreatingKitab) return [];
    const set = new Set(
      concepts
        .filter((c) => c.kitab_id === kitabId && c.pembahasan)
        .map((c) => c.pembahasan)
    );
    return Array.from(set);
  }, [concepts, kitabId, isCreatingKitab]);

  const crossKitabCandidates = useMemo(() => {
    const normQ = normalizeArabic(linkSearch);
    return concepts.filter((c) => {
      if (!isCreatingKitab && c.kitab_id === kitabId) return false;
      if (!normQ) return true;
      return c.normalized_search_text.includes(normQ);
    });
  }, [concepts, kitabId, isCreatingKitab, linkSearch]);

  const handleAutoFillPrompt = () => {
    if (!title.trim()) {
      setPromptHintMsg('Isi Judul Konsep terlebih dahulu agar pertanyaan bisa dibuat otomatis.');
      return;
    }
    setPromptHintMsg('');
    setRecallPrompt(buildAutoRecallPrompt(title));
  };

  const canSubmit =
    title.trim() &&
    coreSummary.trim() &&
    !exceedsSentenceLimit &&
    (!isCreatingKitab || newKitabName.trim());

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canSubmit) return;

    const resolvedDirection =
      scriptDirection === 'auto'
        ? arabicText.trim()
          ? 'mixed'
          : hasArabicScript(title)
          ? 'rtl'
          : 'ltr'
        : scriptDirection;

    onSave({
      title,
      kitabId,
      newKitabName: isCreatingKitab ? newKitabName : '',
      newKitabCategory: isCreatingKitab ? newKitabCategory : '',
      newKitabColor,
      newKitabDirection,
      pembahasan,
      scriptDirection: resolvedDirection,
      coreSummary,
      arabicText,
      translationNote,
      recallPrompt,
      feynmanNote,
      hideDiacritics,
      isPostExam,
      practiceNow,
      linkedConceptId,
      relationNote
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1A1918]/40 md:backdrop-blur-xs flex justify-center md:items-center md:p-6">
      <div className="w-full md:max-w-2xl h-full md:h-auto md:max-h-[90vh] bg-[#FAF8F5] md:rounded-[32px] border border-[#EAE6DF] flex flex-col overflow-hidden">
        <div className="px-5 sm:px-6 py-4 bg-[#FFFFFF] border-b border-[#EAE6DF] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-[16.5px] font-bold text-[#1A1918]">Tangkap &amp; Tautkan Konsep</h2>
            <p className="text-[12px] text-[#6B6760]">
              Susun rapi per Kitab → Pembahasan (maks. 5 kalimat)
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup form"
            className="w-9 h-9 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] flex items-center justify-center text-[#6B6760] hover:text-[#1A1918]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5"
        >
          {/* Kitab & Pembahasan */}
          <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 sm:p-5 space-y-3.5">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[12.5px] font-semibold text-[#1A1918]">
                  Kitab / Sumber *
                </label>
                {kitabs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsCreatingKitab((v) => !v)}
                    className="text-[11.5px] font-semibold text-[#4E7A51]"
                  >
                    {isCreatingKitab ? 'Pilih kitab yang ada' : '+ Buat Kitab Baru'}
                  </button>
                )}
              </div>

              {isCreatingKitab ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={newKitabName}
                      onChange={(e) => setNewKitabName(e.target.value)}
                      placeholder="Nama kitab/sumber"
                      className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-3.5 py-2.5 text-[13.5px] focus:outline-none focus:border-[#4E7A51]"
                    />
                    <input
                      type="text"
                      value={newKitabCategory}
                      onChange={(e) => setNewKitabCategory(e.target.value)}
                      placeholder="Bidang (mis. Fiqh)"
                      className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-3.5 py-2.5 text-[13.5px] focus:outline-none focus:border-[#4E7A51]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1.5">
                      {KITAB_COLOR_PALETTE.map((swatch) => (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => setNewKitabColor(swatch.hex)}
                          aria-label={`Warna ${swatch.label}`}
                          className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
                            newKitabColor === swatch.hex
                              ? 'scale-110 ring-2 ring-offset-2 ring-[#1A1918]'
                              : ''
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        />
                      ))}
                    </div>

                    <select
                      value={newKitabDirection}
                      onChange={(e) => setNewKitabDirection(e.target.value)}
                      className="rounded-xl bg-[#FAF8F5] border border-[#EAE6DF] px-2.5 py-1.5 text-[11.5px] text-[#1A1918]"
                    >
                      <option value="auto">Arah: Auto</option>
                      <option value="rtl">Arah: RTL (Arab)</option>
                      <option value="ltr">Arah: LTR (Latin)</option>
                    </select>
                  </div>
                </div>
              ) : (
                <select
                  value={kitabId}
                  onChange={(e) => setKitabId(e.target.value)}
                  className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-3.5 py-2.5 text-[13.5px]"
                >
                  {kitabs.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name} ({k.category})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-[12.5px] font-semibold text-[#1A1918]">Pembahasan / Bab</label>
              <input
                type="text"
                dir="auto"
                value={pembahasan}
                onChange={(e) => setPembahasan(e.target.value)}
                placeholder="Mis. Bab Huruf Jar atau Fashl Fardhu Wudhu"
                className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-3.5 py-2.5 text-[13.5px] focus:outline-none focus:border-[#4E7A51]"
              />
              {existingPembahasanList.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {existingPembahasanList.map((bab) => (
                    <button
                      type="button"
                      key={bab}
                      onClick={() => setPembahasan(bab)}
                      className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${
                        pembahasan === bab
                          ? 'bg-[#EDF5EE] border-[#C5D8C7] text-[#4E7A51] font-semibold'
                          : 'bg-[#FAF8F5] border-[#EAE6DF] text-[#6B6760]'
                      }`}
                    >
                      {bab}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Judul & Arah Teks */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[12.5px] font-semibold text-[#1A1918]">Judul Konsep *</label>
              <input
                type="text"
                dir="auto"
                required
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (promptHintMsg) setPromptHintMsg('');
                }}
                placeholder="Mis. Syarat Sah Qiyas atau Huruf Jar Ba'"
                className="w-full rounded-2xl bg-[#FFFFFF] border border-[#EAE6DF] px-4 py-3 text-[14px] focus:outline-none focus:border-[#4E7A51]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12.5px] font-semibold text-[#1A1918]">Arah Teks</label>
              <select
                value={scriptDirection}
                onChange={(e) => setScriptDirection(e.target.value)}
                className="w-full rounded-2xl bg-[#FFFFFF] border border-[#EAE6DF] px-3.5 py-3 text-[13.5px]"
              >
                <option value="auto">Otomatis</option>
                <option value="mixed">Bilingual</option>
                <option value="rtl">Arab (RTL)</option>
                <option value="ltr">Latin (LTR)</option>
              </select>
            </div>
          </div>

          {/* Ringkasan Inti (Maks 5 Kalimat) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[12.5px] font-semibold text-[#1A1918]">
                Ringkasan Inti *
              </label>
              <span
                className={`text-[11.5px] font-semibold px-2 py-0.5 rounded-full ${
                  exceedsSentenceLimit
                    ? 'bg-[#FCEEEB] text-[#B85443]'
                    : 'bg-[#EDF5EE] text-[#4E7A51]'
                }`}
              >
                {sentenceCount}/5 kalimat
              </span>
            </div>
            <textarea
              rows={3}
              required
              dir="auto"
              value={coreSummary}
              onChange={(e) => setCoreSummary(e.target.value)}
              placeholder="Tuliskan inti konsep dengan bahasa sendiri (maksimal 5 kalimat)..."
              className={`w-full rounded-2xl bg-[#FFFFFF] border px-4 py-3 text-[13.5px] leading-relaxed focus:outline-none ${
                exceedsSentenceLimit
                  ? 'border-[#B85443]'
                  : 'border-[#EAE6DF] focus:border-[#4E7A51]'
              }`}
            />
            {exceedsSentenceLimit && (
              <p className="text-[12px] text-[#B85443] font-medium">
                Ringkasan melebihi 5 kalimat. Padatkan agar tidak menjadi catatan pasif.
              </p>
            )}
          </div>

          {/* Optional Arabic Berharakat + Translation */}
          <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 sm:p-5 space-y-3.5">
            <div className="text-[12.5px] font-bold text-[#1A1918]">
              Teks Arab Berharakat &amp; Terjemahan (Opsional)
            </div>
            <div className="space-y-1">
              <label className="text-[12px] text-[#6B6760]">Matan / Dalil Berharakat (RTL)</label>
              <textarea
                rows={2}
                dir="rtl"
                lang="ar"
                value={arabicText}
                onChange={(e) => setArabicText(e.target.value)}
                placeholder="أدخل النص العربي المشكول هنا..."
                className="arabic-input w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-4 py-3 focus:outline-none focus:border-[#4E7A51]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] text-[#6B6760]">
                Terjemahan / Catatan Kaidah (LTR)
              </label>
              <textarea
                rows={2}
                dir="ltr"
                value={translationNote}
                onChange={(e) => setTranslationNote(e.target.value)}
                placeholder="Terjemahan rujukan atau catatan i'rab..."
                className="ltr-isolated w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-3.5 py-2.5 text-[13.5px] focus:outline-none focus:border-[#4E7A51]"
              />
            </div>

            {arabicText.trim() && (
              <label className="flex items-center gap-2.5 text-[13px] text-[#1A1918] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideDiacritics}
                  onChange={(e) => setHideDiacritics(e.target.checked)}
                  className="w-4 h-4 accent-[#2D4A2D] rounded"
                />
                <span>Sembunyikan harakat saat tahap uji ingatan</span>
              </label>
            )}
          </div>

          {/* Optional Recall Prompt with Quick Auto-Fill */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[12.5px] font-semibold text-[#1A1918]">
                  Pertanyaan Pemicu{' '}
                  <span className="font-normal text-[#6B6760]">(Opsional)</span>
                </label>
                <button
                  type="button"
                  onClick={handleAutoFillPrompt}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EDF5EE] hover:bg-[#DCE9DD] text-[#4E7A51] text-[11px] font-semibold transition-colors"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Isi otomatis dari Judul</span>
                </button>
              </div>

              <textarea
                rows={2}
                dir="auto"
                value={recallPrompt}
                onChange={(e) => setRecallPrompt(e.target.value)}
                placeholder={
                  title.trim()
                    ? buildAutoRecallPrompt(title)
                    : 'Kosongkan saja jika ingin sistem otomatis membuat pertanyaan dari Judul Konsep...'
                }
                className="w-full rounded-2xl bg-[#FFFFFF] border border-[#EAE6DF] px-4 py-3 text-[13.5px] leading-relaxed focus:outline-none focus:border-[#4E7A51]"
              />

              {promptHintMsg ? (
                <p className="text-[11.5px] text-[#B87B28] font-medium">{promptHintMsg}</p>
              ) : (
                <p className="text-[11.5px] text-[#6B6760] leading-relaxed">
                  Jika dikosongkan, sistem otomatis menjadikan <strong>Judul Konsep</strong> sebagai
                  pertanyaan pemicu saat sesi Active Recall.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-[12.5px] font-semibold text-[#1A1918]">
                Catatan Feynman / Analogi Sederhana (Opsional)
              </label>
              <input
                type="text"
                dir="auto"
                value={feynmanNote}
                onChange={(e) => setFeynmanNote(e.target.value)}
                placeholder="Bagaimana menjelaskan ini dengan bahasa sehari-hari?"
                className="w-full rounded-2xl bg-[#FFFFFF] border border-[#EAE6DF] px-4 py-3 text-[13.5px] focus:outline-none focus:border-[#4E7A51]"
              />
            </div>
          </div>

          {/* Cross-Kitab Linker (Jembatan Ilmu) */}
          {concepts.length > 0 && (
            <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#1A1918]">
                <Link2 className="w-4 h-4 text-[#4E7A51]" />
                <span>Jembatan Ilmu (Tautan Lintas Kitab)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  dir="auto"
                  value={linkSearch}
                  onChange={(e) => setLinkSearch(e.target.value)}
                  placeholder="Cari konsep (dukung Arab gundul)..."
                  className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-3.5 py-2.5 text-[13px] focus:outline-none focus:border-[#4E7A51]"
                />

                <select
                  value={linkedConceptId}
                  onChange={(e) => setLinkedConceptId(e.target.value)}
                  className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-3.5 py-2.5 text-[13px]"
                >
                  <option value="">-- Pilih konsep terkait (opsional) --</option>
                  {crossKitabCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({kitabMap.get(c.kitab_id)?.name})
                    </option>
                  ))}
                </select>
              </div>

              {linkedConceptId && (
                <div className="space-y-1">
                  <label className="text-[12px] font-medium text-[#6B6760]">Apa hubungannya?</label>
                  <textarea
                    rows={2}
                    value={relationNote}
                    onChange={(e) => setRelationNote(e.target.value)}
                    placeholder="Jelaskan keterkaitan kedua konsep ini..."
                    className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-3.5 py-2.5 text-[13px] focus:outline-none focus:border-[#4E7A51]"
                  />
                </div>
              )}
            </div>
          )}

          {/* Stage & Schedule Toggles */}
          <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 sm:p-5 space-y-3">
            <label className="flex items-center justify-between cursor-pointer gap-3">
              <div>
                <div className="text-[13.5px] font-semibold text-[#1A1918]">Mode Pasca-Ujian</div>
                <div className="text-[12px] text-[#6B6760]">
                  Jadwalkan ke siklus pemeliharaan 14–30 hari
                </div>
              </div>
              <input
                type="checkbox"
                checked={isPostExam}
                onChange={(e) => setIsPostExam(e.target.checked)}
                className="w-5 h-5 accent-[#2D4A2D]"
              />
            </label>

            <div className="border-t border-[#EAE6DF] pt-3">
              <label className="flex items-center justify-between cursor-pointer gap-3">
                <div>
                  <div className="text-[13.5px] font-semibold text-[#1A1918]">
                    Langsung masukkan ke antrean hari ini
                  </div>
                  <div className="text-[12px] text-[#6B6760]">
                    Matikan untuk jadwal ulasan pertama besok (+1 hari)
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={practiceNow}
                  onChange={(e) => setPracticeNow(e.target.checked)}
                  className="w-5 h-5 accent-[#2D4A2D]"
                />
              </label>
            </div>
          </div>

          <div className="pt-2 pb-4">
            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full py-3.5 rounded-2xl bg-[#2D4A2D] hover:bg-[#233B23] disabled:bg-[#C6C2B9] text-[#FAF8F5] font-semibold text-[14.5px] transition-colors"
            >
              Simpan Konsep
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 11. DISTRACTION-FREE ACTIVE RECALL MODAL
//     - Desktop/Tablet: Centered max-w-3xl, 2-Col Side-by-Side Comparison
//     - Always-Visible Sticky Bottom Dock + Keyboard Shortcuts (Ctrl+Enter, 1/2/3)
// ============================================================================

function ActiveRecallModal({
  queueIds,
  concepts,
  kitabs,
  recallPrompts,
  conceptLinks,
  reviewStates,
  onCompleteReview,
  onClose
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [step, setStep] = useState(1);
  const [userAnswer, setUserAnswer] = useState('');
  const [sessionResults, setSessionResults] = useState([]);

  const currentConceptId = queueIds[currentIndex];
  const concept = concepts.find((c) => c.id === currentConceptId);
  const kitab = kitabs.find((k) => k.id === concept?.kitab_id);
  const prompt = recallPrompts.find((p) => p.concept_id === currentConceptId);
  const reviewState = reviewStates.find((rs) => rs.concept_id === currentConceptId);

  const [hideHarakat, setHideHarakat] = useState(
    prompt ? Boolean(prompt.hide_diacritics_in_prompt) : true
  );
  const [showTranslationHint, setShowTranslationHint] = useState(false);

  useEffect(() => {
    const nextPrompt = recallPrompts.find((p) => p.concept_id === queueIds[currentIndex]);
    setHideHarakat(nextPrompt ? Boolean(nextPrompt.hide_diacritics_in_prompt) : true);
    setShowTranslationHint(false);
    setUserAnswer('');
    setStep(1);
  }, [currentIndex, queueIds, recallPrompts]);

  const relatedLinks = useMemo(() => {
    if (!concept) return [];
    return conceptLinks
      .filter((l) => l.source_concept_id === concept.id || l.target_concept_id === concept.id)
      .map((l) => {
        const otherId =
          l.source_concept_id === concept.id ? l.target_concept_id : l.source_concept_id;
        const otherConcept = concepts.find((c) => c.id === otherId);
        const otherKitab = kitabs.find((k) => k.id === otherConcept?.kitab_id);
        return { ...l, otherConcept, otherKitab };
      });
  }, [concept, conceptLinks, concepts, kitabs]);

  const ratingPreviews = useMemo(() => {
    if (!reviewState || !concept) return { blurry: 1, partial: 3, strong: 1 };
    return {
      blurry: scheduleNextReview(reviewState, 'blurry', concept.stage).interval_days,
      partial: scheduleNextReview(reviewState, 'partial', concept.stage).interval_days,
      strong: scheduleNextReview(reviewState, 'strong', concept.stage).interval_days
    };
  }, [reviewState, concept]);

  const handleRate = (rating) => {
    if (!concept) return;
    onCompleteReview(concept.id, rating, userAnswer);
    setSessionResults((prev) => [...prev, { title: concept.title, rating }]);

    if (currentIndex + 1 < queueIds.length) {
      setCurrentIndex((i) => i + 1);
    } else {
      setStep(3);
    }
  };

  // Desktop Keyboard Shortcuts: Ctrl/Cmd+Enter (Stage 1), Keys 1/2/3 (Stage 2)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (step === 1 && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        setStep(2);
      } else if (step === 2 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (e.target?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea') return;
        if (e.key === '1') {
          e.preventDefault();
          handleRate('blurry');
        } else if (e.key === '2') {
          e.preventDefault();
          handleRate('partial');
        } else if (e.key === '3') {
          e.preventDefault();
          handleRate('strong');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const progressPct =
    step === 3
      ? 100
      : Math.round(((currentIndex + (step === 2 ? 0.5 : 0)) / queueIds.length) * 100);

  return (
    <div className="fixed inset-0 z-50 bg-[#1A1918]/40 md:backdrop-blur-xs flex justify-center md:items-center md:p-6">
      <div className="w-full md:max-w-3xl h-full md:h-[90vh] flex flex-col bg-[#FAF8F5] md:rounded-[32px] md:border md:border-[#EAE6DF] overflow-hidden">
        {/* Session Header */}
        <header className="shrink-0 px-5 sm:px-6 pt-5 pb-3.5 space-y-3 bg-[#FAF8F5] border-b border-[#EAE6DF]/70">
          <div className="flex items-center justify-between">
            <button
              onClick={onClose}
              aria-label="Keluar dari sesi latihan"
              className="w-9 h-9 rounded-full bg-[#FFFFFF] border border-[#EAE6DF] flex items-center justify-center text-[#6B6760] hover:text-[#1A1918]"
            >
              <X className="w-4 h-4" />
            </button>

            <span className="text-[12.5px] font-semibold text-[#6B6760]">
              {step === 3
                ? 'Sesi Selesai'
                : `Materi ${currentIndex + 1} dari ${queueIds.length} · ${
                    step === 1 ? 'Uji Ingatan' : 'Bandingkan & Nilai'
                  }`}
            </span>

            <div className="hidden md:flex items-center gap-1.5 text-[11px] text-[#6B6760]">
              <Keyboard className="w-3.5 h-3.5" />
              <span>{step === 1 ? 'Ctrl+Enter' : step === 2 ? 'Tombol 1 · 2 · 3' : 'Selesai'}</span>
            </div>
            <div className="w-9 md:hidden" />
          </div>

          <div className="w-full h-1.5 rounded-full bg-[#EAE6DF] overflow-hidden">
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full rounded-full bg-[#4E7A51] transition-all duration-300"
            />
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {step === 1 && concept && (
            <div className="max-w-2xl mx-auto space-y-5 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11.5px] font-semibold text-[#6B6760] bg-[#FFFFFF] border border-[#EAE6DF] px-3 py-1 rounded-full">
                  {kitab?.name} · {concept.pembahasan}
                </span>
                {concept.stage === 'post_exam' && (
                  <span className="text-[11.5px] font-semibold text-[#4E7A51] bg-[#EDF5EE] px-3 py-1 rounded-full">
                    Pasca-Ujian
                  </span>
                )}
              </div>

              <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 sm:p-6 space-y-4">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6B6760]">
                  Tahap 1 · Blank-Slate Recall
                </div>
                <h2 className="text-[19px] sm:text-[21px] font-bold text-[#1A1918] leading-snug">
                  {concept.title}
                </h2>
                <p className="text-[14.5px] text-[#3B3935] leading-relaxed">
                  {prompt?.prompt_text || buildAutoRecallPrompt(concept.title)}
                </p>

                {concept.arabic_text && (
                  <div className="space-y-2.5 pt-2 border-t border-[#EAE6DF]">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setHideHarakat((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[#FAF8F5] border border-[#EAE6DF] text-[#1A1918]"
                      >
                        {hideHarakat ? (
                          <>
                            <Eye className="w-3.5 h-3.5 text-[#4E7A51]" />
                            Tampilkan Harakat
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5 text-[#6B6760]" />
                            Sembunyikan Harakat
                          </>
                        )}
                      </button>

                      {concept.translation_note && (
                        <button
                          type="button"
                          onClick={() => setShowTranslationHint((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[#FAF8F5] border border-[#EAE6DF] text-[#6B6760]"
                        >
                          {showTranslationHint ? 'Sembunyikan Terjemahan' : 'Intip Terjemahan'}
                        </button>
                      )}
                    </div>

                    <ArabicBlock text={concept.arabic_text} hideHarakat={hideHarakat} />

                    {showTranslationHint && concept.translation_note && (
                      <div className="ltr-isolated rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-4 py-3 text-[13px] text-[#59554F]">
                        {concept.translation_note}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-[12.5px] font-semibold text-[#1A1918]">
                  Tulis jawaban dari ingatanmu terlebih dahulu
                </label>
                <textarea
                  rows={4}
                  dir="auto"
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  placeholder="Jangan khawatir jika belum sempurna—memaksa otak memanggil ulang justru memperkuat memori..."
                  className="w-full rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 text-[14px] text-[#1A1918] leading-relaxed focus:outline-none focus:border-[#4E7A51]"
                />
              </div>

              <button
                onClick={() => setStep(2)}
                className="w-full py-3.5 px-5 rounded-2xl bg-[#2D4A2D] hover:bg-[#233B23] text-[#FAF8F5] font-semibold text-[14.5px] flex items-center justify-center gap-2 transition-colors"
              >
                <span>Buka Catatan &amp; Bandingkan</span>
                <ArrowRight className="w-4 h-4" />
                <span className="hidden md:inline-flex ml-2 px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-medium">
                  Ctrl+↵
                </span>
              </button>
            </div>
          )}

          {/* Stage 2: Side-by-Side 2-Column Comparison on md+ */}
          {step === 2 && concept && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5 items-start pb-4">
              {/* Left Column: User's Blank-Slate Recall + Feynman Prompt */}
              <div className="space-y-4">
                <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B6760]">
                    Jawaban Ingatanmu
                  </div>
                  <p dir="auto" className="text-[14px] text-[#353330] leading-relaxed whitespace-pre-wrap">
                    {userAnswer.trim() || '(Kamu melewati pengetikan jawaban awal)'}
                  </p>
                </div>

                <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B6760]">
                    Uji Feynman
                  </div>
                  <p className="text-[13px] font-semibold text-[#1A1918]">
                    Bisakah kamu menjelaskan konsep ini dengan bahasa sederhana?
                  </p>
                  {concept.feynman_note && (
                    <p className="text-[13px] text-[#6B6760] italic leading-relaxed">
                      “{concept.feynman_note}”
                    </p>
                  )}
                </div>

                {relatedLinks.length > 0 && (
                  <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4E7A51]">
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Jembatan Ilmu Terkait</span>
                    </div>
                    {relatedLinks.map((lnk) => (
                      <div
                        key={lnk.id}
                        className="rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] p-3 text-[12.5px] space-y-1"
                      >
                        <div className="font-semibold text-[#1A1918]">
                          {lnk.otherConcept?.title}{' '}
                          <span className="font-normal text-[#6B6760]">
                            ({lnk.otherKitab?.name})
                          </span>
                        </div>
                        <p className="text-[#59554F] leading-relaxed">{lnk.relation_note}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column: Core Summary + Full Harakat Arabic & Translation */}
              <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 space-y-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#4E7A51]">
                  Ringkasan Inti &amp; Verifikasi
                </div>

                <h3 className="text-[17px] font-bold text-[#1A1918] leading-snug">
                  {concept.title}
                </h3>

                {concept.arabic_text && (
                  <div className="space-y-2">
                    <ArabicBlock text={concept.arabic_text} hideHarakat={false} />
                    {concept.translation_note && (
                      <div className="ltr-isolated text-[13px] text-[#59554F] bg-[#FAF8F5] border border-[#EAE6DF] rounded-2xl px-4 py-3 leading-relaxed">
                        <span className="font-semibold text-[#1A1918]">Terjemahan: </span>
                        {concept.translation_note}
                      </div>
                    )}
                  </div>
                )}

                <p className="ltr-isolated text-[14px] text-[#1A1918] leading-relaxed">
                  {concept.core_summary}
                </p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="max-w-md mx-auto py-8 text-center space-y-5">
              <div className="w-16 h-16 rounded-full bg-[#EDF5EE] text-[#4E7A51] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-[22px] font-bold text-[#1A1918]">Sesi Ulasan Selesai</h2>
                <p className="text-[14px] text-[#6B6760] leading-relaxed">
                  Jadwal ulasan berikutnya telah dihitung otomatis sesuai tingkat penguasaanmu.
                </p>
              </div>

              <div className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-4 text-left space-y-2.5">
                {sessionResults.map((res, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-[13.5px] py-1.5 border-b last:border-b-0 border-[#EAE6DF]"
                  >
                    <span className="font-medium text-[#1A1918] truncate pr-3">{res.title}</span>
                    <RatingPill rating={res.rating} />
                  </div>
                ))}
              </div>

              <button
                onClick={onClose}
                className="w-full py-3.5 rounded-2xl bg-[#2D4A2D] hover:bg-[#233B23] text-[#FAF8F5] font-semibold text-[14.5px] transition-colors"
              >
                Kembali ke Beranda
              </button>
            </div>
          )}
        </div>

        {/* STICKY BOTTOM RATING DOCK (Always visible without scrolling) */}
        {step === 2 && concept && (
          <div className="shrink-0 bg-[#FFFFFF]/95 backdrop-blur-sm border-t border-[#EAE6DF] px-4 sm:px-6 pt-3 pb-5 space-y-2">
            <div className="text-[11.5px] font-semibold text-[#6B6760] text-center">
              Nilai ingatanmu (tanpa perlu scroll):
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                onClick={() => handleRate('blurry')}
                className="rounded-2xl bg-[#FCEEEB] border border-[#EED3CB] hover:bg-[#F6DFD9] active:scale-[0.98] py-3 px-2 text-center transition-all"
              >
                <div className="text-[12.5px] sm:text-[13.5px] font-bold text-[#B85443] leading-tight flex items-center justify-center gap-1.5">
                  <span>Masih Kabur</span>
                  <span className="hidden md:inline-flex px-1.5 py-0.5 rounded bg-[#B85443]/15 text-[10px]">
                    1
                  </span>
                </div>
                <div className="text-[11px] font-medium text-[#914336] mt-0.5">
                  {ratingPreviews.blurry} hr
                </div>
              </button>

              <button
                onClick={() => handleRate('partial')}
                className="rounded-2xl bg-[#FDF5E6] border border-[#EADBC2] hover:bg-[#F6E8CE] active:scale-[0.98] py-3 px-2 text-center transition-all"
              >
                <div className="text-[12.5px] sm:text-[13.5px] font-bold text-[#B87B28] leading-tight flex items-center justify-center gap-1.5">
                  <span>Paham Sebagian</span>
                  <span className="hidden md:inline-flex px-1.5 py-0.5 rounded bg-[#B87B28]/15 text-[10px]">
                    2
                  </span>
                </div>
                <div className="text-[11px] font-medium text-[#8E5F20] mt-0.5">
                  {ratingPreviews.partial} hr
                </div>
              </button>

              <button
                onClick={() => handleRate('strong')}
                className="rounded-2xl bg-[#EDF5EE] border border-[#CFE0D1] hover:bg-[#DDE9DF] active:scale-[0.98] py-3 px-2 text-center transition-all"
              >
                <div className="text-[12.5px] sm:text-[13.5px] font-bold text-[#4E7A51] leading-tight flex items-center justify-center gap-1.5">
                  <span>Melekat Kuat</span>
                  <span className="hidden md:inline-flex px-1.5 py-0.5 rounded bg-[#4E7A51]/15 text-[10px]">
                    3
                  </span>
                </div>
                <div className="text-[11px] font-medium text-[#3B5E42] mt-0.5">
                  {ratingPreviews.strong} hr
                </div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 12. MODAL: PROFIL & AKUN (CENTERED FLOATING DIALOG ON MD+)
// ============================================================================

function ProfileAccountModal({
  authUser,
  pendingCloudMigrationUser,
  isSyncing,
  localStats,
  onClose,
  onFinishLogin,
  onManualSync,
  onLogout,
  onExportJSON,
  onImportJSON,
  onLoadDemo,
  onClearAll
}) {
  const fileInputRef = useRef(null);

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [pendingUser, setPendingUser] = useState(pendingCloudMigrationUser || null);
  const [importFeedback, setImportFeedback] = useState(null);
  const [confirmingClear, setConfirmingClear] = useState(false);

  useEffect(() => {
    if (pendingCloudMigrationUser) {
      setPendingUser(pendingCloudMigrationUser);
    }
  }, [pendingCloudMigrationUser]);

  const beginLoginFlow = (profile) => {
    setAuthError('');
    if (localStats.concepts > 0) {
      setPendingUser(profile);
    } else {
      onFinishLogin(profile, 'merge');
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError('');
    if (isSupabaseConfigured && supabase) {
      try {
        setAuthLoading(true);
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: window.location.origin }
        });
        if (error) throw error;
      } catch (err) {
        setAuthError(err?.message || 'Gagal membuka login Google.');
        setAuthLoading(false);
      }
      return;
    }

    beginLoginFlow({
      id: generateUUID(),
      name: 'Ahmad Fauzan',
      email: 'ahmad.fauzan@gmail.com',
      initials: 'AF',
      provider: 'Google'
    });
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    const cleaned = emailInput.trim();
    if (!cleaned || !cleaned.includes('@')) {
      setAuthError('Masukkan alamat email yang valid.');
      return;
    }
    setAuthError('');

    if (isSupabaseConfigured && supabase) {
      try {
        setAuthLoading(true);
        const { error } = await supabase.auth.signInWithOtp({
          email: cleaned,
          options: { shouldCreateUser: true }
        });
        if (error) throw error;
        setOtpSent(true);
      } catch (err) {
        setAuthError(err?.message || 'Gagal mengirim kode OTP ke email.');
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    setOtpSent(true);
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const digits = otpInput.replace(/\D/g, '');
    if (digits.length !== 6) {
      setAuthError('Masukkan 6 digit kode verifikasi.');
      return;
    }
    setAuthError('');

    if (isSupabaseConfigured && supabase) {
      try {
        setAuthLoading(true);
        const { data: verifyData, error } = await supabase.auth.verifyOtp({
          email: emailInput.trim(),
          token: digits,
          type: 'email'
        });
        if (error) throw error;
        setOtpSent(false);
        setShowEmailForm(false);
        setOtpInput('');
        if (verifyData?.user) {
          beginLoginFlow(formatSupabaseUser(verifyData.user));
        }
      } catch (err) {
        setAuthError(err?.message || 'Kode OTP tidak valid atau sudah kedaluwarsa.');
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    const localPart = emailInput.split('@')[0] || 'Pembelajar';
    const formattedName = localPart
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
    const initials = formattedName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');

    setOtpSent(false);
    setShowEmailForm(false);
    setOtpInput('');
    beginLoginFlow({
      id: generateUUID(),
      name: formattedName,
      email: emailInput.trim(),
      initials: initials || 'RB',
      provider: 'Email OTP'
    });
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const result = onImportJSON(parsed);
        setImportFeedback(result);
      } catch (err) {
        setImportFeedback({
          ok: false,
          message: 'Berkas JSON rusak atau tidak dapat dibaca.'
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1A1918]/40 md:backdrop-blur-xs flex justify-center md:items-center md:p-6">
      <div className="w-full md:max-w-lg h-full md:h-auto md:max-h-[88vh] bg-[#FAF8F5] md:rounded-[32px] border border-[#EAE6DF] flex flex-col overflow-hidden">
        <div className="px-5 sm:px-6 py-4 bg-[#FFFFFF] border-b border-[#EAE6DF] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-[16px] font-bold text-[#1A1918]">Profil &amp; Akun</h2>
            <p className="text-[12px] text-[#6B6760]">
              Sinkronisasi cloud &amp; cadangan data lokal
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup Profil"
            className="w-9 h-9 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] flex items-center justify-center text-[#6B6760] hover:text-[#1A1918]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* Guest-to-User Migration Dialog */}
          {pendingUser && (
            <section className="rounded-3xl bg-[#E4F0D5] border border-[#C6D9B8] p-5 space-y-3.5">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-full bg-[#FFFFFF] text-[#4E7A51] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <div className="space-y-1">
                  <h3 className="text-[15px] font-bold text-[#1A1918]">
                    Gabungkan catatan lokal ke akun ini?
                  </h3>
                  <p className="text-[12.5px] text-[#3A543A] leading-relaxed">
                    Ditemukan <strong>{localStats.kitabs} kitab</strong>,{' '}
                    <strong>{localStats.concepts} konsep</strong>, dan{' '}
                    <strong>{localStats.links} jembatan ilmu</strong> di perangkat ini.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  onClick={() => {
                    onFinishLogin(pendingUser, 'merge');
                    setPendingUser(null);
                  }}
                  className="w-full py-3 rounded-2xl bg-[#2D4A2D] hover:bg-[#233B23] text-[#FAF8F5] text-[13.5px] font-semibold transition-colors"
                >
                  Gabungkan &amp; Sinkronkan
                </button>
                <button
                  onClick={() => {
                    onFinishLogin(pendingUser, 'fresh');
                    setPendingUser(null);
                  }}
                  className="w-full py-2.5 rounded-2xl bg-[#FFFFFF] border border-[#C6D9B8] text-[#1A1918] text-[13px] font-semibold"
                >
                  Mulai Kosong
                </button>
              </div>
            </section>
          )}

          {/* Guest Login Card */}
          {!authUser && !pendingUser && (
            <section className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] flex items-center justify-center text-[#6B6760] font-bold text-[14px] shrink-0">
                  TM
                </div>
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6B6760] bg-[#FAF8F5] border border-[#EAE6DF] px-2.5 py-0.5 rounded-full">
                    <CloudOff className="w-3 h-3" />
                    <span>Mode Tamu — Lokal</span>
                  </div>
                  <p className="text-[13px] text-[#59554F] leading-relaxed pt-0.5">
                    Catatan belajarmu tersimpan lokal tanpa wajib login. Masuk kapan saja jika
                    ingin menyinkronkan lintas perangkat.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  onClick={handleGoogleLogin}
                  disabled={authLoading}
                  className="w-full py-3 px-4 rounded-2xl bg-[#1A1918] hover:bg-[#2F2D2B] disabled:opacity-60 text-[#FAF8F5] text-[13.5px] font-semibold flex items-center justify-center gap-2.5 transition-colors"
                >
                  <span className="w-5 h-5 rounded-full bg-[#FFFFFF] text-[#1A1918] text-[12px] font-bold flex items-center justify-center">
                    G
                  </span>
                  <span>{authLoading ? 'Menghubungkan...' : 'Lanjutkan dengan Google'}</span>
                </button>

                <button
                  onClick={() => {
                    setShowEmailForm((v) => !v);
                    setAuthError('');
                  }}
                  className="w-full py-3 px-4 rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] hover:border-[#4E7A51] text-[#1A1918] text-[13.5px] font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Mail className="w-4 h-4 text-[#4E7A51]" />
                  <span>Masuk dengan Email (OTP 6 Digit)</span>
                </button>
              </div>

              <p className="text-[11px] text-[#8C877E] leading-relaxed">
                {isSupabaseConfigured
                  ? 'Terhubung langsung ke Supabase Auth & Cloud PostgreSQL.'
                  : 'Mode Lokal / Demo Pratinjau: variabel VITE_SUPABASE_URL belum terdeteksi, sehingga login berjalan sebagai simulasi lokal.'}
              </p>

              {showEmailForm && (
                <div className="pt-3 border-t border-[#EAE6DF] space-y-3">
                  {!otpSent ? (
                    <form onSubmit={handleSendOtp} className="space-y-2.5">
                      <label className="block text-[12px] font-semibold text-[#6B6760]">
                        Alamat Email
                      </label>
                      <input
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="nama@email.com"
                        className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-4 py-2.5 text-[13.5px] focus:outline-none focus:border-[#4E7A51]"
                      />
                      <button
                        type="submit"
                        disabled={authLoading}
                        className="w-full py-2.5 rounded-2xl bg-[#2D4A2D] disabled:opacity-60 text-[#FAF8F5] text-[13px] font-semibold"
                      >
                        {authLoading ? 'Mengirim kode...' : 'Kirim Kode 6 Digit'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="space-y-2.5">
                      <p className="text-[12px] text-[#4E7A51] bg-[#EDF5EE] rounded-2xl px-3.5 py-2.5">
                        {isSupabaseConfigured ? (
                          <>
                            Kode 6 digit telah dikirim ke <strong>{emailInput}</strong>. Periksa
                            kotak masuk atau folder spam.
                          </>
                        ) : (
                          <>
                            Simulasi kode dikirim ke <strong>{emailInput}</strong>. Masukkan 6
                            digit angka apa saja (mis. <strong>123456</strong>).
                          </>
                        )}
                      </p>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                        placeholder="000000"
                        className="w-full rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-4 py-2.5 text-center tracking-[0.35em] font-bold text-[16px] focus:outline-none focus:border-[#4E7A51]"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="flex-1 py-2.5 rounded-2xl bg-[#2D4A2D] disabled:opacity-60 text-[#FAF8F5] text-[13px] font-semibold"
                        >
                          {authLoading ? 'Memverifikasi...' : 'Verifikasi & Masuk'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setOtpInput('');
                          }}
                          className="px-3.5 py-2.5 rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] text-[12.5px] font-medium text-[#6B6760]"
                        >
                          Ubah Email
                        </button>
                      </div>
                    </form>
                  )}

                  {authError && (
                    <p className="text-[12px] text-[#B85443] font-medium">{authError}</p>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Logged-in Profile Card */}
          {authUser && !pendingUser && (
            <section className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="w-[52px] h-[52px] rounded-full bg-[#EDF5EE] border border-[#C6D9C7] flex items-center justify-center text-[#4E7A51] font-bold text-[17px] shrink-0">
                  {authUser.initials}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-[16px] font-bold text-[#1A1918] truncate">
                    {authUser.name}
                  </h3>
                  <p className="text-[12.5px] text-[#6B6760] truncate">{authUser.email}</p>
                  <span className="inline-flex items-center gap-1.5 mt-1 text-[11px] font-semibold text-[#4E7A51] bg-[#EDF5EE] px-2.5 py-0.5 rounded-full">
                    <Cloud className="w-3 h-3" />
                    {isSupabaseConfigured ? 'Tersinkron ke Supabase' : 'Tersinkron (Mode Lokal)'}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] px-4 py-3 flex items-center justify-between text-[12px]">
                <span className="text-[#6B6760]">Sinkronisasi terakhir</span>
                <span className="font-semibold text-[#1A1918]">{authUser.lastSyncedAt}</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={onManualSync}
                  disabled={isSyncing}
                  className="py-2.5 px-3 rounded-2xl bg-[#2D4A2D] hover:bg-[#233B23] text-[#FAF8F5] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Menyinkron...' : 'Sinkronkan'}</span>
                </button>
                <button
                  onClick={onLogout}
                  className="py-2.5 px-3 rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] hover:border-[#B85443] hover:text-[#B85443] text-[#1A1918] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar (Tamu)</span>
                </button>
              </div>
            </section>
          )}

          {/* Cadangan & Data Section */}
          <section className="rounded-3xl bg-[#FFFFFF] border border-[#EAE6DF] p-5 space-y-3.5">
            <div>
              <h3 className="text-[14.5px] font-bold text-[#1A1918]">Cadangan &amp; Data</h3>
              <p className="text-[12.5px] text-[#6B6760] mt-0.5 leading-relaxed">
                Ekspor/impor salinan penuh catatanmu dalam format JSON, muat data demo, atau mulai
                dari ruang kosong.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={onExportJSON}
                className="py-3 px-3 rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] hover:border-[#4E7A51] text-[#1A1918] text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4 text-[#4E7A51]" />
                <span>Ekspor JSON</span>
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                className="py-3 px-3 rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] hover:border-[#4E7A51] text-[#1A1918] text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Upload className="w-4 h-4 text-[#4E7A51]" />
                <span>Impor JSON</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {importFeedback && (
              <div
                className={`rounded-2xl px-3.5 py-2.5 text-[12.5px] font-medium ${
                  importFeedback.ok
                    ? 'bg-[#EDF5EE] text-[#4E7A51]'
                    : 'bg-[#FCEEEB] text-[#B85443]'
                }`}
              >
                {importFeedback.message}
              </div>
            )}

            <div className="pt-2 border-t border-[#EAE6DF] space-y-2.5">
              <button
                onClick={() => {
                  onLoadDemo();
                  setConfirmingClear(false);
                }}
                className="w-full py-2.5 px-4 rounded-2xl bg-[#EDF5EE] hover:bg-[#DCE9DD] text-[#2D4A2D] text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Database className="w-4 h-4" />
                <span>Muat Data Demo (Ilmu Syar&apos;i)</span>
              </button>

              {!confirmingClear ? (
                <button
                  onClick={() => setConfirmingClear(true)}
                  className="w-full py-2.5 px-4 rounded-2xl bg-[#FCEEEB] hover:bg-[#F6DFD9] text-[#B85443] text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Kosongkan Semua Data</span>
                </button>
              ) : (
                <div className="rounded-2xl bg-[#FCEEEB] border border-[#EED3CB] p-3.5 space-y-3">
                  <div className="flex items-start gap-2 text-[12.5px] text-[#914336]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Seluruh kitab, konsep, jembatan ilmu, dan riwayat ulasan di perangkat ini akan
                      dihapus. Pastikan kamu sudah mengekspor cadangan jika diperlukan.
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        onClearAll();
                        setConfirmingClear(false);
                      }}
                      className="flex-1 py-2 rounded-xl bg-[#B85443] text-[#FAF8F5] text-[12.5px] font-semibold"
                    >
                      Ya, Kosongkan
                    </button>
                    <button
                      onClick={() => setConfirmingClear(false)}
                      className="px-4 py-2 rounded-xl bg-[#FFFFFF] text-[#1A1918] text-[12.5px] font-semibold"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
