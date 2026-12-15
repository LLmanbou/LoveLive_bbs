import { initializeApp } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js";
import { getDatabase, ref, onValue, set, update, runTransaction } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-database.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-app-check.js";
import { getAuth, GoogleAuthProvider, signInWithCredential, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js";

const FIREBASE_CONFIG = {
    apiKey: "AIzaSyAZPVdKRc7GhNt7BXa3EKFZa2QE2PCqCv8",
    authDomain: "lovelivebbs-90ccf.firebaseapp.com",
    databaseURL: "https://lovelivebbs-90ccf-default-rtdb.firebaseio.com",
    projectId: "lovelivebbs-90ccf",
    storageBucket: "lovelivebbs-90ccf.firebasestorage.app",
    messagingSenderId: "519653772130",
    appId: "1:519653772130:web:9786ecdc11bfc4258d3a3b",
    measurementId: "G-X1WQFHC7LY"
};

const RECAPTCHA_ENTERPRISE_SITE_KEY = "6LdNlzQuAAAAALpxMezdmxuQBIrMx0E5ZJEHqJZm";

// ★ 管理者権限を与えるGoogleアカウントのメールアドレスを設定してください
const ADMIN_EMAILS = [
    "gakuinyarou@gmail.com"
];

let auth = null;
let isAdminMode = false;

const PER_PAGE = 10;
const MAX_NAME_LEN = 40;
const MAX_COMMENT_LEN = 2000;
const MAX_IMAGE_DATA_URL_LEN = 5800000;
const MAX_OSHI_BADGES = 2;
const POST_COOLDOWN_SEC = 10;
const REPORT_HIDE_THRESHOLD = 3;

const TRENDING_WINDOWS = [
    { hours: 24, label: '24時間' },
    { hours: 168, label: '7日間' },
    { hours: 720, label: '30日間' }
];

const LOCAL_STORAGE_KEY = 'lovelive_bbs_posts_v2';
const THEME_STORAGE_KEY = 'lovelive_bbs_theme_oshi_v1';
const PROFILE_STORAGE_KEY = 'lovelive_bbs_user_profile_v2';
const DRAFT_STORAGE_KEY = 'lovelive_bbs_draft_v1';
const LIKED_IDS_STORAGE_KEY = 'lovelive_bbs_liked_ids_v1';
const LIKED_KEYS_STORAGE_KEY = 'lovelive_bbs_liked_keys_v1';
const VOTED_POLLS_STORAGE_KEY = 'lovelive_bbs_voted_polls_v1';
const REPORTED_IDS_STORAGE_KEY = 'lovelive_bbs_reported_ids_v1';
const LAST_SEEN_ID_STORAGE_KEY = 'lovelive_bbs_last_seen_id_v1';
const DARK_MODE_STORAGE_KEY = 'lovelive_bbs_dark_mode_v1';
const COOLDOWN_STORAGE_KEY = 'lovelive_bbs_last_post_ts_v1';
const BOOKMARK_KEYS_STORAGE_KEY = 'lovelive_bbs_bookmark_keys_v1';
const BOOKMARK_IDS_STORAGE_KEY = 'lovelive_bbs_bookmark_ids_v1';
const EVENT_ATTEND_STORAGE_KEY = 'lovelive_bbs_event_attend_v1';
const NOTIFY_ENABLED_STORAGE_KEY = 'lovelive_bbs_notify_enabled_v1';


// 🎤 全シリーズ対応 ライブ・イベントカウントダウン設定
// group: 'all' | 'muse' | 'aqours' | 'niji' | 'liella' | 'hasu' | 'musical' | 'ikizulive' | 'other'
const UPCOMING_EVENTS = [
    // { name: "μ's 関連イベント", date: '2026-12-15', group: 'muse', tag: 'ライブ感想', url: 'https://www.lovelive-anime.jp/' },
    // { name: 'Aqours 関連イベント', date: '2026-12-20', group: 'aqours', tag: 'ライブ感想', url: 'https://www.lovelive-anime.jp/uranohoshi/' },
    // { name: '虹ヶ咲 関連イベント', date: '2026-12-26', group: 'niji', tag: 'ライブ感想', url: 'https://www.lovelive-anime.jp/nijigasaki/' },
    // { name: 'Liella! 関連イベント', date: '2027-01-10', group: 'liella', tag: 'ライブ感想', url: 'https://www.lovelive-anime.jp/yuigaoka/' },
    // { name: '蓮ノ空 関連イベント', date: '2027-01-18', group: 'hasu', tag: 'ライブ感想', url: 'https://www.lovelive-anime.jp/hasunosora/' },
    // { name: 'スクールアイドルミュージカル 公演', date: '2027-02-01', group: 'musical', tag: 'ライブ感想', url: 'https://www.lovelive-anime.jp/musical/' },
    // { name: 'イキヅライブ！ 関連イベント', date: '2027-02-14', group: 'ikizulive', tag: '雑談・質問', url: 'https://www.lovelive-anime.jp/' }
];

// GitHub Actions 等で自動生成した events.json を読み込むURL（ファイル配置後に './events.json' を設定）
const EVENTS_JSON_URL = './events.json';
let dynamicUpcomingEvents = [];
let selectedEventGroups = new Set(); // 空なら全シリーズ対象、1つ以上入っていれば選択グループのみ対象

const CATEGORIES = {
    all: 'すべて',
    muse: "μ's",
    aqours: 'Aqours',
    niji: '虹ヶ咲',
    liella: 'Liella!',
    hasu: '蓮ノ空',
    musical: 'スクールアイドルミュージカル',
    ikizulive: 'イキヅライブ！',
    other: 'その他・シリーズ横断'
};

const PRESET_TAGS = [
    'ライブ感想', '楽曲語り', '聖地巡礼', 'グッズ紹介', 'アニメ・ストーリー',
    'リンクラ', 'スクフェス', '生誕祭', '新規歓迎', 'イラスト・創作', '雑談・質問'
];

// 🎲 話題ガチャ（20種類・連続かぶり防止対応）
const TOPIC_GACHA_ITEMS = [
    { text: '初めて聴いて衝撃を受けたラブライブ！楽曲は？', tag: '楽曲語り' },
    { text: '現地・配信で一番涙腺にきたライブの名シーンを語ろう！', tag: 'ライブ感想' },
    { text: '推しの「ここが一番尊い！」と思う瞬間やセリフは？', tag: '雑談・質問' },
    { text: '今まで行った聖地巡礼で一番思い出に残っている場所は？', tag: '聖地巡礼' },
    { text: '作業用・通学通勤中にリピートしている神曲プレイリスト！', tag: '楽曲語り' },
    { text: 'お気に入りのグッズ・寝そべり・アクスタの飾り方紹介！', tag: 'グッズ紹介' },
    { text: 'シリーズ横断で夢のコラボユニットを組むなら誰と誰？', tag: '雑談・質問' },
    { text: 'アニメ・ストーリーで何回見返しても熱い神回といえば？', tag: 'アニメ・ストーリー' },
    { text: 'ライブ前に必ず聴いてテンションを上げる1曲は？', tag: 'ライブ感想' },
    { text: 'イントロが流れた瞬間に優勝を確信する神曲といえば？', tag: '楽曲語り' },
    { text: '今の推しを好きになった一番のきっかけ・沼落ちエピソード！', tag: '雑談・質問' },
    { text: '聖地巡礼で食べて美味しかったコラボフード・地元グルメは？', tag: '聖地巡礼' },
    { text: 'ライブ遠征・現地参戦のとき必ず持っていく必需品グッズ！', tag: 'グッズ紹介' },
    { text: '一番好きな衣装デザイン・ステージ衣装を語ろう！', tag: 'イラスト・創作' },
    { text: 'ラブライブ！をまだ見たことがない友達に最初におすすめするなら？', tag: '新規歓迎' },
    { text: 'リンクラ・音ゲーで一番やり込んだ思い出のイベントやカード！', tag: 'リンクラ' },
    { text: 'ユニット曲の中で一番リピートしている隠れた名曲は？', tag: '楽曲語り' },
    { text: '劇中のライバルユニット・サブキャラクターで好きなキャラは？', tag: 'アニメ・ストーリー' },
    { text: '推しカラーの小物や普段使いアイテム、どんなの持ってる？', tag: 'グッズ紹介' },
    { text: 'これからのライブ・イベントで一番楽しみにしていること！', tag: 'ライブ感想' }
];
let latestGachaTopic = null;
let recentGachaIndices = [];



const GROUP_THEMES = {
    group_muse: { name: "μ's", shortName: "μ's", bg: '#ff1493', color: '#ffffff' },
    group_aqours: { name: 'Aqours', shortName: 'Aqours', bg: '#00bfff', color: '#ffffff' },
    group_niji: { name: '虹ヶ咲', shortName: '虹ヶ咲', bg: '#ffd700', color: '#333333' },
    group_liella: { name: 'Liella!', shortName: 'Liella!', bg: '#9932cc', color: '#ffffff' },
    group_hasu: { name: '蓮ノ空', shortName: '蓮ノ空', bg: '#ffc0cb', color: '#ffffff' },
    group_musical: { name: 'スクールアイドルミュージカル', shortName: 'ミュージカル', bg: '#ff0000', color: '#ffffff' },
    group_ikizulive: { name: 'イキヅライブ！', shortName: 'イキヅライブ', bg: '#ff5500', color: '#ffffff' }
};

const GROUP_MEMBER_ORDER = [
    { label: "μ's", keys: ['honoka', 'eli', 'kotori', 'umi', 'rin', 'maki', 'nozomi', 'hanayo', 'nico'] },
    { label: 'Aqours', keys: ['chika', 'riko', 'kanan', 'dia', 'you', 'yoshiko', 'hanamaru', 'mari', 'ruby'] },
    { label: '虹ヶ咲', keys: ['ayumu', 'kasumi', 'shizuku', 'karin', 'ai', 'kanata', 'setsuna', 'emma', 'rina', 'shioriko', 'mia', 'lanzhu', 'yu'] },
    { label: 'Liella!', keys: ['kanon', 'keke', 'chisato', 'sumire', 'ren', 'kinako', 'mei', 'shiki', 'natsumi', 'wien', 'tomari'] },
    { label: '蓮ノ空', keys: ['kaho', 'sayaka', 'kozue', 'tsuzuri', 'rurino', 'megumi', 'ginko', 'kosuzu', 'hime', 'ceras', 'izumi', 'maika', 'aoi', 'mion'] },
    { label: 'スクールアイドルミュージカル', keys: ['rurika', 'yuzuha', 'yukino', 'hikaru', 'maya', 'anzu', 'misuzu', 'toa', 'rena', 'sayaka_m'] },
    { label: 'イキヅライブ！', keys: ['polka', 'mai', 'akira', 'hanabi', 'miracle', 'noriko', 'yukuri', 'aurora', 'midori', 'shion'] }
];

// 🎨 メンバーカラー（総合）統一＋誕生日データ（MM-DD）
const MEMBERS = {
    none: { name: '指定なし（箱推し・全体）', bg: '#eeeeee', color: '#333333', group: 'all', badgeLabel: '指定なし' },
    box_muse: { name: "μ's 箱推し", bg: '#e4007f', color: '#ffffff', group: 'muse', isGroup: true, badgeLabel: "μ's箱推し" },
    box_aqours: { name: 'Aqours 箱推し', bg: '#00a0e9', color: '#ffffff', group: 'aqours', isGroup: true, badgeLabel: 'Aqours箱推し' },
    box_niji: { name: '虹ヶ咲 箱推し', bg: '#f8b62d', color: '#333333', group: 'niji', isGroup: true, badgeLabel: '虹ヶ咲箱推し' },
    box_liella: { name: 'Liella! 箱推し', bg: '#a857a8', color: '#ffffff', group: 'liella', isGroup: true, badgeLabel: 'Liella!箱推し' },
    box_hasu: { name: '蓮ノ空 箱推し', bg: '#e85298', color: '#ffffff', group: 'hasu', isGroup: true, badgeLabel: '蓮ノ空箱推し' },
    box_musical: { name: 'ミュージカル 箱推し', bg: '#d81f35', color: '#ffffff', group: 'musical', isGroup: true, badgeLabel: 'ミュージカル箱推し' },
    box_ikizulive: { name: 'イキヅライブ！ 箱推し', bg: '#1e90ff', color: '#ffffff', group: 'ikizulive', isGroup: true, badgeLabel: 'イキヅライブ箱推し' },

    honoka: { name: '高坂 穂乃果', bg: '#F38500', color: '#ffffff', group: 'muse', bday: '08-03' },
    eli: { name: '絢瀬 絵里', bg: '#7AEEFF', color: '#333333', group: 'muse', bday: '10-21' },
    kotori: { name: '南 ことり', bg: '#CEBFBF', color: '#333333', group: 'muse', bday: '09-12' },
    umi: { name: '園田 海未', bg: '#1769FF', color: '#ffffff', group: 'muse', bday: '03-15' },
    rin: { name: '星空 凛', bg: '#FFF832', color: '#333333', group: 'muse', bday: '11-01' },
    maki: { name: '西木野 真姫', bg: '#FF503E', color: '#ffffff', group: 'muse', bday: '04-19' },
    nozomi: { name: '東條 希', bg: '#C455F6', color: '#ffffff', group: 'muse', bday: '06-09' },
    hanayo: { name: '小泉 花陽', bg: '#6AE673', color: '#333333', group: 'muse', bday: '01-17' },
    nico: { name: '矢澤 にこ', bg: '#FF4F91', color: '#ffffff', group: 'muse', bday: '07-22' },

    chika: { name: '高海 千歌', bg: '#FF9547', color: '#333333', group: 'aqours', bday: '08-01' },
    riko: { name: '桜内 梨子', bg: '#FF9EAC', color: '#333333', group: 'aqours', bday: '09-19' },
    kanan: { name: '松浦 果南', bg: '#27C1B7', color: '#ffffff', group: 'aqours', bday: '02-10' },
    dia: { name: '黒澤 ダイヤ', bg: '#DB0839', color: '#ffffff', group: 'aqours', bday: '01-01' },
    you: { name: '渡辺 曜', bg: '#66C0FF', color: '#333333', group: 'aqours', bday: '04-17' },
    yoshiko: { name: '津島 善子', bg: '#C1CAD4', color: '#333333', group: 'aqours', bday: '07-13' },
    hanamaru: { name: '国木田 花丸', bg: '#FFD010', color: '#333333', group: 'aqours', bday: '03-04' },
    mari: { name: '小原 鞠莉', bg: '#C252C6', color: '#ffffff', group: 'aqours', bday: '06-13' },
    ruby: { name: '黒澤 ルビィ', bg: '#FF6FBE', color: '#ffffff', group: 'aqours', bday: '09-21' },

    ayumu: { name: '上原 歩夢', bg: '#ED7D95', color: '#ffffff', group: 'niji', bday: '03-01' },
    kasumi: { name: '中須 かすみ', bg: '#E7D600', color: '#333333', group: 'niji', bday: '01-23' },
    shizuku: { name: '桜坂 しずく', bg: '#01B7ED', color: '#ffffff', group: 'niji', bday: '04-03' },
    karin: { name: '朝香 果林', bg: '#485EC6', color: '#ffffff', group: 'niji', bday: '06-29' },
    ai: { name: '宮下 愛', bg: '#FF5800', color: '#ffffff', group: 'niji', bday: '05-30' },
    kanata: { name: '近江 彼方', bg: '#A664A0', color: '#ffffff', group: 'niji', bday: '12-16' },
    setsuna: { name: '優木 せつ菜', bg: '#D81C2F', color: '#ffffff', group: 'niji', bday: '08-08' },
    emma: { name: 'エマ・ヴェルデ', bg: '#84C36E', color: '#333333', group: 'niji', bday: '02-05' },
    rina: { name: '天王寺 璃奈', bg: '#9CA5B9', color: '#ffffff', group: 'niji', bday: '11-13' },
    shioriko: { name: '三船 栞子', bg: '#37B484', color: '#ffffff', group: 'niji', bday: '10-05' },
    mia: { name: 'ミア・テイラー', bg: '#A99E98', color: '#ffffff', group: 'niji', bday: '12-06' },
    lanzhu: { name: '鐘 嵐珠', bg: '#F8C8C4', color: '#333333', group: 'niji', bday: '02-15' },
    yu: { name: '高咲 侑', bg: '#1D1D1D', color: '#ffffff', group: 'niji' },

    kanon: { name: '澁谷 かのん', bg: '#FF7F27', color: '#ffffff', group: 'liella', bday: '05-01' },
    keke: { name: '唐 可可', bg: '#A0FFF9', color: '#333333', group: 'liella', bday: '07-17' },
    chisato: { name: '嵐 千砂都', bg: '#FF6E90', color: '#ffffff', group: 'liella', bday: '02-25' },
    sumire: { name: '平安名 すみれ', bg: '#74F466', color: '#333333', group: 'liella', bday: '09-28' },
    ren: { name: '葉月 恋', bg: '#0000A0', color: '#ffffff', group: 'liella', bday: '11-24' },
    kinako: { name: '桜小路 きな子', bg: '#FFF442', color: '#333333', group: 'liella', bday: '04-10' },
    mei: { name: '米女 メイ', bg: '#FF3535', color: '#ffffff', group: 'liella', bday: '10-29' },
    shiki: { name: '若菜 四季', bg: '#B2FFDD', color: '#333333', group: 'liella', bday: '06-17' },
    natsumi: { name: '鬼塚 夏美', bg: '#FF51C4', color: '#ffffff', group: 'liella', bday: '08-07' },
    wien: { name: 'ウィーン・マルガレーテ', bg: '#E49DFD', color: '#333333', group: 'liella', bday: '01-20' },
    tomari: { name: '鬼塚 冬毬', bg: '#76DDDF', color: '#333333', group: 'liella', bday: '12-28' },

    kaho: { name: '日野下 花帆', bg: '#F8B500', color: '#ffffff', group: 'hasu', bday: '05-22' },
    sayaka: { name: '村野 さやか', bg: '#5383C3', color: '#ffffff', group: 'hasu', bday: '01-13' },
    kozue: { name: '乙宗 梢', bg: '#68BE8D', color: '#ffffff', group: 'hasu', bday: '06-15' },
    tsuzuri: { name: '夕霧 綴理', bg: '#BA2636', color: '#ffffff', group: 'hasu', bday: '11-17' },
    rurino: { name: '大沢 瑠璃乃', bg: '#E7609E', color: '#ffffff', group: 'hasu', bday: '08-31' },
    megumi: { name: '藤島 慈', bg: '#C8C2C6', color: '#333333', group: 'hasu', bday: '12-20' },
    ginko: { name: '百生 吟子', bg: '#A2D7DD', color: '#333333', group: 'hasu', bday: '10-20' },
    kosuzu: { name: '徒町 小鈴', bg: '#FAD764', color: '#333333', group: 'hasu', bday: '02-28' },
    hime: { name: '安養寺 姫芽', bg: '#9D8DE2', color: '#ffffff', group: 'hasu', bday: '09-24' },
    ceras: { name: 'セラス 柳田 リリエンフェルト', bg: '#F56455', color: '#ffffff', group: 'hasu', bday: '03-10' },
    izumi: { name: '桂城 泉', bg: '#1EBECD', color: '#ffffff', group: 'hasu', bday: '07-08' },
    maika: { name: 'マイカ', bg: '#FF9900', color: '#ffffff', group: 'hasu' },
    aoi: { name: '葵', bg: '#EEFBC3', color: '#333333', group: 'hasu' },
    mion: { name: 'みおん', bg: '#6461BF', color: '#ffffff', group: 'hasu' },

    rurika: { name: '椿 ルリカ', bg: '#73B8E2', color: '#333333', group: 'musical' },
    yuzuha: { name: '皇 ユズハ', bg: '#EFEFEF', color: '#333333', group: 'musical' },
    yukino: { name: '北条 ユキノ', bg: '#F58220', color: '#ffffff', group: 'musical' },
    hikaru: { name: '天草 ヒカル', bg: '#3C6854', color: '#ffffff', group: 'musical' },
    maya: { name: '三笠 マーヤ', bg: '#E48898', color: '#333333', group: 'musical' },
    anzu: { name: '滝沢 アンズ', bg: '#D81F35', color: '#ffffff', group: 'musical' },
    misuzu: { name: '若槻 ミスズ', bg: '#004C71', color: '#ffffff', group: 'musical' },
    toa: { name: '来栖 トア', bg: '#FF8C90', color: '#333333', group: 'musical' },
    rena: { name: '鈴賀 レナ', bg: '#ABC900', color: '#333333', group: 'musical' },
    sayaka_m: { name: '晴風 サヤカ', bg: '#FFEE50', color: '#333333', group: 'musical' },

    polka: { name: '高橋 ポルカ', bg: '#FFFF66', color: '#333333', group: 'ikizulive', bday: '08-18' },
    mai: { name: '麻布 麻衣', bg: '#4D93D9', color: '#ffffff', group: 'ikizulive', bday: '02-14' },
    akira: { name: '五桐 玲', bg: '#B5E6A2', color: '#333333', group: 'ikizulive', bday: '07-09' },
    hanabi: { name: '駒形 花火', bg: '#FF4747', color: '#ffffff', group: 'ikizulive', bday: '06-11' },
    miracle: { name: '金澤 奇跡', bg: '#FFB6C1', color: '#333333', group: 'ikizulive', bday: '03-02' },
    noriko: { name: '調布 のりこ', bg: '#CC66FF', color: '#ffffff', group: 'ikizulive', bday: '04-04' },
    yukuri: { name: '春宮 ゆくり', bg: '#C0E6F5', color: '#333333', group: 'ikizulive', bday: '09-22' },
    aurora: { name: '此花 輝夜', bg: '#FF5B9D', color: '#ffffff', group: 'ikizulive', bday: '01-03' },
    midori: { name: '山田 真緑', bg: '#3FBF7F', color: '#ffffff', group: 'ikizulive', bday: '05-07' },
    shion: { name: '佐々木 翔音', bg: '#F2F2F2', color: '#333333', group: 'ikizulive', bday: '11-11' }
};

const NG_WORDS = [
    '死ね', 'しね', '殺す', 'ころす', '消えろ', 'キモい', 'きもい', 'バカすぎ', '馬鹿すぎ', 'アホすぎ',
    'クズすぎ', 'ゴミすぎ', 'カスすぎ', 'ブスすぎ', 'デブ', 'ガイジ', '池沼', '障害者',
    'チケット転売', '高額転売', 'LINE追加', '副業紹介', '稼げる副業', '投資詐欺', 'オンラインカジノ'
];

const SAFE_WORDS = [
    'ラブライブスーパースター', 'ラブライブサンシャイン', 'ラブライブ',
    'スクールアイドルフェスティバル', 'スクフェス', 'スクスタ', 'リンクラ',
    'スクールアイドルミュージカル', 'イキヅライブ', 'lovelive', 'bluebird',
    '虹ヶ咲学園スクールアイドル同好会', '蓮ノ空女学院スクールアイドルクラブ',
    'ライブステージ', 'ライブビューイング',
    'printemps', 'lilywhite', 'bibi', 'arise', 'cyaron', 'azalea', 'guiltykiss', 'saintsnow',
    'diverdiva', 'azuna', 'qu4rtz', 'r3birth', 'catchu', 'kaleidoscore', '5yncri5e', 'sunnypassion',
    'スリーズブーケ', 'dollchestra', 'ドルケストラ', 'みらくらぱーく', 'edelnote',
    '高坂穂乃果', '穂乃果', 'ほのか', '高坂雪穂', '雪穂', 'ゆきほ',
    '絢瀬絵里', '絵里', 'えり', 'えりち', '絢瀬亜里沙', '亜里沙', 'ありさ',
    '南ことり', 'ことり', '南日和子', '園田海未', '海未', 'うみ', '星空凛', '凛', 'りん',
    '西木野真姫', '真姫', 'まき', '東條希', '希', 'のぞみ', 'のんたん',
    '小泉花陽', '花陽', 'はなよ', 'かよちん', '矢澤にこ', 'にこ', 'にっこにー', '矢澤こころ', '矢澤ここあ', '矢澤虎太郎',
    '綺羅ツバサ', 'ツバサ', '統堂英玲奈', '英玲奈', '優木あんじゅ', 'あんじゅ', 'ヒデコ', 'フミコ', 'ミカ', 'アルパカ',
    '高海千歌', '千歌', 'ちか', '高海志満', '高海美渡', '桜内梨子', '梨子', 'りこ', 'りこっち',
    '松浦果南', '果南', 'かなん', '黒澤ダイヤ', 'ダイヤ', 'だいや', '渡辺曜', '曜', 'よう', '渡辺月',
    '津島善子', '善子', 'よしこ', 'ヨハネ', '国木田花丸', '花丸', 'はなまる', 'ずら丸',
    '小原鞠莉', '鞠莉', 'まり', '黒澤ルビィ', 'ルビィ', 'るびぃ', '鹿角聖良', '聖良', 'せいら', '鹿角理亞', '理亞', 'りあ',
    'よしみ', 'いつき', 'むつ', 'しいたけ', 'うちっちー',
    '上原歩夢', '歩夢', 'あゆむ', 'あゆぴょん', '中須かすみ', 'なかすかすみ', 'かすみ', 'かすみん',
    '桜坂しずく', 'しずく', '朝香果林', '果林', 'かりん', '宮下愛', 'あい', '愛さん',
    '近江彼方', '彼方', 'かなた', '近江遥', '遥', 'はるか', '優木せつ菜', 'せつ菜', 'せつな', '中川菜々', '菜々',
    'エマヴェルデ', 'エマ', '天王寺璃奈', '璃奈', 'りな', 'りなりー', '三船栞子', '栞子', 'しおりこ', '三船薫子', '薫子',
    'ミアテイラー', 'ミア', '鐘嵐珠', '嵐珠', 'ランジュ', 'らんじゅ', '高咲侑', 'ゆう', 'はんぺん', 'サスケ',
    '澁谷かのん', '渋谷かのん', 'かのん', '澁谷ありあ', 'ありあ', '唐可可', '可可', 'クゥクゥ', 'くぅくぅ',
    '嵐千砂都', '千砂都', 'ちさと', 'ちぃちゃん', '平安名すみれ', 'すみれ', '葉月恋', 'れん', '葉月花',
    '桜小路きな子', 'きな子', 'きなこ', '米女メイ', 'メイ', '若菜四季', '四季', 'しき',
    '鬼塚夏美', '夏美', 'なつみ', 'オニナッツ', 'ウィーンマルガレーテ', 'マルガレーテ', '鬼塚冬毬', '冬毬', 'とまり',
    '柊摩央', '摩央', 'まお', '聖澤悠奈', '悠奈', 'ゆうな', 'マンマル', 'チビ',
    '日野下花帆', '花帆', 'かほ', '村野さやか', 'さやか', 'さや', '乙宗梢', '梢', 'こずえ',
    '夕霧綴理', '綴理', 'つづり', '大沢瑠璃乃', '瑠璃乃', 'るりの', 'るりちゃん',
    '藤島慈', 'めぐみ', 'めぐちゃん', '百生吟子', '吟子', 'ぎんこ', '徒町小鈴', '小鈴', 'こすず',
    '安養寺姫芽', '姫芽', 'ひめ', 'セラス柳田リリエンフェルト', 'セラス', '桂城泉', 'いずみ', '大賀美沙知', '沙知', 'さち',
    'マイカ', '葵', 'あおい', 'みおん',
    '椿ルリカ', 'ルリカ', '皇ユズハ', 'ユズハ', '北条ユキノ', 'ユキノ', '天草ヒカル', 'ヒカル',
    '三笠マーヤ', 'マーヤ', '滝沢アンズ', 'アンズ', '若槻ミスズ', 'ミスズ', '来栖トア', 'トア',
    '鈴賀レナ', 'レナ', '晴風サヤカ', 'サヤカ', '椿マドカ', 'マドカ', '皇ユリカ', 'ユリカ',
    '高橋ポルカ', 'ポルカ', '麻布麻衣', '麻衣', '五桐玲', '駒形花火', '花火',
    '金澤奇跡', '奇跡', '調布のりこ', 'のりこ', '春宮ゆくり', 'ゆくり', '此花輝夜', '輝夜',
    '山田真緑', '真緑', '佐々木翔音', '翔音',
    'ドライブスルー', 'バカンス', 'サーカス', 'フォーカス', 'シネマ', '人ごみ', 'いきごみ', 'ほしくず'
];

function normalizeForNgCheck(str) {
    return String(str ?? '').normalize('NFKC').toLowerCase().replace(/[\s\u3000・。、．,.!！?？\-_―ー~～]+/g, '');
}

const NORMALIZED_SAFE_WORDS = [...new Set([
    ...SAFE_WORDS,
    ...Object.values(MEMBERS).map(m => m.name)
].map(w => normalizeForNgCheck(w)).filter(Boolean))].sort((a, b) => b.length - a.length);

function findMatchedNgWord(...texts) {
    let combined = texts.map(t => normalizeForNgCheck(t)).join('\n');
    for (const normSafe of NORMALIZED_SAFE_WORDS) {
        if (combined.includes(normSafe)) combined = combined.split(normSafe).join('□');
    }
    for (const word of NG_WORDS) {
        const normWord = normalizeForNgCheck(word);
        if (normWord && combined.includes(normWord)) return word;
    }
    return null;
}

function loadIdSet(storageKey) {
    try {
        const raw = localStorage.getItem(storageKey);
        const arr = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(arr) ? arr.map(Number) : []);
    } catch (e) { return new Set(); }
}

function saveIdSet(storageKey, setObj) {
    try { localStorage.setItem(storageKey, JSON.stringify([...setObj])); } catch (e) {}
}

function loadStringSet(storageKey) {
    try {
        const raw = localStorage.getItem(storageKey);
        const arr = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(arr) ? arr.map(String) : []);
    } catch (e) { return new Set(); }
}

function saveStringSet(storageKey, setObj) {
    try { localStorage.setItem(storageKey, JSON.stringify([...setObj])); } catch (e) {}
}

function loadVotedPollsMap() {
    try {
        const raw = localStorage.getItem(VOTED_POLLS_STORAGE_KEY);
        const obj = raw ? JSON.parse(raw) : {};
        return (obj && typeof obj === 'object') ? obj : {};
    } catch (e) { return {}; }
}

function saveVotedPollsMap(mapObj) {
    try { localStorage.setItem(VOTED_POLLS_STORAGE_KEY, JSON.stringify(mapObj)); } catch (e) {}
}

let likedKeysSet = loadStringSet(LIKED_KEYS_STORAGE_KEY);
let bookmarkKeysSet = loadStringSet(BOOKMARK_KEYS_STORAGE_KEY);
let votedPollsMap = loadVotedPollsMap();

function getPostUniqueKey(post) {
    if (!post) return '';
    const baseDate = String(post.date || '').replace(/\s*\(編集済\)\s*$/, '').trim();
    const author = String(post.name || '').trim();
    const headComment = String(post.comment || '').trim().slice(0, 40);
    return `${baseDate}::${author}::${headComment}`;
}

function isPostLiked(post) {
    if (!post) return false;
    const key = getPostUniqueKey(post);
    return (key && likedKeysSet.has(key)) || state.likedIds.has(Number(post.id));
}

function isPostBookmarked(post) {
    if (!post) return false;
    const key = getPostUniqueKey(post);
    return (key && bookmarkKeysSet.has(key)) || state.bookmarkedIds.has(Number(post.id));
}

function toggleBookmark(id) {
    const numId = Number(id);
    if (!Number.isFinite(numId)) return;
    const target = postsCache.find(p => Number(p.id) === numId);
    const uniqueKey = target ? getPostUniqueKey(target) : '';
    const alreadySaved = target ? isPostBookmarked(target) : state.bookmarkedIds.has(numId);

    if (alreadySaved) {
        state.bookmarkedIds.delete(numId);
        if (uniqueKey) bookmarkKeysSet.delete(uniqueKey);
        showMessage(`🔖 投稿 No.${numId} のブックマークを解除しました。`);
    } else {
        state.bookmarkedIds.add(numId);
        if (uniqueKey) bookmarkKeysSet.add(uniqueKey);
        showMessage(`🔖 投稿 No.${numId} をブックマークに保存しました！`);
    }
    saveIdSet(BOOKMARK_IDS_STORAGE_KEY, state.bookmarkedIds);
    saveStringSet(BOOKMARK_KEYS_STORAGE_KEY, bookmarkKeysSet);
    render();
}

function loadLastSeenId() {
    try { return Number(localStorage.getItem(LAST_SEEN_ID_STORAGE_KEY) || 0); } catch (e) { return 0; }
}

function saveLastSeenId(maxId) {
    try { localStorage.setItem(LAST_SEEN_ID_STORAGE_KEY, String(Math.max(0, Number(maxId) || 0))); } catch (e) {}
}

let db = null;
let useFirebase = false;
let postsCache = [];
let cooldownTimerId = null;
let initialLastSeenId = loadLastSeenId();
let hasRecordedInitialSeen = false;

let state = {
    cat: 'all',
    sortBy: 'newest',
    trendingHours: 168,
    q: '',
    oshi: 'all',
    tag: 'all',
    hideSpoiler: false,
    onlyImage: false,
    showStats: false,
    page: 1,
    selectedImageDataUrl: null,
    selectedOshis: [],
    selectedTags: [],
    likedIds: loadIdSet(LIKED_IDS_STORAGE_KEY),
    bookmarkedIds: loadIdSet(BOOKMARK_IDS_STORAGE_KEY),
    reportedIds: loadIdSet(REPORTED_IDS_STORAGE_KEY),
    expandedReplyIds: new Set()
};

function sanitizeHttpUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return '';
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.toString();
    } catch (e) {}
    return '';
}

function escapeRegExp(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightText(text, query) {
    const escaped = escapeHtml(text);
    const trimmed = String(query || '').trim();
    if (!trimmed) return escaped;
    const tokens = [...new Set(trimmed.split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length);
    if (tokens.length === 0) return escaped;
    const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
    return escaped.replace(pattern, '<mark class="search-hl">$1</mark>');
}

function linkifyAndHighlight(plainText, query) {
    const urlRegex = /(https?:\/\/[^\s<>"']+)/g;
    const segments = String(plainText ?? '').split(urlRegex);
    return segments.map(seg => {
        if (/^https?:\/\//.test(seg)) {
            const safeHref = sanitizeHttpUrl(seg);
            if (safeHref) {
                return `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" class="auto-link">${escapeHtml(seg)}</a>`;
            }
        }
        return highlightText(seg, query);
    }).join('');
}

// 🔥 直近急上昇スコア計算＆期間切り替え
function parsePostDateMs(dateStr) {
    if (!dateStr) return 0;
    const clean = String(dateStr).replace(/\s*\(編集済\)\s*$/, '').trim();
    const m = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/);
    if (!m) return 0;
    return new Date(
        Number(m[1]),
        Number(m[2]) - 1,
        Number(m[3]),
        Number(m[4]),
        Number(m[5]),
        Number(m[6] || 0)
    ).getTime();
}

function calcTrendingScore(post, repliesMap, windowHours = 168, nowMs = Date.now()) {
    const likes = Math.max(0, Number(post.likes) || 0);
    const replyCount = (repliesMap.get(Number(post.id)) || []).length;
    const pollVotes = (post.poll && Array.isArray(post.poll.options))
        ? post.poll.options.reduce((sum, opt) => sum + (Number(opt.votes) || 0), 0)
        : 0;

    const rawEngagement = (likes * 2) + (replyCount * 3) + pollVotes;
    if (rawEngagement <= 0) return 0;

    const postedMs = parsePostDateMs(post.date);
    if (!postedMs) return rawEngagement;

    const ageHours = Math.max(0, (nowMs - postedMs) / (1000 * 60 * 60));
    if (ageHours > windowHours) return 0;

    const recencyFactor = 1 + Math.max(0, (windowHours - ageHours) / windowHours) * 0.5;
    return rawEngagement * recencyFactor;
}

function selectTrendingWindow(hours) {
    const numHours = Number(hours);
    if (!TRENDING_WINDOWS.some(w => w.hours === numHours)) return;
    state.trendingHours = numHours;
    if (state.sortBy === 'trending') state.page = 1;
    render();
}

// 🎤 全シリーズ対応 ライブ・イベントカウントダウンバナー
async function loadExternalEventsJson() {
    if (!EVENTS_JSON_URL) return;
    try {
        const res = await fetch(EVENTS_JSON_URL, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data) ? data : (Array.isArray(data?.events) ? data.events : []);
        dynamicUpcomingEvents = list.filter(ev => ev && ev.name && ev.date);
        renderEventCountdownBanner();
    } catch (e) {
        // events.json が未配置・未更新でも UPCOMING_EVENTS で動作
    }
}
function normalizeEventGroup(rawGroup) {
    if (rawGroup && CATEGORIES[rawGroup] && rawGroup !== 'all') return rawGroup;
    return 'other';
}

function normalizeEventTitleForDedupe(rawName) {
    return String(rawName || '')
        .normalize('NFKC')
        .replace(/^キャスト配信\/ラジオ\s*/i, '')
        .replace(/のお知らせ$/g, '')
        .replace(/[「」『』【】（）()!！?？~〜・\s\u3000]+/g, '')
        .toLowerCase();
}

function getActiveUpcomingEvents() {
    const merged = [
        ...(Array.isArray(UPCOMING_EVENTS) ? UPCOMING_EVENTS : []),
        ...(Array.isArray(dynamicUpcomingEvents) ? dynamicUpcomingEvents : [])
    ];
    const normalizedList = merged
        .filter(ev => {
            if (!ev || !ev.name || !ev.date) return false;
            if (/特設サイト|公式サイト/.test(String(ev.name))) return false;
            return true;
        })
        .map(ev => ({
            ...ev,
            group: normalizeEventGroup(ev.group),
            _coreTitle: normalizeEventTitleForDedupe(ev.name)
        }));

    const result = [];
    for (const ev of normalizedList) {
        const dupIdx = result.findIndex(existing => {
            if (existing.group !== ev.group || String(existing.date).trim() !== String(ev.date).trim()) {
                return false;
            }
            if (!existing._coreTitle || !ev._coreTitle) {
                return String(existing.name).trim() === String(ev.name).trim();
            }
            return (
                existing._coreTitle === ev._coreTitle ||
                existing._coreTitle.includes(ev._coreTitle) ||
                ev._coreTitle.includes(existing._coreTitle)
            );
        });

        if (dupIdx === -1) {
            result.push(ev);
        } else {
            // 「〜のお知らせ」ではない本体表記や、より情報量の多いタイトルを優先して残す
            const prev = result[dupIdx];
            const prevIsNotice = /のお知らせ$/.test(String(prev.name).trim());
            const currIsNotice = /のお知らせ$/.test(String(ev.name).trim());
            if (prevIsNotice && !currIsNotice) {
                result[dupIdx] = ev;
            }
        }
    }

    return result.map(({ _coreTitle, ...cleanEv }) => cleanEv);
}

function toggleEventGroupSelection(groupKey) {
    if (!groupKey || groupKey === 'all') {
        selectedEventGroups.clear();
        renderEventCountdownBanner();
        return;
    }
    if (selectedEventGroups.has(groupKey)) {
        selectedEventGroups.delete(groupKey);
    } else {
        selectedEventGroups.add(groupKey);
    }
    renderEventCountdownBanner();
}

let eventAttendanceMap = {};
let userEventAttendances = loadUserEventAttendances();

function loadUserEventAttendances() {
    try {
        const raw = localStorage.getItem(EVENT_ATTEND_STORAGE_KEY);
        const obj = raw ? JSON.parse(raw) : {};
        return (obj && typeof obj === 'object') ? obj : {};
    } catch (e) { return {}; }
}

function saveUserEventAttendances(mapObj) {
    try { localStorage.setItem(EVENT_ATTEND_STORAGE_KEY, JSON.stringify(mapObj)); } catch (e) {}
}

function getEventAttendKey(ev, specificDate = null) {
    const d = specificDate || ev.date;
    const raw = `${ev.group}_${d}_${String(ev.name).slice(0, 20)}`;
    return raw.replace(/[.#$\[\]\/:\s]/g, '_');
}

function isLiveEvent(ev) {
    if (!ev) return false;
    const name = String(ev.name || '').normalize('NFKC');
    // 特設サイト・配信・グッズ・コラボ系はライブ対象外にする
    if (/特設サイト|公式サイト|サイト|ホームページ|web|キャスト配信|ラジオ|生放送|発売日|リリース|展覧会|カフェ|コラボショップ|ポップアップ|くじ|一番くじ/i.test(name)) {
        return false;
    }
    if (String(ev.tag || '').trim() === 'ライブ感想') return true;
    return /(?:ライブ|live|公演|ファンミ|ファンミーティング|コンサート|ツアー|フェス|fes|stage|ステージ|イベント|上映会|リリイベ)/i.test(name);
}
async function toggleEventAttendance(evKey, mode) {
    if (!evKey || (mode !== 'onsite' && mode !== 'stream')) return;
    const prevMode = userEventAttendances[evKey] || null;
    const nextMode = prevMode === mode ? null : mode;

    if (nextMode) userEventAttendances[evKey] = nextMode;
    else delete userEventAttendances[evKey];
    saveUserEventAttendances(userEventAttendances);

    if (!eventAttendanceMap[evKey]) eventAttendanceMap[evKey] = { onsite: 0, stream: 0 };
    if (prevMode) eventAttendanceMap[evKey][prevMode] = Math.max(0, (Number(eventAttendanceMap[evKey][prevMode]) || 0) - 1);
    if (nextMode) eventAttendanceMap[evKey][nextMode] = (Number(eventAttendanceMap[evKey][nextMode]) || 0) + 1;
    renderEventCountdownBanner();

    if (useFirebase && db) {
        try {
            const attRef = ref(db, `bbs_event_attendance/${evKey}`);
            await runTransaction(attRef, (cur) => {
                const data = (cur && typeof cur === 'object') ? { onsite: Number(cur.onsite) || 0, stream: Number(cur.stream) || 0 } : { onsite: 0, stream: 0 };
                if (prevMode) data[prevMode] = Math.max(0, data[prevMode] - 1);
                if (nextMode) data[nextMode] = data[nextMode] + 1;
                return data;
            });
        } catch (err) {
            console.error('Event attendance update error:', err);
        }
    }
}

function normalizeEventMergeKey(rawName) {
    return String(rawName || '')
        .normalize('NFKC')
        .replace(/【?20\d{2}年\d{1,2}月\d{1,2}日(?:\([月火水木金土日]\)|（[月火水木金土日]）)?】?/g, '')
        .replace(/【?\d{1,2}月\d{1,2}日(?:\([月火水木金土日]\)|（[月火水木金土日]）)?】?/g, '')
        .replace(/[「」『』【】（）()!！?？~〜・×\s\u3000：:]/g, '')
        .toLowerCase();
}

function mergeSameNameEvents(upcomingList) {
    const merged = [];
    const map = new Map();

    for (const ev of upcomingList) {
        const key = `${ev.group}::${normalizeEventMergeKey(ev.name)}`;
        if (!map.has(key)) {
            const entry = {
                ...ev,
                dates: [ev.date]
            };
            map.set(key, entry);
            merged.push(entry);
        } else {
            const existing = map.get(key);
            if (!existing.dates.includes(ev.date)) {
                existing.dates.push(ev.date);
                existing.dates.sort();
                existing.date = existing.dates[0];
                existing.diffDays = Math.min(existing.diffDays, ev.diffDays);
            }
        }
    }
    return merged;
}

function renderEventCountdownBanner() {
    const bannerEl = document.getElementById('event_countdown_banner');
    const contentEl = document.getElementById('event_countdown_content');
    const actionsEl = document.getElementById('event_countdown_actions');
    const sourceEvents = getActiveUpcomingEvents();
    if (!bannerEl || !contentEl || !actionsEl || sourceEvents.length === 0) {
        if (bannerEl) bannerEl.style.display = 'none';
        return;
    }

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const allUpcoming = sourceEvents
        .map(ev => {
            const [y, m, d] = String(ev.date).split('-').map(Number);
            if (!y || !m || !d) return null;
            const target = new Date(y, m - 1, d);
            const diffDays = Math.ceil((target - todayStart) / (1000 * 60 * 60 * 24));
            return { ...ev, diffDays, m, d };
        })
        .filter(x => x && x.diffDays >= 0)
        .sort((a, b) => a.diffDays - b.diffDays);

    if (allUpcoming.length === 0) {
        bannerEl.style.display = 'none';
        return;
    }

    const groupKeys = Object.keys(CATEGORIES).filter(k => k !== 'all' && allUpcoming.some(ev => ev.group === k));
    for (const gk of [...selectedEventGroups]) {
        if (!groupKeys.includes(gk)) selectedEventGroups.delete(gk);
    }

    const isAllMode = selectedEventGroups.size === 0;
    const filterBtnsHtml = [
        `<button type="button" class="event-filter-btn ${isAllMode ? 'active' : ''}" data-event-group="all">全シリーズ</button>`,
        ...groupKeys.map(gk => {
            const label = CATEGORIES[gk] || 'その他';
            const activeClass = selectedEventGroups.has(gk) ? 'active' : '';
            return `<button type="button" class="event-filter-btn ${activeClass}" data-event-group="${escapeHtml(gk)}">${escapeHtml(label)}</button>`;
        })
    ].join('');

    const targetList = isAllMode
        ? allUpcoming
        : allUpcoming.filter(ev => selectedEventGroups.has(ev.group));

    if (targetList.length === 0) {
        contentEl.innerHTML = `
            <div class="event-filter-row">${filterBtnsHtml}</div>
            <div>🎤 選択中のグループに予定されているイベントはありません。</div>
        `;
        actionsEl.innerHTML = '';
        bannerEl.style.display = 'flex';
        return;
    }

    const mergedEvents = mergeSameNameEvents(targetList);
    const displayEvents = mergedEvents.slice(0, 20);

    const rowsHtml = displayEvents.map(ev => {
        const dayLabel = ev.diffDays === 0 ? '🎉 本日開催！' : `あと ${ev.diffDays} 日`;
        const groupLabel = CATEGORIES[ev.group] || 'その他';
        const showAttendBtns = isLiveEvent(ev);
        const eventDates = ev.dates || [ev.date];

        let dateAndAttendHtml = '';
        if (showAttendBtns) {
            const perDateBlocks = eventDates.map(iso => {
                const [, m, d] = String(iso).split('-').map(Number);
                const dateStr = `${m}/${d}`;
                const evKey = getEventAttendKey(ev, iso);
                const counts = eventAttendanceMap[evKey] || { onsite: 0, stream: 0 };
                const myAttend = userEventAttendances[evKey] || null;
                return `
                    <span class="event-date-attend-unit" style="display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap;background:rgba(255,255,255,0.45);padding:2px 6px;border-radius:8px;">
                        <strong>${dateStr}</strong>
                        <button type="button" class="attend-btn ${myAttend === 'onsite' ? 'active' : ''}" data-attend-key="${escapeHtml(evKey)}" data-attend-mode="onsite">
                            🙋 現地 (${Number(counts.onsite) || 0})
                        </button>
                        <button type="button" class="attend-btn ${myAttend === 'stream' ? 'active' : ''}" data-attend-key="${escapeHtml(evKey)}" data-attend-mode="stream">
                            💻 配信 (${Number(counts.stream) || 0})
                        </button>
                    </span>
                `;
            }).join(' ');
            dateAndAttendHtml = perDateBlocks;
        } else {
            const datesText = eventDates.map(iso => {
                const [, m, d] = String(iso).split('-').map(Number);
                return `${m}/${d}`;
            }).join('・');
            dateAndAttendHtml = `<strong>（${escapeHtml(datesText)}）</strong>`;
        }

        return `
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px;">
                <span class="badge">${escapeHtml(groupLabel)}</span>
                <strong>${escapeHtml(ev.name)}</strong>
                ${dateAndAttendHtml}
                <strong>（${dayLabel}）</strong>
                <button type="button" class="birthday-celebrate-btn" data-event-tag="${escapeHtml(ev.tag || 'ライブ感想')}" data-event-group-post="${escapeHtml(ev.group)}" data-event-name="${escapeHtml(ev.name)}">
                    ✍️ 期待・レポ
                </button>
            </div>
        `;
    }).join('');

    const safeOfficialUrl = sanitizeHttpUrl(displayEvents[0]?.url || 'https://www.lovelive-anime.jp/');

    contentEl.innerHTML = `
        <div class="event-filter-row">${filterBtnsHtml}</div>
        <div style="font-size:0.8em;opacity:0.85;margin-top:4px;">
            ${isAllMode ? '※ グループボタンを押すと複数選択で絞り込めます' : `※ 選択中：${[...selectedEventGroups].map(k => CATEGORIES[k] || k).join('・')}`}
        </div>
        ${rowsHtml}
    `;
    actionsEl.innerHTML = safeOfficialUrl
        ? `<a href="${escapeHtml(safeOfficialUrl)}" target="_blank" rel="noopener noreferrer" class="share-btn">🌐 公式サイト</a>`
        : '';
    bannerEl.style.display = 'flex';
}


function applyEventPostToForm(eventName, tagName, groupKey = 'other') {
    setPostFormOpen(true);
    const catSelect = document.getElementById('category_select');
    if (catSelect && groupKey && CATEGORIES[groupKey] && groupKey !== 'all') {
        catSelect.value = groupKey;
        filterOshiOptions();
    }
    if (tagName && PRESET_TAGS.includes(tagName) && !state.selectedTags.includes(tagName)) {
        state.selectedTags.push(tagName);
        renderPresetTagChips();
    }
    const commentEl = document.getElementById('comment_input');
    const prefix = `【${eventName}】\n`;
    if (!commentEl.value.includes(eventName)) {
        commentEl.value = prefix + commentEl.value;
    }
    commentEl.focus();
    saveDraft();
    document.getElementById('post_form_wrapper').scrollIntoView({ behavior: 'smooth', block: 'start' });
    showMessage(`🎤 「${eventName}」の投稿テンプレートをセットしました！`);
}

// 🎂 メンバー誕生日バナーの計算＆描画
function renderBirthdayBanner() {
    const bannerEl = document.getElementById('birthday_banner');
    const contentEl = document.getElementById('birthday_banner_content');
    const actionsEl = document.getElementById('birthday_banner_actions');
    if (!bannerEl || !contentEl || !actionsEl) return;

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayList = [];
    const upcomingList = [];

    for (const [key, info] of Object.entries(MEMBERS)) {
        if (!info.bday || info.isGroup || key === 'none') continue;
        const [mm, dd] = info.bday.split('-').map(Number);
        if (!mm || !dd) continue;

        let targetDate = new Date(now.getFullYear(), mm - 1, dd);
        if (targetDate < todayStart) {
            targetDate = new Date(now.getFullYear() + 1, mm - 1, dd);
        }
        const diffDays = Math.round((targetDate - todayStart) / (1000 * 60 * 60 * 24));
        if (diffDays === 0) todayList.push({ key, info, mm, dd });
        else if (diffDays > 0 && diffDays <= 7) upcomingList.push({ key, info, mm, dd, diffDays });
    }

    upcomingList.sort((a, b) => a.diffDays - b.diffDays);

    if (todayList.length === 0 && upcomingList.length === 0) {
        bannerEl.style.display = 'none';
        return;
    }

    const lines = [];
    if (todayList.length > 0) {
        const names = todayList.map(x => `<strong>${escapeHtml(x.info.name)}</strong>（${x.mm}/${x.dd}）`).join('・');
        lines.push(`<div>🎂 <strong>本日お誕生日おめでとう！</strong> ${names}</div>`);
    }
    if (upcomingList.length > 0) {
        const nextItems = upcomingList.slice(0, 3).map(x => `${escapeHtml(x.info.name)}（${x.mm}/${x.dd}・あと${x.diffDays}日）`).join(' ／ ');
        lines.push(`<div style="font-size:0.86em;">🎈 もうすぐお誕生日：${nextItems}</div>`);
    }
    contentEl.innerHTML = lines.join('');

    const btnTargets = todayList.length > 0 ? todayList : [upcomingList[0]];
    actionsEl.innerHTML = btnTargets.map(item => `
        <button type="button" class="birthday-celebrate-btn" data-celebrate-key="${escapeHtml(item.key)}">
            🎉 ${escapeHtml(item.info.name.split(' ')[1] || item.info.name)}をお祝い投稿する
        </button>
    `).join('');

    bannerEl.style.display = 'flex';
}

function applyBirthdayCelebrateToForm(memberKey) {
    const info = MEMBERS[memberKey];
    if (!info) return;
    setPostFormOpen(true);
    if (info.group && CATEGORIES[info.group]) {
        document.getElementById('category_select').value = info.group;
        filterOshiOptions();
    }
    state.selectedOshis = [memberKey];
    renderSelectedOshiChips();
    if (PRESET_TAGS.includes('生誕祭') && !state.selectedTags.includes('生誕祭')) {
        state.selectedTags.push('生誕祭');
        renderPresetTagChips();
    }
    const commentEl = document.getElementById('comment_input');
    const greeting = `🎂 ${info.name}ちゃん、お誕生日おめでとう！！🎉\n`;
    if (!commentEl.value.includes(info.name)) {
        commentEl.value = greeting + commentEl.value;
    }
    commentEl.focus();
    saveDraft();
    document.getElementById('post_form_wrapper').scrollIntoView({ behavior: 'smooth', block: 'start' });
    showMessage(`🎂 ${info.name}の推しバッジと「#生誕祭」タグをセットしました！`);
}

function buildPostShareUrl(postId) {
    const url = new URL(location.href);
    url.hash = `post-${postId}`;
    return url.toString();
}

async function copyPostLink(postId) {
    const shareUrl = buildPostShareUrl(postId);
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(shareUrl);
        } else {
            const tmp = document.createElement('textarea');
            tmp.value = shareUrl;
            document.body.appendChild(tmp);
            tmp.select();
            document.execCommand('copy');
            document.body.removeChild(tmp);
        }
        showMessage(`🔗 投稿 No.${postId} のリンクをコピーしました！`);
    } catch (e) {
        showMessage(`🔗 投稿 No.${postId} のURL：${shareUrl}`);
    }
}

function buildXShareUrl(post) {
    const shareUrl = buildPostShareUrl(post.id);
    const preview = String(post.comment || '').replace(/\s+/g, ' ').trim().slice(0, 70);
    const suffix = String(post.comment || '').trim().length > 70 ? '…' : '';
    const text = `【ラブライバー集会場】No.${post.id} ${post.name}：${preview}${suffix} #ラブライブ`;
    return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`;
}

function toggleGuideBox(boxId, iconId, openLabel, closedLabel, btnId) {
    const box = document.getElementById(boxId);
    const icon = document.getElementById(iconId);
    const btn = document.getElementById(btnId);
    if (!box || !icon || !btn) return;
    const nextOpen = box.style.display === 'none';
    box.style.display = nextOpen ? 'block' : 'none';
    icon.textContent = nextOpen ? '▲' : '▼';
    btn.firstElementChild.textContent = nextOpen ? openLabel : closedLabel;
}

// 🎲 話題ガチャ（直近6回のかぶり防止）
function drawTopicGacha() {
    const candidateIndices = TOPIC_GACHA_ITEMS.map((_, i) => i).filter(i => !recentGachaIndices.includes(i));
    const pool = candidateIndices.length > 0 ? candidateIndices : TOPIC_GACHA_ITEMS.map((_, i) => i);
    const chosenIdx = pool[Math.floor(Math.random() * pool.length)];

    recentGachaIndices.push(chosenIdx);
    if (recentGachaIndices.length > 6) recentGachaIndices.shift();

    const picked = TOPIC_GACHA_ITEMS[chosenIdx];
    latestGachaTopic = picked;
    const resEl = document.getElementById('topic_gacha_result');
    const applyBtn = document.getElementById('apply_topic_gacha_btn');
    resEl.innerHTML = `<span class="badge">#${escapeHtml(picked.tag)}</span> <strong>${escapeHtml(picked.text)}</strong>`;
    applyBtn.style.display = 'inline-block';
}

function applyTopicGachaToForm() {
    if (!latestGachaTopic) return;
    setPostFormOpen(true);
    if (PRESET_TAGS.includes(latestGachaTopic.tag) && !state.selectedTags.includes(latestGachaTopic.tag)) {
        state.selectedTags.push(latestGachaTopic.tag);
        renderPresetTagChips();
    }
    const commentEl = document.getElementById('comment_input');
    const prefix = `【${latestGachaTopic.text}】\n`;
    if (!commentEl.value.includes(latestGachaTopic.text)) {
        commentEl.value = prefix + commentEl.value;
    }
    commentEl.focus();
    saveDraft();
    document.getElementById('post_form_wrapper').scrollIntoView({ behavior: 'smooth', block: 'start' });
    showMessage('🎲 話題ガチャの内容とタグを投稿フォームに反映しました！');
}

function toggleStatsSection() {
    state.showStats = !state.showStats;
    const sec = document.getElementById('stats_section');
    const btn = document.getElementById('toggle_stats_btn');
    const icon = document.getElementById('toggle_stats_icon');
    sec.style.display = state.showStats ? 'block' : 'none';
    if (btn && btn.firstElementChild) {
        btn.firstElementChild.textContent = state.showStats ? '📊 投稿集計を隠す' : '📊 投稿集計を表示';
    }
    if (icon) icon.textContent = state.showStats ? '▲' : '▼';
    if (state.showStats) renderStats();
}

function renderStats() {
    const grid = document.getElementById('stats_grid');
    if (!grid) return;
    const totalPosts = postsCache.length;
    const totalLikes = postsCache.reduce((sum, p) => sum + (Number(p.likes) || 0), 0);
    const catCounts = new Map();
    const oshiCounts = new Map();
    const tagCounts = new Map();

    for (const p of postsCache) {
        const catKey = p.category || 'other';
        catCounts.set(catKey, (catCounts.get(catKey) || 0) + 1);
        for (const ok of getPostOshiKeys(p)) oshiCounts.set(ok, (oshiCounts.get(ok) || 0) + 1);
        for (const tg of getPostTags(p)) tagCounts.set(tg, (tagCounts.get(tg) || 0) + 1);
    }

    const topCats = [...catCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
        .map(([k, cnt]) => ({ label: CATEGORIES[k] || 'その他', count: cnt }));
    const topOshis = [...oshiCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
        .map(([k, cnt]) => ({ label: MEMBERS[k] ? getOshiBadgeText(MEMBERS[k]) : k, count: cnt }));
    const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
        .map(([tg, cnt]) => ({ label: `#${tg}`, count: cnt }));

    const renderBars = (items) => {
        if (items.length === 0) return '<div style="color:var(--text-sub);font-size:0.84em;">集計データはまだありません。</div>';
        const maxVal = Math.max(...items.map(i => i.count), 1);
        return items.map(item => {
            const pct = Math.round((item.count / maxVal) * 100);
            return `
                <div class="stats-bar-row">
                    <div class="stats-bar-label"><span>${escapeHtml(item.label)}</span><strong>${item.count}件</strong></div>
                    <div class="stats-bar-track"><div class="stats-bar-fill" style="width:${pct}%;"></div></div>
                </div>
            `;
        }).join('');
    };

    grid.innerHTML = `
        <div class="stats-panel">
            <h4>📌 全体サマリー</h4>
            <div style="line-height:1.8;">
                <div>総投稿数：<strong>${totalPosts}</strong> 件</div>
                <div>総「尊い！」数：<strong>${totalLikes}</strong> 件</div>
                <div>画像付き投稿：<strong>${postsCache.filter(p => Boolean(p.image)).length}</strong> 件</div>
            </div>
        </div>
        <div class="stats-panel"><h4>🎬 シリーズ別 TOP5</h4>${renderBars(topCats)}</div>
        <div class="stats-panel"><h4>💖 推しバッジ別 TOP5</h4>${renderBars(topOshis)}</div>
        <div class="stats-panel"><h4>🏷️ 話題タグ別 TOP5</h4>${renderBars(topTags)}</div>
    `;
}

function syncEditingTargetWithPosts() {
    const editInput = document.getElementById('edit_target_id');
    if (!editInput || !editInput.value) return;
    const currentId = Number(editInput.value);
    const originalDate = editInput.dataset.originalDate || '';
    const formTitleEl = document.getElementById('form_title');
    const isAdminEdit = formTitleEl && formTitleEl.textContent.includes('管理者編集中');

    let matched = postsCache.find(p => Number(p.id) === currentId);
    if (!matched || (originalDate && matched.date !== originalDate)) {
        matched = postsCache.find(p => originalDate && p.date === originalDate);
    }
    if (!matched) {
        resetForm();
        showMessage('⚠️ 編集中の投稿が削除されたため、編集モードを解除しました。', true);
        return;
    }
    if (Number(matched.id) !== currentId) {
        editInput.value = matched.id;
        if (formTitleEl) {
            formTitleEl.textContent = isAdminEdit
                ? `🛡️ 投稿 No.${matched.id} を管理者編集中`
                : `✏️ 投稿 No.${matched.id} を編集中`;
        }
        showMessage(`🔄 番号振り直しにより編集対象を No.${matched.id} に自動追従しました。`);
    }
}

function isCurrentlyEditingAnyPost() {
    return Boolean(document.getElementById('edit_target_id')?.value);
}

// 🛡️ Firebase Authentication（Googleログイン）管理者判定
function syncAdminModeUI(userEmail = '') {
    const btn = document.getElementById('admin_mode_btn');
    const statusBar = document.getElementById('admin_status_bar');
    const accountInfo = document.getElementById('admin_account_info');

    if (btn) {
        btn.classList.toggle('admin-active', isAdminMode);
        btn.textContent = isAdminMode ? '🛡️ 管理者モード：ON' : '🛡️ 管理者ログイン';
    }
    if (statusBar && accountInfo) {
        if (isAdminMode) {
            accountInfo.textContent = `🛡️ 管理者ログイン中（${userEmail}）`;
            statusBar.style.display = 'block';
        } else {
            statusBar.style.display = 'none';
        }
    }
}

const GOOGLE_WEB_CLIENT_ID = "519653772130-v48a17htrhcuahi20hgchg1uf335g31v.apps.googleusercontent.com";
let isGsiInitialized = false;

async function handleAdminGoogleLogin() {
    if (!auth) {
        showMessage('Firebase Authentication が初期化されていません。', true);
        return;
    }
    if (isAdminMode) {
        await handleAdminLogout();
        return;
    }
    if (!window.google || !google.accounts || !google.accounts.id) {
        showMessage('Google認証スクリプトの読み込み中です。数秒後にもう一度お試しください。', true);
        return;
    }

    if (!isGsiInitialized) {
        google.accounts.id.initialize({
            client_id: GOOGLE_WEB_CLIENT_ID,
            use_fedcm_for_prompt: true,
            callback: async (response) => {
                try {
                    const credential = GoogleAuthProvider.credential(response.credential);
                    const result = await signInWithCredential(auth, credential);
                    const email = result.user?.email || '';
                    if (ADMIN_EMAILS.includes(email)) {
                        isAdminMode = true;
                        syncAdminModeUI(email);
                        render();
                        showMessage(`🛡️ 管理者アカウント（${email}）で認証しました。`);
                    } else {
                        await signOut(auth);
                        isAdminMode = false;
                        syncAdminModeUI();
                        showMessage(`⚠️ このGoogleアカウント（${email}）には管理者権限がありません。`, true);
                    }
                } catch (err) {
                    console.error('Credential login error:', err);
                    showMessage('Google認証の検証に失敗しました。', true);
                }
            }
        });
        isGsiInitialized = true;
    }

    google.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
            let hiddenBtnWrap = document.getElementById('gsi_fallback_wrap');
            if (!hiddenBtnWrap) {
                hiddenBtnWrap = document.createElement('div');
                hiddenBtnWrap.id = 'gsi_fallback_wrap';
                hiddenBtnWrap.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;pointer-events:none;';
                document.body.appendChild(hiddenBtnWrap);
            }
            hiddenBtnWrap.innerHTML = '';
            google.accounts.id.renderButton(hiddenBtnWrap, { theme: 'outline', size: 'large' });
            const innerBtn = hiddenBtnWrap.querySelector('div[role="button"], button');
            if (innerBtn) innerBtn.click();
        }
    });
}

async function handleAdminLogout() {
    if (!auth) return;
    try {
        await signOut(auth);
        isAdminMode = false;
        syncAdminModeUI();
        render();
        showMessage('🛡️ 管理者モードからログアウトしました。');
    } catch (err) {
        console.error(err);
    }
}

async function resetReportsById(postId) {
    const numId = Number(postId);
    if (!isAdminMode) {
        showMessage('通報リセットには管理者ログインが必要です。', true);
        return;
    }
    const target = postsCache.find(p => Number(p.id) === numId);
    if (!target) {
        showMessage('指定された投稿番号が見つかりません。', true);
        return;
    }
    try {
        if (useFirebase) {
            await update(ref(db, `bbs_posts/${numId}`), { reports: 0 });
        } else {
            target.reports = 0;
            saveLocalPosts(postsCache);
            render();
        }
        showMessage(`🛡️ 投稿 No.${numId} の通報カウントを 0 にリセットしました。`);
    } catch (err) {
        console.error(err);
        showMessage('通報リセット中にエラーが発生しました。', true);
    }
}

async function removeAndReindexPosts(deleteId) {
    const numId = Number(deleteId);
    const remaining = postsCache.filter(p => Number(p.id) !== numId).sort((a, b) => Number(a.id) - Number(b.id));
    const idMap = new Map();
    remaining.forEach((post, index) => idMap.set(Number(post.id), index + 1));

    const newPostsMap = {};
    const reindexedPosts = remaining.map((post, index) => {
        const newId = index + 1;
        let nextReplyTo = null;
        if (post.reply_to != null && post.reply_to !== '') {
            const mappedParent = idMap.get(Number(post.reply_to));
            nextReplyTo = mappedParent ?? null;
        }
        const updatedPost = {
            ...post,
            id: newId,
            reply_to: nextReplyTo,
            likes: Math.max(0, Number(post.likes) || 0),
            reports: Math.max(0, Number(post.reports) || 0),
            pinned: Boolean(post.pinned),
            is_spoiler: Boolean(post.is_spoiler),
            spoiler_label: String(post.spoiler_label || '').slice(0, 100),
            image: post.image && String(post.image).length <= MAX_IMAGE_DATA_URL_LEN ? post.image : null
        };
        newPostsMap[newId] = updatedPost;
        return updatedPost;
    });

    const newMaxId = reindexedPosts.length;
    const remapSet = (oldSet) => {
        const nextSet = new Set();
        for (const oldId of oldSet) if (idMap.has(Number(oldId))) nextSet.add(idMap.get(Number(oldId)));
        return nextSet;
    };
    state.likedIds = remapSet(state.likedIds);
    state.bookmarkedIds = remapSet(state.bookmarkedIds);
    state.reportedIds = remapSet(state.reportedIds);
    state.expandedReplyIds = remapSet(state.expandedReplyIds);
    saveIdSet(LIKED_IDS_STORAGE_KEY, state.likedIds);
    saveIdSet(BOOKMARK_IDS_STORAGE_KEY, state.bookmarkedIds);
    saveStringSet(LIKED_KEYS_STORAGE_KEY, likedKeysSet);
    saveStringSet(BOOKMARK_KEYS_STORAGE_KEY, bookmarkKeysSet);
    saveIdSet(REPORTED_IDS_STORAGE_KEY, state.reportedIds);

    if (initialLastSeenId > newMaxId) {
        initialLastSeenId = newMaxId;
        saveLastSeenId(newMaxId);
    }

    if (useFirebase) {
        await set(ref(db, 'bbs_posts'), newMaxId > 0 ? newPostsMap : null);
        await set(ref(db, 'bbs_meta/last_id'), newMaxId);
    } else {
        postsCache = reindexedPosts;
        saveLocalPosts(postsCache);
        handlePostsLoaded();
    }
}

async function togglePinById(pinId) {
    const numId = Number(pinId);
    if (!isAdminMode) {
        showMessage('ピン留め操作には管理者ログインが必要です。', true);
        return;
    }
    const target = postsCache.find(p => Number(p.id) === numId);
    if (!target) {
        showMessage('指定された投稿番号が見つかりません。', true);
        return;
    }
    const nextPinned = !Boolean(target.pinned);
    try {
        if (useFirebase) await update(ref(db, `bbs_posts/${numId}`), { pinned: nextPinned });
        else { target.pinned = nextPinned; saveLocalPosts(postsCache); render(); }
        showMessage(nextPinned ? `📌 投稿 No.${numId} を最上部にピン留めしました！` : `📌 投稿 No.${numId} のピン留めを解除しました。`);
    } catch (err) {
        console.error(err);
        showMessage('ピン留め更新中にエラーが発生しました。', true);
    }
}

function populateEditForm(target, isAdminEdit) {
    const editInput = document.getElementById('edit_target_id');
    editInput.value = target.id;
    editInput.dataset.originalDate = target.date || '';

    document.getElementById('form_title').textContent = isAdminEdit ? `🛡️ 投稿 No.${target.id} を管理者編集中` : `✏️ 投稿 No.${target.id} を編集中`;
    document.getElementById('cancel_edit_btn').style.display = 'inline-block';

    document.getElementById('category_select').value = target.category || 'other';
    filterOshiOptions();
    state.selectedOshis = getPostOshiKeys(target);
    state.selectedTags = getPostTags(target);
    renderSelectedOshiChips();
    renderPresetTagChips();

    document.getElementById('name_input').value = target.name || '';
    document.getElementById('reply_to_input').value = target.reply_to || '';
    document.getElementById('comment_input').value = target.comment || '';

    const hasSong = Boolean(target.song && target.song.url);
    document.getElementById('enable_song_cb').checked = hasSong;
    document.getElementById('song_title_input').value = hasSong ? (target.song.title || '') : '';
    document.getElementById('song_url_input').value = hasSong ? (target.song.url || '') : '';
    toggleSubFeatureBox('enable_song_cb', 'song_fields_box');

    const hasPoll = Boolean(target.poll && target.poll.question && Array.isArray(target.poll.options));
    document.getElementById('enable_poll_cb').checked = hasPoll;
    document.getElementById('poll_question_input').value = hasPoll ? target.poll.question : '';
    for (let i = 1; i <= 4; i++) {
        document.getElementById(`poll_opt_${i}`).value = hasPoll && target.poll.options[i - 1] ? target.poll.options[i - 1].label : '';
    }
    toggleSubFeatureBox('enable_poll_cb', 'poll_fields_box');

    document.getElementById('is_spoiler_cb').checked = Boolean(target.is_spoiler);
    document.getElementById('spoiler_label_input').value = target.spoiler_label || '';
    toggleSubFeatureBox('is_spoiler_cb', 'spoiler_label_box');

    document.getElementById('pass_input').value = '';
    document.getElementById('pass_input').placeholder = '新しいパスワード（変更しない場合は空欄）';
    document.getElementById('remove_image_cb').checked = false;
    clearSelectedImage();

    if (target.image) {
        document.getElementById('existing_image_img').src = target.image;
        document.getElementById('existing_image_wrap').style.display = 'block';
    } else {
        document.getElementById('existing_image_wrap').style.display = 'none';
    }

    updateCooldownUI();
    setPostFormOpen(true);
    document.getElementById('post_form_wrapper').scrollIntoView({ behavior: 'smooth', block: 'start' });

    const prefix = isAdminEdit ? '🛡️ 【管理者権限】' : '';
    showMessage(`${prefix}投稿番号 ${target.id} の編集モードです。上のフォームから内容を書き換えて送信してください。`);
}

function quickEditPostById(editId) {
    const numId = Number(editId);
    if (!isAdminMode) {
        showMessage('管理者編集には管理者Googleログインが必要です。', true);
        return;
    }
    const target = postsCache.find(p => Number(p.id) === numId);
    if (!target) { showMessage('指定された投稿番号が見つかりません。', true); return; }
    populateEditForm(target, true);
}

async function deletePostById(deleteId) {
    if (isCurrentlyEditingAnyPost()) {
        showMessage('⚠️ 投稿の編集中は削除操作を行えません。先に編集を完了またはキャンセルしてください。', true);
        return;
    }
    const numId = Number(deleteId);
    if (!isAdminMode) {
        showMessage('管理者削除には管理者Googleログインが必要です。', true);
        return;
    }
    const idx = postsCache.findIndex(p => Number(p.id) === numId);
    if (idx === -1) { showMessage('指定された投稿番号が見つかりません。', true); return; }
    if (!confirm(`🛡️ 【管理者権限】投稿 No.${numId} を削除し、番号を1から振り直しますか？`)) return;

    try {
        await removeAndReindexPosts(numId);
        showMessage(`🛡️ 【管理者権限】投稿番号 ${numId} を削除し、番号を振り直しました。`);
    } catch (err) {
        console.error(err);
        showMessage('削除中にエラーが発生しました。', true);
    }
}

function getOshiBadgeText(info) { return info.badgeLabel || `${info.name}推し`; }

function getPostOshiKeys(post) {
    let rawList = [];
    if (Array.isArray(post?.oshis)) rawList = post.oshis;
    else if (typeof post?.oshis === 'string' && post.oshis) rawList = post.oshis.split(',');
    else if (typeof post?.oshi === 'string' && post.oshi) rawList = [post.oshi];
    const uniqueValid = [];
    for (const key of rawList) {
        if (key && key !== 'none' && MEMBERS[key] && !uniqueValid.includes(key)) {
            uniqueValid.push(key);
            if (uniqueValid.length >= MAX_OSHI_BADGES) break;
        }
    }
    return uniqueValid;
}

function getPostTags(post) {
    if (Array.isArray(post?.tags)) return post.tags.filter(t => typeof t === 'string' && PRESET_TAGS.includes(t));
    return [];
}

function getBadgeStyleAttr(bgHex) {
    const textColor = getContrastTextColor(bgHex);
    const lum = getRelativeLuminance(bgHex);
    const borderRule = lum > 0.78 ? 'border:1px solid rgba(0,0,0,0.22);' : '';
    return `background-color:${bgHex};color:${textColor};${borderRule}`;
}

function buildOshiBadgesHtml(post) {
    const keys = getPostOshiKeys(post);
    if (keys.length === 0) return '';
    const badges = keys.map(k => {
        const info = MEMBERS[k];
        return `<button type="button" class="oshi-badge" style="${getBadgeStyleAttr(info.bg)}" data-filter-oshi="${escapeHtml(k)}" title="この推しで絞り込む">♥ ${escapeHtml(getOshiBadgeText(info))}</button>`;
    }).join('');
    const wTag = keys.length >= 2 ? '<span class="w-oshi-tag">W推し</span>' : '';
    return `<span class="oshi-badges-group">${badges}${wTag}</span>`;
}

function filterByOshiKey(oshiKey) {
    if (!oshiKey || !MEMBERS[oshiKey] || oshiKey === 'none') return;
    state.oshi = oshiKey;
    state.page = 1;
    const searchOshiSelect = document.getElementById('search_oshi_select');
    if (searchOshiSelect) {
        const exists = [...searchOshiSelect.options].some(opt => opt.value === oshiKey);
        if (exists) searchOshiSelect.value = oshiKey;
    }
    document.getElementById('list-top')?.scrollIntoView({ behavior: 'smooth' });
    render();
}

function buildPostTagsHtml(post) {
    const tags = getPostTags(post);
    if (tags.length === 0) return '';
    return `<div class="post-tags-row">${tags.map(t => `<span class="post-tag-pill" data-filter-tag="${escapeHtml(t)}">#${escapeHtml(t)}</span>`).join('')}</div>`;
}

function buildPostBorderStyle(post) {
    const keys = getPostOshiKeys(post);
    const isDark = document.body.classList.contains('dark-mode');
    if (keys.length >= 2) {
        const c1 = getReadableAccentColor(MEMBERS[keys[0]].bg, isDark);
        const c2 = getReadableAccentColor(MEMBERS[keys[1]].bg, isDark);
        return `border-image: linear-gradient(180deg, ${c1} 50%, ${c2} 50%) 1;`;
    }
    if (keys.length === 1) {
        const c1 = getReadableAccentColor(MEMBERS[keys[0]].bg, isDark);
        return `border-left-color:${c1};`;
    }
    return '';
}

function buildSongCardHtml(post) {
    if (!post?.song || !post.song.url) return '';
    const safeUrl = sanitizeHttpUrl(post.song.url);
    if (!safeUrl) return '';
    const title = post.song.title ? escapeHtml(post.song.title) : 'おすすめ楽曲リンク';
    return `
        <div class="song-link-card">
            <div>🎵 <strong>${title}</strong></div>
            <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="song-link-btn">▶ 聴く・開く</a>
        </div>
    `;
}

function buildPollCardHtml(post) {
    if (!post?.poll || !post.poll.question || !Array.isArray(post.poll.options) || post.poll.options.length < 2) return '';
    const options = post.poll.options;
    const totalVotes = options.reduce((sum, opt) => sum + (Number(opt.votes) || 0), 0);
    const uniqueKey = getPostUniqueKey(post);
    const votedIdx = votedPollsMap[uniqueKey];
    const hasVoted = votedIdx !== undefined;

    const optionsHtml = options.map((opt, idx) => {
        const count = Number(opt.votes) || 0;
        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
        const isChosen = votedIdx === idx;
        return `
            <button type="button" class="poll-option-btn ${isChosen ? 'voted' : ''}" data-poll-post-id="${post.id}" data-poll-opt-idx="${idx}">
                <span class="poll-bar-bg" style="width:${pct}%;"></span>
                <span class="poll-option-content">
                    <span>${isChosen ? '✅ ' : ''}${escapeHtml(opt.label)}</span>
                    <span>${count}票 (${pct}%)</span>
                </span>
            </button>
        `;
    }).join('');

    return `
        <div class="poll-card">
            <div class="poll-question">🗳️ ${escapeHtml(post.poll.question)}</div>
            ${optionsHtml}
            <div class="poll-meta">合計 ${totalVotes} 票${hasVoted ? '（投票済み・再クリックで変更可）' : '（クリックで投票）'}</div>
        </div>
    `;
}
async function handlePollVote(postId, optIdx) {
    const numId = Number(postId);
    const target = postsCache.find(p => Number(p.id) === numId);
    if (!target || !target.poll || !Array.isArray(target.poll.options)) return;

    const uniqueKey = getPostUniqueKey(target);
    const prevIdx = votedPollsMap[uniqueKey];
    if (prevIdx === optIdx) return;

    votedPollsMap[uniqueKey] = optIdx;
    saveVotedPollsMap(votedPollsMap);

    target.poll.options.forEach((opt, i) => {
        if (i === prevIdx) opt.votes = Math.max(0, (Number(opt.votes) || 0) - 1);
        if (i === optIdx) opt.votes = (Number(opt.votes) || 0) + 1;
    });
    render();

    if (useFirebase) {
        try {
            const pollRef = ref(db, `bbs_posts/${numId}/poll`);
            await runTransaction(pollRef, (currentPoll) => {
                if (!currentPoll || !Array.isArray(currentPoll.options)) return currentPoll;
                if (prevIdx !== undefined && currentPoll.options[prevIdx]) {
                    currentPoll.options[prevIdx].votes = Math.max(0, (Number(currentPoll.options[prevIdx].votes) || 0) - 1);
                }
                if (currentPoll.options[optIdx]) {
                    currentPoll.options[optIdx].votes = (Number(currentPoll.options[optIdx].votes) || 0) + 1;
                }
                return currentPoll;
            });
        } catch (err) { console.error(err); }
    } else {
        saveLocalPosts(postsCache);
    }
}
function renderPresetTagChips() {
    const box = document.getElementById('preset_tag_chips');
    box.innerHTML = PRESET_TAGS.map(tag => {
        const active = state.selectedTags.includes(tag) ? 'selected' : '';
        return `<button type="button" class="tag-select-chip ${active}" data-toggle-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`;
    }).join('');
}

function togglePresetTag(tag) {
    if (!PRESET_TAGS.includes(tag)) return;
    state.selectedTags = state.selectedTags.includes(tag) ? state.selectedTags.filter(t => t !== tag) : [...state.selectedTags, tag];
    renderPresetTagChips();
    saveDraft();
}

function renderSelectedOshiChips() {
    const chipsBox = document.getElementById('selected_oshi_chips');
    const countLabel = document.getElementById('oshi_selection_count');
    const clearBtn = document.getElementById('clear_oshi_btn');
    const selectEl = document.getElementById('oshi_select');

    const count = state.selectedOshis.length;
    const wLabel = count === 2 ? '・W推し！' : '';
    countLabel.textContent = `選択中：${count} / ${MAX_OSHI_BADGES} 個${wLabel}`;
    clearBtn.style.display = count > 0 ? 'inline-block' : 'none';
    selectEl.disabled = count >= MAX_OSHI_BADGES;

    if (count === 0) {
        chipsBox.innerHTML = '<span style="font-size:0.78em;color:var(--text-sub);">※ プルダウンから1つまたは2つ選ぶとバッジが追加されます（未選択でも投稿可）。</span>';
        return;
    }
    chipsBox.innerHTML = state.selectedOshis.map(key => {
        const info = MEMBERS[key];
        if (!info) return '';
        return `
            <span class="oshi-chip-item" style="${getBadgeStyleAttr(info.bg)}">
                <span>♥ ${escapeHtml(getOshiBadgeText(info))}</span>
                <button type="button" class="oshi-chip-remove" data-remove-oshi="${escapeHtml(key)}" title="このバッジを外す">×</button>
            </span>
        `;
    }).join('');
}

function handleOshiSelectChange(e) {
    const val = e.target.value;
    e.target.value = 'none';
    if (!val || val === 'none' || !MEMBERS[val]) return;
    if (state.selectedOshis.includes(val)) { showMessage('その推しバッジはすでに選択されています。', true); return; }
    if (state.selectedOshis.length >= MAX_OSHI_BADGES) { showMessage(`推しバッジは最大 ${MAX_OSHI_BADGES} つまで選べます。`, true); return; }
    state.selectedOshis.push(val);
    renderSelectedOshiChips();
    saveDraft();
}

function removeSelectedOshi(key) {
    state.selectedOshis = state.selectedOshis.filter(k => k !== key);
    renderSelectedOshiChips();
    saveDraft();
}

function clearSelectedOshis() {
    state.selectedOshis = [];
    renderSelectedOshiChips();
    saveDraft();
}

function toggleSubFeatureBox(cbId, boxId) {
    const cb = document.getElementById(cbId);
    const box = document.getElementById(boxId);
    if (cb && box) box.style.display = cb.checked ? 'block' : 'none';
}
function saveDraft() {
    if (isCurrentlyEditingAnyPost()) return;
    try {
        const draft = {
            category: document.getElementById('category_select').value,
            oshis: state.selectedOshis,
            tags: state.selectedTags,
            name: document.getElementById('name_input').value,
            replyTo: document.getElementById('reply_to_input').value,
            comment: document.getElementById('comment_input').value,
            enableSong: document.getElementById('enable_song_cb').checked,
            songTitle: document.getElementById('song_title_input').value,
            songUrl: document.getElementById('song_url_input').value,
            isSpoiler: document.getElementById('is_spoiler_cb').checked,
            spoilerLabel: document.getElementById('spoiler_label_input').value
        };
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
        const statusEl = document.getElementById('draft_status_text');
        if (statusEl) statusEl.textContent = '💾 下書き保存済み';
    } catch (e) {}
}

function clearDraft(alsoResetInputs = false) {
    try { localStorage.removeItem(DRAFT_STORAGE_KEY); } catch (e) {}
    if (alsoResetInputs) {
        document.getElementById('comment_input').value = '';
        document.getElementById('reply_to_input').value = '';
        document.getElementById('enable_song_cb').checked = false;
        document.getElementById('song_title_input').value = '';
        document.getElementById('song_url_input').value = '';
        toggleSubFeatureBox('enable_song_cb', 'song_fields_box');
        document.getElementById('enable_poll_cb').checked = false;
        document.getElementById('poll_question_input').value = '';
        for (let i = 1; i <= 4; i++) document.getElementById(`poll_opt_${i}`).value = '';
        toggleSubFeatureBox('enable_poll_cb', 'poll_fields_box');
        document.getElementById('is_spoiler_cb').checked = false;
        document.getElementById('spoiler_label_input').value = '';
        toggleSubFeatureBox('is_spoiler_cb', 'spoiler_label_box');
        state.selectedTags = [];
        renderPresetTagChips();
        clearSelectedImage();
        showMessage('下書きをクリアしました。');
    }
}

function restoreDraftOrProfile() {
    try {
        const rawDraft = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (rawDraft) {
            const d = JSON.parse(rawDraft);
            if (d && (d.comment || d.replyTo || (d.tags && d.tags.length > 0) || d.spoilerLabel || d.songUrl)) {
                if (d.category && CATEGORIES[d.category] && d.category !== 'all') {
                    document.getElementById('category_select').value = d.category;
                    filterOshiOptions();
                }
                if (d.name) document.getElementById('name_input').value = String(d.name).slice(0, MAX_NAME_LEN);
                if (d.replyTo) document.getElementById('reply_to_input').value = d.replyTo;
                if (d.comment) document.getElementById('comment_input').value = String(d.comment).slice(0, MAX_COMMENT_LEN);
                if (Array.isArray(d.oshis)) state.selectedOshis = d.oshis.filter(k => MEMBERS[k] && k !== 'none').slice(0, MAX_OSHI_BADGES);
                if (Array.isArray(d.tags)) state.selectedTags = d.tags.filter(t => PRESET_TAGS.includes(t));
                document.getElementById('enable_song_cb').checked = Boolean(d.enableSong);
                document.getElementById('song_title_input').value = String(d.songTitle || '');
                document.getElementById('song_url_input').value = String(d.songUrl || '');
                toggleSubFeatureBox('enable_song_cb', 'song_fields_box');
                document.getElementById('is_spoiler_cb').checked = Boolean(d.isSpoiler);
                document.getElementById('spoiler_label_input').value = String(d.spoilerLabel || '').slice(0, 100);
                toggleSubFeatureBox('is_spoiler_cb', 'spoiler_label_box');
                renderSelectedOshiChips();
                renderPresetTagChips();
                document.getElementById('draft_status_text').textContent = '📝 前回の書きかけ下書きを復元しました';
                return;
            }
        }
    } catch (e) {}

    const prof = loadUserProfile();
    if (!prof) {
        state.selectedOshis = [];
        state.selectedTags = [];
        renderSelectedOshiChips();
        renderPresetTagChips();
        return;
    }
    if (prof.name) document.getElementById('name_input').value = String(prof.name).slice(0, MAX_NAME_LEN);
    if (prof.category && CATEGORIES[prof.category] && prof.category !== 'all') {
        document.getElementById('category_select').value = prof.category;
        filterOshiOptions();
    }
    const savedList = Array.isArray(prof.oshis) ? prof.oshis : (prof.oshi ? [prof.oshi] : []);
    state.selectedOshis = savedList.filter(k => k && k !== 'none' && MEMBERS[k]).slice(0, MAX_OSHI_BADGES);
    state.selectedTags = [];
    renderSelectedOshiChips();
    renderPresetTagChips();
}

function saveUserProfile(name, category, oshis) {
    try {
        const list = Array.isArray(oshis) ? oshis.slice(0, MAX_OSHI_BADGES) : [];
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ name, category, oshis: list }));
    } catch (e) {}
}

function loadUserProfile() {
    try { const raw = localStorage.getItem(PROFILE_STORAGE_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}

function applyDarkMode(isDark) {
    document.body.classList.toggle('dark-mode', isDark);
    const btn = document.getElementById('dark_mode_btn');
    if (btn) btn.textContent = isDark ? '☀️ ライト' : '🌙 ダーク';
}

function toggleDarkMode() {
    const next = !document.body.classList.contains('dark-mode');
    try { localStorage.setItem(DARK_MODE_STORAGE_KEY, next ? '1' : '0'); } catch (e) {}
    applyDarkMode(next);
    const currentTheme = document.getElementById('theme_oshi_select')?.value || 'default';
    applyOshiTheme(currentTheme);
    render();
}

function getRemainingCooldownSec() {
    try {
        const lastTs = Number(localStorage.getItem(COOLDOWN_STORAGE_KEY) || 0);
        if (!lastTs) return 0;
        const elapsedSec = (Date.now() - lastTs) / 1000;
        return Math.max(0, Math.ceil(POST_COOLDOWN_SEC - elapsedSec));
    } catch (e) { return 0; }
}

function recordPostTimestamp() {
    try { localStorage.setItem(COOLDOWN_STORAGE_KEY, String(Date.now())); } catch (e) {}
    startCooldownWatcher();
}

function updateCooldownUI() {
    const submitBtn = document.getElementById('submit_btn');
    const hintBox = document.getElementById('cooldown_hint');
    if (isCurrentlyEditingAnyPost()) {
        hintBox.style.display = 'none';
        submitBtn.disabled = false;
        submitBtn.textContent = '更新する';
        return;
    }
    const remain = getRemainingCooldownSec();
    if (remain > 0) {
        submitBtn.disabled = true;
        submitBtn.textContent = `投稿待機中 (残り ${remain}秒)`;
        hintBox.textContent = `⏳ 連投スパム防止のため、次の新規投稿まであと ${remain} 秒お待ちください。`;
        hintBox.style.display = 'block';
    } else {
        submitBtn.disabled = false;
        submitBtn.textContent = '投稿する';
        hintBox.style.display = 'none';
        if (cooldownTimerId) { clearInterval(cooldownTimerId); cooldownTimerId = null; }
    }
}

function startCooldownWatcher() {
    updateCooldownUI();
    if (cooldownTimerId) clearInterval(cooldownTimerId);
    if (getRemainingCooldownSec() > 0) cooldownTimerId = setInterval(updateCooldownUI, 500);
}

function updateSyncBadge(status, text) {
    const badge = document.getElementById('sync_status_badge');
    badge.className = 'sync-badge' + (status === 'offline' ? ' offline' : status === 'error' ? ' error' : '');
    badge.textContent = text;
}

function handlePostsLoaded() {
    const maxId = postsCache.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0);
    if (!hasRecordedInitialSeen) {
        hasRecordedInitialSeen = true;
        if (initialLastSeenId === 0 && maxId > 0) {
            initialLastSeenId = maxId;
            saveLastSeenId(maxId);
        }
    }
    syncEditingTargetWithPosts();
    render();
}

function initFirebaseOrLocal() {
    const isConfigured = FIREBASE_CONFIG.apiKey &&
        !FIREBASE_CONFIG.apiKey.startsWith('YOUR_') &&
        FIREBASE_CONFIG.databaseURL &&
        !FIREBASE_CONFIG.databaseURL.includes('YOUR_PROJECT_ID');

    if (!isConfigured) {
        useFirebase = false;
        postsCache = loadLocalPosts();
        updateSyncBadge('offline', '💾 ローカル保存モード');
        handlePostsLoaded();
        return;
    }

    try {
        const app = initializeApp(FIREBASE_CONFIG);
        if (RECAPTCHA_ENTERPRISE_SITE_KEY && !RECAPTCHA_ENTERPRISE_SITE_KEY.startsWith('YOUR_')) {
            initializeAppCheck(app, {
                provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_ENTERPRISE_SITE_KEY),
                isTokenAutoRefreshEnabled: true
            });
        }
        auth = getAuth(app);
        onAuthStateChanged(auth, (user) => {
            const email = user?.email || '';
            if (user && ADMIN_EMAILS.includes(email)) {
                isAdminMode = true;
                syncAdminModeUI(email);
            } else {
                isAdminMode = false;
                syncAdminModeUI();
            }
            render();
        });

        db = getDatabase(app);
        useFirebase = true;

        const attendRef = ref(db, 'bbs_event_attendance');
        onValue(attendRef, (snapshot) => {
            const val = snapshot.val();
            eventAttendanceMap = (val && typeof val === 'object') ? val : {};
            renderEventCountdownBanner();
        }, (error) => {
            console.error('Firebase attendance read error:', error);
        });

        const postsRef = ref(db, 'bbs_posts');
        onValue(postsRef, (snapshot) => {
            const val = snapshot.val();
            if (!val) postsCache = [];
            else if (Array.isArray(val)) postsCache = val.filter(Boolean);
            else postsCache = Object.values(val).filter(Boolean);
            updateSyncBadge('online', '🟢 リアルタイム同期中');
            handlePostsLoaded();
        }, (error) => {
            console.error('Firebase read error:', error);
            updateSyncBadge('error', '⚠️ 接続エラー');
        });
    } catch (err) {
        console.error('Firebase init error:', err);
        useFirebase = false;
        postsCache = loadLocalPosts();
        updateSyncBadge('error', '⚠️ Firebase初期化エラー');
        handlePostsLoaded();
    }
}

function loadLocalPosts() {
    try {
        const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
}

function saveLocalPosts(posts) {
    try { localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(posts)); return true; }
    catch (e) { alert('ブラウザの保存容量上限に達しました。'); return false; }
}

async function getNextPostId() {
    if (!useFirebase) return postsCache.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1;
    const counterRef = ref(db, 'bbs_meta/last_id');
    const result = await runTransaction(counterRef, (current) => {
        const fallbackMax = postsCache.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0);
        const base = Math.max(Number(current) || 0, fallbackMax);
        return base + 1;
    });
    return result.snapshot.val();
}

function setPostFormOpen(isOpen) {
    const wrapper = document.getElementById('post_form_wrapper');
    const btn = document.getElementById('toggle_post_form_btn');
    const icon = document.getElementById('toggle_post_form_icon');
    const isEditing = isCurrentlyEditingAnyPost();
    if (isOpen) {
        wrapper.style.display = 'block';
        btn.firstElementChild.textContent = isEditing ? '✏️ 編集フォームを閉じる' : '📝 新規投稿フォームを閉じる';
        icon.textContent = '▲';
        updateCooldownUI();
    } else {
        wrapper.style.display = 'none';
        btn.firstElementChild.textContent = isEditing ? '✏️ 編集フォームを開く（編集中）' : '📝 新規投稿フォームを開く';
        icon.textContent = '▼';
    }
}

function togglePostForm() {
    setPostFormOpen(document.getElementById('post_form_wrapper').style.display === 'none');
}

function toggleManageForm() {
    const wrapper = document.getElementById('manage_form_wrapper');
    const btn = document.getElementById('toggle_manage_form_btn');
    const icon = document.getElementById('toggle_manage_form_icon');
    const isHidden = wrapper.style.display === 'none';
    if (isHidden) {
        wrapper.style.display = 'grid';
        btn.firstElementChild.textContent = '🔧 投稿の編集・🗑️ 削除メニューを閉じる';
        icon.textContent = '▲';
    } else {
        wrapper.style.display = 'none';
        btn.firstElementChild.textContent = '🔧 投稿の編集・🗑️ 削除メニューを開く';
        icon.textContent = '▼';
    }
}

function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    return {
        r: parseInt(clean.substring(0, 2), 16),
        g: parseInt(clean.substring(2, 4), 16),
        b: parseInt(clean.substring(4, 6), 16)
    };
}

function mixWithWhite(hex, whiteRatio) {
    const { r, g, b } = hexToRgb(hex);
    return `rgb(${Math.round(r + (255 - r) * whiteRatio)}, ${Math.round(g + (255 - g) * whiteRatio)}, ${Math.round(b + (255 - b) * whiteRatio)})`;
}

function darkenHex(hex, factor) {
    const { r, g, b } = hexToRgb(hex);
    return `rgb(${Math.round(r * factor)}, ${Math.round(g * factor)}, ${Math.round(b * factor)})`;
}

function getRelativeLuminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    const toLinear = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function getReadableAccentColor(hex, isDark) {
    const lum = getRelativeLuminance(hex);
    if (isDark) {
        if (lum < 0.12) return mixWithWhite(hex, 0.58);
        if (lum < 0.25) return mixWithWhite(hex, 0.35);
        return hex;
    } else {
        if (lum > 0.72) return darkenHex(hex, 0.44);
        if (lum > 0.50) return darkenHex(hex, 0.56);
        if (lum > 0.34) return darkenHex(hex, 0.72);
        return hex;
    }
}

function getContrastTextColor(hex) {
    return getRelativeLuminance(hex) > 0.36 ? '#222222' : '#ffffff';
}

function updatePWATheme(themeColor, bgColor, iconLabel) {
    const meta = document.getElementById('meta_theme_color');
    if (meta) meta.setAttribute('content', themeColor);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, mixWithWhite(themeColor, 0.22));
    grad.addColorStop(1, themeColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(256, 230, 145, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '150px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🎀', 256, 238);

    ctx.fillStyle = getContrastTextColor(themeColor);
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(iconLabel, 256, 435);

    const iconDataUrl = canvas.toDataURL('image/png');
    const appleIcon = document.getElementById('apple_touch_icon');
    if (appleIcon) appleIcon.href = iconDataUrl;

    const manifest = {
        name: 'ラブライバー集会場！掲示板',
        short_name: iconLabel,
        start_url: location.href,
        display: 'standalone',
        background_color: bgColor,
        theme_color: themeColor,
        icons: [{ src: iconDataUrl, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }]
    };
    const manifestBlob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
    const manifestLink = document.getElementById('pwa_manifest');
    if (manifestLink) manifestLink.href = URL.createObjectURL(manifestBlob);
}

function applyOshiTheme(themeKey) {
    const root = document.documentElement;
    const isDark = document.body.classList.contains('dark-mode');
    const targetTheme = GROUP_THEMES[themeKey] || (themeKey && themeKey !== 'none' ? MEMBERS[themeKey] : null);
    if (!themeKey || themeKey === 'default' || !targetTheme) {
        root.style.setProperty('--theme-color', '#e4007f');
        root.style.setProperty('--theme-accent', isDark ? '#ff66b8' : '#e4007f');
        root.style.setProperty('--theme-text', '#ffffff');
        root.style.setProperty('--theme-bg', isDark ? '#16151d' : '#fff5f8');
        root.style.setProperty('--theme-border', isDark ? '#4c3b4d' : '#f3c6d8');
        root.style.setProperty('--theme-badge-bg', isDark ? '#3a2234' : '#ffe0ef');
        root.style.setProperty('--theme-badge-text', isDark ? '#ff99cf' : '#c2006b');
        updatePWATheme('#e4007f', '#fff5f8', 'ライバー集会場');
        return;
    }
    const mainColor = targetTheme.bg;
    const textColor = getContrastTextColor(mainColor);
    const accentColor = getReadableAccentColor(mainColor, isDark);
    const bgColor = isDark ? '#16151d' : mixWithWhite(mainColor, 0.94);
    const borderColor = isDark ? mixWithWhite(mainColor, 0.25) : mixWithWhite(mainColor, 0.68);
    const badgeBg = isDark ? darkenHex(mainColor, 0.32) : mixWithWhite(mainColor, 0.86);
    const badgeText = isDark ? mixWithWhite(mainColor, 0.78) : getReadableAccentColor(mainColor, false);

    root.style.setProperty('--theme-color', mainColor);
    root.style.setProperty('--theme-accent', accentColor);
    root.style.setProperty('--theme-text', textColor);
    root.style.setProperty('--theme-bg', bgColor);
    root.style.setProperty('--theme-border', borderColor);
    root.style.setProperty('--theme-badge-bg', badgeBg);
    root.style.setProperty('--theme-badge-text', badgeText);

    const shortName = targetTheme.shortName || (targetTheme.isGroup ? targetTheme.name : ((targetTheme.name.split(' ')[1] || targetTheme.name) + '推し'));
    updatePWATheme(mainColor, mixWithWhite(mainColor, 0.94), shortName);
}

function changeThemeOshi(themeKey) {
    try { localStorage.setItem(THEME_STORAGE_KEY, themeKey); } catch (e) {}
    applyOshiTheme(themeKey);
}

async function hashPassword(plain) {
    if (!plain) return '';
    if (window.crypto && window.crypto.subtle) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(plain));
        return 'sha256:' + Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return plain;
}

async function verifyPostPassword(inputPlain, storedPass) {
    if (isAdminMode) return 'admin';
    if (!inputPlain || !storedPass) return null;
    const inputHash = await hashPassword(inputPlain);
    if (storedPass.startsWith('sha256:')) return inputHash === storedPass ? 'user' : null;
    return inputPlain === storedPass ? 'user' : null;
}

function showMessage(text, isError = false) {
    const box = document.getElementById('msg_box');
    box.textContent = text;
    box.className = isError ? 'msg error' : 'msg';
    box.style.display = 'block';
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function formatComment(text, hideSpoilers, highlightQuery = '') {
    if (hideSpoilers) {
        const escaped = escapeHtml(text);
        return escaped.replace(/\[spoiler\]([\s\S]*?)\[\/spoiler\]/g, '<span class="inline-spoiler-locked" title="ネタバレ回避モードONのためロックされています">🙈 ネタバレ回避中</span>');
    }
    const tokenRegex = /(\[spoiler\][\s\S]*?\[\/spoiler\])/g;
    const parts = String(text ?? '').split(tokenRegex);
    return parts.map(part => {
        const spoilerMatch = part.match(/^\[spoiler\]([\s\S]*?)\[\/spoiler\]$/);
        if (spoilerMatch) {
            const innerFormatted = linkifyAndHighlight(spoilerMatch[1], highlightQuery);
            return `<span class="inline-spoiler" data-inline-spoiler="1" title="クリックでネタバレを表示/非表示">${innerFormatted}</span>`;
        }
        return linkifyAndHighlight(part, highlightQuery);
    }).join('');
}

function nowFormatted() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function initSelects() {
    const catSelect = document.getElementById('category_select');
    const oshiSelect = document.getElementById('oshi_select');
    const searchOshiSelect = document.getElementById('search_oshi_select');
    const searchTagSelect = document.getElementById('search_tag_select');
    const themeOshiSelect = document.getElementById('theme_oshi_select');

    catSelect.innerHTML = Object.entries(CATEGORIES).filter(([k]) => k !== 'all')
        .map(([k, label]) => `<option value="${k}">${escapeHtml(label)}</option>`).join('');

    oshiSelect.innerHTML = Object.entries(MEMBERS)
        .map(([k, info]) => `<option value="${k}" data-group="${info.group}">${escapeHtml(info.name)}</option>`).join('');

    const groupThemeOptionsHtml = Object.entries(GROUP_THEMES)
        .map(([k, info]) => `<option value="${k}">${escapeHtml(info.name)}</option>`).join('');

    const groupedMemberThemeOptionsHtml = GROUP_MEMBER_ORDER.map(grp => {
        const itemsHtml = grp.keys.filter(k => MEMBERS[k] && !MEMBERS[k].isGroup)
            .map(k => `<option value="${k}">${escapeHtml(MEMBERS[k].name)}</option>`).join('');
        return `<optgroup label="${escapeHtml(grp.label)}">${itemsHtml}</optgroup>`;
    }).join('');

    const searchGroupOshiHtml = Object.entries(MEMBERS).filter(([k, info]) => info.isGroup)
        .map(([k, info]) => `<option value="${k}">${escapeHtml(getOshiBadgeText(info))}</option>`).join('');

    const searchMemberOshiHtml = Object.entries(MEMBERS).filter(([k, info]) => k !== 'none' && !info.isGroup)
        .map(([k, info]) => `<option value="${k}">${escapeHtml(getOshiBadgeText(info))}</option>`).join('');

    searchOshiSelect.innerHTML = '<option value="all">すべての推し・箱推し</option>' +
        `<optgroup label="🌈 グループ箱推し">${searchGroupOshiHtml}</optgroup>` +
        `<optgroup label="💖 メンバー推し">${searchMemberOshiHtml}</optgroup>`;

    searchTagSelect.innerHTML = '<option value="all">すべての話題タグ</option>' +
        PRESET_TAGS.map(t => `<option value="${escapeHtml(t)}">#${escapeHtml(t)}</option>`).join('');

    themeOshiSelect.innerHTML = '<option value="default">デフォルト（ラブライブピンク）</option>' +
        `<optgroup label="🌈 グループカラー">${groupThemeOptionsHtml}</optgroup>` +
        groupedMemberThemeOptionsHtml;
}

function filterOshiOptions() {
    const selectedCat = document.getElementById('category_select').value;
    const oshiSelect = document.getElementById('oshi_select');
    for (const opt of oshiSelect.options) {
        const group = opt.getAttribute('data-group');
        if (group === 'all' || selectedCat === 'other' || group === selectedCat) {
            opt.style.display = ''; opt.disabled = false;
        } else {
            opt.style.display = 'none'; opt.disabled = true;
        }
    }
    oshiSelect.value = 'none';
}

function wrapWithSpoiler() {
    const textarea = document.getElementById('comment_input');
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selected = text.substring(start, end) || 'ここにネタバレ内容を入力';
    const replacement = '[spoiler]' + selected + '[/spoiler]';
    textarea.value = text.substring(0, start) + replacement + text.substring(end);
    textarea.focus();
    textarea.setSelectionRange(start + 9, start + 9 + selected.length);
    saveDraft();
}

// 🛡️ ブラウザ内AI（NSFWJS）による不適切画像チェック
let nsfwModelPromise = null;

function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
        if (document.querySelector(`script[src="${src}"]`)) {
            resolve();
            return;
        }
        const s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Script load failed: ' + src));
        document.head.appendChild(s);
    });
}

async function getNsfwModel() {
    if (!nsfwModelPromise) {
        nsfwModelPromise = (async () => {
            await loadScriptOnce('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js');
            await loadScriptOnce('https://cdn.jsdelivr.net/npm/nsfwjs@4.1.0/dist/nsfwjs.min.js');
            if (!window.nsfwjs) throw new Error('nsfwjs unavailable');
            return await window.nsfwjs.load();
        })().catch((err) => {
            nsfwModelPromise = null;
            throw err;
        });
    }
    return nsfwModelPromise;
}

async function checkImageSafety(imgElement) {
    try {
        const model = await getNsfwModel();
        const predictions = await model.classify(imgElement);
        const pornScore = predictions.find(p => p.className === 'Porn')?.probability || 0;
        const hentaiScore = predictions.find(p => p.className === 'Hentai')?.probability || 0;
        // 水着衣装やフィギュア等の誤判定を避けつつ、露骨なアダルト画像をブロック（しきい値 0.75）
        if (pornScore >= 0.75 || hentaiScore >= 0.75) {
            return { safe: false };
        }
        return { safe: true };
    } catch (e) {
        // 通信環境等でAIモデルが読み込めない場合は投稿自体を止めずに通過させる
        console.warn('NSFW check skipped:', e);
        return { safe: true };
    }
}

function previewImage(input) {
    const wrap = document.getElementById('image_preview_wrap');
    const img = document.getElementById('image_preview_img');
    const noteEl = document.getElementById('image_limit_note');
    if (!input.files || !input.files[0]) { state.selectedImageDataUrl = null; wrap.style.display = 'none'; return; }

    if (noteEl) {
        noteEl.textContent = '⏳ 画像の安全性とサイズを自動チェック中です...';
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const tempImg = new Image();
        tempImg.onload = async function() {
            const safety = await checkImageSafety(tempImg);
            if (noteEl) {
                noteEl.textContent = '※ 1枚まで添付できます（スマホの写真も自動でサイズ調整されるため、そのまま選べます）';
            }
            if (!safety.safe) {
                state.selectedImageDataUrl = null;
                wrap.style.display = 'none';
                input.value = '';
                showMessage('🚫 公序良俗に反する可能性が高い画像（わいせつ・露骨な表現等）と判定されたため添付できません。', true);
                return;
            }

            const maxDim = 2048;
            let w = tempImg.width, h = tempImg.height;
            if (w > maxDim || h > maxDim) {
                if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
                else { w = Math.round(w * maxDim / h); h = maxDim; }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w; canvas.height = h;
            canvas.getContext('2d').drawImage(tempImg, 0, 0, w, h);
            const compressed = canvas.toDataURL('image/jpeg', 0.88);
            if (compressed.length > MAX_IMAGE_DATA_URL_LEN) {
                state.selectedImageDataUrl = null; wrap.style.display = 'none'; input.value = '';
                showMessage('画像サイズが大きすぎるため添付できません。別の画像をお試しください。', true);
                return;
            }
            state.selectedImageDataUrl = compressed; img.src = compressed; wrap.style.display = 'flex';
        };
        tempImg.src = e.target.result;
    };
    reader.readAsDataURL(input.files[0]);
}

function clearSelectedImage() {
    document.getElementById('image_input').value = '';
    document.getElementById('image_preview_wrap').style.display = 'none';
    state.selectedImageDataUrl = null;
}

function openLightbox(src) {
    const modal = document.getElementById('image_lightbox_modal');
    const img = document.getElementById('lightbox_img');
    if (!modal || !img || !src) return;
    img.src = src;
    modal.style.display = 'flex';
}

function closeLightbox() {
    const modal = document.getElementById('image_lightbox_modal');
    const img = document.getElementById('lightbox_img');
    if (modal) modal.style.display = 'none';
    if (img) img.src = '';
}

function setReply(id) {
    setPostFormOpen(true);
    const replyInput = document.getElementById('reply_to_input');
    replyInput.value = id;
    replyInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('comment_input').focus();
    saveDraft();
}

function resetForm() {
    const editInput = document.getElementById('edit_target_id');
    editInput.value = '';
    editInput.dataset.originalDate = '';
    document.getElementById('form_title').textContent = '📝 新規投稿 / リプライ';
    document.getElementById('cancel_edit_btn').style.display = 'none';
    document.getElementById('name_input').value = '';
    document.getElementById('reply_to_input').value = '';
    document.getElementById('comment_input').value = '';
    document.getElementById('pass_input').value = '';
    document.getElementById('pass_input').placeholder = '編集・削除用パスワード（任意）';

    document.getElementById('enable_song_cb').checked = false;
    document.getElementById('song_title_input').value = '';
    document.getElementById('song_url_input').value = '';
    toggleSubFeatureBox('enable_song_cb', 'song_fields_box');

    document.getElementById('enable_poll_cb').checked = false;
    document.getElementById('poll_question_input').value = '';
    for (let i = 1; i <= 4; i++) document.getElementById(`poll_opt_${i}`).value = '';
    toggleSubFeatureBox('enable_poll_cb', 'poll_fields_box');

    document.getElementById('is_spoiler_cb').checked = false;
    document.getElementById('spoiler_label_input').value = '';
    toggleSubFeatureBox('is_spoiler_cb', 'spoiler_label_box');

    document.getElementById('existing_image_wrap').style.display = 'none';
    document.getElementById('remove_image_cb').checked = false;
    state.selectedOshis = [];
    state.selectedTags = [];
    renderSelectedOshiChips();
    renderPresetTagChips();
    clearSelectedImage();
    restoreDraftOrProfile();
    if (state.cat !== 'all') {
        document.getElementById('category_select').value = state.cat;
        filterOshiOptions();
    }
    updateCooldownUI();
    setPostFormOpen(false);
}

function cancelEdit() { resetForm(); showMessage('編集モードをキャンセルしました。'); }

function collectSongFromForm() {
    if (!document.getElementById('enable_song_cb').checked) return null;
    const rawUrl = document.getElementById('song_url_input').value.trim();
    const title = document.getElementById('song_title_input').value.trim().slice(0, 100);
    if (!rawUrl && !title) return null;
    const safeUrl = sanitizeHttpUrl(rawUrl);
    if (!safeUrl) throw new Error('楽曲リンクには https:// または http:// から始まる有効なURLを入力してください。');
    return { title, url: safeUrl };
}

function collectPollFromForm(existingPoll = null) {
    if (!document.getElementById('enable_poll_cb').checked) return null;
    const question = document.getElementById('poll_question_input').value.trim().slice(0, 100);
    const rawOpts = [];
    for (let i = 1; i <= 4; i++) {
        const val = document.getElementById(`poll_opt_${i}`).value.trim().slice(0, 50);
        if (val) rawOpts.push(val);
    }
    if (!question || rawOpts.length < 2) {
        throw new Error('アンケートを付ける場合は「質問文」と「2つ以上の選択肢」を入力してください。');
    }
    const options = rawOpts.map((label, idx) => {
        const prevVotes = (existingPoll && Array.isArray(existingPoll.options) && existingPoll.options[idx] && existingPoll.options[idx].label === label)
            ? (Number(existingPoll.options[idx].votes) || 0)
            : 0;
        return { label, votes: prevVotes };
    });
    return { question, options };
}

async function handlePostSubmit(e) {
    e.preventDefault();
    const submitBtn = document.getElementById('submit_btn');
    const editInput = document.getElementById('edit_target_id');
    const editTargetId = editInput.value;

    if (!editTargetId) {
        const remain = getRemainingCooldownSec();
        if (remain > 0) { updateCooldownUI(); showMessage(`連投防止のため、あと ${remain} 秒待ってから投稿してください。`, true); return; }
    }

    const rawCategory = document.getElementById('category_select').value;
    const category = CATEGORIES[rawCategory] && rawCategory !== 'all' ? rawCategory : 'other';
    const oshisToSave = state.selectedOshis.slice(0, MAX_OSHI_BADGES);
    const primaryOshi = oshisToSave[0] || 'none';
    const tagsToSave = [...state.selectedTags];
    const name = document.getElementById('name_input').value.trim();
    const replyRaw = document.getElementById('reply_to_input').value.trim();
    const parsedReply = replyRaw !== '' ? parseInt(replyRaw, 10) : null;
    const replyTo = (parsedReply !== null && Number.isFinite(parsedReply) && parsedReply > 0) ? parsedReply : null;
    const comment = document.getElementById('comment_input').value.trim();
    const isSpoiler = document.getElementById('is_spoiler_cb').checked;
    const spoilerLabel = document.getElementById('spoiler_label_input').value.trim().slice(0, 100);
    const rawPass = document.getElementById('pass_input').value;
    const removeImage = document.getElementById('remove_image_cb').checked;

    if (!name || !comment) { showMessage('名前とコメントは必須です。', true); return; }
    if (name.length > MAX_NAME_LEN) { showMessage(`名前は ${MAX_NAME_LEN} 文字以内で入力してください。`, true); return; }
    if (comment.length > MAX_COMMENT_LEN) { showMessage(`コメントは ${MAX_COMMENT_LEN} 文字以内で入力してください。`, true); return; }

    let songData = null;
    let pollData = null;
    try {
        songData = collectSongFromForm();
        const existingTarget = editTargetId ? postsCache.find(p => Number(p.id) === parseInt(editTargetId, 10)) : null;
        pollData = collectPollFromForm(existingTarget?.poll || null);
    } catch (valErr) {
        showMessage(valErr.message, true);
        return;
    }

    const pollTexts = pollData ? [pollData.question, ...pollData.options.map(o => o.label)] : [];
    const matchedNg = findMatchedNgWord(name, comment, spoilerLabel, songData?.title || '', ...pollTexts);
    if (matchedNg) { showMessage(`🚫 不適切な表現・禁止ワード（「${matchedNg}」）が含まれているため投稿できません。`, true); return; }

    submitBtn.disabled = true;
    try {
        if (!editTargetId) {
            const newId = await getNextPostId();
            const hashedPass = await hashPassword(rawPass);
            const newPost = {
                id: newId, category, oshi: primaryOshi, oshis: oshisToSave, tags: tagsToSave,
                reply_to: replyTo, name, comment, image: state.selectedImageDataUrl || null,
                song: songData, poll: pollData,
                is_spoiler: isSpoiler, spoiler_label: spoilerLabel, date: nowFormatted(),
                pass: hashedPass, likes: 0, reports: 0, pinned: false
            };
            if (useFirebase) await set(ref(db, `bbs_posts/${newId}`), newPost);
            else {
                const nextPosts = [...postsCache, newPost];
                if (saveLocalPosts(nextPosts)) { postsCache = nextPosts; render(); }
            }
            initialLastSeenId = Math.max(initialLastSeenId, newId);
            saveLastSeenId(initialLastSeenId);
            saveUserProfile(name, category, oshisToSave);
            clearDraft(false);
            recordPostTimestamp();
            state.page = 1;
            resetForm();
            showMessage(`新規投稿（No.${newId}）を送信しました！`);
        } else {
            const rawTargetId = parseInt(editTargetId, 10);
            const originalDate = editInput.dataset.originalDate || '';
            let target = postsCache.find(p => Number(p.id) === rawTargetId);
            if (!target || (originalDate && target.date !== originalDate)) {
                target = postsCache.find(p => originalDate && p.date === originalDate);
            }
            if (!target) { showMessage('編集対象の投稿はすでに削除されたため、更新を中止しました。', true); resetForm(); return; }
            const actualTargetId = Number(target.id);
            let nextImage = target.image || null;
            if (state.selectedImageDataUrl) nextImage = state.selectedImageDataUrl;
            else if (removeImage) nextImage = null;

            const nextPass = rawPass !== '' ? await hashPassword(rawPass) : (target.pass || '');
            const updates = {
                category, oshi: primaryOshi, oshis: oshisToSave, tags: tagsToSave,
                reply_to: replyTo, name, comment, image: nextImage,
                song: songData, poll: pollData,
                is_spoiler: isSpoiler, spoiler_label: spoilerLabel,
                date: nowFormatted() + ' (編集済)', pass: nextPass
            };
            if (useFirebase) await update(ref(db, `bbs_posts/${actualTargetId}`), updates);
            else { Object.assign(target, updates); if (saveLocalPosts(postsCache)) render(); }
            resetForm();
            showMessage(`投稿番号 ${actualTargetId} を編集しました！`);
        }
    } catch (err) {
        console.error(err);
        showMessage('送信中にエラーが発生しました。', true);
    } finally {
        updateCooldownUI();
    }
}

async function handleDeleteSubmit(e) {
    e.preventDefault();
    if (isCurrentlyEditingAnyPost()) { showMessage('⚠️ 投稿の編集中は削除操作を行えません。', true); return; }
    const deleteId = parseInt(document.getElementById('delete_id_input').value, 10);
    const deletePass = document.getElementById('delete_pass_input').value;
    const target = postsCache.find(p => Number(p.id) === deleteId);
    if (!target) { showMessage('指定された投稿番号が見つかりません。', true); return; }

    const role = await verifyPostPassword(deletePass, target.pass);
    if (role) {
        try {
            await removeAndReindexPosts(deleteId);
            document.getElementById('delete_id_input').value = '';
            document.getElementById('delete_pass_input').value = '';
            const prefix = role === 'admin' ? '🛡️ 【管理者権限】' : '';
            showMessage(`${prefix}投稿番号 ${deleteId} を削除し、番号を振り直しました。`);
        } catch (err) {
            console.error(err);
            showMessage('削除中にエラーが発生しました。', true);
        }
    } else {
        showMessage('パスワードが一致しないため削除できません。', true);
    }
}

async function handleEditLoad(e) {
    e.preventDefault();
    const editId = parseInt(document.getElementById('edit_id_input').value, 10);
    const editPass = document.getElementById('edit_pass_input').value;
    const target = postsCache.find(p => Number(p.id) === editId);
    if (!target) { showMessage('指定された投稿番号が見つかりません。', true); return; }

    const role = await verifyPostPassword(editPass, target.pass);
    if (role) {
        document.getElementById('edit_id_input').value = '';
        document.getElementById('edit_pass_input').value = '';
        populateEditForm(target, role === 'admin');
    } else {
        showMessage('パスワードが一致しないため編集できません。', true);
    }
}

async function toggleLike(id) {
    const numId = Number(id);
    if (!Number.isFinite(numId)) return;
    const target = postsCache.find(p => Number(p.id) === numId);
    const uniqueKey = target ? getPostUniqueKey(target) : '';
    const alreadyLiked = target ? isPostLiked(target) : state.likedIds.has(numId);
    const delta = alreadyLiked ? -1 : 1;

    if (alreadyLiked) {
        state.likedIds.delete(numId);
        if (uniqueKey) likedKeysSet.delete(uniqueKey);
    } else {
        state.likedIds.add(numId);
        if (uniqueKey) likedKeysSet.add(uniqueKey);
    }
    saveIdSet(LIKED_IDS_STORAGE_KEY, state.likedIds);
    saveStringSet(LIKED_KEYS_STORAGE_KEY, likedKeysSet);

    if (target) target.likes = Math.max(0, (Number(target.likes) || 0) + delta);
    render();

    if (useFirebase) {
        try {
            const likesRef = ref(db, `bbs_posts/${numId}/likes`);
            await runTransaction(likesRef, (currentLikes) => Math.max(0, (Number(currentLikes) || 0) + delta));
        } catch (err) { console.error(err); }
    } else if (target) {
        saveLocalPosts(postsCache);
    }
}

async function reportPost(id) {
    const numId = Number(id);
    if (state.reportedIds.has(numId)) { showMessage('この投稿はすでに通報済みです。', true); return; }
    if (!confirm(`投稿 No.${numId} を不適切な投稿として通報しますか？`)) return;
    state.reportedIds.add(numId);
    saveIdSet(REPORTED_IDS_STORAGE_KEY, state.reportedIds);

    if (useFirebase) {
        try {
            const repRef = ref(db, `bbs_posts/${numId}/reports`);
            await runTransaction(repRef, (cur) => (Number(cur) || 0) + 1);
            showMessage(`🚩 投稿 No.${numId} の通報を受け付けました。`);
        } catch (err) { console.error(err); }
    } else {
        const target = postsCache.find(p => Number(p.id) === numId);
        if (target) { target.reports = (Number(target.reports) || 0) + 1; saveLocalPosts(postsCache); render(); }
        showMessage(`🚩 投稿 No.${numId} の通報を受け付けました。`);
    }
}

function showReplyPreview(targetEl, replyToId) {
    const tooltip = document.getElementById('reply_preview_tooltip');
    const targetPost = postsCache.find(p => Number(p.id) === Number(replyToId));
    if (!targetPost) {
        tooltip.innerHTML = `<strong>No.${escapeHtml(replyToId)}</strong><div style="color:var(--text-sub);margin-top:4px;">元の投稿は削除されたか見つかりません。</div>`;
    } else {
        const snippet = String(targetPost.comment || '').slice(0, 120) + ((targetPost.comment || '').length > 120 ? '…' : '');
        tooltip.innerHTML = `
            <div style="font-weight:bold;color:var(--theme-accent);margin-bottom:4px;">↩ No.${targetPost.id} ${escapeHtml(targetPost.name)}</div>
            <div style="white-space:pre-wrap;line-height:1.4;">${escapeHtml(snippet)}</div>
        `;
    }
    const rect = targetEl.getBoundingClientRect();
    tooltip.style.display = 'block';
    const top = Math.min(window.innerHeight - tooltip.offsetHeight - 12, rect.bottom + 6);
    const left = Math.min(window.innerWidth - tooltip.offsetWidth - 12, Math.max(12, rect.left));
    tooltip.style.top = `${Math.max(12, top)}px`;
    tooltip.style.left = `${left}px`;
}

function hideReplyPreview() {
    const tooltip = document.getElementById('reply_preview_tooltip');
    if (tooltip) tooltip.style.display = 'none';
}

function toggleReplyThread(postId) {
    const numId = Number(postId);
    if (state.expandedReplyIds.has(numId)) state.expandedReplyIds.delete(numId);
    else state.expandedReplyIds.add(numId);
    render();
}

function selectCategory(cat) {
    state.cat = cat;
    state.page = 1;
    if (cat !== 'all' && !isCurrentlyEditingAnyPost()) {
        document.getElementById('category_select').value = cat;
        filterOshiOptions();
        if (state.selectedOshis.length > 0) {
            state.selectedOshis = [];
            renderSelectedOshiChips();
            saveDraft();
        }
    }
    render();
}

function selectSortMode(sortKey) {
    state.sortBy = sortKey;
    state.page = 1;
    render();
}

function handleSearchSubmit(e) {
    e.preventDefault();
    state.q = document.getElementById('search_q_input').value.trim();
    state.oshi = document.getElementById('search_oshi_select').value;
    state.tag = document.getElementById('search_tag_select').value;
    state.page = 1;
    render();
}

function filterByTagPill(tag) {
    state.tag = tag;
    state.page = 1;
    document.getElementById('search_tag_select').value = tag;
    document.getElementById('list-top').scrollIntoView({ behavior: 'smooth' });
    render();
}

function clearSearch() {
    state.q = ''; state.oshi = 'all'; state.tag = 'all'; state.page = 1;
    document.getElementById('search_q_input').value = '';
    document.getElementById('search_oshi_select').value = 'all';
    document.getElementById('search_tag_select').value = 'all';
    render();
}

function toggleHideSpoiler() { state.hideSpoiler = !state.hideSpoiler; state.page = 1; render(); }
function toggleOnlyImage() { state.onlyImage = !state.onlyImage; state.page = 1; render(); }
function changePage(page) { state.page = page; render(); document.getElementById('list-top').scrollIntoView({ behavior: 'smooth' }); }

function jumpToPost(id) {
    const el = document.getElementById('post-' + id);
    if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
        state.cat = 'all'; state.sortBy = 'newest'; state.q = ''; state.oshi = 'all'; state.tag = 'all'; state.onlyImage = false; state.page = 1;
        render();
        setTimeout(() => { document.getElementById('post-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50);
    }
}

function markAllAsRead() {
    const maxId = postsCache.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0);
    initialLastSeenId = maxId;
    saveLastSeenId(maxId);
    render();
}

function buildAdminCardActionsHtml(row) {
    if (!isAdminMode) return '';
    const repCount = Number(row.reports) || 0;
    const resetBtnHtml = repCount > 0
        ? `<button type="button" class="admin-card-btn" data-admin-reset-report-id="${row.id}">🚩 通報リセット (${repCount})</button>`
        : '';
    return `
        <span class="admin-card-actions">
            ${resetBtnHtml}
            <button type="button" class="admin-card-btn" data-admin-pin-id="${row.id}">${row.pinned ? '📌 固定解除' : '📌 ピン留め'}</button>
            <button type="button" class="admin-card-btn" data-admin-edit-id="${row.id}">✏️ 編集</button>
            <button type="button" class="admin-card-btn danger" data-admin-del-id="${row.id}">🗑️ 削除</button>
        </span>
    `;
}

function buildShareActionsHtml(row) {
    const xUrl = buildXShareUrl(row);
    const saved = isPostBookmarked(row);
    return `
        <button type="button" class="share-btn ${saved ? 'bookmarked' : ''}" data-bookmark-id="${row.id}" title="ブックマーク保存/解除">${saved ? '🔖 保存済' : '🔖 保存'}</button>
        <button type="button" class="share-btn" data-copy-link-id="${row.id}" title="この投稿へのリンクをコピー">🔗 リンク</button>
        <a href="${escapeHtml(xUrl)}" target="_blank" rel="noopener noreferrer" class="share-btn" title="Xでシェア">𝕏 シェア</a>
    `;
}

function buildPostBodyHtml(row) {
    const isSpoiler = Boolean(row.is_spoiler);
    const reportLimit = row.image ? 2 : REPORT_HIDE_THRESHOLD;
    const isReported = (Number(row.reports) || 0) >= reportLimit;
    const spoilerTitle = row.spoiler_label ? highlightText(row.spoiler_label, state.q) : 'ネタバレ注意！内容を表示する';
    const tagsHtml = buildPostTagsHtml(row);
    const commentHtml = `<div class="post-comment">${formatComment(row.comment, state.hideSpoiler, state.q)}</div>`;
    const songHtml = buildSongCardHtml(row);
    const pollHtml = buildPollCardHtml(row);
    const imageHtml = row.image ? `<div class="post-image-wrap"><img src="${escapeHtml(row.image)}" alt="添付画像" data-zoom-img="1"></div>` : '';
    const inner = tagsHtml + commentHtml + songHtml + pollHtml + imageHtml;

    if (isReported) return `<details class="reported-box"><summary>🚩 通報が一定数集まったため自動折りたたみ中です（クリックして内容を確認）</summary><div style="margin-top:8px;">${inner}</div></details>`;
    if (isSpoiler) return `<details class="spoiler-box"><summary>⚠️ ${spoilerTitle}</summary>${inner}</details>`;
    return inner;
}

function render() {
    const posts = postsCache;
    if (state.showStats) renderStats();

    const repliesMap = new Map();
    for (const p of posts) {
        if (p.reply_to != null && p.reply_to !== '') {
            const parentId = Number(p.reply_to);
            if (!repliesMap.has(parentId)) repliesMap.set(parentId, []);
            repliesMap.get(parentId).push(p);
        }
    }
    for (const list of repliesMap.values()) list.sort((a, b) => Number(a.id) - Number(b.id));

    const unreadPosts = posts.filter(p => Number(p.id) > initialLastSeenId);
    const unreadBanner = document.getElementById('unread_banner');
    if (unreadPosts.length > 0) {
        document.getElementById('unread_banner_text').textContent = `✨ 前回のアクセス以降に ${unreadPosts.length} 件の新しい投稿があります！`;
        unreadBanner.style.display = 'flex';
    } else {
        unreadBanner.style.display = 'none';
    }

    const pinnedPosts = posts.filter(p => Boolean(p.pinned)).sort((a, b) => Number(b.id) - Number(a.id));
    const pinnedSection = document.getElementById('pinned_section');
    const pinnedList = document.getElementById('pinned_list');
    if (pinnedPosts.length > 0) {
        pinnedList.innerHTML = pinnedPosts.map(row => {
            const catName = CATEGORIES[row.category] || 'その他';
            const oshiBadges = buildOshiBadgesHtml(row);
            return `
                <div class="pickup-card" style="border-color:#91caff;">
                    <div class="post-header">
                        <span class="pinned-badge">📌 固定表示</span>
                        <strong>No.${row.id}</strong>
                        <span class="badge">${escapeHtml(catName)}</span>
                        <strong>${highlightText(row.name, state.q)}</strong>
                        ${oshiBadges}
                        <span class="jump-link" style="color:#1890ff;" data-jump-id="${row.id}">元の投稿へ移動 ↓</span>
                    </div>
                    ${buildPostBodyHtml(row)}
                    <div class="post-footer"><div class="post-footer-right">${buildShareActionsHtml(row)}${buildAdminCardActionsHtml(row)}</div></div>
                </div>
            `;
        }).join('');
        pinnedSection.style.display = 'block';
    } else {
        pinnedSection.style.display = 'none';
    }

    // 🔥 直近で急上昇中の投稿 TOP3（24時間 / 7日間 / 30日間 切り替え対応）
    const nowMs = Date.now();
    const activeTrendingWindow = TRENDING_WINDOWS.find(w => w.hours === state.trendingHours) || TRENDING_WINDOWS[1];

    const trendingCandidates = posts
        .filter(p => (!state.hideSpoiler || !p.is_spoiler) && (Number(p.reports) || 0) < REPORT_HIDE_THRESHOLD)
        .map(p => ({
            post: p,
            score: calcTrendingScore(p, repliesMap, activeTrendingWindow.hours, nowMs),
            replyCount: (repliesMap.get(Number(p.id)) || []).length
        }))
        .filter(item => item.score > 0)
        .sort((a, b) => (b.score - a.score) || (Number(b.post.id) - Number(a.post.id)))
        .slice(0, 3);

    const trendingSection = document.getElementById('trending_section');
    const trendingList = document.getElementById('trending_list');
    const trendingTabs = document.getElementById('trending_window_tabs');
    if (trendingSection && trendingList) {
        if (trendingTabs) {
            trendingTabs.innerHTML = TRENDING_WINDOWS.map(w => `
                <button type="button" class="sort-tab ${w.hours === activeTrendingWindow.hours ? 'active' : ''}" data-trending-hours="${w.hours}">
                    直近${escapeHtml(w.label)}
                </button>
            `).join('');
        }

        if (trendingCandidates.length > 0) {
            trendingList.innerHTML = trendingCandidates.map((item, idx) => {
                const row = item.post;
                const catName = CATEGORIES[row.category] || 'その他';
                const oshiBadges = buildOshiBadgesHtml(row);
                const likedClass = isPostLiked(row) ? 'liked' : '';
                return `
                    <div class="pickup-card" style="border-color:#ffbb96;">
                        <div class="post-header">
                            <span class="rank-badge" style="background:#fa541c;color:#fff;">🔥 急上昇 #${idx + 1}</span>
                            <strong>No.${row.id}</strong>
                            <span class="badge">${escapeHtml(catName)}</span>
                            <strong>${highlightText(row.name, state.q)}</strong>
                            ${oshiBadges}
                            <span style="font-size:0.82em;color:var(--text-sub);">💬返信${item.replyCount}</span>
                            <span class="jump-link" data-jump-id="${row.id}">元の投稿へ移動 ↓</span>
                        </div>
                        ${buildPostBodyHtml(row)}
                        <div class="post-footer">
                            <div class="post-footer-right">
                                ${buildShareActionsHtml(row)}
                                ${buildAdminCardActionsHtml(row)}
                                <button type="button" class="like-btn ${likedClass}" data-like-id="${row.id}">🙏 尊い！ <span>${Number(row.likes) || 0}</span></button>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            trendingList.innerHTML = `<div style="font-size:0.88em;color:var(--text-sub);padding:6px 2px;">直近${escapeHtml(activeTrendingWindow.label)}でリアクションが付いた投稿はまだありません。上のボタンから期間を切り替えられます。</div>`;
        }
        trendingSection.style.display = posts.length > 0 ? 'block' : 'none';
    }

    const topCandidates = posts
        .filter(p => (Number(p.likes) || 0) > 0 && (!state.hideSpoiler || !p.is_spoiler) && (Number(p.reports) || 0) < REPORT_HIDE_THRESHOLD)
        .sort((a, b) => (Number(b.likes) - Number(a.likes)) || (Number(b.id) - Number(a.id)))
        .slice(0, 3);

    const pickupSection = document.getElementById('pickup_section');
    const pickupList = document.getElementById('pickup_list');
    if (topCandidates.length > 0) {
        const medals = ['🥇 1位', '🥈 2位', '🥉 3位'];
        pickupList.innerHTML = topCandidates.map((row, idx) => {
            const catName = CATEGORIES[row.category] || 'その他';
            const oshiBadges = buildOshiBadgesHtml(row);
            const likedClass = isPostLiked(row) ? 'liked' : '';
            return `
                <div class="pickup-card">
                    <div class="post-header">
                        <span class="rank-badge">${medals[idx]}</span>
                        <strong>No.${row.id}</strong>
                        <span class="badge">${escapeHtml(catName)}</span>
                        <strong>${highlightText(row.name, state.q)}</strong>
                        ${oshiBadges}
                        <span class="jump-link" data-jump-id="${row.id}">元の投稿へ移動 ↓</span>
                    </div>
                    ${buildPostBodyHtml(row)}
                    <div class="post-footer">
                        <div class="post-footer-right">
                            ${buildShareActionsHtml(row)}
                            ${buildAdminCardActionsHtml(row)}
                            <button type="button" class="like-btn ${likedClass}" data-like-id="${row.id}">🙏 尊い！ <span>${Number(row.likes) || 0}</span></button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
        pickupSection.style.display = 'block';
    } else {
        pickupSection.style.display = 'none';
    }

    document.querySelectorAll('#sort_tabs .sort-tab').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-sort') === state.sortBy);
    });

    document.getElementById('category_tabs').innerHTML = Object.entries(CATEGORIES).map(([k, label]) => `
        <button type="button" class="tab ${state.cat === k ? 'active' : ''}" data-cat="${k}">${escapeHtml(label)}</button>
    `).join('');

    const qLower = state.q.toLowerCase();
    const baseFiltered = posts.filter(p => {
        if (state.sortBy === 'bookmarks' && !isPostBookmarked(p)) return false;
        if (state.cat !== 'all' && p.category !== state.cat) return false;
        const postOshis = getPostOshiKeys(p);
        if (state.oshi !== 'all' && !postOshis.includes(state.oshi)) return false;
        const postTags = getPostTags(p);
        if (state.tag !== 'all' && !postTags.includes(state.tag)) return false;
        if (state.onlyImage && !p.image) return false;
        if (qLower !== '') {
            const oshiNames = postOshis.map(k => MEMBERS[k]?.name || '').join(' ');
            const songText = p.song?.title || '';
            const pollText = p.poll ? `${p.poll.question} ${(p.poll.options || []).map(o => o.label).join(' ')}` : '';
            const hay = `${p.name || ''}\n${p.comment || ''}\n${p.spoiler_label || ''}\n${oshiNames}\n${postTags.join(' ')}\n${songText}\n${pollText}`.toLowerCase();
            if (!hay.includes(qLower)) return false;
        }
        return true;
    });

    let hiddenSpoilerCount = 0;
    const filtered = baseFiltered.filter(p => {
        if (state.hideSpoiler && p.is_spoiler) { hiddenSpoilerCount++; return false; }
        return true;
    }).sort((a, b) => {
        if (state.sortBy === 'trending') {
            const scoreA = calcTrendingScore(a, repliesMap, activeTrendingWindow.hours, nowMs);
            const scoreB = calcTrendingScore(b, repliesMap, activeTrendingWindow.hours, nowMs);
            return (scoreB - scoreA) || (Number(b.id) - Number(a.id));
        }
        if (state.sortBy === 'likes') {
            return (Number(b.likes || 0) - Number(a.likes || 0)) || (Number(b.id) - Number(a.id));
        }
        if (state.sortBy === 'replies') {
            const repA = (repliesMap.get(Number(a.id)) || []).length;
            const repB = (repliesMap.get(Number(b.id)) || []).length;
            return (repB - repA) || (Number(b.id) - Number(a.id));
        }
        return Number(b.id) - Number(a.id);
    });

    const spoilerBtn = document.getElementById('spoiler_toggle_btn');
    spoilerBtn.classList.toggle('active', state.hideSpoiler);
    spoilerBtn.textContent = state.hideSpoiler ? '🛡️ ネタバレ回避モード：ON（解除）' : '🛡️ ネタバレ回避モード：OFF（隠す）';

    const imageBtn = document.getElementById('image_toggle_btn');
    imageBtn.classList.toggle('active', state.onlyImage);
    imageBtn.textContent = state.onlyImage ? '📷 画像付き投稿のみ：ON（解除）' : '📷 画像付き投稿のみ：OFF（写真だけ表示）';

    const hiddenNote = document.getElementById('spoiler_hidden_note');
    if (state.hideSpoiler && hiddenSpoilerCount > 0) {
        hiddenNote.textContent = `※ ネタバレ投稿 ${hiddenSpoilerCount} 件を非表示中`;
        hiddenNote.style.display = 'inline';
    } else {
        hiddenNote.style.display = 'none';
    }

    document.getElementById('clear_search_btn').style.display = (state.q !== '' || state.oshi !== 'all' || state.tag !== 'all') ? 'inline-block' : 'none';

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / PER_PAGE));
    if (state.page > totalPages) state.page = totalPages;
    const offset = (state.page - 1) * PER_PAGE;
    const paged = filtered.slice(offset, offset + PER_PAGE);

    document.getElementById('list_count_info').innerHTML = totalFiltered > 0
        ? `全 <strong>${totalFiltered}</strong> 件中 <strong>${offset + 1}〜${Math.min(offset + PER_PAGE, totalFiltered)}</strong> 件を表示 （${state.page} / ${totalPages} ページ）`
        : '全 0 件';

    const statusParts = [];
    if (state.sortBy === 'trending') statusParts.push(`【🔥急上昇順（直近${escapeHtml(activeTrendingWindow.label)}）】`);
    if (state.sortBy === 'bookmarks') statusParts.push('【🔖ブックマーク】');
    if (state.onlyImage) statusParts.push('【📷画像付きのみ】');
    if (state.tag !== 'all') statusParts.push(`【#${escapeHtml(state.tag)}】`);
    if (state.q !== '') statusParts.push(`「${escapeHtml(state.q)}」`);
    if (state.oshi !== 'all' && MEMBERS[state.oshi]) statusParts.push(`【${escapeHtml(getOshiBadgeText(MEMBERS[state.oshi]))}】`);
    document.getElementById('search_status_info').innerHTML = statusParts.length > 0 ? '絞り込み条件：' + statusParts.join(' ') : '';

    const container = document.getElementById('posts_container');
    if (totalFiltered === 0) {
        container.innerHTML = state.sortBy === 'bookmarks'
            ? '<p>ブックマークされた投稿はまだありません。「🔖 保存」から気になる投稿を保存できます。</p>'
            : '<p>条件に一致する投稿はまだありません。</p>';
    } else {
        container.innerHTML = paged.map(row => {
            const numId = Number(row.id);
            const catName = CATEGORIES[row.category] || 'その他';
            const borderStyle = buildPostBorderStyle(row);
            const oshiBadges = buildOshiBadgesHtml(row);
            const isNew = numId > initialLastSeenId;
            const newBadgeHtml = isNew ? '<span class="new-badge">NEW</span>' : '';
            const pinBadgeHtml = row.pinned ? '<span class="pinned-badge">📌 固定</span>' : '';

            const replyBadge = row.reply_to
                ? `<div><a href="#post-${row.reply_to}" class="reply-badge" data-jump-id="${row.reply_to}" data-preview-reply-id="${row.reply_to}">&gt;&gt; No.${row.reply_to} へのリプライ</a></div>`
                : '';

            const childReplies = repliesMap.get(numId) || [];
            const isThreadOpen = state.expandedReplyIds.has(numId);
            const repliesBtnHtml = childReplies.length > 0
                ? `<button type="button" class="replies-toggle-btn" data-toggle-thread-id="${numId}">💬 返信 ${childReplies.length}件を${isThreadOpen ? '閉じる ▲' : '表示 ▼'}</button>`
                : '';

            const repliesThreadHtml = (childReplies.length > 0 && isThreadOpen)
                ? `<div class="replies-thread-box" style="display:block;">
                    ${childReplies.map(rep => `
                        <div class="reply-tree-item">
                            <div style="font-size:0.85em;color:var(--text-sub);margin-bottom:3px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                                <strong>No.${rep.id}</strong>
                                <strong>${highlightText(rep.name, state.q)}</strong>
                                ${buildOshiBadgesHtml(rep)}
                                <span>(${escapeHtml(rep.date || '')})</span>
                                <span class="jump-link" data-jump-id="${rep.id}">投稿へ移動</span>
                            </div>
                            <div style="white-space:pre-wrap;">${formatComment(rep.comment, state.hideSpoiler, state.q)}</div>
                        </div>
                    `).join('')}
                </div>`
                : '';

            const likedClass = isPostLiked(row) ? 'liked' : '';
            const reportedClass = state.reportedIds.has(numId) ? 'reported' : '';

            return `
                <div class="post-card" id="post-${row.id}" style="${borderStyle}">
                    <div class="post-header">
                        ${pinBadgeHtml}
                        ${newBadgeHtml}
                        <strong>No.${row.id}</strong>
                        <span class="badge">${escapeHtml(catName)}</span>
                        <strong>${highlightText(row.name, state.q)}</strong>
                        ${oshiBadges}
                        <span>(${escapeHtml(row.date || '')})</span>
                        <span class="reply-link" data-reply-id="${row.id}">↩ この投稿にリプする</span>
                    </div>
                    ${replyBadge}
                    ${buildPostBodyHtml(row)}
                    <div class="post-footer">
                        <div class="post-footer-left">${repliesBtnHtml}</div>
                        <div class="post-footer-right">
                            ${buildShareActionsHtml(row)}
                            ${buildAdminCardActionsHtml(row)}
                            <button type="button" class="report-btn ${reportedClass}" data-report-id="${row.id}" title="不適切な投稿を通報">🚩 ${state.reportedIds.has(numId) ? '通報済' : '通報'}</button>
                            <button type="button" class="like-btn ${likedClass}" data-like-id="${row.id}">🙏 尊い！ <span>${Number(row.likes) || 0}</span></button>
                        </div>
                    </div>
                    ${repliesThreadHtml}
                </div>
            `;
        }).join('');
    }

    const nav = document.getElementById('pagination_nav');
    if (totalPages <= 1) {
        nav.innerHTML = '';
    } else {
        let html = state.page > 1
            ? `<button type="button" class="page-link" data-page="${state.page - 1}">« 前のページ</button>`
            : `<span class="page-link disabled">« 前のページ</span>`;
        const startPage = Math.max(1, state.page - 2);
        const endPage = Math.min(totalPages, state.page + 2);
        if (startPage > 1) {
            html += `<button type="button" class="page-link" data-page="1">1</button>`;
            if (startPage > 2) html += `<span style="color:#999;">…</span>`;
        }
        for (let p = startPage; p <= endPage; p++) {
            html += `<button type="button" class="page-link ${p === state.page ? 'active' : ''}" data-page="${p}">${p}</button>`;
        }
        if (endPage < totalPages) {
            if (endPage < totalPages - 1) html += `<span style="color:#999;">…</span>`;
            html += `<button type="button" class="page-link" data-page="${totalPages}">${totalPages}</button>`;
        }
        html += state.page < totalPages
            ? `<button type="button" class="page-link" data-page="${state.page + 1}">次のページ »</button>`
            : `<span class="page-link disabled">次のページ »</span>`;
        nav.innerHTML = html;
    }
}

function exportJson() {
    const blob = new Blob([JSON.stringify(postsCache, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lovelive_bbs_backup.json';
    a.click();
    URL.revokeObjectURL(url);
}

function importJson(input) {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const data = JSON.parse(e.target.result);
            if (!Array.isArray(data)) throw new Error('Invalid format');
            const normalized = data.filter(Boolean).sort((a, b) => Number(a.id) - Number(b.id)).map((item, idx) => ({
                ...item,
                id: idx + 1,
                name: String(item.name || '匿名ライバー').slice(0, MAX_NAME_LEN),
                comment: String(item.comment || '').slice(0, MAX_COMMENT_LEN),
                date: String(item.date || nowFormatted()),
                likes: Math.max(0, Number(item.likes) || 0),
                reports: Math.max(0, Number(item.reports) || 0),
                image: item.image && String(item.image).length <= MAX_IMAGE_DATA_URL_LEN ? item.image : null
            }));
            if (useFirebase) {
                const postsMap = {};
                for (const item of normalized) postsMap[item.id] = item;
                await set(ref(db, 'bbs_posts'), normalized.length > 0 ? postsMap : null);
                await set(ref(db, 'bbs_meta/last_id'), normalized.length);
                state.page = 1;
                showMessage(`${normalized.length} 件の投稿データを番号を揃えてFirebaseに同期復元しました！`);
            } else if (saveLocalPosts(normalized)) {
                postsCache = normalized;
                state.page = 1;
                handlePostsLoaded();
                showMessage(`${normalized.length} 件の投稿データを読み込みました！`);
            }
        } catch (err) { alert('JSONファイルの形式が正しくありません。'); }
        input.value = '';
    };
    reader.readAsText(file);
}

window.addEventListener('DOMContentLoaded', () => {
    initSelects();
    filterOshiOptions();
    restoreDraftOrProfile();
    renderBirthdayBanner();
    renderEventCountdownBanner();
    loadExternalEventsJson();
    startCooldownWatcher();

    let savedDark = false;
    try { savedDark = localStorage.getItem(DARK_MODE_STORAGE_KEY) === '1'; } catch (e) {}
    applyDarkMode(savedDark);

    let savedTheme = 'default';
    try { savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'default'; } catch (e) {}
    const themeSelect = document.getElementById('theme_oshi_select');
    if (themeSelect && (GROUP_THEMES[savedTheme] || MEMBERS[savedTheme])) themeSelect.value = savedTheme;
    applyOshiTheme(savedTheme);

    document.getElementById('admin_mode_btn').addEventListener('click', handleAdminGoogleLogin);
    document.getElementById('admin_logout_btn').addEventListener('click', handleAdminLogout);

    document.getElementById('toggle_rule_guide_btn').addEventListener('click', () => {
        toggleGuideBox('rule_guide_box', 'toggle_rule_guide_icon', '📖 ルール＆使い方ガイドを閉じる', '📖 ルール＆使い方ガイド', 'toggle_rule_guide_btn');
    });
    document.getElementById('toggle_pwa_guide_btn').addEventListener('click', () => {
        toggleGuideBox('pwa_guide_box', 'toggle_pwa_guide_icon', '📱 ホーム画面アプリ化（PWA）ガイドを閉じる', '📱 ホーム画面アプリ化（PWA）ガイド', 'toggle_pwa_guide_btn');
    });
    document.getElementById('toggle_creator_guide_btn').addEventListener('click', () => {
        toggleGuideBox('creator_guide_box', 'toggle_creator_guide_icon', '👤 管理人プロフィールを閉じる', '👤 管理人プロフィール', 'toggle_creator_guide_btn');
    });
    document.getElementById('draw_topic_gacha_btn').addEventListener('click', drawTopicGacha);
    document.getElementById('apply_topic_gacha_btn').addEventListener('click', applyTopicGachaToForm);
    document.getElementById('toggle_stats_btn').addEventListener('click', toggleStatsSection);

    document.getElementById('dark_mode_btn').addEventListener('click', toggleDarkMode);
    document.getElementById('theme_oshi_select').addEventListener('change', (e) => changeThemeOshi(e.target.value));
    document.getElementById('toggle_post_form_btn').addEventListener('click', togglePostForm);
    document.getElementById('toggle_manage_form_btn').addEventListener('click', toggleManageForm);
    document.getElementById('category_select').addEventListener('change', () => {
        filterOshiOptions();
        if (state.selectedOshis.length > 0) { state.selectedOshis = []; renderSelectedOshiChips(); }
        saveDraft();
    });
    document.getElementById('oshi_select').addEventListener('change', handleOshiSelectChange);
    document.getElementById('clear_oshi_btn').addEventListener('click', clearSelectedOshis);
    document.getElementById('image_input').addEventListener('change', (e) => previewImage(e.target));
    document.getElementById('clear_image_btn').addEventListener('click', clearSelectedImage);
const imageInputEl = document.getElementById('image_input');
    if (imageInputEl && !document.getElementById('image_limit_note')) {
        const noteEl = document.createElement('div');
        noteEl.id = 'image_limit_note';
        noteEl.style.cssText = 'font-size:0.78em;color:var(--text-sub);margin-top:4px;line-height:1.4;';
        noteEl.textContent = '※ 1枚まで添付できます（スマホの写真も自動でサイズ調整されるため、そのまま選べます）';
        imageInputEl.insertAdjacentElement('afterend', noteEl);
    }
    document.getElementById('enable_song_cb').addEventListener('change', () => { toggleSubFeatureBox('enable_song_cb', 'song_fields_box'); saveDraft(); });
    document.getElementById('enable_poll_cb').addEventListener('change', () => { toggleSubFeatureBox('enable_poll_cb', 'poll_fields_box'); });
    document.getElementById('is_spoiler_cb').addEventListener('change', () => { toggleSubFeatureBox('is_spoiler_cb', 'spoiler_label_box'); saveDraft(); });
    document.getElementById('wrap_spoiler_btn').addEventListener('click', wrapWithSpoiler);
    document.getElementById('cancel_edit_btn').addEventListener('click', cancelEdit);
    document.getElementById('clear_draft_btn').addEventListener('click', () => clearDraft(true));

    ['name_input', 'reply_to_input', 'comment_input', 'spoiler_label_input', 'song_title_input', 'song_url_input'].forEach(elId => {
        document.getElementById(elId).addEventListener('input', saveDraft);
    });

    document.getElementById('post_form').addEventListener('submit', handlePostSubmit);
    document.getElementById('delete_form').addEventListener('submit', handleDeleteSubmit);
    document.getElementById('edit_load_form').addEventListener('submit', handleEditLoad);
    document.getElementById('search_form').addEventListener('submit', handleSearchSubmit);
    document.getElementById('clear_search_btn').addEventListener('click', clearSearch);
    document.getElementById('spoiler_toggle_btn').addEventListener('click', toggleHideSpoiler);
    document.getElementById('image_toggle_btn').addEventListener('click', toggleOnlyImage);
    document.getElementById('export_json_btn').addEventListener('click', exportJson);
    document.getElementById('import_json_input').addEventListener('change', (e) => importJson(e.target));

    const backToTopBtn = document.getElementById('back_to_top_btn');
    if (backToTopBtn) {
        backToTopBtn.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    document.getElementById('jump_unread_btn').addEventListener('click', () => {
        const oldestUnread = postsCache.filter(p => Number(p.id) > initialLastSeenId).sort((a, b) => Number(a.id) - Number(b.id))[0];
        if (oldestUnread) jumpToPost(oldestUnread.id);
    });
    document.getElementById('mark_read_btn').addEventListener('click', markAllAsRead);

    document.getElementById('lightbox_close_btn').addEventListener('click', closeLightbox);
    document.getElementById('image_lightbox_modal').addEventListener('click', (e) => {
        if (e.target.id === 'image_lightbox_modal') closeLightbox();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeLightbox();
    });

    document.body.addEventListener('mouseover', (e) => {
        const previewTrigger = e.target.closest('[data-preview-reply-id]');
        if (previewTrigger) showReplyPreview(previewTrigger, previewTrigger.getAttribute('data-preview-reply-id'));
    });
    document.body.addEventListener('mouseout', (e) => {
        if (e.target.closest('[data-preview-reply-id]')) hideReplyPreview();
    });

    document.body.addEventListener('click', (e) => {
        const trendingHoursBtn = e.target.closest('[data-trending-hours]');
        if (trendingHoursBtn) {
            selectTrendingWindow(trendingHoursBtn.getAttribute('data-trending-hours'));
            return;
        }
      
        const eventGroupBtn = e.target.closest('[data-event-group]');
        if (eventGroupBtn) {
            toggleEventGroupSelection(eventGroupBtn.getAttribute('data-event-group'));
            return;
        }
        const attendBtn = e.target.closest('[data-attend-key]');
        if (attendBtn) {
            toggleEventAttendance(
                attendBtn.getAttribute('data-attend-key'),
                attendBtn.getAttribute('data-attend-mode')
            );
            return;
        }
        const eventPostBtn = e.target.closest('[data-event-name]');
        if (eventPostBtn) {
            applyEventPostToForm(
                eventPostBtn.getAttribute('data-event-name'),
                eventPostBtn.getAttribute('data-event-tag') || 'ライブ感想',
                eventPostBtn.getAttribute('data-event-group-post') || 'other'
            );
            return;
        }
        const celebrateBtn = e.target.closest('[data-celebrate-key]');
        if (celebrateBtn) { applyBirthdayCelebrateToForm(celebrateBtn.getAttribute('data-celebrate-key')); return; }
        const pollOptBtn = e.target.closest('[data-poll-post-id]');
        if (pollOptBtn) {
            handlePollVote(pollOptBtn.getAttribute('data-poll-post-id'), Number(pollOptBtn.getAttribute('data-poll-opt-idx')));
            return;
        }
        const sortBtn = e.target.closest('[data-sort]');
        if (sortBtn) { selectSortMode(sortBtn.getAttribute('data-sort')); return; }
        const bookmarkBtn = e.target.closest('[data-bookmark-id]');
        if (bookmarkBtn) { toggleBookmark(bookmarkBtn.getAttribute('data-bookmark-id')); return; }
        const copyLinkBtn = e.target.closest('[data-copy-link-id]');
        if (copyLinkBtn) { copyPostLink(copyLinkBtn.getAttribute('data-copy-link-id')); return; }
        const adminResetRepBtn = e.target.closest('[data-admin-reset-report-id]');
        if (adminResetRepBtn) { resetReportsById(adminResetRepBtn.getAttribute('data-admin-reset-report-id')); return; }
        const adminPinBtn = e.target.closest('[data-admin-pin-id]');
        if (adminPinBtn) { togglePinById(adminPinBtn.getAttribute('data-admin-pin-id')); return; }
        const adminEditBtn = e.target.closest('[data-admin-edit-id]');
        if (adminEditBtn) { quickEditPostById(adminEditBtn.getAttribute('data-admin-edit-id')); return; }
        const adminDelBtn = e.target.closest('[data-admin-del-id]');
        if (adminDelBtn) { deletePostById(adminDelBtn.getAttribute('data-admin-del-id')); return; }
        const filterOshiBtn = e.target.closest('[data-filter-oshi]');
        if (filterOshiBtn) { filterByOshiKey(filterOshiBtn.getAttribute('data-filter-oshi')); return; }
        const toggleTagBtn = e.target.closest('[data-toggle-tag]');
        if (toggleTagBtn) { togglePresetTag(toggleTagBtn.getAttribute('data-toggle-tag')); return; }
        const filterTagBtn = e.target.closest('[data-filter-tag]');
        if (filterTagBtn) { filterByTagPill(filterTagBtn.getAttribute('data-filter-tag')); return; }
        const removeOshiBtn = e.target.closest('[data-remove-oshi]');
        if (removeOshiBtn) { removeSelectedOshi(removeOshiBtn.getAttribute('data-remove-oshi')); return; }
        const likeBtn = e.target.closest('[data-like-id]');
        if (likeBtn) { toggleLike(likeBtn.getAttribute('data-like-id')); return; }
        const reportBtn = e.target.closest('[data-report-id]');
        if (reportBtn) { reportPost(reportBtn.getAttribute('data-report-id')); return; }
        const toggleThreadBtn = e.target.closest('[data-toggle-thread-id]');
        if (toggleThreadBtn) { toggleReplyThread(toggleThreadBtn.getAttribute('data-toggle-thread-id')); return; }
        const replyBtn = e.target.closest('[data-reply-id]');
        if (replyBtn) { setReply(replyBtn.getAttribute('data-reply-id')); return; }
        const jumpBtn = e.target.closest('[data-jump-id]');
        if (jumpBtn) { e.preventDefault(); hideReplyPreview(); jumpToPost(jumpBtn.getAttribute('data-jump-id')); return; }
        const catBtn = e.target.closest('[data-cat]');
        if (catBtn) { selectCategory(catBtn.getAttribute('data-cat')); return; }
        const pageBtn = e.target.closest('[data-page]');
        if (pageBtn) { changePage(Number(pageBtn.getAttribute('data-page'))); return; }
        const spoilerSpan = e.target.closest('[data-inline-spoiler]');
        if (spoilerSpan) { spoilerSpan.classList.toggle('revealed'); return; }
        const zoomImg = e.target.closest('[data-zoom-img]');
        if (zoomImg) { openLightbox(zoomImg.src); }
    });

    if ('serviceWorker' in navigator && location.protocol === 'https:') {
        const swCode = `
            self.addEventListener('install', (e) => self.skipWaiting());
            self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
            self.addEventListener('fetch', (e) => e.respondWith(fetch(e.request)));
        `;
        const swBlob = new Blob([swCode], { type: 'application/javascript' });
        navigator.serviceWorker.register(URL.createObjectURL(swBlob)).catch(() => {});
    }

    initFirebaseOrLocal();
});
