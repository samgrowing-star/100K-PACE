<p align="center"><img src="brand/Icon.svg" width="156" alt="100K PACE"></p>

# 100K PACE

适用于 Apple 芯片 Mac 的离线室内骑行应用。连接蓝牙骑行台，或打开模拟体验，无需注册。训练记录和个人设置保存在本机。

**[下载 Mac 版](https://github.com/samgrowing-star/100K-PACE/releases/latest)**　·　[使用说明](使用说明.md)　·　[蓝牙设备与控制](使用说明.md#标准蓝牙服务)

![训练中心](docs/training.png)

## 开始使用

解压发布包，将 `100K PACE.app` 拖到「应用程序」。需要 macOS 14 或更高版本和 Apple 芯片。应用使用本机临时签名，未经 Apple 公证，互联网下载的版本可能被 macOS 拦截。可在下方查看本地构建方法。

1. 设置 FTP 和体重。选择 15 个主题之一，搭配 90、105 或 120 分钟和五档难度，另有 50 分钟 FTP 测试。
2. 选择训练或自由骑行。首次使用可先点「模拟体验」，模拟记录与真实骑行分开统计。
3. 按 C 切换六个镜头，V 切换仪表，B 调整动态模糊，D 查看 36 项数据，空格暂停或继续。结束后可查看报告和导出 FIT、TCX、CSV。

![海岸公路模拟骑行](docs/coast.png)

## 装备车库

从首页进入「装备车库」，选择车型，拖动预览旋转视角，滚轮缩放。点「整车」查看车架细节，切换回侧面或斜后视角后点「踩踏」查看动作。默认使用 VAN RYSEL RCR-F S。20 个品牌、21 款车使用不同的管型、前叉、后上叉或轮圈参数，采用相同的骑手接触点。展示模型只改变外观，不影响功率、虚拟速度或训练目标。

「配色」可以调整车架、骑行服、袖口与滚边、头盔、风镜和锁鞋。进入「贴纸」，分别为背部、裤腿、骑行袜、头盔和车架选择图案、颜色和大小。点「保存装备」应用到下一次骑行。想换回原始搭配时，点「恢复默认」再保存。全部 30 枚 [Tabler 矢量贴纸](https://github.com/tabler/tabler-icons) 均可离线使用。

[查看车型清单及建模参考](docs/bikes.md)

![装备车库](docs/garage.png)

![骑手贴纸](docs/stickers.png)

## 骑行声场

点「开始骑行」，选路线后打开「骑行声场」试听。骑行中点右上角扬声器就能改设置，不用暂停。按 **M** 快速静音或恢复背景，训练与补给提示音在个人设置里单独控制。配乐、环境声、风声与胎噪分别调节，设置自动保存在本机。配乐调到零可只听环境和路面。

| 路线 | 开场配乐 | 环境声 |
| --- | --- | --- |
| 湖畔公路 | 《涟漪》轻拍钢琴与低音提琴 | 水拍岸边、林间鸟鸣 |
| 阿尔卑斯山谷 | 《山谷回声》弦乐渐强 | 山涧流水、谷风 |
| 海岸公路 | 《逐浪》吉他和手鼓 | 海崖下的浪涌 |
| 城市夜骑 | 《夜航》电子低音和切分节拍 | 湿路上的远处车流 |
| 高山挑战 | 《山谷回声》和《夜航》交替 | 开阔山脊的阵风 |

「智能轮播」随近期功率相对 FTP 的变化调节配乐亮度和音量。前四条路线根据训练强度和最近播放记录选择下一首，高山挑战采用双曲交替。曲间保留约 6 至 45 秒环境声，恢复段的间奏较长。「路线主题」固定当前路线的主题，间奏缩短到约 3 秒。切歌按钮可立即换曲。风声和胎噪会随虚拟速度变化，训练与补给提示响起时背景自动降低，暂停后配乐从暂停处继续。恢复草稿时音乐从路线开场重新播放。

应用内含四段原创器乐、五组环境录音风格的声音和一段轮胎声，使用 OpenAI Sound 生成，经过滤波、音量匹配和混音。山脊风声也用于速度相关的迎风声。所有素材离线播放，长课会轮播。

![骑行声场](docs/sound.png)

## 补给计划

在训练、FTP 测试或自由骑行的出发设置中点「补给计划」。饮水和碳水提醒默认关闭，可分别开启，修改间隔和单次量后保存。示例数值仅供试用。定时课程会按准时确认估算次数和总量，不含刚好在课程结束时的提醒。

倒计时按实际骑行时间运行，暂停时冻结。提醒音跟随个人设置。点「已补给」记录本次并从确认时刻重新计时，点「跳过」只重新计时，点「+2 分钟」会稍后再次提醒。两类提醒互相独立。恢复草稿会沿用原进度和装备，报告只将已确认的量计入总量，并列出确认时间和跳过次数。

![饮水和碳水提醒](docs/supply.png)

## 蓝牙兼容性

通过 CoreBluetooth 识别标准服务，默认只读。FTMS 可按设备能力启用 ERG、坡度模拟或固定阻力。CPS 可作为只读功率来源，CSC 用于同设备踏频补充。只提供速度或踏频的设备无法独立启动功率训练。未实现 ANT+ 和品牌私有协议。

已使用模拟报文验证多通道、控制拒绝、失去控制权及断连流程。尚未完成各品牌实体设备验证。详见[设备使用说明](使用说明.md)。

## 从源码构建

需要 Xcode Command Line Tools、Node.js 和 npm。测试使用本机 Google Chrome。首次安装依赖需 npm 源或可用缓存。

```sh
npm ci
npm test
node checkGarage.mjs
node checkSound.mjs
node checkTrainer.mjs
node checkOptics.mjs
npm run build
open "100K PACE.app"
```

测试会启动本机 Chrome，用模拟时钟和模拟蓝牙消息测试。额外执行 `node moreViews.mjs` 和 `node views.mjs` 可重新生成界面截图，输出到当前目录。`npm test` 会生成 test-record.fit 与 test-record.tcx。可选用安装了 fitdecode 的 Python 环境运行 `python3 checkExport.py test-record` 核验 FIT 校验和以及两种导出的对应关系。测试文件仅含合成数据。测试记录在 verification 目录，Mac 测试由独立的测试构建在隔离存储中完成。

## 代码位置

- bikes.js 定义车型和贴纸，garage.js 与骑行场景共用 gear.js、athlete.js 的模型。fuel.js 管理补给计划、提醒状态及报告。
- App.swift 管理 WKWebView、CoreBluetooth、控制指令、断连恢复、文件保存及防休眠。Accessories.swift 对接外置传感器。
- main.js 负责首页、骑行状态和控制队列。engine.js 保存十五个课程、等级参数和蓝牙数据解析。历史记录按数组位置识别课程，请保留原顺序。
- rideMath.js 实现路线、坡度、速度、功率区间、负荷、设备能力解析与指令编码。metrics.js 管理 36 项指标与 CSV 列，新增逐秒字段应追加到末尾，留意 analysis.js 与 formats.js 中对应的索引。
- analysis.js 生成复盘和训练趋势。formats.js 编码 FIT 与 TCX。scene.js 用 Three.js 构建路线和骑手。
- peloton.svg 为首页矢量原稿。style.css、hud.css、next.css 负责布局和视觉。build.mjs 通过 esbuild 内嵌资源，build.sh 编译 arm64 程序，并做本地 ad hoc 签名。依赖许可位于 Contents/Resources/Licenses.txt。

测试脚本只使用模拟设备。各款骑行台固件能否接受相应蓝牙指令需实机核验。Mac 的用户数据与应用分开保存，详见使用说明。

## 2.5 品牌和蓝牙

brand/ 包含 100K 数字标、组合字标与应用图标的矢量源文件。trainer.js 按同一外设的各个数据通道保留独立曲柄计数，从 FTMS、CPS、CSC 选取新鲜样本。App.swift 读取可用特征、订阅控制响应及机器状态。checkTrainer.mjs 模拟晚到的 FTMS 服务、控制权丢失、阻力两种格式和只读回退。协议依据见 [Bluetooth SIG FTMS 测试规范](https://files.bluetooth.com/wp-content/uploads/dlm_uploads/2024/10/FTMS.TS_.p6.pdf)。

原有记录继续使用 `~/Library/Application Support/PaceIndoor/`。发布包不带用户记录。模型与天空授权见 [MODEL-LICENSE.txt](MODEL-LICENSE.txt)，构建时一并打包依赖许可。100K 标识和服装图案不包含在第三方 CC0 许可内。

## 2.4 离线场景渲染

- surfaces.js 解码 hdr/ 中的两张 CC0 实拍天空，经环境预过滤给材质照明，按太阳方位旋转天空。程序化多尺度周期噪声生成 1024 × 1024 路面法线图与粗糙度图，UV 每 12 米重复一次。Three.js Water 使用带反射裁剪平面的镜像相机和波纹法线。松针及雪面使用近似薄层透光和包裹光照模拟次表面散射。
- scene.js 配置 PCF 柔阴影、接触阴影、随车灯和城市路灯。spray.js 从前后轮接地点生成世界坐标粒子，按车速和路线区分粉尘、砂粒和水滴。跳转和重入场景时清除残余粒子。
- optics.js 从 WebGL 深度纹理重建视空间位置，执行 12 点屏幕空间环境光遮蔽、基于阴影图的日光体积采样或夜间灯锥积分、沿行进方向的景深相关运动模糊和色调映射。使用车体局部空间限制模糊，HUD 走独立 DOM 图层。方向重投影没有为每根辐条计算独立运动矢量。纯数据模式暂停渲染。
- main.js 保存 blur 档位并处理 B 键，旧记录默认自然。node checkOptics.mjs 用同一模拟时刻测量三档路面与骑手局部对比度，检查断网、窗口调整、暂停和档位保存。node moreViews.mjs 覆盖五条路线。模拟测试无法证明所有机型上持续帧率或真实蓝牙设备的表现。

## 2.3 骑手和装备

gear.js 定义 RCR-F S 车架几何和车轮。athlete.js 在踏频驱动下插值播放 32 个踩踏姿势，绘制衣服、头盔、眼镜、手套与锁鞋。kit.mjs 内嵌 100K × anGEL R8 原稿的白色标识，衣片上的配色、双翼短线和包边由着色器绘制。服装图案仅供个人展示。MakeHuman 原始网格和骨骼的来源及 CC0 许可见 MODEL-LICENSE.txt。

源码包含预生成的 athlete.bin，常规构建和离线骑行无需 Python。若要调整体型或坐姿，在 assets23/mh 中修改 model.py 或 animate.py。脚本使用双四元数蒙皮和双骨骼逆运动学计算四肢位置。重新生成后回到项目根目录构建。

```sh
python3 -m venv .venv
.venv/bin/python -m pip install numpy scipy
(cd assets23/mh && ../../.venv/bin/python animate.py)
npm run build
node checkkit.mjs
```

checkkit.mjs 检查离线主视觉、骑行设置、六个镜头和车架几何。phase23.mjs 输出侧面动作分帧。若要生成 12 秒无界面的模拟骑行预览，在构建后运行以下命令，需另装 FFmpeg。

```sh
node film.mjs
ffmpeg -framerate 30 -i 'frames/%04d.jpg' -frames:v 360 -an -vf 'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p' -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -preset fast -crf 16 -movflags +faststart demo.mp4
```

## 2.2 长课与 FTP 测试

engine.js 按项目、时长和等级生成 15 × 3 × 5 个方案，另有独立 ftpTest。旧记录保留原课程位置，缺少 minutes 字段时按旧版记录展示。测试段计算仅接受连续 1200 个有效的真实设备样本，不写入 FTP 设置。node courseViews.mjs 检查时长切换和窗口布局。
