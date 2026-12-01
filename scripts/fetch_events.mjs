import fs from 'node:fs/promises';
import path from 'node:path';

const TARGET_SITES = [
    { group: 'muse', url: 'https://www.lovelive-anime.jp/news/' },
    { group: 'aqours', url: 'https://www.lovelive-anime.jp/uranohoshi/news.php' },
    { group: 'niji', url: 'https://www.lovelive-anime.jp/nijigasaki/news.php' },
    { group: 'liella', url: 'https://www.lovelive-anime.jp/yuigaoka/news/' },
    { group: 'hasu', url: 'https://www.lovelive-anime.jp/hasunosora/news/' },
    { group: 'musical', url: 'https://www.lovelive-anime.jp/musical/news.php' },
    { group: 'ikizulive', url: 'https://www.lovelive-anime.jp/ikizulive/' }
];

// 手動で確実に載せたい大型イベントがあればここに追加
const PINNED_OFFICIAL_EVENTS = [
    // { name: 'イベント名', date: '2026-12-20', group: 'aqours', tag: 'ライブ感想', url: 'https://www.lovelive-anime.jp/' }
];

function extractEventsFromHtml(html, group, sourceUrl) {
    const results = [];
    const plain = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ');

    const dateRegex = /(202[6-9])[年\/\.](1[0-2]|0?[1-9])[月\/\.](3[01]|[12][0-9]|0?[1-9])日?/g;
    let match;
    while ((match = dateRegex.exec(plain)) !== null) {
        const y = match[1];
        const m = String(match[2]).padStart(2, '0');
        const d = String(match[3]).padStart(2, '0');
        const isoDate = `${y}-${m}-${d}`;

        const start = Math.max(0, match.index - 40);
        const end = Math.min(plain.length, match.index + 80);
        const snippet = plain.slice(start, end).trim();

        if (/(ライブ|LIVE|イベント|公演|ファンミ|フェス|上映会|生放送|開催)/i.test(snippet)) {
            const cleanTitle = snippet
                .replace(match[0], '')
                .replace(/^[\s:：・\-–—]+|[\s:：・\-–—]+$/g, '')
                .slice(0, 48);

            if (cleanTitle.length >= 6) {
                results.push({
                    name: cleanTitle,
                    date: isoDate,
                    group,
                    tag: 'ライブ感想',
                    url: sourceUrl
                });
            }
        }
    }
    return results;
}

async function main() {
    const todayIso = new Date().toISOString().slice(0, 10);
    const collected = [...PINNED_OFFICIAL_EVENTS];

    for (const site of TARGET_SITES) {
        try {
            const res = await fetch(site.url, {
                headers: { 'User-Agent': 'LoveLiveBBS-EventSync/1.0' }
            });
            if (!res.ok) continue;
            const html = await res.text();
            const items = extractEventsFromHtml(html, site.group, site.url);
            collected.push(...items);
        } catch (err) {
            console.warn(`Fetch skipped for ${site.url}:`, err.message);
        }
    }

    const uniqueMap = new Map();
    for (const ev of collected) {
        if (!ev.date || ev.date < todayIso) continue;
        const key = `${ev.group}::${ev.date}::${ev.name.slice(0, 20)}`;
        if (!uniqueMap.has(key)) uniqueMap.set(key, ev);
    }

    const sortedEvents = [...uniqueMap.values()]
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 30);

    const output = {
        updated_at: new Date().toISOString(),
        events: sortedEvents
    };

    // リポジトリ直下（index.htmlと同じ階層）に events.json を出力
    const outPath = path.resolve('events.json');
    await fs.writeFile(outPath, JSON.stringify(output, null, 2), 'utf8');
    console.log(`Saved ${sortedEvents.length} events to ${outPath}`);
}

main();
