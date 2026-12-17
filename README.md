# lx-music-aggregated-source

LX Music 无 eval 五平台聚合音源（QQ / 网易云 / 酷我 / 酷狗 / 咪咕），含星海自建后端。

## 订阅地址（始终为最新版）

```
https://cdn.jsdelivr.net/gh/gujixiaojie/lx-music-aggregated-source@main/lx-source.js
```

备用（GitHub 原生，国内可能需代理）：

```
https://raw.githubusercontent.com/gujixiaojie/lx-music-aggregated-source/main/lx-source.js
```

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `lx-source.js` | 当前发布版（v1.5.0），订阅地址指向此文件，升级只覆盖内容 |
| `versions/` | 历史版本归档，出错时用于回退，索引见 `versions/README.md` |
| `LX-聚合源.js` | v1.4.0，历史文件名（中文需 URL 编码） |

## 导入方法

LX Music → 设置 → 自定义源 → 导入 → 在线链接 → 粘贴上面的 jsDelivr 地址。

## 回退

把 `lx-source.js` 链接换成 `versions/v1.4.0.js` 等对应版本链接重新导入即可。每版字节数与 SHA256 记录在 `versions/README.md`。

## 缓存提醒

jsDelivr 首次访问新版本可能有几分钟缓存延迟；急用时把 `@main` 换成具体 commit SHA 即可绕过。
