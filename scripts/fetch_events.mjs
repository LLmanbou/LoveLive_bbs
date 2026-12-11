import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const TARGET_SITES = [
    { group: 'all', url: 'https://www.lovelive-anime.jp/' },
    { group: 'all', url: 'https://www.lovelive-anime.jp/news/' },
    { group: 'aqours', url: 'https://www.lovelive-anime.jp/uranohoshi/' },
    { group: 'aqours', url: 'https://www.lovelive-anime.jp/uranohoshi/news/' },
    { group: 'niji', url: 'https://www.lovelive-anime.jp/nijigasaki/' },
    { group: 'niji', url: 'https://www.lovelive-anime.jp/nijigasaki/news/' },
    { group: 'liella', url: 'https://www.lovelive-anime.jp/yuigaoka/' },
    { group: 'liella', url: 'https://www.lovelive-anime.jp/yuigaoka/news/' },
    { group: 'hasu', url: 'https://www.lovelive-anime.jp/hasunosora/' },
    { group: 'hasu', url: 'https://www.lovelive-anime.jp/hasunosora/news/' },
    { group: 'musical', url: 'https://www.lovelive-anime.jp/musical/' },
    { group: 'musical', url: 'https://www.lovelive-anime.jp/musical/news/' },
    { group: 'ikizulive', url: 'https://www.lovelive-anime.jp/ikizulive/' },
    { group: 'ikizulive', url: 'https://www.lovelive-anime.jp/ikizulive/news/' }
];

// 手動で確実に載せたい大型イベント（自動取得と重複しない形で合算されます）
const PINNED_OFFICIAL_EVENTS = [
    // { name: 'イベント名', date: '2026-12-20', group: 'aqours', tag: 'ライブ感想', url: 'https://www.lovelive-anime.jp/' }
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
    return decodeHtmlEntities(String(html || '').replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
}

function cleanDisplayTitle(raw) {
    return String(raw || '')
        .replace(/^PROJECT\s+NEWS\s+MORE\s*/i, '')
        .replace(/^20\d{2}[\s\.\/]\d{1,2}[\s\.\/]\d{1,2}\s*/g, '')
        .replace(/^(?:NEWS|EVENT|LIVE|MEDIA|GOODS|CD|BD|その他|イベント|ライブ|グッズ|メディア|キャンペーン)\s+/gi, '')
        .replace(/^(?:蓮ノ空女学院|ラブライブ！サンシャイン!!|虹ヶ咲学園|ラブライブ！スーパースター!!|スクールアイドルミュージカル|イキヅライブ！)\s+/g, '')
        .replace(/^[\s:：・\-–—]+|[\s:：・\-–—]+$/g, '')
        .trim();
}

function inferGroupFromText(text, fallbackGroup) {
    if (/μ's|ミューズ|音ノ木坂/i.test(text)) return 'muse';
    if (/Aqours|アクア|サンシャイン|浦の星/i.test(text)) return 'aqours';
    if (/虹ヶ咲|ニジガク|えいがさき/i.test(text)) return 'niji';
    if (/Liella|リエラ|スーパースター|結ヶ丘/i.test(text)) return 'liella';
    if (/蓮ノ空|リンクラ|スリーズブーケ|DOLLCHESTRA|みらくらぱーく|Edel Note/i.test(text)) return 'hasu';
    if (/ミュージカル/i.test(text)) return 'musical';
    if (/イキヅライブ|BLUEBIRD|いきづらい部/i.test(text)) return 'ikizulive';
    return fallbackGroup === 'all' ? 'other' : fallbackGroup;
}

function inferTagFromText(text) {
    if (/生放送|ラジオ|配信|YouTube/i.test(text)) return '雑談・質問';
    if (/アニメ|映画|えいがさき|上映/i.test(text)) return 'アニメ・ストーリー';
    if (/リンクラ|スクフェス/i.test(text)) return 'リンクラ';
    if (/グッズ|コラボ|ポップアップ|展示/i.test(text)) return 'グッズ紹介';
    return 'ライブ感想';
}

function normalizeCoreTitle(rawName) {
    return cleanDisplayTitle(rawName)
        .normalize('NFKC')
        .replace(/【?20\d{2}年\d{1,2}月\d{1,2}日(?:\([月火水木金土日]\)|（[月火水木金土日]）)?】?/g, '')
        .replace(/【?\d{1,2}月\d{1,2}日(?:\([月火水木金土日]\)|（[月火水木金土日]）)?】?/g, '')
        .replace(/ラブライブ！|蓮ノ空女学院スクールアイドルクラブ|蓮ノ空女学院|Aqours|μ's|虹ヶ咲学園スクールアイドル同好会|Liella!|スクールアイドルミュージカル|イキヅライブ！/gi, '')
        .replace(/(?:開催|出演決定|実施)?のお知らせ$/g, '')
        .replace(/[「」『』【】（）()!！?？~〜・×\s\u3000：:]/g, '')
        .toLowerCase();
}

function extractEventsFromHtml(html, fallbackGroup, sourceUrl, nowDate) {
    const results = [];
    const currentYear = nowDate.getFullYear();
    const currentMonth = nowDate.getMonth() + 1;
    const cleanedHtml = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '');

    const chunks = [];

    // <a> タグ優先（詳細ページURLが取れるため優先度を高くする）
    const linkRegex = /<a\b[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let lm;
    while ((lm = linkRegex.exec(cleanedHtml)) !== null) {
        const text = stripTags(lm[2]);
        if (text.length < 8 || text.length > 220) continue;
        let fullUrl = sourceUrl;
        try { fullUrl = new URL(lm[1], sourceUrl).toString(); } catch (e) {}
        chunks.push({ text, url: fullUrl, isDirectLink: true });
    }

    // <li> / <article> / <dd> / <div> ブロック
    const blockRegex = /<(?:li|article|dd|div)\b[^>]*>([\s\S]*?)<\/(?:li|article|dd|div)>/gi;
    let bm;
    while ((bm = blockRegex.exec(cleanedHtml)) !== null) {
        const blockHtml = bm[1];
        const text = stripTags(blockHtml);
        if (text.length < 8 || text.length > 240) continue;

        const hrefMatch = blockHtml.match(/<a\b[^>]*href=["']([^"']+)["']/i);
        let fullUrl = sourceUrl;
        if (hrefMatch) {
            try { fullUrl = new URL(hrefMatch[1], sourceUrl).toString(); } catch (e) {}
        }
        chunks.push({ text, url: fullUrl, isDirectLink: false });
    }

    const dateRegex = /(?:(20\d{2})[年\/\.])?(1[0-2]|0?[1-9])[月\/](3[01]|[12][0-9]|0?[1-9])日?/;

    for (const chunk of chunks) {
        if (/^20(?:1\d|2[0-5])[\s\.\/]/.test(chunk.text)) continue;

        const cleanedText = cleanDisplayTitle(chunk.text);
        const dm = cleanedText.match(dateRegex);
        if (!dm) continue;

        if (dm[1] && Number(dm[1]) < currentYear) continue;
        if (/(試聴動画|商品紹介PV|告知TVCM|TVCM|Blu-ray|DVD|特装限定版)/i.test(cleanedText)) continue;
        if (!/(ライブ|LIVE|イベント|公演|ファンミ|フェス|上映会|公開|生放送|ラジオ|配信|ゲスト|出演|開催|ツアー|展示|歌合戦|コラボマッチ|スペシャル)/i.test(cleanedText)) continue;

        const month = Number(dm[2]);
        const day = Number(dm[3]);
        const year = dm[1] ? Number(dm[1]) : (month < currentMonth ? currentYear + 1 : currentYear);
        const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

        const title = cleanedText.slice(0, 120);
        if (title.length >= 6) {
            const detectedGroup = inferGroupFromText(`${title} ${chunk.url}`, fallbackGroup);
            results.push({
                name: title,
                date: isoDate,
                group: detectedGroup,
                tag: inferTagFromText(title),
                url: chunk.url
            });
        }
    }
    return results;
}

async function fetchRenderedHtml(browser, url) {
    const page = await browser.newPage({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        locale: 'ja-JP'
    });
    try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 25000 });
        await page.waitForTimeout(1500);
        return await page.content();
    } finally {
        await page.close();
    }
}

async function main() {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const collected = [...PINNED_OFFICIAL_EVENTS];
    const browser = await chromium.launch({ headless: true });

    try {
        for (const site of TARGET_SITES) {
            try {
                let found = [];
                const res = await fetch(site.url, {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                        'Accept-Language': 'ja,en;q=0.9'
                    }
                });
                if (res.ok) {
                    const html = await res.text();
                    found = extractEventsFromHtml(html, site.group, site.url, now);
                }

                // 静的fetchで0件ならJS描画ページとみなし、Playwrightで描画後のHTMLから再抽出
                if (found.length === 0) {
                    const renderedHtml = await fetchRenderedHtml(browser, site.url);
                    found = extractEventsFromHtml(renderedHtml, site.group, site.url, now);
                    console.log(`[PW] ${site.url} -> ${found.length} candidates`);
                } else {
                    console.log(`[OK] ${site.url} -> ${found.length} candidates`);
                }

                collected.push(...found);
            } catch (err) {
                console.warn(`[ERR] ${site.url}:`, err.message);
            }
        }
    } finally {
        await browser.close();
    }

    const dedupedList = [];
    for (const ev of collected) {
        if (!ev.date || ev.date < todayIso) continue;
        const core = normalizeCoreTitle(ev.name);
        const dupIdx = dedupedList.findIndex(existing => {
            if (existing.group !== ev.group || existing.date !== ev.date) return false;
            const exCore = normalizeCoreTitle(existing.name);
            if (!exCore || !core) return existing.name === ev.name;
            return exCore === core || exCore.includes(core) || core.includes(exCore);
        });

        if (dupIdx === -1) {
            dedupedList.push(ev);
        } else {
            // 詳細ページURL（detail.php等）を持っている方・ゴミ文字が少ない方を優先
            const prev = dedupedList[dupIdx];
            const prevHasDetail = /detail\.php|\?p=/.test(prev.url);
            const currHasDetail = /detail\.php|\?p=/.test(ev.url);
            if (!prevHasDetail && currHasDetail) {
                dedupedList[dupIdx] = ev;
            }
        }
    }

    const sortedEvents = dedupedList
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 40);

    const output = {
        updated_at: now.toISOString(),
        events: sortedEvents
    };

    const outPath = path.resolve('events.json');
    await fs.writeFile(outPath, JSON.stringify(output, null, 2), 'utf8');
    console.log(`Saved ${sortedEvents.length} events to ${outPath}`);
}

main();
