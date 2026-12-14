import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const TARGET_SITES = [
    // 総合ニュース（1〜2ページ目）
    { group: 'all', url: 'https://www.lovelive-anime.jp/news/' },
    { group: 'all', url: 'https://www.lovelive-anime.jp/news/?p=2' },
    // 各シリーズ トップページ（ライブ特設バナー検出用）＆ ニュース一覧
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
    // imgタグのalt属性もテキストとして救出する（バナー画像のみのライブ告知対策）
    const withAlts = String(html || '').replace(/<img\b[^>]*alt=["']([^"']+)["'][^>]*>/gi, ' $1 ');
    return decodeHtmlEntities(withAlts.replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
}

function cleanDisplayTitle(raw) {
    return String(raw || '')
        .replace(/^PROJECT\s+NEWS\s+MORE\s*/i, '')
        .replace(/^20\d{2}[\s\.\/]\d{1,2}[\s\.\/]\d{1,2}\s*/g, '')
        .replace(/^(?:NEWS|EVENT|LIVE|MEDIA|GOODS|CD|BD|その他|イベント|ライブ|グッズ|メディア|キャンペーン|音楽商品|アニメ放送\/配信|ライブ\/イベント)\s+/gi, '')
        .replace(/^(?:蓮ノ空女学院|ラブライブ！サンシャイン!!|サンシャイン!!|虹ヶ咲学園|ラブライブ！スーパースター!!|スーパースター!!|スクールアイドルミュージカル|イキヅライブ！)\s+/g, '')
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
    if (/(グッズ|新商品|コラボカフェ|ポップアップ|ショップ|発売|販売|トレカ|キーホルダー|ポーチ|アクスタ|アクリルスタンド|缶バッジ|ぬいぐるみ|フィギュア|アパレル|展示)/i.test(text)) {
        return 'グッズ紹介';
    }
    if (/(生放送|ラジオ|配信|YouTube)/i.test(text)) return '雑談・質問';
    if (/(アニメ|映画|えいがさき|上映)/i.test(text)) return 'アニメ・ストーリー';
    if (/(リンクラ|スクフェス)/i.test(text)) return 'リンクラ';
    return 'ライブ感想';
}

function normalizeCoreTitle(rawName) {
    return cleanDisplayTitle(rawName)
        .normalize('NFKC')
        .replace(/【?20\d{2}年\d{1,2}月\d{1,2}日(?:\([月火水木金土日]\)|（[月火水木金土日]）)?】?/g, '')
        .replace(/【?\d{1,2}月\d{1,2}日(?:\([月火水木金土日]\)|（[月火水木金土日]）)?】?/g, '')
        .replace(/ラブライブ！|蓮ノ空女学院スクールアイドルクラブ|蓮ノ空女学院|Aqours|μ's|虹ヶ咲学園スクールアイドル同好会|Liella!|スクールアイドルミュージカル|イキヅライブ！/gi, '')
        .replace(/(?:開催|出演決定|実施|発売|販売)?のお知らせ$/g, '')
        .replace(/[「」『』【】（）()!！?？~〜・×\s\u3000：:]/g, '')
        .toLowerCase();
}

function hasPastYearMention(text, currentYear) {
    const yearMatches = String(text || '').match(/20(?:1\d|2[0-5])(?=[年\.\/\-])/g);
    if (yearMatches) return true;
    const explicitYears = String(text || '').match(/(20\d{2})年/g);
    if (explicitYears) {
        for (const ym of explicitYears) {
            const y = Number(ym.replace('年', ''));
            if (y < currentYear) return true;
        }
    }
    return false;
}

function findFutureDatesInText(text, nowDate, maxDates = 1) {
    const currentYear = nowDate.getFullYear();
    const currentMonth = nowDate.getMonth() + 1;
    const todayIso = nowDate.toISOString().slice(0, 10);

    if (hasPastYearMention(text, currentYear)) return [];

    const foundDates = [];
    const dateRegex = /(?:(202[6-9])[年\/\.])?(1[0-2]|0?[1-9])[月\/](3[01]|[12][0-9]|0?[1-9])日?/g;
    let m;
    while ((m = dateRegex.exec(text)) !== null) {
        const month = Number(m[2]);
        const day = Number(m[3]);
        const year = m[1] ? Number(m[1]) : (month < currentMonth ? currentYear + 1 : currentYear);
        const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        if (isoDate >= todayIso && !foundDates.includes(isoDate)) {
            foundDates.push(isoDate);
            if (foundDates.length >= maxDates) break;
        }
    }
    return foundDates;
}

function extractCandidatesFromHtml(html, fallbackGroup, sourceUrl, nowDate) {
    const currentYear = nowDate.getFullYear();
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
        if (rawText.length < 8 || rawText.length > 220) continue;
        if (/^#/.test(rawText)) continue;
        if (/^(?:ライブ\/イベント|アニメ放送\/配信|音楽商品|グッズ|メディア|その他|MORE|NEWS|TOP)$/i.test(rawText)) continue;
        if (hasPastYearMention(rawText, currentYear)) continue;

        let fullUrl = sourceUrl;
        try { fullUrl = new URL(rawHref, sourceUrl).toString(); } catch (e) {}

        // 外部SNSや汎用メニューリンクを除外
        if (/twitter\.com|x\.com|youtube\.com|instagram\.com|tiktok\.com/i.test(fullUrl)) continue;

        const cleanedText = cleanDisplayTitle(rawText);
        if (cleanedText.length < 6) continue;
        if (/(試聴動画|商品紹介PV|告知TVCM|TVCM)/i.test(cleanedText)) continue;

        const isSpecialPage = /\/special\/|\/live\/|\/event\/|\/tour\/|\/fes\//i.test(fullUrl);
        const hasKeyword = /(ライブ|LIVE|イベント|公演|ファンミ|フェス|上映会|公開|生放送|ラジオ|配信|ゲスト|出演|開催|ツアー|Tour|展示|歌合戦|コラボカフェ|コラボマッチ|コラボ|ポップアップ|ショップ|グッズ|新商品|発売|販売|トレカ|キーホルダー|ポーチ|アクスタ|アクリルスタンド|缶バッジ|ぬいぐるみ|フィギュア|スペシャル|チケット|リリイベ|ミュージカル)/i.test(cleanedText);

        if (!isSpecialPage && !hasKeyword) continue;

        const directDates = findFutureDatesInText(cleanedText, nowDate, 1);
        const detectedGroup = inferGroupFromText(`${cleanedText} ${fullUrl}`, fallbackGroup);

        const dedupeKey = `${fullUrl}::${cleanedText.slice(0, 30)}`;
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);

        items.push({
            name: cleanedText.slice(0, 120),
            date: directDates[0] || null,
            group: detectedGroup,
            tag: inferTagFromText(cleanedText),
            url: fullUrl,
            isSpecialPage
        });
    }

    return items;
}

async function fetchRenderedHtml(browser, url) {
    const page = await browser.newPage({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        locale: 'ja-JP'
    });
    try {
        const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
        if (!res || !res.ok()) return '';
        await page.waitForTimeout(2000);
        return await page.content();
    } finally {
        await page.close();
    }
}

async function main() {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const collected = [];
    const visitedDetailUrls = new Set();
    const browser = await chromium.launch({ headless: true });

    try {
        for (const site of TARGET_SITES) {
            try {
                const renderedHtml = await fetchRenderedHtml(browser, site.url);
                if (!renderedHtml) continue;
                const foundItems = extractCandidatesFromHtml(renderedHtml, site.group, site.url, now);
                console.log(`[PW] ${site.url} -> ${foundItems.length} candidates`);

                for (const item of foundItems) {
                    if (item.date) {
                        collected.push(item);
                    } else if (
                        item.url !== site.url &&
                        /lovelive-anime\.jp/.test(item.url) &&
                        !visitedDetailUrls.has(item.url) &&
                        visitedDetailUrls.size < 45
                    ) {
                        visitedDetailUrls.add(item.url);
                        try {
                            const detailHtml = await fetchRenderedHtml(browser, item.url);
                            if (!detailHtml) continue;
                            const bodyText = stripTags(
                                detailHtml
                                    .replace(/<script[\s\S]*?<\/script>/gi, '')
                                    .replace(/<style[\s\S]*?<\/style>/gi, '')
                                    .replace(/<header[\s\S]*?<\/header>/gi, '')
                                    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
                            );
                            // 特設ページの場合は複数日程（Day.1 / Day.2 など）を最大3日程まで拾う
                            const dates = findFutureDatesInText(bodyText, now, item.isSpecialPage ? 3 : 1);
                            for (const d of dates) {
                                collected.push({ ...item, date: d });
                                console.log(`   -> [DETAIL] ${d} [${item.group}] ${item.name.slice(0, 35)}`);
                            }
                        } catch (e) {}
                    }
                }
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
            const prev = dedupedList[dupIdx];
            const prevHasDetail = /detail\.php|\?p=|\/special\//.test(prev.url);
            const currHasDetail = /detail\.php|\?p=|\/special\//.test(ev.url);
            if (!prevHasDetail && currHasDetail) {
                dedupedList[dupIdx] = ev;
            }
        }
    }

    const sortedEvents = dedupedList
        .map(({ isSpecialPage, ...clean }) => clean)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 50);

    const output = {
        updated_at: now.toISOString(),
        events: sortedEvents
    };

    const outPath = path.resolve('events.json');
    await fs.writeFile(outPath, JSON.stringify(output, null, 2), 'utf8');
    console.log(`Saved ${sortedEvents.length} events to ${outPath}`);
}

main();
