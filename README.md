# 翻页时钟.Xi

用于桌面摆放和学习的离线翻页时钟。共享页面运行在 Android WebView、HarmonyOS ArkWeb 与普通浏览器。横屏和竖屏各自记住所选表盘。

## 0.7.0 功能

- 表盘页支持背景素材预览与确认，每款表盘按横竖屏分别保存背景，保留旧版背景作为初始值。横屏经典表盘可以编辑底部文字，读秒版横屏显示独立秒牌。
- 普通专注、番茄钟、学霸模式、考试分段。开始后进入独立全屏，可以回到功能区再进入，或在运行中更换标签。结束后查看时间线并选择保存或放弃。学霸模式离开应用时暂停。
- 日期范围筛选、柱图、月历、分类统计、按日分组的日志、会话详情、标签修改和删除。
- 八个轻音场景可离线循环。开启翻页音效后，表盘预览和全屏时钟都按当前显示的表盘读秒或报分钟。翻页声来自获准公开分发的录屏片段。[素材及许可](ASSETS.md)
- Android 侧有计时通知、五种桌面时钟组件及纵向悬浮时钟。从表盘点「最小化时钟」可尝试用悬浮窗或系统画中画保留小窗后切换应用。悬浮窗内置图案和秒数跟随当前表盘。系统不支持应用内添加组件时可从桌面组件列表添加。鸿蒙侧提供经典时钟服务卡片的工程配置和源代码。[Android 画中画说明](https://developer.android.com/develop/ui/views/picture-in-picture)
- 自习入口连接本地专注流程。应用无需账号即可开始计时和保存记录。

鸿蒙跨应用悬浮、系统级限制其他应用、线上自习室以及鸿蒙锁屏计时提醒尚未实现。浏览器可测试计时逻辑，安装、悬浮、通知、耳机和桌面组件由相应系统验证。

## 下载和安装

从 [v0.7.0 发布页](https://github.com/chengjiashangcha/flip-clock-xi/releases/tag/v0.7.0) 下载 `flip-clock-xi-0.7.0-android-test.apk`。APK 为 Android 8.0 及以上系统的测试签名包。在手机的文件管理器中打开 APK，按系统提示安装。

鸿蒙 7 用户可通过 MT 管理器或卓易通尝试安装这个 Android 包。项目的华为手机测试曾通过 MT 管理器安装并运行应用。悬浮窗、通知、桌面组件和系统音频行为取决于设备的兼容环境。卓易通的步骤见 [华为安装说明](https://consumer.huawei.com/cn/support/content/zh-cn16061787/)。

## 运行与构建

- **浏览器** · 打开 `web/index.html`，或运行 `python -m http.server --bind 127.0.0.1 --directory web 8765`，访问 `http://127.0.0.1:8765`。
- **Android** · 准备 Python 3、JDK、Android API 34 的 `android.jar`、同一操作系统的 AAPT2、含 D8 的 `r8.jar` 和 `apksig.jar`。构建脚本在密钥文件尚未存在时会生成一份本地测试密钥。自行签名的 APK 需要使用相同证书才能覆盖安装现有副本。
- **HarmonyOS 原生工程** · 在 PowerShell 中运行 `./prepare-harmony.ps1` 同步网页资源，再用带 HarmonyOS 26.0.0 SDK 的 DevEco Studio 打开 `harmony`。真机安装需要在 DevEco 中配置设备调试签名。本次提供原生工程源码和 Android APK。

Android 构建示例，路径按本机工具位置替换。

```sh
python android/build.py --java-home /path/to/jdk --android-jar /path/to/android-34/android.jar --aapt2 /path/to/aapt2 --r8 /path/to/r8.jar --apksig /path/to/apksig.jar --key ./android/.build/xi-test.p12
```

输出文件为 `dist/flip-clock-xi-0.7.0-android-test.apk`。

## 测试

```sh
node --test test/engine.test.cjs
node test/browser.cjs
```

浏览器测试需要 Node.js 22 或以上和本机 Chromium。默认路径为 Windows 的 Chrome 安装路径，也可以将 Chromium 可执行文件的绝对路径作为命令行参数传入。浏览器测试通过模拟桥接验证悬浮窗和音频调用，系统级行为需要真机验证。

## 许可

本项目独立编写的源代码采用 [MIT 许可](LICENSE)。原版界面设计与随包分发的原版音图素材依据权利人的公开再分发授权提供，后续复用须遵守相应权利人的授权范围。字体、CC0 素材和其他资源详见 [素材来源及许可](ASSETS.md)。
