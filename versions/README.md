# 版本归档（出错回退用）

每次发布新版前，将上一版 `lx-source.js` 原样归档到本目录，文件名统一为 `vX.Y.Z.js`（纯 ASCII，可直接做直链）。

## 已归档

| 版本 | 文件 | 字节 | 固定链接 |
| --- | --- | --- | --- |
| v1.5.0 | `versions/v1.5.0.js` | 26871 | https://cdn.jsdelivr.net/gh/gujixiaojie/lx-music-aggregated-source@main/versions/v1.5.0.js |
| v1.4.0 | `LX-聚合源.js`（仓库根目录） | 25119 | https://cdn.jsdelivr.net/gh/gujixiaojie/lx-music-aggregated-source@main/LX-%E8%81%9A%E5%90%88%E6%BA%90.js |
| v1.1.0 | 待补 | 18562 | — |
| v1.3.0 | 待补 | 21256 | — |

## 当前发布版（始终指向最新）

```
https://cdn.jsdelivr.net/gh/gujixiaojie/lx-music-aggregated-source@main/lx-source.js
```

## 回退方法

把 LX Music 里的自定义源删掉，重新导入对应版本的链接即可。不用改其他东西，缓存（30 分钟）过了就生效。

## 关于 v1.1.0 / v1.3.0

这两版最早只发布在豆包 CDN 分享链上，已过期（403 url is expired），本地文件也已删除，回收站无副本，所以内容无法恢复。如后续找回原文件，直接放进本目录并更新上表。

## 以后避免丢版的两个保证

1. 仓库提交历史不可变：任何一条提交都能通过 `@<commit-sha>` 固定访问，见 `git log`。
2. 新版发布前先归档到本目录，再覆盖 `lx-source.js`。
