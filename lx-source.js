/*!
 * @name 多源聚合音源
 * @description 五平台多线路并发取链，无 eval 纯静态，桌面/移动双端通用；v1.6.0 新增咪咕官方直链与汽水 Luna 全曲直连兜底
 * @version 1.6.0
 * @author doubao
 * @homepage https://github.com/gujixiaojie/lx-music-aggregated-source
 */

const { EVENT_NAMES, request, on, send, env } = globalThis.lx;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const HYW_KEY = '6C1F-53W0-GRKI-EVFG';

const REQ_TIMEOUT = 8000;      // 单个 API 取址超时
const HEAD_TIMEOUT = 4000;     // 音频验活超时（兼容移动网络延迟）
const TOTAL_TIMEOUT = 12000;   // 单次取址总超时（兼容慢速移动网络）
const CACHE_TTL = 30 * 60 * 1000;
const COOLDOWN_MS = 60 * 1000;
const MAX_CONCURRENCY = 3;     // 取址并发数

// ---------------- 工具 ----------------
function first(info, fields) {
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    const v = info[f];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
    if (info.meta && info.meta[f] !== undefined && info.meta[f] !== null && String(info.meta[f]).trim() !== '') {
      return String(info.meta[f]).trim();
    }
  }
  return '';
}

function getSongId(source, info) {
  switch (source) {
    case 'tx': return first(info, ['songmid', 'mid', 'id', 'hash']);
    case 'wy': return first(info, ['songmid', 'id', 'hash']);
    case 'kw': return first(info, ['rid', 'songmid', 'id', 'hash']).replace(/^MUSIC_/, '');
    case 'kg': return first(info, ['hash', 'songmid', 'id']);
    case 'mg': return first(info, ['copyrightId', 'songmid', 'id']);
    default: return first(info, ['songmid', 'hash', 'rid', 'id', 'copyrightId']);
  }
}

function clean(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, '')
    .replace(/[【】《》"'',，。!！?？:：;；/\\|\-·]/g, '')
    .trim();
}

function checkMatch(apiName, apiSinger, info) {
  const name = clean(info.name || info.songname || info.songName || '');
  const singer = clean(info.singer || info.artist || '');
  const aName = clean(apiName);
  const aSinger = clean(apiSinger);
  if (!name || !aName) return false;
  if (!aName.includes(name) && !name.includes(aName)) return false;
  if (singer && aSinger && !aSinger.includes(singer) && !singer.includes(aSinger)) return false;
  return true;
}

// 兜底用：仅校验歌名（搜索词已带歌手，避免翻唱/重名误伤但又能兜底同名曲）
function checkName(apiName, info) {
  const name = clean(info.name || info.songname || info.songName || '');
  const aName = clean(apiName);
  if (!name || !aName) return false;
  return aName.includes(name) || name.includes(aName);
}

function searchKeyword(info) {
  const name = info.name || info.songname || info.songName || '';
  const singer = info.singer || info.artist || '';
  return singer ? (name + ' ' + singer).trim() : name.trim();
}

function extractUrlFromText(text) {
  const m = String(text || '').match(/https?:\/\/[^\s"'<>]+/);
  return m ? m[0].replace(/[,.;)\]}>]+$/, '') : null;
}

function asUrl(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (!/^https?:\/\//i.test(s)) return null;
  return s;
}

// 兼容真机三参数 (err, resp, body)，body 与 resp.body 同值
function getBody(resp, body) {
  if (body !== undefined && body !== null) return body;
  return resp ? resp.body : undefined;
}

function getHeaders(resp) {
  return (resp && resp.headers) || {};
}

function header(headers, name) {
  const keys = Object.keys(headers || {});
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === name.toLowerCase()) return String(headers[keys[i]]);
  }
  return '';
}

// ---------------- HTTP ----------------
function http(url, options) {
  return new Promise((resolve, reject) => {
    const opts = options || {};
    const timeout = opts.timeout || REQ_TIMEOUT;
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) { settled = true; reject(new Error('请求超时')); }
    }, timeout);
    request(url, {
      method: opts.method || 'GET',
      headers: opts.headers || {},
      ...(opts.body !== undefined ? { body: opts.body } : {}),
      ...(timeout ? { timeout } : {}),
    }, (err, resp, body) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) return reject(err instanceof Error ? err : new Error(String(err)));
      resp = resp || {};
      const data = getBody(resp, body);
      let parsed = data;
      if (typeof data === 'string') {
        try { parsed = JSON.parse(data); } catch (e) { parsed = data; }
      }
      resolve({
        statusCode: Number(resp.statusCode) || 0,
        headers: getHeaders(resp),
        body: parsed,
        rawBody: data,
      });
    });
  });
}

function httpGet(url, timeout) {
  return http(url, { method: 'GET', headers: { 'User-Agent': UA }, timeout });
}

// ---------------- 验活 ----------------
function isAudioType(type) {
  const t = String(type || '').toLowerCase();
  return (/audio|octet-stream|application\/ogg|video\/mp4|video\/mpeg/.test(t)) &&
    !(/html|json|text\//.test(t));
}

function verify(url) {
  if (!url) return Promise.resolve(null);
  return http(url, {
    method: 'HEAD',
    headers: { 'User-Agent': UA, Range: 'bytes=0-1023' },
    timeout: HEAD_TIMEOUT,
  }).then((resp) => {
    if ([200, 206, 416].includes(resp.statusCode) && isAudioType(header(resp.headers, 'content-type'))) {
      return url;
    }
    // HEAD 不被支持时降级 GET 小范围
    if (resp.statusCode === 405 || resp.statusCode === 403 || resp.statusCode === 0) {
      return http(url, {
        method: 'GET',
        headers: { 'User-Agent': UA, Range: 'bytes=0-1023' },
        timeout: HEAD_TIMEOUT,
      }).then((r2) => {
        if ([200, 206, 416].includes(r2.statusCode) && isAudioType(header(r2.headers, 'content-type'))) return url;
        return null;
      }).catch(() => null);
    }
    return null;
  }).catch(() => null);
}

// 移动端优先返回 HTTPS 音频直链；已知 HTTP 音频 CDN 自动升级，失败时回退原链接
const HTTPS_AUDIO_SUFFIXES = ['car-er.kuwo.cn', 'car-bj.kuwo.cn', 'music.126.net'];
function hostOf(url) {
  const m = String(url || '').match(/^https?:\/\/([^\/?#]+)/i);
  return m ? m[1].split(':')[0].toLowerCase() : '';
}
function upgradeHttps(url) {
  if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url) || /^https:\/\//i.test(url)) return url;
  const host = hostOf(url);
  for (let i = 0; i < HTTPS_AUDIO_SUFFIXES.length; i++) {
    const suffix = HTTPS_AUDIO_SUFFIXES[i];
    if (host === suffix || host.endsWith('.' + suffix)) return url.replace(/^http:/i, 'https:');
  }
  return url;
}
function verifyAudio(url) {
  const upgraded = upgradeHttps(url);
  if (upgraded !== url) {
    return verify(upgraded).then((ok) => ok ? upgraded : verify(url).then((ok2) => ok2 ? url : null));
  }
  return verify(url);
}

// ---------------- Provider 定义 ----------------
// 每个 provider：build(source, info, quality) -> {url, options} 或 null
//              parse(resp) -> url 或 null
//              noVerify: 返回重定向/中转地址，跳过验活
const QUALITY_KW_BR = { flac: 1, '320k': 2, '128k': 3 };
const QUALITY_WY_LEVEL = { flac24bit: 'hires', flac: 'lossless', '320k': 'exhigh', '128k': 'standard' };
// 咪咕 LQ(64k试听) 链接已失效，128k 也走 HQ(320k) 保证可播
const QUALITY_MG_BR = { flac: 'SQ', '320k': 'HQ', '128k': 'HQ' };
const QUALITY_TANG_FIELD = {
  flac24bit: 'song_play_url_pq',
  flac: 'song_play_url_sq',
  '320k': 'song_play_url_hq',
  '128k': 'song_play_url_standard',
};
// 落月 QQ：6=128k 8=320k 10=flac 11=hires 13=atmos 16=atmos_plus 14=master
const QUALITY_VKEYS = { '128k': 6, '320k': 8, flac: 10, flac24bit: 11 };
// 酷我官方 mobi.s：br 参数用 128kmp3 / 320kmp3 / 2000kflac
// 实测无 320k 版权时降级到 128k，无 flac 版权时降级成 12 秒试听或 48k aac，故只接 128k/320k 两档
const QUALITY_KW_OFFICIAL = { '128k': '128kmp3', '320k': '320kmp3' };
const QUALITY_KW_NXINXZ = { '128k': '128k', '320k': '320k', flac: 'flac' };
const KW_OFFICIAL_SRC = 'kwplayerhd_ar_4.3.0.8_tianbao_T1A_qirui.apk';

// 咪咕搜索式取链（稳定），同时作为 kw/kg 的同曲兜底
const mgSearchProvider = {
  id: 'mg-search',
  search: true,
  build(source, info, q) {
    const kw = searchKeyword(info);
    if (!kw) return null;
    const br = QUALITY_MG_BR[q] || 'HQ';
    return { url: `https://oiapi.net/api/MiGu_Music?msg=${encodeURIComponent(kw)}&br=${br}&n=1`, match: true };
  },
  parse(resp, info) {
    const b = resp.body;
    if (!b || !b.data) return null;
    const url = asUrl(b.data.url);
    if (!url) return null;
    if (!checkName(b.data.song, info)) return null;
    return url;
  },
};

// 咪咕官方直链（128k PQ）：copyrightId -> resourceinfo 取 songId -> listen-url v2.4 取音频
function durationSeconds(info) {
  const m = String(info.interval || '').match(/^(\d+):(\d+)$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  const d = Number(info.duration) || 0;
  if (!d) return 0;
  return d > 10000 ? d / 1000 : d;
}

function arrayValues(value) {
  if (Array.isArray(value)) return value;
  const out = [];
  if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) out.push(value[keys[i]]);
  }
  return out;
}

const miguNativeProvider = {
  id: 'migu-native',
  stable: true,
  async resolve(source, info, quality) {
    if (quality !== '128k') return null;
    const copyrightId = getSongId('mg', info);
    if (!copyrightId) return null;
    let songId = first(info, ['songId']);
    if (!songId) {
      const infoUrl = `https://c.musicapp.migu.cn/MIGUM2.0/v1.0/content/resourceinfo.do?resourceType=2&copyrightId=${encodeURIComponent(copyrightId)}`;
      const infoResp = await http(infoUrl, { method: 'GET', headers: { 'User-Agent': UA }, timeout: 3500 });
      const body = infoResp.body || {};
      const rows = Array.isArray(body.resource) ? body.resource : [];
      let row = null;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (r && String(r.copyrightId) === String(copyrightId)) { row = r; break; }
      }
      if (!row || !row.songId) return null;
      if ((info.name || info.songname) && !checkMatch(row.songName || '', row.singer || '', info)) return null;
      songId = String(row.songId);
    }
    const tone = 'PQ';
    const playUrl = `https://app.c.nf.migu.cn/MIGUM2.0/strategy/listen-url/v2.4?netType=01&resourceType=2&songId=${encodeURIComponent(songId)}&toneFlag=${tone}`;
    const playResp = await http(playUrl, {
      method: 'GET',
      headers: { 'User-Agent': 'okhttp/3.12.12', channel: '014000D' },
      timeout: 4000,
    });
    const b = playResp.body || {};
    if (String(b.code) !== '000000' || !b.data) return null;
    if (b.data.audioFormatType && b.data.audioFormatType !== tone) return null;
    return asUrl(b.data.url);
  },
};

// 汽水 Luna 直连（全曲原档）：火山搜索 track_id -> seo_track 取 vid -> volcengine 票据取 original 音频
const qishuiLunaProvider = {
  id: 'qishui-luna',
  stable: false,
  async resolve(source, info, quality) {
    if (quality === 'flac24bit') return null;
    const name = info.name || info.songname || info.songName || '';
    const singer = info.singer || info.artist || '';
    if (!name || !singer) return null;
    const kw = searchKeyword(info);
    if (!kw) return null;
    const searchUrl = `https://api-vehicle.volcengine.com/v2/search/type?keyword=${encodeURIComponent(kw)}&search_type=music&limit=5&real_offset=0&search_source=qishui`;
    const searchResp = await http(searchUrl, { method: 'GET', headers: { 'User-Agent': UA, Accept: 'application/json' }, timeout: 3500 });
    const list = searchResp.body && searchResp.body.data && searchResp.body.data.list;
    if (!Array.isArray(list) || !list.length) return null;
    const wantDur = durationSeconds(info);
    let hit = null;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it || !it.item_id) continue;
      const author = (it.author_info && it.author_info.name) || '';
      if (!checkMatch(it.title || '', author, info)) continue;
      if (wantDur) {
        const dur = Number(it.duration) || 0;
        if (dur && Math.abs(dur - wantDur) > Math.max(8, wantDur * 0.15)) continue;
      }
      hit = it;
      break;
    }
    if (!hit) return null;
    const seoUrl = `https://beta-luna.douyin.com/luna/h5/seo_track?track_id=${encodeURIComponent(String(hit.item_id))}&device_platform=web`;
    const seoResp = await http(seoUrl, { method: 'GET', headers: { 'User-Agent': UA }, timeout: 3500 });
    const seo = (seoResp.body && (seoResp.body.seo_track || seoResp.body)) || {};
    const track = seo.track || {};
    const vid = track.vid;
    if (!vid) return null;
    const ticketUrl = `https://api-vehicle.volcengine.com/v1/video/url?video_id=${encodeURIComponent(String(vid))}&codec_type=6&format_type=0`;
    const ticketResp = await http(ticketUrl, {
      method: 'GET',
      headers: { 'User-Agent': 'okhttp/3.12.13', Accept: 'application/json' },
      timeout: 4000,
    });
    const data = ticketResp.body && ticketResp.body.data;
    if (!data) return null;
    let model = data.video_model || data.videoModel;
    if (typeof model === 'string') {
      try { model = JSON.parse(model); } catch (e) { return null; }
    }
    if (!model) return null;
    const fullDur = Number(data.video_duration || model.video_duration) || 0;
    if (wantDur) {
      if (!fullDur || Math.abs(fullDur - wantDur) > Math.max(8, wantDur * 0.15)) return null;
    } else if (fullDur < 90) {
      return null; // 排除 30s/60s 试听
    }
    const tracks = arrayValues(model.video_list);
    const links = arrayValues(data.video_list);
    if (!tracks.length || tracks.length !== links.length) return null;
    let picked = null;
    for (let pass = 0; pass < 2 && !picked; pass++) {
      for (let i = 0; i < tracks.length; i++) {
        const t = tracks[i] || {};
        const u = links[i];
        const url = u && asUrl(u.main_url || u.backup_url);
        if (!url || t.encryption_method) continue;
        if (pass === 0 && t.quality !== 'original') continue;
        picked = url;
        break;
      }
    }
    return picked;
  },
};

// 星海自建后端（yy.kxwa.top）—— 稳定聚合接口，wy/kw/kg 首选
const QUALITY_XH = { flac24bit: 'flac', flac: 'flac', '320k': '320k', '128k': '128k' };
function makeXinghaiProvider(id, backendSource, stable) {
  return {
    id,
    stable: stable === undefined ? true : stable,
    build(source, info, q) {
      const songmid = getSongId(source, info);
      const name = info.name || info.songname || info.songName || '';
      const singer = info.singer || info.artist || '';
      if (!songmid && !name) return null;
      const params = {
        source: backendSource,
        name,
        singer,
        songmid: songmid || '',
        quality: QUALITY_XH[q] || '128k',
      };
      const query = Object.keys(params).map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`).join('&');
      return { url: `https://yy.kxwa.top/lx/api/?${query}` };
    },
    parse(resp) {
      const b = resp.body;
      if (b && Number(b.code) === 200 && asUrl(b.url)) return asUrl(b.url);
      return null;
    },
  };
}

const PROVIDERS = {
  tx: [
    qishuiLunaProvider,
    // 落月 QQ（api.vkeys.cn）—— 实测四档均直出 qqmusic 官方直链，冷启动约 0.5s
    {
      id: 'vkeys',
      stable: true,
      build(source, info, q) {
        const id = getSongId(source, info);
        const qv = QUALITY_VKEYS[q];
        if (!id || !qv) return null;
        return { url: `https://api.vkeys.cn/v2/music/tencent/geturl?mid=${encodeURIComponent(id)}&quality=${qv}` };
      },
      parse(resp) {
        const b = resp.body;
        if (!b || typeof b !== 'object' || !b.data) return null;
        if (Number(b.code) !== 200 && Number(b.code) !== 0) return null;
        return asUrl(b.data.url);
      },
    },
    // 落月 QQ 旧版取链（v1）：无 quality 参数，直接返回该曲最高可用直链，常带 flac
    {
      id: 'vkeys-link',
      stable: true,
      build(source, info, q) {
        const id = getSongId(source, info);
        if (!id) return null;
        return { url: `https://api.vkeys.cn/music/tencent/song/link?mid=${encodeURIComponent(id)}` };
      },
      parse(resp) {
        const b = resp.body;
        if (!b || typeof b !== 'object' || !b.data) return null;
        if (Number(b.code) !== 0 && Number(b.code) !== 200) return null;
        return asUrl(b.data.url);
      },
    },
    {
      id: 'tang',
      stable: true,
      build(source, info, q) {
        const id = getSongId(source, info);
        if (!id) return null;
        return { url: `https://tang.api.s01s.cn/music_open_api.php?mid=${encodeURIComponent(id)}` };
      },
      parse(resp, info, quality) {
        const b = resp.body;
        if (!b || typeof b !== 'object') return null;
        const field = QUALITY_TANG_FIELD[quality];
        if (!field) return null;
        return asUrl(b[field]);
      },
    },
    {
      id: 'hyw',
      build(source, info, q) {
        const id = getSongId(source, info);
        if (!id) return null;
        return { url: `http://103.79.184.97/api/music/url?source=tx&songId=${encodeURIComponent(id)}&quality=${q}&key=${HYW_KEY}` };
      },
      parse(resp) {
        const b = resp.body;
        if (b && Number(b.code) === 200) return asUrl(b.url);
        return null;
      },
    },
    {
      id: 'xunhuisi',
      build(source, info, q) {
        const id = getSongId(source, info);
        if (!id) return null;
        return { url: `https://api.xunhuisi.store/API/QQMusic/Song.php?mid=${encodeURIComponent(id)}&type=json` };
      },
      parse(resp) {
        const b = resp.body;
        if (b && Number(b.code) === 200) return asUrl(b.music_url);
        return null;
      },
    },
  ],
  wy: [
    makeXinghaiProvider('wy-xinghai', 'wy'),
    // 海棠后端（musicapi.haitangw.net）：网易云标准/极高/无损/Hi-Res 直链，返回 JSON
    {
      id: 'haitang-wy',
      stable: true,
      build(source, info, q) {
        const id = getSongId(source, info);
        if (!id) return null;
        const level = QUALITY_WY_LEVEL[q] || 'standard';
        return { url: `https://musicapi.haitangw.net/music/wy_song_kw.php?id=${encodeURIComponent(id)}&level=${level}` };
      },
      parse(resp) {
        const b = resp.body;
        if (b && Number(b.code) === 200 && b.data && asUrl(b.data.url)) return asUrl(b.data.url);
        return null;
      },
    },
    // GD Studio 网易云接口：128/320/999(无损) 直链
    {
      id: 'gdstudio-wy',
      build(source, info, q) {
        const id = getSongId(source, info);
        const brMap = { '128k': '128', '320k': '320', flac: '999', flac24bit: '999' };
        const br = brMap[q];
        if (!id || !br) return null;
        return { url: `https://music-api.gdstudio.xyz/api.php?types=url&source=netease&id=${encodeURIComponent(id)}&br=${br}` };
      },
      parse(resp) {
        const b = resp.body;
        return b && asUrl(b.url) ? asUrl(b.url) : null;
      },
    },
    // 企街鸭 Meting 中转：128/320，返回 302 跳转音乐直链
    {
      id: 'qijieya-wy',
      build(source, info, q) {
        const id = getSongId(source, info);
        const br = q === '320k' ? '320' : q === '128k' ? '128' : '';
        if (!id || !br) return null;
        return { url: `https://api.qijieya.cn/meting/?server=netease&type=url&br=${br}&id=${encodeURIComponent(id)}`, noVerify: true };
      },
      parse() {
        return null;
      },
    },
    {
      id: 'nianxinxz',
      build(source, info, q) {
        const id = getSongId(source, info);
        if (!id) return null;
        const level = QUALITY_WY_LEVEL[q] || 'standard';
        return { url: `https://mcp.nianxinxz.com/share/ceshi/wy.php?id=${encodeURIComponent(id)}&level=${level}` };
      },
      parse(resp) {
        const b = resp.body;
        if (b && Number(b.code) === 200) return asUrl(b.url);
        return null;
      },
    },
    {
      id: 'bileizhen',
      build(source, info, q) {
        const id = getSongId(source, info);
        if (!id) return null;
        const level = QUALITY_WY_LEVEL[q] || 'standard';
        return { url: `https://api.bileizhen.top/api/netease?id=${encodeURIComponent(id)}&level=${level}`, noVerify: true };
      },
      parse(resp) {
        // 302 中转直链：验活时 LX 会 follow 到音频，返回构造的中转地址
        return null;
      },
    },
    {
      id: 'oiapi',
      build(source, info, q) {
        const id = getSongId(source, info);
        if (!id) return null;
        return { url: `https://oiapi.net/api/Music_163?id=${encodeURIComponent(id)}` };
      },
      parse(resp) {
        const b = resp.body;
        if (b && Number(b.code) === 0 && b.data) {
          const items = Array.isArray(b.data) ? b.data : (b.data.items || []);
          const first2 = Array.isArray(items) && items[0] ? items[0] : null;
          if (first2 && first2.url) return asUrl(first2.url);
          if (Array.isArray(b.data) && b.data[0] && b.data[0].url) return asUrl(b.data[0].url);
        }
        return null;
      },
    },
  ],
  kw: [
    // 酷我官方 mobi.s 取链 —— 无需签名（surl/url 由服务端签名），直出 car-er.kuwo.cn 正片直链
    // 实测单次 0.05s 量级；服务端按节点偶发降级成 12 秒试听/异常码率，靠 duration+bitrate+format 三重校验拦掉并重试
    {
      id: 'kuwo-official',
      stable: true,
      retry: 3,
      build(source, info, q) {
        const id = getSongId(source, info);
        const br = QUALITY_KW_OFFICIAL[q];
        if (!id || !br) return null;
        return { url: `https://nmobi.kuwo.cn/mobi.s?f=web&user=0&source=${KW_OFFICIAL_SRC}&type=convert_url_with_sign&rid=${encodeURIComponent(id)}&br=${br}` };
      },
      parse(resp, info, quality) {
        const b = resp.body;
        if (!b || Number(b.code) !== 200 || !b.data) return null;
        const d = b.data;
        const url = asUrl(d.url) || asUrl(d.surl);
        if (!url) return null;
        const dur = Number(d.duration) || 0;
        const bitrate = Number(d.bitrate) || 0;
        const fmt = String(d.format || '').toLowerCase();
        if (dur < 30) return null;                        // 试听片段
        if (bitrate <= 0 || bitrate > 4000) return null;  // 异常码率（如 20201 加密容器）
        if (quality === '128k' && bitrate < 100) return null;
        if (['mp3', 'aac', 'm4a'].indexOf(fmt) < 0) return null;
        return url;
      },
    },
    // 念心后端（music.nxinxz.com）：302 直跳 car-er.kuwo.cn，320k 正片；部分曲目 flac 档给 nf/aac
    {
      id: 'kuwo-nxinxz',
      build(source, info, q) {
        const id = getSongId(source, info);
        if (!id) return null;
        const lv = QUALITY_KW_NXINXZ[q] || '320k';
        return { url: `https://music.nxinxz.com/kw.php?id=${encodeURIComponent(id)}&level=${lv}&type=mp3`, noVerify: true };
      },
      parse() {
        return null;
      },
    },
    // 海棠后端（musicapi.haitangw.net）：同样是 302 直跳 car-er.kuwo.cn
    {
      id: 'kuwo-haitang',
      build(source, info, q) {
        const id = getSongId(source, info);
        if (!id) return null;
        return { url: `https://musicapi.haitangw.net/music/kw.php?id=${encodeURIComponent(id)}&type=mp3`, noVerify: true };
      },
      parse() {
        return null;
      },
    },
    // 星海后端作为兜底（非首选）：酷我官方取不到（如 flac 档）时才启用
    makeXinghaiProvider('kw-xinghai', 'kw', false),
    {
      id: 'oiapi-search',
      search: true,
      build(source, info, q) {
        const kw = searchKeyword(info);
        if (!kw) return null;
        const br = QUALITY_KW_BR[q] || 3;
        return { url: `https://oiapi.net/api/Kuwo?msg=${encodeURIComponent(kw)}&n=1&br=${br}`, match: true };
      },
      parse(resp, info) {
        const b = resp.body;
        if (!b) return null;
        let url = asUrl(b.data && b.data.url);
        if (!url) {
          const msg = b.message || (b.data && b.data.message) || '';
          // 专门定位“音乐链接：”后的音频 URL，避免误取封面图
          const m = String(msg).match(/音乐链接[:：]\s*(https?:\/\/[^\s"'<>]+)/);
          if (m) url = asUrl(m[1]);
        }
        if (!url) return null;
        if (!checkMatch((b.data && b.data.song) || '', (b.data && b.data.singer) || '', info)) return null;
        return url;
      },
    },
    mgSearchProvider,
  ],
  kg: [
    qishuiLunaProvider,
    makeXinghaiProvider('kg-xinghai', 'kg'),
    {
      id: 'kugou-playinfo',
      build(source, info, q) {
        const hash = getSongId(source, info);
        if (!hash) return null;
        return { url: `https://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=${encodeURIComponent(hash)}` };
      },
      parse(resp) {
        const b = resp.body;
        if (!b || typeof b !== 'object') return null;
        if (asUrl(b.url)) return asUrl(b.url);
        if (Array.isArray(b.backup_url) && b.backup_url.length) return asUrl(b.backup_url[0]);
        if (b.backup_url && typeof b.backup_url === 'object') {
          const keys = Object.keys(b.backup_url);
          for (let i = 0; i < keys.length; i++) {
            const u = asUrl(b.backup_url[keys[i]]);
            if (u) return u;
          }
        }
        return null;
      },
    },
    mgSearchProvider,
  ],
  mg: [miguNativeProvider, mgSearchProvider, qishuiLunaProvider],
};

// ---------------- 缓存 / 记忆 / 冷却 ----------------
const cache = new Map();
const memo = new Map();      // source -> provider id
const cooldown = new Map();  // provider key -> until 时间戳

function cacheGet(key) {
  const c = cache.get(key);
  if (!c) return null;
  if (Date.now() - c.at > CACHE_TTL) { cache.delete(key); return null; }
  return c.url;
}

function cacheSet(key, url) {
  cache.set(key, { url, at: Date.now() });
  if (cache.size > 200) {
    const firstKey = cache.keys().next().value;
    cache.delete(firstKey);
  }
}

function cdKey(source, providerId) {
  return source + ':' + providerId;
}

function isCooling(source, providerId) {
  const until = cooldown.get(cdKey(source, providerId));
  return !!until && Date.now() < until;
}

function memoKey(source, quality) {
  return source + '|' + quality;
}

function noteOk(source, providerId, quality) {
  memo.set(memoKey(source, quality), providerId);
  cooldown.delete(cdKey(source, providerId));
}

function noteFail(source, providerId) {
  cooldown.set(cdKey(source, providerId), Date.now() + COOLDOWN_MS);
}

// ---------------- 取址执行 ----------------
function tryProvider(source, provider, info, quality, skipVerify, timeout) {
  if (typeof provider.resolve === 'function') {
    const onceResolve = () => Promise.resolve()
      .then(() => provider.resolve(source, info, quality, timeout))
      .then((result) => {
        if (!result || typeof result !== 'string' || !/^https?:\/\//i.test(result)) return null;
        if (skipVerify) return upgradeHttps(result);
        return verifyAudio(result);
      })
      .catch(() => null);
    const attempts = provider.retry || 1;
    const loop = (n) => onceResolve().then((r) => ((r || n + 1 >= attempts) ? r : loop(n + 1)));
    return loop(0);
  }
  const built = provider.build(source, info, quality);
  if (!built) return Promise.resolve(null);
  const url = built.url;
  const options = { method: built.method || 'GET', headers: { 'User-Agent': UA, ...(built.headers || {}) }, timeout: timeout || REQ_TIMEOUT };
  if (built.body !== undefined) options.body = built.body;

  const once = () => http(url, options).then((resp) => {
    let result = provider.parse ? provider.parse(resp, info, quality) : null;
    // 换歌快速路径：拿到 URL 直接返回，跳过验活（省一次网络往返）
    if (skipVerify) {
      if (built.noVerify) return url;
      return upgradeHttps(result);
    }
    // 中转直链：验活通过后返回构造的中转地址
    if (built.noVerify) {
      return verify(url).then((ok) => (ok ? url : null));
    }
    if (!result) return null;
    return verifyAudio(result).then((ok) => ok || null);
  }).catch(() => null);

  // 同一线路内部重试：酷我等接口会按节点随机降级（试听片段/异常码率），重打一次即大概率拿到正片
  const attempts = provider.retry || 1;
  const loop = (n) => once().then((r) => ((r || n + 1 >= attempts) ? r : loop(n + 1)));
  return loop(0);
}

// 逐个/受控并发跑 provider，返回首个成功 URL（单组内）
function raceList(source, list, info, quality, deadline, skipVerify) {
  return new Promise((resolve) => {
    let done = false;
    let next = 0;
    let active = 0;
    let totalTimer = null;
    const finish = (url) => {
      if (done) return;
      done = true;
      if (totalTimer) clearTimeout(totalTimer);
      resolve(url || null);
    };
    totalTimer = setTimeout(() => finish(null), Math.max(500, deadline - Date.now()));

    function pump() {
      if (done) return;
      while (active < MAX_CONCURRENCY && next < list.length) {
        const provider = list[next++];
        if (isCooling(source, provider.id)) continue;
        active++;
        tryProvider(source, provider, info, quality, skipVerify).then((url) => {
          active--;
          if (done) return;
          if (url) { noteOk(source, provider.id, quality); finish(url); }
          else { noteFail(source, provider.id); pump(); }
        });
      }
      if (active === 0 && next >= list.length && !done) finish(null);
    }
    pump();
  });
}

// 稳定线路优先：先并发跑 stable 组，全部失败再跑其余线路
function raceProviders(source, list, info, quality, deadline, skipVerify) {
  const stable = list.filter((p) => p.stable);
  const rest = list.filter((p) => !p.stable);
  const groups = stable.length ? [stable, rest] : [list];
  return new Promise((resolve) => {
    let gi = 0;
    const nextGroup = () => {
      if (gi >= groups.length) { resolve(null); return; }
      const g = groups[gi++];
      if (!g.length) { nextGroup(); return; }
      raceList(source, g, info, quality, deadline, skipVerify).then((url) => {
        if (url) resolve(url);
        else nextGroup();
      });
    };
    nextGroup();
  });
}

// ---------------- 主解析 ----------------
function resolveMusic(source, info, quality) {
  const id = getSongId(source, info);
  const name = info.name || info.songname || info.songName || '';
  if (!id && !name) return Promise.reject(new Error('缺少歌曲信息'));

  const qualityOrder = quality === 'flac24bit'
    ? ['flac24bit', 'flac', '320k', '128k']
    : quality === 'flac'
      ? ['flac', '320k', '128k']
      : quality === '320k'
        ? ['320k', '128k']
        : ['128k'];

  const providers = PROVIDERS[source] || [];

  const attempt = (q) => {
    const key = [source, id || name, q].join('|');
    const cached = cacheGet(key);
    if (cached) return Promise.resolve(cached);

    const lastProviderId = memo.get(memoKey(source, q));
    const lastProvider = lastProviderId && providers.find((p) => p.id === lastProviderId);
    const deadline = Date.now() + TOTAL_TIMEOUT;

    // 换歌快速路径：上次成功的线路直接取链，跳过验活，最快只做一次 HTTP
    // 短超时 4000ms，避免记忆线路网络抖动时卡死
    if (lastProvider) {
      return tryProvider(source, lastProvider, info, q, true, 4000).then((url) => {
        if (url) {
          noteOk(source, lastProvider.id, q);
          cacheSet(key, url);
          return url;
        }
        // 记忆线路失效：其余线路也跳过验活，直接竞速取链（换歌优先快）
        noteFail(source, lastProvider.id);
        const rest = providers.filter((p) => p.id !== lastProvider.id);
        return raceProviders(source, rest, info, q, deadline, true).then((url2) => {
          if (url2) { cacheSet(key, url2); return url2; }
          throw new Error('无可用链接');
        });
      });
    }

    // 冷启动：全部线路验活竞速
    return raceProviders(source, providers, info, q, deadline).then((url) => {
      if (url) { cacheSet(key, url); return url; }
      throw new Error('无可用链接');
    });
  };

  const run = (index) => attempt(qualityOrder[index]).catch((e) => {
    if (index + 1 < qualityOrder.length) return run(index + 1);
    throw new Error(e && e.message ? e.message : '取链失败');
  });
  return run(0);
}

// ---------------- 事件注册 ----------------
on(EVENT_NAMES.request, ({ source, action, info } = {}) => {
  if (action !== 'musicUrl') return Promise.reject(new Error('仅支持取链'));
  const musicInfo = (info && info.musicInfo) || {};
  const type = (info && info.type) || '128k';
  if (!PROVIDERS[source]) return Promise.reject(new Error('不支持的平台: ' + source));
  return resolveMusic(source, musicInfo, type).catch((e) => Promise.reject(e instanceof Error ? e : new Error(String(e))));
});

const sources = {};
Object.keys(PROVIDERS).forEach((s) => {
  const qs = s === 'tx' || s === 'wy'
    ? ['128k', '320k', 'flac', 'flac24bit']
    : ['128k', '320k', 'flac'];
  const names = { tx: 'QQ音乐', wy: '网易云音乐', kw: '酷我音乐', kg: '酷狗音乐', mg: '咪咕音乐' };
  sources[s] = { name: names[s] || s, type: 'music', actions: ['musicUrl'], qualitys: qs };
});

send(EVENT_NAMES.inited, { status: true, sources });