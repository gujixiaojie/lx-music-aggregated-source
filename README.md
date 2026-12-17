# lx-music-aggregated-source

LX Music 无 eval 五平台聚合音源（QQ / 网易云 / 酷我 / 酷狗 / 咪咕），含星海自建后端；桌面/移动双端通用，纯静态，无 `eval`、无 `new Function`。

## 订阅地址（始终为最新版）

```
https://cdn.jsdelivr.net/gh/gujixiaojie/lx-music-aggregated-source@main/lx-source.js
```

当前版本固定链接（立即生效，不等待分支缓存；当前为 v1.5.1）：

```
https://cdn.jsdelivr.net/gh/gujixiaojie/lx-music-aggregated-source@main/versions/v1.5.1.js
```

备用地址（主地址异常或缓存未刷新时按顺序尝试）：

```
https://gh-proxy.org/raw.githubusercontent.com/gujixiaojie/lx-music-aggregated-source/main/lx-source.js
https://raw.githubusercontent.com/gujixiaojie/lx-music-aggregated-source/main/lx-source.js
```

## 当前版本

当前发布版为 **v1.5.1**（27885 字节）。优化移动端/弱网兼容：缩短音频验活与总取址等待；网易云（`music.126.net`）、酷我（`car-er.kuwo.cn` / `car-bj.kuwo.cn`）音频链接优先升级 HTTPS 并验活，失败自动回退原链接；酷我官方取链接口改走 HTTPS；保留全部原有线路、缓存、冷却、记忆和降级逻辑，未删除任何旧线路。

各版本字节数、MD5 / SHA256 与固定链接见 [`versions/README.md`](versions/README.md)。

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `lx-source.js` | 当前发布版（v1.5.1），订阅地址指向此文件，升级只覆盖内容 |
| `versions/v1.5.1.js` | v1.5.1 固定版本归档 |
| `versions/v1.5.0.js` | v1.5.0 固定版本归档 |
| `versions/v1.4.0.js` | v1.4.0 固定版本归档（根目录 `LX-聚合源.js` 为同一文件的历史副本） |
| `versions/` | 全部历史版本归档，出错时用于回退，索引见 `versions/README.md` |

## 导入方法

LX Music → 设置 → 自定义源 → 导入 → 在线链接 → 粘贴上面的 jsDelivr 地址。

## 回退 / 固定版本

把订阅链接换成具体版本链接即可，例如：

```
https://cdn.jsdelivr.net/gh/gujixiaojie/lx-music-aggregated-source@main/versions/v1.5.1.js
https://raw.githubusercontent.com/gujixiaojie/lx-music-aggregated-source/main/versions/v1.5.1.js
```

## 自动迭代

仓库由每 10 天一次的聚合源迭代任务维护：仅当有实测可用的新版本时才覆盖 `lx-source.js` 并新增 `versions/vX.Y.Z.js`，不删除、不改名、不覆盖已有历史版本；无新版本则不改仓库。豆包分享链为约 7 天有效的临时签名链接，Import 请优先使用上面的长期地址。

## 缓存提醒

jsDelivr `@main` 分支地址最长可能有约 12 小时缓存，GitHub raw `main` 约 5 分钟缓存。刚发布新版本后如果主地址仍返回旧版本，请改用上面的当前版本固定链接或 `versions/vX.Y.Z.js`，也可以把 `@main` 换成具体 commit SHA 立即绕过缓存。