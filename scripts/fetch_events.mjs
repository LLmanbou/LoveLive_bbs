import fs from 'node:fs/promises';
import path from 'node:path';

const TARGET_SITES = [
    { group: 'all', url: 'https://www.lovelive-anime.jp/' },
    { group: 'muse', url: 'https://www.lovelive-anime.jp/news/' },
    { group: 'aqours', url: 'https://www.lovelive-anime.jp/uranohoshi/' },
    { group: 'niji', url: 'https://www.lovelive-anime.jp/nijigasaki/' },
    { group: 'liella', url: 'https://www.lovelive-anime.jp/yuigaoka/' },
    { group: 'hasu', url: 'https://www.lovelive-anime.jp/hasunosora/' },
    { group: 'musical', url: 'https://www.lovelive-anime.jp/musical/' },
    { group: 'ikizulive', url: 'https://www.lovelive-anime.jp/ikizulive/' }
];

// 手動で確実に載せたい大型イベント（自動取得と合算されます）
const PINNED_OFFICIAL_EVENTS = [
    // { name: 'イベント名', date: '2026-12-20', group: 'aqours', tag: 'ライブ感想', url: 'https://www.lovelive-anime.jp/' }
];

function inferGroupFromText(text, fallbackGroup) {
    if (/μ's|ミューズ/i.test(text)) return 'muse';
    if (/Aqours|アクア|サンシャイン/i.test(text)) return 'aqours';
    if (/虹ヶ咲|ニジガク/i.test(text)) return 'niji';
    if (/Liella|リエラ|スーパースター/i.test(text)) return 'liella';
    if (/蓮ノ空|リンクラ/i.test(text)) return 'hasu';
    if (/ミュージカル/i.test(text)) return 'musical';
    if (/イキヅライブ|BLUEBIRD/i.test(text)) return 'ikizulive';
    return fallbackGroup;
}

function extractEventsFromHtml(html, fallbackGroup, sourceUrl, nowDate) {
    const results = [];
    const currentYear = nowDate.getFullYear();
    const currentMonth = nowDate.getMonth() + 1;

    const chunks = [];
    const linkRegex = /<a\b[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = linkRegex.exec(html)) !== null) {
        const href = m[1];
        const innerText = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (innerText) {
            let fullUrl = sourceUrl;
            try { fullUrl = new URL(href, sourceUrl).toString(); } catch (e) {}
            chunks.push({ text: innerText, url: fullUrl });
        }
    }

    const plainLines = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, '\n')
        .split('\n')
        .map(s => s.replace(/\s+/g, ' ').trim())
        .filter(s => s.length >= 8 && s.length <= 140);

    for (const line of plainLines) {
        chunks.push({ text: line, url: sourceUrl });
    }

   const dateRegex = /(?:(202[6-9])[年\/\.])?(1[0-2]|0?[1-9])[月\/](3[01]|[12][0-9]|0?[1-9])日?/;

    for (const chunk of chunks) {
        // 先頭のニュース公開日（例: 2026.11.30 や 2026 11.30）を除去してから開催日を判定
        const bodyWithoutPubDate = chunk.text.replace(/^202[6-9][\s\.\/]\d{1,2}[\s\.\/]\d{1,2}\s*/, '');
        const dm = bodyWithoutPubDate.match(dateRegex);
        if (!dm) continue;
        if (!/(ライブ|LIVE|イベント|公演|ファンミ|フェス|上映会|生放送|開催|ツアー|展示)/i.test(bodyWithoutPubDate)) continue;

        const month = Number(dm[2]);
        const day = Number(dm[3]);
        const year = dm[1] ? Number(dm[1]) : (month < currentMonth ? currentYear + 1 : currentYear);
        const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

        const cleanTitle = bodyWithoutPubDate
            .replace(/^(?:グッズ|イベント|ライブ|CD|Blu-ray|メディア|その他)\s+/, '')
            .replace(/^[\s:：・\-–—【】]+|[\s:：・\-–—]+$/g, '')
            .slice(0, 100);

        if (cleanTitle.length >= 6) {
            results.push({
                name: cleanTitle,
                date: isoDate,
                group: inferGroupFromText(cleanTitle, fallbackGroup),
                tag: 'ライブ感想',
                url: chunk.url
            });
        }
    }
    return results;
    return results;
}

async function main() {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const collected = [...PINNED_OFFICIAL_EVENTS];

    for (const site of TARGET_SITES) {
        try {
            const res = await fetch(site.url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (compatible; LoveLiveBBS-EventSync/1.0)',
                    'Accept-Language': 'ja,en;q=0.8'
                }
            });
            if (!res.ok) continue;
            const html = await res.text();
            collected.push(...extractEventsFromHtml(html, site.group, site.url, now));
        } catch (err) {
            console.warn(`Fetch skipped for ${site.url}:`, err.message);
        }
    }

    const uniqueMap = new Map();
    for (const ev of collected) {
        if (!ev.date || ev.date < todayIso) continue;
        const normalizedTitle = ev.name
            .replace(/^(?:グッズ|イベント|ライブ|CD|Blu-ray|メディア|その他|Liella!|Aqours|μ's|虹ヶ咲|蓮ノ空|スクールアイドルミュージカル|イキヅライブ！|スーパースター!!|サンシャイン!!|学園スクールアイドル同好会|女学院スクールアイドルクラブ)\s*/gi, '')
            .replace(/[\s ・：:「」『』【】!！]/g, '')
            .slice(0, 20);
        const key = `${ev.date}::${normalizedTitle}`;
        if (!uniqueMap.has(key)) uniqueMap.set(key, ev);
    }

    const sortedEvents = [...uniqueMap.values()]
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 30);

    const output = {
        updated_at: now.toISOString(),
        events: sortedEvents
    };

    const outPath = path.resolve('events.json');
    await fs.writeFile(outPath, JSON.stringify(output, null, 2), 'utf8');
    console.log(`Saved ${sortedEvents.length} events to ${outPath}`);
}

main();
