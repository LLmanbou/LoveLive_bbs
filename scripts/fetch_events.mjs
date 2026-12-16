import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const NEWS_SITES = [
    { group: 'all', url: 'https://www.lovelive-anime.jp/news/', clickMoreTimes: 4 },
    { group: 'aqours', url: 'https://www.lovelive-anime.jp/uranohoshi/news/', clickMoreTimes: 2 },
    { group: 'niji', url: 'https://www.lovelive-anime.jp/nijigasaki/news/', clickMoreTimes: 2 },
    { group: 'liella', url: 'https://www.lovelive-anime.jp/yuigaoka/news/', clickMoreTimes: 2 },
    { group: 'hasu', url: 'https://www.lovelive-anime.jp/hasunosora/news/', clickMoreTimes: 3 },
    { group: 'musical', url: 'https://www.lovelive-anime.jp/musical/news/', clickMoreTimes: 2 },
    { group: 'ikizulive', url: 'https://www.lovelive-anime.jp/ikizulive/news/', clickMoreTimes: 2 }
];

const LIVE_PORTAL_SITES = [
    { group: 'all', url: 'https://www.lovelive-anime.jp/' },
    { group: 'all', url: 'https://www.lovelive-anime.jp/live/' },
    { group: 'all', url: 'https://www.lovelive-anime.jp/event/' },
    { group: 'aqours', url: 'https://www.lovelive-anime.jp/uranohoshi/' },
    { group: 'aqours', url: 'https://www.lovelive-anime.jp/uranohoshi/live/' },
    { group: 'niji', url: 'https://www.lovelive-anime.jp/nijigasaki/' },
    { group: 'niji', url: 'https://www.lovelive-anime.jp/nijigasaki/live/' },
    { group: 'liella', url: 'https://www.lovelive-anime.jp/yuigaoka/' },
    { group: 'liella', url: 'https://www.lovelive-anime.jp/yuigaoka/live/' },
    { group: 'hasu', url: 'https://www.lovelive-anime.jp/hasunosora/' },
    { group: 'hasu', url: 'https://www.lovelive-anime.jp/hasunosora/live/' },
    { group: 'hasu', url: 'https://www.lovelive-anime.jp/hasunosora/live-event/' },
    { group: 'musical', url: 'https://www.lovelive-anime.jp/musical/' },
    { group: 'ikizulive', url: 'https://www.lovelive-anime.jp/ikizulive/' },
    { group: 'ikizulive', url: 'https://www.lovelive-anime.jp/ikizulive/live/' },
    { group: 'ikizulive', url: 'https://www.lovelive-anime.jp/lovehigh/live/' }
];

function decodeHtmlEntities(str) {
    return String(str || '')
        .replace(/&apos;|&#0?39;/gi, "'")
        .replace(/&quot;|&#0?34;/gi, '"')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&nbsp;/gi, ' ');
}

function stripTags(html) {
    const withAlts = String(html || '').replace(/<img\b[^>]*alt=["']([^"']+)["'][^>]*>/gi, ' $1 ');
    return decodeHtmlEntities(withAlts.replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
}

function cleanDisplayTitle(raw) {
    let s = String(raw || '')
        .replace(/^PROJECT\s+NEWS\s+MORE\s*/i, '')
        .replace(/^20\d{2}[\s\.\/]\d{1,2}[\s\.\/]\d{1,2}\s*/g, '')
        .replace(/^(?:NEWS|EVENT|LIVE|MEDIA|GOODS|CD|BD|その他|イベント|ライブ|グッズ|メディア|キャンペーン|音楽商品|アニメ放送\/配信|ライブ\/イベント|シリーズ横断)\s+/gi, '')
        .replace(/^(?:蓮ノ空女学院|ラブライブ！サンシャイン!!|サンシャイン!!|虹ヶ咲学園|ラブライブ！スーパースター!!|スーパースター!!|スクールアイドルミュージカル|イキヅライブ！)\s+/g, '')
        .replace(/\s*[\|｜]\s*(?:ライブ|イベント|LIVE|EVENT|「?ラブライブ！.*).*$/gi, '')
        .replace(/\s*(?:開催日時|開催場所|日程|会場|チケット)[：:\s].*$/g, '')
        .replace(/^[\s:：・\-–—]+|[\s:：・\-–—]+$/g, '')
        .trim();

    const halfMatch = s.match(/^(.{8,80}?)\s+(?:ラブライブ！[^\s]+\s+|シリーズ横断\s+|その他\s+)?\1(.*)$/);
    if (halfMatch) {
        s = `${halfMatch[1]}${halfMatch[2]}`.trim();
    }
    return s;
}

function isOfficialLoveLiveDomain(url) {
    return /lovelive-anime\.jp|hasunosora|ikizulive|lovehigh|yuigaoka|nijigasaki|uranohoshi|lovelive/i.test(url) &&
        !/twitter\.com|x\.com|youtube\.com|instagram\.com|tiktok\.com|eplus\.jp|pia\.jp|l-tike\.com|amazon\.co\.jp/i.test(url);
}

function isExcludedNonEvent(title, url = '') {
    const t = String(title || '').normalize('NFKC');
    const u = String(url || '');
    if (/特設サイト|公式サイト|ポータルサイト|試聴動画|商品紹介PV|告知TVCM|TVCM/i.test(t)) return true;
    if (/\/special\/AiScReam\/?$/i.test(u)) return true;
    return false;
}

function inferGroupFromText(text, fallbackGroup) {
    if (/シリーズ15周年|15th Anniversary|ラブライブ！フェス|シリーズ横断|異次元フェス|合同ライブ/i.test(text)) {
        return 'other';
    }
    if (/μ's|ミューズ|音ノ木坂/i.test(text)) return 'muse';
    if (/Aqours|アクア|サンシャイン|浦の星|uranohoshi|沼津地元愛まつり/i.test(text)) return 'aqours';
    if (/虹ヶ咲|ニジガク|えいがさき|nijigasaki/i.test(text)) return 'niji';
    if (/Liella|リエラ|スーパースター|結ヶ丘|yuigaoka/i.test(text)) return 'liella';
    if (/蓮ノ空|リンクラ|スリーズブーケ|DOLLCHESTRA|みらくらぱーく|Edel Note|hasunosora/i.test(text)) return 'hasu';
    if (/ミュージカル|musical/i.test(text)) return 'musical';
    if (/イキヅライブ|BLUEBIRD|いきづらい部|ikizulive|lovehigh/i.test(text)) return 'ikizulive';
    return fallbackGroup === 'all' ? 'other' : fallbackGroup;
}

function inferTagFromText(text) {
    if (/(グッズ|新商品|コラボカフェ|ポップアップ|ショップ|発売|販売|トレカ|キーホルダー|ポーチ|アクスタ|アクリルスタンド|缶バッジ|ぬいぐるみ|フィギュア|アパレル|展示)/i.test(text)) {
        return 'グッズ紹介';
    }
    if (/(生放送|ラジオ|配信|YouTube)/i.test(text)) return '雑談・質問';
    if (/(アニメ|映画|えいがさき|上映)/i.test(text)) return 'アニメ・ストーリー';
    if (/(リンクラ|スクフェス)/i.test(text)) return 'リンクラ';
    return 'ライブ感想';
}

function isLiveOrEventPriority(text) {
    return /(ライブ|LIVE|ツアー|Tour|公演|ファンミ|フェス|上映会|歌合戦|コラボマッチ|ステージ|リリイベ|リリースイベント|ミュージカル|地元愛まつり|1st|2nd|3rd|4th|5th|6th|7th|8th|9th|10th|Unit|ユニット)/i.test(text);
}

function normalizeCoreTitle(rawName) {
    return cleanDisplayTitle(rawName)
        .normalize('NFKC')
        .replace(/【?20\d{2}年\d{1,2}月\d{1,2}日(?:\([月火水木金土日]\)|（[月火水木金土日]）)?】?/g, '')
        .replace(/【?\d{1,2}月\d{1,2}日(?:\([月火水木金土日]\)|（[月火水木金土日]）)?】?/g, '')
        .replace(/ラブライブ！|蓮ノ空女学院スクールアイドルクラブ|蓮ノ空女学院|Aqours|μ's|虹ヶ咲学園スクールアイドル同好会|Liella!|スクールアイドルミュージカル|イキヅライブ！/gi, '')
        .replace(/(?:開催|出演決定|実施|発売|販売|チケット|先行|特設サイト)?のお知らせ$/g, '')
        .replace(/[「」『』【】（）()!！?？~〜・×\s\u3000：:]/g, '')
        .toLowerCase();
}

function isSchedulePastOnly(text, todayIso, currentYear) {
    const withoutCopyright = String(text || '').replace(/©\s*20\d{2}[^。．\n]*/g, ' ');
    const scheduleBlock = withoutCopyright.match(/(?:開催日時|開催日|公演日|日程)[：:\s\S]{0,160}/i);
    const checkTarget = scheduleBlock ? scheduleBlock[0] : withoutCopyright.slice(0, 350);

    const oldYearMatches = checkTarget.match(/20(?:0\d|1\d|2[0-5])(?=[年\.\/\-])/g);
    if (oldYearMatches) return true;

    if (scheduleBlock) {
        const expRegex = /(202[6-9])年(1[0-2]|0?[1-9])月(3[01]|[12][0-9]|0?[1-9])日/g;
        let m;
        let hasAnyExplicit = false;
        let hasFutureExplicit = false;
        while ((m = expRegex.exec(scheduleBlock[0])) !== null) {
            hasAnyExplicit = true;
            const iso = `${m[1]}-${String(Number(m[2])).padStart(2, '0')}-${String(Number(m[3])).padStart(2, '0')}`;
            if (iso >= todayIso) hasFutureExplicit = true;
        }
        if (hasAnyExplicit && !hasFutureExplicit) return true;
    }

    return false;
}

// 3日以上の連続・列挙日程（「20日(金・祝)・21日(土)・22日(日)」や「20日〜22日」など）をすべて展開する
function expandMultiDayChunk(year, month, firstDay, tailStr) {
    const days = [firstDay];
    if (!tailStr) return days;

    // 範囲指定（「〜22日」「-22日」）の展開
    const rangeMatch = tailStr.match(/^\s*[\-〜~]\s*(3[01]|[12][0-9]|0?[1-9])日?/);
    if (rangeMatch) {
        const endDay = Number(rangeMatch[1]);
        if (endDay >= firstDay && endDay - firstDay <= 10) {
            for (let d = firstDay + 1; d <= endDay; d++) {
                if (!days.includes(d)) days.push(d);
            }
        }
        return days;
    }

    // 中黒・読点・カンマ区切り（「・21日(土)・22日(日)」など複数日）の展開
    const itemRegex = /[・･,、]\s*(3[01]|[12][0-9]|0?[1-9])日?(?:\s*[（(][月火水木金土日祝・]+[）)])?/g;
    let im;
    while ((im = itemRegex.exec(tailStr)) !== null) {
        const d = Number(im[1]);
        if (d >= 1 && d <= 31 && !days.includes(d)) {
            days.push(d);
        }
    }
    return days;
}

function extractPerformanceDates(text, nowDate, maxDates = 12) {
    const currentYear = nowDate.getFullYear();
    const currentMonth = nowDate.getMonth() + 1;
    const todayIso = nowDate.toISOString().slice(0, 10);

    const withoutCopyright = String(text || '').replace(/©\s*20\d{2}[^。．\n]*/g, ' ');
    if (isSchedulePastOnly(withoutCopyright, todayIso, currentYear)) return [];

    // 記事公開スタンプ（2026.11.25 等）を除外
    const cleaned = withoutCopyright.replace(/2026[\.\/]\d{1,2}[\.\/]\d{1,2}/g, ' ');

    // 「日程」「開催日時」「公演日」などのブロックを優先的に取り出す
    const scheduleBlockMatch = cleaned.match(/(?:日程|開催日時|開催日|公演日|スケジュール|DAY\s*1|Day\.1|＜.*公演＞|【.*公演】)[\s\S]{0,1200}/i);
    let targetText = scheduleBlockMatch ? scheduleBlockMatch[0] : cleaned;
    // ブロック内の後半にあるチケット受付・グッズ通販の日付だけをカットする
    targetText = targetText.replace(/(?:チケット情報|チケット受付|先行受付|最速先行|抽選申込|一般発売|受付期間|申込期間|グッズ情報|事後通販)[\s\S]*$/i, ' ');

    const foundDates = [];
    // 月＋初日＋後続する「・21日(土)・22日(日)」や「〜22日」の塊をまとめてマッチさせる
    const dateRegex = /(?:(202[6-9])[年\/\.])?(1[0-2]|0?[1-9])[月\/](3[01]|[12][0-9]|0?[1-9])日?(?:\s*[（(][月火水木金土日祝・]+[）)])?((?:\s*[・･,、\-〜~]\s*(3[01]|[12][0-9]|0?[1-9])日?(?:\s*[（(][月火水木金土日祝・]+[）)])?)*)/g;
    let m;
    while ((m = dateRegex.exec(targetText)) !== null) {
        const month = Number(m[2]);
        const firstDay = Number(m[3]);
        const tailStr = m[4] || '';

        let year;
        if (m[1]) {
            year = Number(m[1]);
        } else if (currentMonth >= 10 && month <= 5) {
            year = currentYear + 1;
        } else {
            year = currentYear;
        }

        const expandedDays = expandMultiDayChunk(year, month, firstDay, tailStr);
        for (const d of expandedDays) {
            const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            if (isoDate >= todayIso && !foundDates.includes(isoDate)) {
                foundDates.push(isoDate);
                if (foundDates.length >= maxDates) return foundDates;
            }
        }
    }
    return foundDates;
}

function extractPageTitle(html) {
    const h1Match = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match) {
        const t = cleanDisplayTitle(stripTags(h1Match[1]));
        if (t.length >= 4 && t.length <= 200 && !/^(?:ラブライブ！|Staff|Cast|News|Live|Event|Member|Story|Goods|Movie)/i.test(t)) {
            return t;
        }
    }
    const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) {
        const t = cleanDisplayTitle(stripTags(titleMatch[1]));
        if (t.length >= 4 && t.length <= 200 && !/^(?:Staff|Cast|News|Live|Event)/i.test(t)) {
            return t;
        }
    }
    return '';
}

function extractNewsCandidates(html, fallbackGroup, sourceUrl, nowDate) {
    const currentYear = nowDate.getFullYear();
    const todayIso = nowDate.toISOString().slice(0, 10);
    const cleanedHtml = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '');

    const items = [];
    const seenKeys = new Set();

    const linkRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let lm;
    while ((lm = linkRegex.exec(cleanedHtml)) !== null) {
        const rawHref = lm[1];
        const rawText = stripTags(lm[2]);
        if (rawText.length < 10 || rawText.length > 260) continue;
        if (/^#/.test(rawText)) continue;
        if (/^(?:ライブ\/イベント|アニメ放送\/配信|音楽商品|グッズ|メディア|その他|MORE|NEWS|TOP)$/i.test(rawText)) continue;
        if (isSchedulePastOnly(rawText, todayIso, currentYear)) continue;

        let fullUrl = sourceUrl;
        try { fullUrl = new URL(rawHref, sourceUrl).toString(); } catch (e) {}
        if (!isOfficialLoveLiveDomain(fullUrl)) continue;

        const cleanedText = cleanDisplayTitle(rawText);
        if (cleanedText.length < 8) continue;
        if (isExcludedNonEvent(cleanedText, fullUrl)) continue;

        const isLive = isLiveOrEventPriority(cleanedText);
        const hasKeyword = isLive || /(イベント|開催|展示|コラボカフェ|コラボ|ポップアップ|ショップ|グッズ|新商品|発売|販売|トレカ|キーホルダー|ポーチ|アクスタ|アクリルスタンド|缶バッジ|ぬいぐるみ|フィギュア|スペシャル|チケット)/i.test(cleanedText);
        if (!hasKeyword) continue;

        const directDates = extractPerformanceDates(rawText, nowDate, isLive ? 10 : 1);
        const detectedGroup = inferGroupFromText(`${rawText} ${fullUrl}`, fallbackGroup);

        const dedupeKey = `${fullUrl}::${cleanedText.slice(0, 30)}`;
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);

        if (directDates.length > 0) {
            for (const d of directDates) {
                items.push({
                    name: cleanedText.slice(0, 200),
                    date: d,
                    group: detectedGroup,
                    tag: inferTagFromText(cleanedText),
                    url: fullUrl,
                    _isLive: isLive
                });
            }
        } else {
            items.push({
                name: cleanedText.slice(0, 200),
                date: null,
                group: detectedGroup,
                tag: inferTagFromText(cleanedText),
                url: fullUrl,
                _isLive: isLive
            });
        }
    }
    return items;
}

function extractLivePortalLinks(html, fallbackGroup, sourceUrl) {
    const cleanedHtml = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '');

    const links = [];
    const seenUrls = new Set();

    const linkRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let lm;
    while ((lm = linkRegex.exec(cleanedHtml)) !== null) {
        const rawHref = lm[1];
        const innerText = stripTags(lm[2]);
        let fullUrl = sourceUrl;
        try { fullUrl = new URL(rawHref, sourceUrl).toString(); } catch (e) {}

        if (!isOfficialLoveLiveDomain(fullUrl)) continue;
        if (fullUrl === sourceUrl || seenUrls.has(fullUrl)) continue;
        if (/\/(?:news|discography|member|character|story|goods|movie|radio|onair)\/?$/i.test(fullUrl)) continue;

        const hintTitle = cleanDisplayTitle(innerText);
        if (isExcludedNonEvent(hintTitle, fullUrl)) continue;

        const isFromLiveIndex = /\/live\/|\/live-event\/|\/event\//i.test(sourceUrl);
        const isLiveUrl = /\/(?:live|live-event|event|tour|fes|fanmeeting|stage|unit)\b|detail\.php|\?p=/i.test(fullUrl);
        const isLiveText = isLiveOrEventPriority(innerText);

        if (isLiveUrl || isLiveText || (isFromLiveIndex && innerText.length >= 6)) {
            seenUrls.add(fullUrl);
            links.push({
                url: fullUrl,
                hintTitle,
                group: inferGroupFromText(`${innerText} ${fullUrl}`, fallbackGroup)
            });
        }
    }
    return links;
}

async function fetchRenderedHtml(browser, url, clickMoreTimes = 0) {
    const page = await browser.newPage({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        locale: 'ja-JP'
    });
    try {
        const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
        if (!res || !res.ok()) return '';
        await page.waitForTimeout(1600);

        for (let i = 0; i < clickMoreTimes; i++) {
            const clicked = await page.evaluate(() => {
                const els = Array.from(document.querySelectorAll('a, button, div, span'));
                const moreBtn = els.find(el => {
                    const txt = (el.textContent || '').trim();
                    const rect = el.getBoundingClientRect();
                    return /^(MORE|もっと見る)$/i.test(txt) && rect.width > 0 && rect.height > 0;
                });
                if (moreBtn) {
                    moreBtn.click();
                    return true;
                }
                return false;
            });
            if (!clicked) break;
            await page.waitForTimeout(1100);
        }

        return await page.content();
    } finally {
        await page.close();
    }
}

async function main() {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const collected = [];
    const newsCandidates = [];
    const liveSpecialLinks = [];
    const seenPortalUrls = new Set();
    const browser = await chromium.launch({ headless: true });

    try {
        for (const portal of LIVE_PORTAL_SITES) {
            try {
                const html = await fetchRenderedHtml(browser, portal.url, 1);
                if (!html) continue;

                if (/\/live\/|\/live-event\/|\/event\//.test(portal.url)) {
                    const directNews = extractNewsCandidates(html, portal.group, portal.url, now);
                    for (const item of directNews) {
                        if (item.date) collected.push(item);
                        else newsCandidates.push({ ...item, sourceUrl: portal.url });
                    }
                }

                const foundLinks = extractLivePortalLinks(html, portal.group, portal.url);
                for (const lk of foundLinks) {
                    if (!seenPortalUrls.has(lk.url)) {
                        seenPortalUrls.add(lk.url);
                        liveSpecialLinks.push(lk);
                    }
                }
            } catch (err) {}
        }

        for (const lk of liveSpecialLinks.slice(0, 60)) {
            try {
                const specialHtml = await fetchRenderedHtml(browser, lk.url, 0);
                if (!specialHtml) continue;

                const extractedTitle = extractPageTitle(specialHtml);
                const pageTitle = (extractedTitle && !/^(?:イキヅライブ！|蓮ノ空女学院|ラブライブ！)/.test(extractedTitle))
                    ? extractedTitle
                    : (lk.hintTitle || extractedTitle);
                if (!pageTitle || pageTitle.length < 4) continue;
                if (isExcludedNonEvent(pageTitle, lk.url)) continue;

                const bodyText = stripTags(
                    specialHtml
                        .replace(/<script[\s\S]*?<\/script>/gi, '')
                        .replace(/<style[\s\S]*?<\/style>/gi, '')
                        .replace(/<header[\s\S]*?<\/header>/gi, '')
                        .replace(/<footer[\s\S]*?<\/footer>/gi, '')
                );

                if (isSchedulePastOnly(bodyText, todayIso, now.getFullYear())) continue;

                const dates = extractPerformanceDates(bodyText, now, 12);
                const group = inferGroupFromText(`${pageTitle} ${lk.url}`, lk.group);
                for (const d of dates) {
                    collected.push({
                        name: pageTitle.slice(0, 200),
                        date: d,
                        group,
                        tag: 'ライブ感想',
                        url: lk.url
                    });
                }
            } catch (e) {}
        }

        for (const site of NEWS_SITES) {
            try {
                const renderedHtml = await fetchRenderedHtml(browser, site.url, site.clickMoreTimes || 0);
                if (!renderedHtml) continue;
                const foundItems = extractNewsCandidates(renderedHtml, site.group, site.url, now);
                for (const item of foundItems) {
                    if (item.date) {
                        collected.push(item);
                    } else {
                        newsCandidates.push({ ...item, sourceUrl: site.url });
                    }
                }
            } catch (err) {}
        }

        newsCandidates.sort((a, b) => Number(b._isLive) - Number(a._isLive));
        const visitedNewsUrls = new Set();
        for (const item of newsCandidates) {
            if (item.url === item.sourceUrl || !isOfficialLoveLiveDomain(item.url)) continue;
            if (visitedNewsUrls.has(item.url)) continue;
            if (!item._isLive && visitedNewsUrls.size >= 20) continue;
            if (visitedNewsUrls.size >= 60) break;

            visitedNewsUrls.add(item.url);
            try {
                const detailHtml = await fetchRenderedHtml(browser, item.url, 0);
                if (!detailHtml) continue;
                const bodyText = stripTags(
                    detailHtml
                        .replace(/<script[\s\S]*?<\/script>/gi, '')
                        .replace(/<style[\s\S]*?<\/style>/gi, '')
                        .replace(/<header[\s\S]*?<\/header>/gi, '')
                        .replace(/<footer[\s\S]*?<\/footer>/gi, '')
                );
                const dates = extractPerformanceDates(bodyText, now, item._isLive ? 10 : 1);
                for (const d of dates) {
                    collected.push({ ...item, date: d });
                }
            } catch (e) {}
        }
    } finally {
        await browser.close();
    }

       const outPath = path.resolve('events.json');
    let existingManualEvents = [];
    try {
        const rawExisting = await fs.readFile(outPath, 'utf8');
        const parsedExisting = JSON.parse(rawExisting);
        if (Array.isArray(parsedExisting.events)) {
            existingManualEvents = parsedExisting.events
                .filter(ev => ev && ev.manual === true && ev.date && ev.date >= todayIso)
                .map(ev => ({ ...ev, _isLive: true }));
        }
    } catch (e) {}

    const dedupedList = [...existingManualEvents];
    for (const ev of collected) {
        if (!ev.date || ev.date < todayIso) continue;
        if (isExcludedNonEvent(ev.name, ev.url)) continue;

        const core = normalizeCoreTitle(ev.name);
        const dupIdx = dedupedList.findIndex(existing => {
            if (existing.date !== ev.date) return false;
            const exCore = normalizeCoreTitle(existing.name);
            if (!exCore || !core) return existing.name === ev.name;
            return exCore === core || exCore.includes(core) || core.includes(exCore);
        });

        if (dupIdx === -1) {
            dedupedList.push(ev);
        } else {
            const prev = dedupedList[dupIdx];
            if (!prev.manual && ev.name.length < prev.name.length && ev.name.length >= 10) {
                dedupedList[dupIdx] = ev;
            }
        }
    }

    const sortedEvents = dedupedList
        .map(({ _isLive, sourceUrl, ...clean }) => clean)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 80);

    const output = {
        updated_at: now.toISOString(),
        events: sortedEvents
    };

    await fs.writeFile(outPath, JSON.stringify(output, null, 2), 'utf8');
    console.log(`Saved ${sortedEvents.length} events to ${outPath}`);
}

main();
