# 版本归档（出错回退 / 固定版本用）

每次发布新版前，将上一版 `lx-source.js` 原样归档到本目录，文件名统一为 `vX.Y.Z.js`（纯 ASCII，可直接做直链）；发布后新版本也同步写入本目录。任何已有归档不可覆盖、改名或删除。

## 已归档

| 版本 | 文件 | 字节 | MD5 | SHA256 | 固定链接 |
| --- | --- | --- | --- | --- | --- |
| v1.6.0 | `versions/v1.6.0.js` | 34158 | `03fcb9a66d2ad33844b698c1d8a02fc3` | `e2eea0f549185de3629c924316079e905df04a1447b9c86f990e332814a1cc9b` | https://cdn.jsdelivr.net/gh/gujixiaojie/lx-music-aggregated-source@main/versions/v1.6.0.js |
| v1.5.1 | `versions/v1.5.1.js` | 27885 | `3a7a27b373d1966b0913bdbff84a8bdf` | `c079bf5374c466ef0a763fd2d674563cab9d15e2bfb03ed2e4373f9e2cac9058` | https://cdn.jsdelivr.net/gh/gujixiaojie/lx-music-aggregated-source@main/versions/v1.5.1.js |
| v1.5.0 | `versions/v1.5.0.js` | 26871 | `cf66dbdf200fa68e11cb359455959001` | `ff3431f79e29052c7fa8532c6cc1d7124f72bd7d128f0caea39db788ab7f0a89` | https://cdn.jsdelivr.net/gh/gujixiaojie/lx-music-aggregated-source@main/versions/v1.5.0.js |
| v1.4.0 | `versions/v1.4.0.js` | 25119 | `1d53177f948ddc01766a6610fd126830` | `9e7365a364c8ddd9630d5cb807900574974cee57a9e5e5c5dd662cbfff6fdc67` | https://cdn.jsdelivr.net/gh/gujixiaojie/lx-music-aggregated-source@main/versions/v1.4.0.js |
| v1.1.0 | 待补 | 18562 | — | — | — |
| v1.3.0 | 待补 | 21256 | — | — | — |

> v1.4.0 同时保留仓库根目录 `LX-聚合源.js`（同一内容的历史副本）。v1.1.0 / v1.3.0 见文末说明。

## 当前发布版（始终指向最新）

```
https://cdn.jsdelivr.net/gh/gujixiaojie/lx-music-aggregated-source@main/lx-source.js
```

备用：

```
https://raw.githubusercontent.com/gujixiaojie/lx-music-aggregated-source/main/lx-source.js
https://gh-proxy.org/raw.githubusercontent.com/gujixiaojie/lx-music-aggregated-source/main/lx-source.js
```

## 回退方法

把 LX Music 里的自定义源删掉，重新导入对应版本的链接即可。不用改其他东西，缓存（30 分钟）过了就生效。

## v1.6.0 更新摘要

- 新增 `migu-native` 咪咕官方 128k PQ 直链：`c.musicapp.migu.cn` resourceinfo 取 songId，再走 `app.c.nf.migu.cn` listen-url v2.4 取音频；实测《海阔天空》返回 audio/mpeg 全曲文件（3,834,150 B）。
- 新增 `qishui-luna` 汽水 Luna 全曲原档兜底（已接入 tx / kg / mg）：火山搜索 `api-vehicle.volcengine.com/v2/search/type` 通过歌名+歌手匹配后，经 `beta-luna.douyin.com/luna/h5/seo_track` 取 vid，再向 `api-vehicle.volcengine.com/v1/video/url?codec_type=6` 取 original 档；按 video_duration / 歌曲时长拒绝 30s/60s 试听，只接受无加密完整音频档。
- 支持异步 `provider.resolve` 多步取链，原有 `build/parse` 线路、缓存、冷却、记忆和降级逻辑保持不变；无 eval、无 new Function、纯静态。
- 五平台健康巡检全部通过（mg 官方直链 128k；kg/mg 由汽水 Luna 兜底承接）。

## v1.5.1 优化摘要

- 移动端 HTTPS 兼容：网易云 `music.126.net`、酷我 `car-er.kuwo.cn` / `car-bj.kuwo.cn` 音频直链优先升级 HTTPS，验活失败自动回退 HTTP 原链；酷我官方取链接口改走 HTTPS。QQ 的 `ws.stream.qqmusic.qq.com` HTTPS 实测 503，未加入强制升级白名单。
- 弱网/移动网络超时：`HEAD_TIMEOUT` 1500→4000ms、`TOTAL_TIMEOUT` 6000→12000ms、记忆快速路径超时 2500→4000ms。
- 保留全部原有线路、缓存、记忆、冷却、降级逻辑；未删除或削弱任何线路。

## 关于 v1.1.0 / v1.3.0

这两版最早只发布在豆包 CDN 分享链上，已过期（403 url is expired），本地文件也已删除，回收站无副本，所以内容无法恢复。如后续找回原文件，直接放进本目录并更新上表。

## 以后避免丢版的两个保证

1. 仓库提交历史不可变：任何一条提交都能通过 `@<commit-sha>` 固定访问，见 `git log`。
2. 新版发布前先归档到本目录，再覆盖 `lx-source.js`。