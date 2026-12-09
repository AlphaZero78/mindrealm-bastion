# 第三方资源与授权

运行资源包括本地 GLB、PNG、纹理、环境光、WebP、TTF、MP3 和 OGG；Three.js 同样保存在本地。保留的素材及模型源逐项 SHA-256 记录在 `development/assets/ASSET_MANIFEST.sha256`，由 `node development/web-tools/verify.mjs` 校验。发布包另生成覆盖全部文件的 `MANIFEST.sha256`。

| 作者 / 来源 | 许可 | 用途与保留位置 |
| --- | --- | --- |
| Lorc / [Game-icons.net](https://game-icons.net/) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | 路线节点、道具瓶和使者符号的设计参考。逐项来源见 `game/assets/third_party/game-icons/LICENSE.txt` |
| Kenney [Space Kit](https://kenney.nl/assets/space-kit)、[Modular Space Kit](https://kenney.nl/assets/modular-space-kit)、[Tower Defense Kit](https://kenney.nl/assets/tower-defense-kit) | CC0 1.0 | 历史模型的机械零件来源；原始 GLB 与三套许可继续保留于 `development/assets/model_sources/kenney` |
| Sergej Majboroda / Poly Haven [Studio Small 09](https://polyhaven.com/a/studio_small_09) | [CC0 1.0](https://polyhaven.com/license) | 历史环境反射来源；原始 1K HDR 保留于 `development/assets/lighting`，旧运行纹理已归档 |
| Rob Tuytel / Poly Haven [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) | [CC0 1.0](https://polyhaven.com/license) | 历史机械表面纹理，运行副本已归档；`game/assets/third_party/polyhaven` 保留许可与来源 |
| [Three.js](https://github.com/mrdoob/three.js/tree/r186) 作者 | MIT | 0.186.1 本地渲染库、GLTFLoader、骨架克隆、几何合并和 RoomEnvironment；`game/assets/third_party/three` 保留模块包与 `LICENSE.txt` |
| Kenney [Sci-Fi Sounds](https://opengameart.org/content/sci-fi-sounds) | CC0 1.0 | 武器、部署、护盾、错误和爆炸反馈；`game/assets/third_party/kenney/sci-fi-sounds` |
| Kenney [RPG Audio](https://kenney.nl/assets/rpg-audio) | CC0 1.0 | 事件翻页声与原许可位于 `game/assets/third_party/kenney/rpg-audio/` |
| TakWolf 与上游字体作者 [缝合像素字体](https://github.com/TakWolf/fusion-pixel-font) | SIL OFL 1.1 | 简体中文10px字体；`game/assets/third_party/fusion-pixel-font`，含`OFL.txt` |
| vitalezzz [Singularity](https://opengameart.org/content/singularity-0) | CC0 1.0 | 同步calm/action双层音乐；`game/assets/third_party/opengameart/singularity`，含`LICENSE.txt` |
| SRG774 [Dark Sci-Fi Audio Pack](https://opengameart.org/content/dark-sci-fi-audio-pack) | CC0 1.0 | 菜单、路线、安全节点、奖励和结算音乐；`game/assets/third_party/opengameart/dark-sci-fi-audio` |
| [Node.js v24.12.0](https://github.com/nodejs/node/tree/v24.12.0) 及其依赖作者 | MIT及所含第三方许可 | 发布版静态文件服务器运行时。完整官方许可在`game/assets/third_party/node/LICENSE.txt`，打包时复制到`runtime/LICENSE.txt` |

Node许可取自[官方v24.12.0 LICENSE](https://raw.githubusercontent.com/nodejs/node/v24.12.0/LICENSE)，2026-09-05核验，SHA-256为`537308465103a306d0e3eecf42632b4ff1b48aaaec044e9fc10a78c81fd00b34`。运行时版本改变时必须同时更新许可证。

当前 49 类实体采用项目原创几何和关节动作，包含 60 个建筑外观、31 个普通或精英外观和 18 个首领阶段。每个外观使用完整 GLB，另有独立追踪无人机。运行时的程序化材质与环境反射使用本地 Three.js；战斗静态图、动作和死亡图集从相同模型生成。肖像按各阶段的模型设定另行制作。制作源位于 `development/model-atelier`，流程见[模型和动作](ENTITY_MODELS_AND_ANIMATION.md)。

Three.js 0.186.1 保留完整 MIT 许可。本地 `three.module.js` 对 PMREM 的 GGX 采样作了等价化简：固定 `V=(0,0,1)` 时，半球法线的高度直接计算为 `sqrt(1-Xi.x)`。这避免了三角函数平方相减引起的 ANGLE 编译警告。制作工具与游戏使用相同修改。

36 幅事件插画、12 幅使者插画和 4 幅场景图沿用本作的角色与地点。109 个单位肖像对应图鉴和战斗界面中各实体的阶段，260 个图标用于藏品、资源、操作按钮、路线和章节。美术采用 OpenAI Images API 和 Codex 内置生图。

《失联信使》《窄带通道》和《潜潮者》使用原定稿作参考，通过 OpenAI Images API 的 `gpt-image-2.6-sunburst` 重绘。三张原稿均为 3840 × 2160，游戏使用 2400 × 1350 的 PNG。

金属表圈、转场墨迹、纸张墨边、仪表纹理和浮尘也使用 Sunburst 的 `max` 画质。运行贴图位于 `game/assets/game/ui/`。`development/web-tools/build-signal-ink.py` 从这五张定稿制作透明贴图。游戏实时绘制表盘的刻度、指针和数值。

`development/assets/art-selection.json` 记录每项定稿的版本、来源、原图哈希和游戏资源路径。事件与使者的提示词、原稿尺寸及游戏文件校验值分别见 `development/assets/event_art/prompts.json` 和 `development/assets/nexus_art/prompts.json`。

音乐采用许可允许的响度处理与运行时混音。calm/action同起点、同长度循环，危险度控制等功率混合；其他曲目按实测响度补偿播放。源码和发行包均保留对应许可与来源信息。
