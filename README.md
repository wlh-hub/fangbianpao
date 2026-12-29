# 放鞭炮 · 微信小程序

模拟放鞭炮的休闲互动小程序（MVP Demo），产品方向见 [docs/产品设计文档.md](docs/产品设计文档.md)。

## 运行方式

1. 用微信开发者工具导入项目根目录。
2. 点击模拟器画面（或真机预览），轻点屏幕即可点燃鞭炮。

## 目录结构

- `pages/index/`：主场景页面，Canvas 2D 动画与交互逻辑
- `utils/engine.js`：鞭炮粒子引擎（纯逻辑，可单测）
- `audio/`：点燃与爆炸音效，由 `node tools/generate-audio.js` 生成
- `tests/`：基于 Node 内置 test runner 的单元测试，运行 `node --test tests/`
