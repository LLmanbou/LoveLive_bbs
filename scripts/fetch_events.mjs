import fs from 'node:fs/promises';
import path from 'node:path';

const TARGET_SITES = [
    { group: 'all', url: 'https://www.lovelive-anime.jp/' },
    { group: 'all', url: 'https://www.lovelive-anime.jp/news/' },
    { group: 'muse', url: 'https://www.lovelive-anime.jp/otonokizaka/news/' },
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

// 手動で確実に載せたい大型イベント（自動取得と合算されます）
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

function inferGroupFromText(text, fallbackGroup) {
    if (/μ's|ミューズ|音ノ木坂/i.test(text)) return 'muse';
    if (/Aqours|アクア|サンシャイン|浦の星|蓮ノ空×Aqours/i.test(text)) return 'aqours';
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
    return String(rawName || '')
        .normalize('NFKC')
        .replace(/^キャスト配信\/ラジオ\s*/i, '')
        .replace(/^(?:グッズ|イベント|ライブ|CD|Blu-ray|メディア|その他|Liella!|Aqours|μ's|虹ヶ咲|蓮ノ空|スクールアイドルミュージカル|イキヅライブ！|スーパースター!!|サンシャイン!!|学園スクールアイドル同好会|女学院スクールアイドルクラブ)\s*/gi, '')
        .replace(/のお知らせ$/g, '')
        .replace(/[「」『』【】（）()!！?？~〜・\s\u3000：:]/g, '')
        .toLowerCase();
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
        const innerText = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
        if (innerText) {
            let fullUrl = sourceUrl;
            try { fullUrl = new URL(href, sourceUrl).toString(); } catch (e) {}
            chunks.push({ text: innerText, url: fullUrl });
        }
    }

    const plainLines = decodeHtmlEntities(
        html
            .replace(/<script[\s\S]*?<\/script>/gi, '')
            .replace(/<style[\s\S]*?<\/style>/gi, '')
            .replace(/<[^>]+>/g, '\n')
    )
        .split('\n')
        .map(s => s.replace(/\s+/g, ' ').trim())
        .filter(s => s.length >= 8 && s.length <= 160);

    for (const line of plainLines) {
        chunks.push({ text: line, url: sourceUrl });
    }

    const dateRegex = /(?:(20\d{2})[年\/\.])?(1[0-2]|0?[1-9])[月\/](3[01]|[12][0-9]|0?[1-9])日?/;

    for (const chunk of chunks) {
        // 先頭に古い公開年（2010〜2025年）が付いている記事は除外
        if (/^20(?:1\d|2[0-5])[\s\.\/]/.test(chunk.text)) continue;

        // 2026〜2029年のニュース公開日プレフィックスを抽出・除去
        const pubDateMatch = chunk.text.match(/^(202[6-9])[\s\.\/]\d{1,2}[\s\.\/]\d{1,2}\s*/);
        const pubYear = pubDateMatch ? Number(pubDateMatch[1]) : null;
        const bodyWithoutPubDate = pubDateMatch ? chunk.text.slice(pubDateMatch[0].length) : chunk.text;

        const dm = bodyWithoutPubDate.match(dateRegex);
        if (!dm) continue;

        // 年が明記されていて、今年より前（例: 2014年, 2015年）なら除外
        if (dm[1] && Number(dm[1]) < currentYear) continue;
        // μ'sページは過去アーカイブが多いため年明記または今年公開日必須、他シリーズは許可
        if (!dm[1] && !pubYear && fallbackGroup === 'muse') continue;

        // 商品PV・試聴動画・TVCM・円盤発売のみの告知は除外
        if (/(試聴動画|商品紹介PV|告知TVCM|TVCM|Blu-ray|DVD|特装限定版)/i.test(bodyWithoutPubDate)) continue;

        // ライブ・イベント・生放送・上映会などのキーワード必須
        if (!/(ライブ|LIVE|イベント|公演|ファンミ|フェス|上映会|公開|生放送|ラジオ|ゲスト出演|開催|ツアー|展示|歌合戦)/i.test(bodyWithoutPubDate)) continue;

        const month = Number(dm[2]);
        const day = Number(dm[3]);
        const year = dm[1] ? Number(dm[1]) : (month < currentMonth ? currentYear + 1 : currentYear);
        const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

        const cleanTitle = bodyWithoutPubDate
            .replace(/^(?:グッズ|イベント|ライブ|CD|Blu-ray|メディア|その他)\s+/, '')
            .replace(/^[\s:：・\-–—【】]+|[\s:：・\-–—]+$/g, '')
            .slice(0, 120);

        if (cleanTitle.length >= 6) {
            const detectedGroup = inferGroupFromText(`${cleanTitle} ${chunk.url}`, fallbackGroup);
            results.push({
                name: cleanTitle,
                date: isoDate,
                group: detectedGroup,
                tag: inferTagFromText(cleanTitle),
                url: chunk.url
            });
        }
    }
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
            const prevIsNotice = /のお知らせ$/.test(prev.name);
            const currIsNotice = /のお知らせ$/.test(ev.name);
            if (prevIsNotice && !currIsNotice) {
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
