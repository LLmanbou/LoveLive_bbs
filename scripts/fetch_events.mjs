import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const TARGET_SITES = [
    // 総合ニュース（MOREボタンを自動クリックして10〜12月発表分まで展開）
    { group: 'all', url: 'https://www.lovelive-anime.jp/news/', clickMoreTimes: 4 },
    // 各シリーズ ニュース一覧（MOREボタンがあれば2回展開）
    { group: 'aqours', url: 'https://www.lovelive-anime.jp/uranohoshi/news/', clickMoreTimes: 2 },
    { group: 'niji', url: 'https://www.lovelive-anime.jp/nijigasaki/news/', clickMoreTimes: 2 },
    { group: 'liella', url: 'https://www.lovelive-anime.jp/yuigaoka/news/', clickMoreTimes: 2 },
    { group: 'hasu', url: 'https://www.lovelive-anime.jp/hasunosora/news/', clickMoreTimes: 2 },
    { group: 'musical', url: 'https://www.lovelive-anime.jp/musical/news/', clickMoreTimes: 1 },
    { group: 'ikizulive', url: 'https://www.lovelive-anime.jp/ikizulive/news/', clickMoreTimes: 1 }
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

function isLiveOrEventPriority(text) {
    return /(ライブ|LIVE|ツアー|Tour|公演|ファンミ|フェス|上映会|歌合戦|コラボマッチ|ステージ|リリイベ|リリースイベント|ミュージカル)/i.test(text);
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

function hasOldArchiveYear(text, currentYear) {
    const yearMatches = String(text || '').match(/20(?:0\d|1\d|2[0-5])(?=[年\.\/\-])/g);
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

function findFutureDatesInText(text, nowDate, allowNextYearJanToMar = true) {
    const currentYear = nowDate.getFullYear();
    const currentMonth = nowDate.getMonth() + 1;
    const todayIso = nowDate.toISOString().slice(0, 10);

    if (hasOldArchiveYear(text, currentYear)) return [];

    // 記事の公開日表記（例: 2026.11.25 / 2026/12/01）を誤って開催日とみなさないよう除去してから探す
    const bodyWithoutPublishStamp = String(text || '').replace(/2026[\.\/]\d{1,2}[\.\/]\d{1,2}/g, ' ');

    const foundDates = [];
    const dateRegex = /(?:(202[6-9])[年\/\.])?(1[0-2]|0?[1-9])[月\/](3[01]|[12][0-9]|0?[1-9])日?/g;
    let m;
    while ((m = dateRegex.exec(bodyWithoutPublishStamp)) !== null) {
        const month = Number(m[2]);
        const day = Number(m[3]);

        let year;
        if (m[1]) {
            year = Number(m[1]);
        } else if (currentMonth >= 10 && month <= 3) {
            if (!allowNextYearJanToMar) continue;
            year = currentYear + 1;
        } else {
            year = currentYear;
        }

        const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        if (isoDate >= todayIso && !foundDates.includes(isoDate)) {
            foundDates.push(isoDate);
            break;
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
        if (rawText.length < 10 || rawText.length > 220) continue;
        if (/^#/.test(rawText)) continue;
        if (/^(?:ライブ\/イベント|アニメ放送\/配信|音楽商品|グッズ|メディア|その他|MORE|NEWS|TOP)$/i.test(rawText)) continue;
        if (hasOldArchiveYear(rawText, currentYear)) continue;

        let fullUrl = sourceUrl;
        try { fullUrl = new URL(rawHref, sourceUrl).toString(); } catch (e) {}

        if (/twitter\.com|x\.com|youtube\.com|instagram\.com|tiktok\.com/i.test(fullUrl)) continue;

        const cleanedText = cleanDisplayTitle(rawText);
        if (cleanedText.length < 8) continue;
        if (/(試聴動画|商品紹介PV|告知TVCM|TVCM)/i.test(cleanedText)) continue;

        const hasKeyword = /(ライブ|LIVE|イベント|公演|ファンミ|フェス|上映会|公開|生放送|ラジオ|配信|ゲスト|出演|開催|ツアー|Tour|展示|歌合戦|コラボカフェ|コラボマッチ|コラボ|ポップアップ|ショップ|グッズ|新商品|発売|販売|トレカ|キーホルダー|ポーチ|アクスタ|アクリルスタンド|缶バッジ|ぬいぐるみ|フィギュア|スペシャル|チケット|リリイベ|ミュージカル)/i.test(cleanedText);
        if (!hasKeyword) continue;

        const directDates = findFutureDatesInText(cleanedText, nowDate, true);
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
            _isLive: isLiveOrEventPriority(cleanedText)
        });
    }

    return items.sort((a, b) => Number(b._isLive) - Number(a._isLive));
}

async function fetchRenderedHtml(browser, url, clickMoreTimes = 0) {
    const page = await browser.newPage({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        locale: 'ja-JP'
    });
    try {
        const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
        if (!res || !res.ok()) return '';
        await page.waitForTimeout(2000);

        // 一覧ページの「MORE」ボタンを自動クリックして過去発表分を展開する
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
            await page.waitForTimeout(1500);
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
    const visitedDetailUrls = new Set();
    const browser = await chromium.launch({ headless: true });

    try {
        for (const site of TARGET_SITES) {
            try {
                const renderedHtml = await fetchRenderedHtml(browser, site.url, site.clickMoreTimes || 0);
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
                        visitedDetailUrls.size < 65
                    ) {
                        visitedDetailUrls.add(item.url);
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
                            const dates = findFutureDatesInText(bodyText, now, true);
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
            const prevHasDetail = /detail\.php|\?p=/.test(prev.url);
            const currHasDetail = /detail\.php|\?p=/.test(ev.url);
            if (!prevHasDetail && currHasDetail) {
                dedupedList[dupIdx] = ev;
            }
        }
    }

    const sortedEvents = dedupedList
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
