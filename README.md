# 重返西敏桥 · Westminster Walk

从伦敦眼一侧出发，沿西敏桥走向大本钟。夏天正午，泰晤士河上的雾遮住了对岸。顺着绿色栏杆往前走，钟面和议会大厦的尖塔会渐渐显现。

**[在浏览器里开始漫步](https://westminster-walk-thames-8k26.epicrat8192.chatgpt.site) · [下载 Windows 一键启动版](https://github.com/yuanweishupian535/westminster-walk/releases/download/v3.0.0/Westminster-Windows-x64.exe) · [下载静态网页版](https://github.com/yuanweishupian535/westminster-walk/releases/download/v3.0.0/Westminster-Web.zip)**

![夏季正午，从西敏桥望向雾中的钟塔和英国议会大厦](screenshots/mist.jpg)

## 从哪里开始

| 设备 | 运行方式 |
| --- | --- |
| Windows 10 / 11 x64 | 下载 `Westminster-Windows-x64.exe`（约 178.8 MB），双击打开。首次启动会自动解压，自带运行环境，之后可以离线游玩。 |
| Mac 或 Windows 电脑 | 打开[在线版](https://westminster-walk-thames-8k26.epicrat8192.chatgpt.site)，用支持 WebGL 2 的桌面浏览器游玩。建议使用键盘和鼠标。 |
| 自行托管 | 下载 `Westminster-Web.zip`（约 29.9 MB），解压并将包含 `index.html` 和 `assets/` 的目录发布到静态网站。 |

点击「开始漫步」，按住 **W** 往前走。第一次来到桥上的话，可以先按 **R** 让雾散开，在同一个位置看清河对岸的建筑。想慢慢欣赏夜景，就按两次 **T**。

![晴天，同一机位看议会大厦和大本钟](screenshots/day.jpg)

## 值得停下来看的地方

- **桥中央**　沿两侧人行道走完整座桥，也可以下桥探索两岸部分街道。街上没有行人和行驶的车辆，能听见脚步、风声和钟声。
- **钟塔与屋顶**　大本钟的时针和分针跟随游戏内时间转动。切换到黄昏，留意指针的位置和对面 Portcullis House 屋顶随风飘动的英国国旗。
- **伦敦眼**　摩天轮缓慢旋转，32 个玻璃座舱会反向补偿转角，始终保持水平。
- **脚下的桥面**　沿栏杆可以找到有缺角的石板、检修盖和落叶。雨天能看见积水、溅起的水花和灯光倒影。下雪时往前走几步，再回头看自己的脚印。

| 雾夜的钟塔 | 桥面石板和铸铁栏杆 |
| --- | --- |
| ![雾夜钟塔和路灯](screenshots/night.jpg) | ![人行道石板近景](screenshots/paving.jpg) |

## 操作

| 按键 | 功能 |
| --- | --- |
| W / A / S / D | 前进、左移、后退、右移 |
| 鼠标移动 / 滚轮 | 环顾四周 / 调整视野 |
| Shift | 按住加速行走 |
| T | 切换白天、黄昏、黑夜 |
| R | 循环切换晴天、雨天、雪天、大雾 |
| G | 切换春、夏、秋、冬 |
| H | 隐藏或显示界面 |
| Esc | 释放鼠标，打开漫步设置 |
| F3 | 显示或隐藏实际渲染显卡、分辨率和帧率 |
| F11 | Windows 版切换全屏 |

四季、三档时间和四种天气可以自由搭配，共 **48 种环境组合**。初始环境为夏季、12:00、大雾。在设置里也可以直接点选环境、调整音量和鼠标灵敏度，或回到桥头。

## 画质与性能

提供流畅、精细和极致三档画质。双显卡笔记本上，Windows 版会请求使用高性能显卡。如果画面卡顿，先按 F3 查看实际使用的显卡，再尝试降低画质。若仍在使用核显，可以在 Windows 图形设置中为实际运行的 `Westminster.exe` 选择高性能显卡。

以下数据来自一台配备 Core Ultra 9 275HX 和 RTX 5060 Laptop GPU 的笔记本。Windows 版全屏 2560 × 1600，极致画质，八段自动步行测试共约 134 秒。

| 场景 | 平均 FPS | 最低整秒帧数 |
| --- | ---: | ---: |
| 初始大雾 | 98.3 | 96 |
| 晴天桥面 | 104.9 | 103 |
| 雨夜桥头 | 87.9 | 80 |
| 雾夜 | 77.2 | 74 |

最低整秒帧数按连续的一秒区间统计。结果仅代表这台电脑和这些路线。网页版已在 Windows Chrome 和 WebKit 环境中测试，尚未在实体 Mac 上测帧率。

## 本地运行与开发

仓库的 `docs/` 已包含可运行的网页和模型。克隆后，在项目根目录启动静态服务器。

```sh
git clone https://github.com/yuanweishupian535/westminster-walk.git
cd westminster-walk
python3 -m http.server 8000 --directory docs
```

浏览器打开 [localhost:8000](http://localhost:8000/)。Windows 可将 `python3` 换成 `py`。直接双击 HTML 会受到浏览器本地资源读取限制。

修改源码后，使用 Node.js 和 npm 构建。

```sh
npm ci
npm run build
npm run build:windows
```

- `npm run build` 生成 `dist/`，可直接部署到静态托管服务。
- `npm run build:windows` 生成 `windows/game/`。在 Windows 上可运行 `npx electron@43.3.0 windows` 预览。此命令只构建 Electron 使用的游戏资源，单文件启动程序请从 [Releases](https://github.com/yuanweishupian535/westminster-walk/releases/latest) 下载。
- `src/` 包含场景加载、交互、天气、声音和渲染代码。`build/` 包含构建脚本。`windows/` 包含 Electron 入口、离线模型和启动器源码。

## 场景与渲染

建筑和桥面在 Blender 中制作，导出为 meshopt 压缩的 glTF 二进制模型，由 Three.js 加载。Windows 版约 172 万三角面，网页约 148 万三角面，按模型实例展开统计。网页主要简化了桥栏花饰与铆钉的细分。

画面采用 PBR 材质、环境光照、柔和阴影、环境遮蔽、动态平面反射、选择性辉光和 ACES 色调映射。浓雾随距离与高度变化。街区、建筑细节和时钟动画为游玩体验做过近似处理。

## 鸣谢

地图数据来自 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)（ODbL）。天空和部分材质来自 [Poly Haven](https://polyhaven.com/license)（CC0）。渲染使用 [Three.js](https://threejs.org/)，Windows 运行环境使用 [Electron](https://www.electronjs.org/)。详见[资源与第三方许可说明](docs/credits.txt)。
