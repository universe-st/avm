# Android 构建与签名

> 状态：有效 · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

## 1. 前置

| 项 | 版本 / 路径 |
| --- | --- |
| Node | ≥ 20（本机 22.23） |
| Cordova CLI | 13.0.0（`npm i -g cordova@13`） |
| JDK | 21（`/opt/homebrew/opt/openjdk@21`；`/usr/bin/java` 未链接） |
| Android SDK | `~/Library/Android/sdk`，platform 36 / build-tools 36.0.0 |
| cordova-android | 15.1.0（默认 minSdk 24、target 36） |

环境变量：

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@21
export ANDROID_HOME=$HOME/Library/Android/sdk
export ANDROID_SDK_ROOT=$ANDROID_HOME
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/build-tools/36.0.0:$JAVA_HOME/bin:$HOME/.local/bin:$PATH"
```

自检：`cordova requirements`（在 `cordova/` 下）。

## 2. 工程结构

```
cordova/
  config.xml          # 发布版基准模板：发布版包名/显示名/图标；金手指版构建时临时渲染（见下）
  build.json          # 由 tools/make-build-json.mjs 生成（gitignore，含密码）
  keys/               # 签名密钥与密码（gitignore，绝不入库）
  res/icon/android/              # 发布版图标（tools/make-app-icon.py）
  res/icon/android-goldenfinger/ # 金手指版图标：左下角金手指角标（tools/make-goldenfinger-icon.py）
  www/                # 由 dist 同步（gitignore）
  platforms/android/  # 生成物（gitignore）
```

`config.xml` 关键项：

```xml
<preference name="Orientation" value="portrait" />
<preference name="Fullscreen" value="true" />
<preference name="BackgroundColor" value="#05060a" />   <!-- 不能写 0xff05060a，AAPT 会报 raw string -->
<preference name="android-minSdkVersion" value="21" />
<preference name="android-targetSdkVersion" value="36" />
<preference name="android-compileSdkVersion" value="36" />
```

`config.xml` 本身永远是**发布版**基准（`com.universest.avm` / `刺客vs矿工` / `res/icon/android/`），
单测与 `check-release-version` 读它。金手指版的安装身份（2026-12-20 追加，两者可同时安装）由
`tools/build-edition.mjs` 的 `ANDROID_EDITIONS` 定义，`build-android.mjs` 在每次 `cordova build` 前用
`renderCordovaConfig()` 临时改写 widget `id`、`<name>` 与三处图标目录，构建结束（无论成败）`finally` 恢复：

| | 金手指版 | 发布版 |
| --- | --- | --- |
| 包名（applicationId） | `com.universest.avm.goldenfinger` | `com.universest.avm`（不变） |
| 显示名 | `刺客vs矿工·金手指版` | `刺客vs矿工` |
| 图标目录 | `res/icon/android-goldenfinger/`（左下角金手指角标） | `res/icon/android/` |
| 签名配置 | `keys/keystore.goldenfinger.properties` | `keys/keystore.properties` |

## 3. 构建

```bash
pnpm android:debug                   # 调试包（发布版 edition）
pnpm android:release                 # 签名包 + apksigner 校验（发布版 edition）
pnpm android:debug:goldenfinger      # 金手指版调试包（带「测试」入口 + 设置属性修改）
pnpm android:release:goldenfinger    # 金手指版签名包
pnpm android:release:both            # 一条命令连续出「金手指版 + 发布版」两版签名包（发版默认用这条）
```

> **金手指版 vs 发布版**（2026-12-20 邮件 uid=264）：`--debug` / `--release` 只表示调试包还是
> Cordova 签名发布构建；「金手指版 / 发布版」是另一个独立维度（是否包含标题左下角「测试」入口
> 与设置里的「金手指」属性修改）。默认 edition = `release`（发布版，安全）；显式
> `--edition=goldenfinger`（或脚本里带 `goldenfinger` 的那几条）才会编入测试入口与属性修改。
> 参数矩阵、默认值、产物命名、发版与「打包传坚果云默认传两版」的规则见
> [BUILD-EDITIONS.md](BUILD-EDITIONS.md)。

脚本做的事：

1. `vite build`（sourcemap 默认关闭；通过环境变量 `AVM_EDITION=goldenfinger|release` 把版本开关透传给
   `vite.config.ts` 的构建期常量 `__AVM_GOLDENFINGER__`）
2. `dist/` → `cordova/www/`
3. 临时按 edition 渲染 `cordova/config.xml`（包名、显示名、图标目录）；同时把
   `platforms/android/app/src/main/java/.../MainActivity.java` 迁到目标包名目录并改写 `package` 行
   （Cordova prepare 只在**新包名目录**里找 MainActivity，不先迁移会报
   `No Java files found that extend CordovaActivity.`，2026-12-20 实跑踩坑）
4. release 时 `tools/make-build-json.mjs --edition=<edition>` 读取该版的签名配置生成 `build.json`：
   金手指版读 `keystore.goldenfinger.properties`，发布版读 `keystore.properties`
5. `cordova build android [--release --buildConfig build.json]`；release 的 `build.json` 里带 `packageType: 'apk'`（Cordova 15 默认出 AAB）；
   执行结束后 `finally` 把 `cordova/config.xml` 恢复为发布版基准
6. APK 复制到 `dist/android/assassins-vs-miners-<version>-<goldenfinger|releaseedition>[-debug].apk`
   （`--both-editions` 时两版各复制一份；命令末尾会列出本次产物）
7. release 时 `apksigner verify --print-certs`（两版各自校验）

产物（原始）：

- `cordova/platforms/android/app/build/outputs/apk/debug/app-debug.apk`
- `cordova/platforms/android/app/build/outputs/apk/release/app-release.apk`

产物（`dist/android/`，两版可区分）：

- `assassins-vs-miners-<ver>-goldenfinger.apk` / `assassins-vs-miners-<ver>-goldenfinger-debug.apk`
- `assassins-vs-miners-<ver>-releaseedition.apk` / `assassins-vs-miners-<ver>-releaseedition-debug.apk`

脚本参数：`node tools/build-android.mjs [--debug|--release] [--edition=goldenfinger|release] [--both-editions]`；
非法 edition、重复 `--edition`、`--both-editions` 与 `--edition` 同用都会报错退出。

## 4. 签名

2026-12-20 起两版使用**不同包名 + 不同签名密钥**（可同时安装）；两套 keystore/properties 都在
gitignored 的 `cordova/keys/`，密码不入库、不打印：

| | 发布版（保持原样，可覆盖升级） | 金手指版（新增独立身份） |
| --- | --- | --- |
| 包名 | `com.universest.avm` | `com.universest.avm.goldenfinger` |
| keystore | `cordova/keys/avm-release.keystore`（PKCS#12，alias `avm`，RSA 4096，至 2054-03-11） | `cordova/keys/avm-goldenfinger.keystore`（PKCS#12，alias `avm-goldenfinger`，RSA 4096，至 2054-03-11 左右） |
| 配置 | `cordova/keys/keystore.properties` | `cordova/keys/keystore.goldenfinger.properties` |
| 签名者 / 证书 SHA-256 | `CN=Universest, OU=Games, O=Universest, L=Shanghai, ST=Shanghai, C=CN` / `8E:96:56:42:E1:F0:D7:87:94:02:4D:22:5C:7A:5A:FD:6B:86:B9:81:82:E4:30:8A:A4:67:3A:61:0F:B7:F6:C5` | `CN=Universest GoldenFinger, OU=Games, O=Universest, L=Shanghai, ST=Shanghai, C=CN` / `C3:96:31:AA:CA:B9:1B:1A:18:17:59:05:BC:54:7D:A7:82:5F:CE:13:85:C2:84:17:93:8F:AF:C8:0D:CD:EA:50` |

- 发布版保留原包名与原签名，0.1.108 及更早的正式包可正常覆盖升级到新版；金手指版是新的 applicationId，不会覆盖发布版。
- **金手指版 keystore 与密码也要像发布版一样离线备份**；丢失后已装的金手指版无法覆盖升级（只能卸载重装）。
- `cordova/build.json` 由脚本生成，**不要手写进仓库**；release 必须带 `packageType: 'apk'`，否则只会产出 `.aab`。
- `index.html` 里的 `cordova.js` 必须**同步**加载（`document.write`，仅在 `window._cordovaNative` 存在时）。异步加载会让 Cordova 的 `backbutton` 订阅包装晚于应用监听，返回键就不会被接管。
- 上架前把 `android-versionCode` 递增（`cordova/config.xml` 的 widget 属性）。

## 5. 模拟器 / 真机

```bash
$ANDROID_HOME/emulator/emulator -avd pmvvm_api36 &
adb install -r dist/android/assassins-vs-miners-0.1.109-releaseedition.apk
adb shell am start -n com.universest.avm/.MainActivity
# 金手指版包名不同，可同时安装：
adb install -r dist/android/assassins-vs-miners-0.1.109-goldenfinger.apk
adb shell am start -n com.universest.avm.goldenfinger/.MainActivity
```

调试：Chrome 打开 `chrome://inspect`，选中 WebView；或 `adb logcat | grep -i chromium`。

## 6. minSdk 21 风险

cordova-android 15 官方默认 **minSdk 24**；本项目显式降到 21（Android 5.0）。风险：

- API 21 系统 WebView 可能过旧，WebGL/ES2017 不达标。
- 构建可过、安装可过，不代表能跑。

对策：

- 启动时检测 WebGL 与 ES2017，不达标显示「设备浏览器版本过低」。
- Vite `build.target: 'es2017'`；必要时加 `@vitejs/plugin-legacy`。
- 在 API 21 模拟器/真机实测；不通过则抬到 24（会先汇报）。

## 7. 常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| `expected color but got (raw string) 0xff...` | `BackgroundColor` 改成 `#RRGGBB` |
| `cordova: command not found` | PATH 加 `$HOME/.local/bin` |
| Gradle 下载慢 | 首次构建需要下载 Gradle 8.14.2 与依赖，耐心等；可配镜像 |
| `SDK location not found` | `ANDROID_HOME` / `ANDROID_SDK_ROOT` 没设 |
| APK 装不上旧设备 | 先确认 `minSdkVersion 21` 写进 AndroidManifest；再看 WebView 版本 |
| 白屏 | `chrome://inspect` 看控制台；优先查 `base: './'` 与资源路径 |
| 返回键直接退出 | `cordova.js` 是否同步加载；`backbutton` 监听是否在 deviceready 后注册 |
| 状态栏挡画面 | `deviceready` 后调用 `cordova.exec(..., 'SystemBarPlugin', 'setStatusBarVisible', [false])` |
| 首次启动停在下图启动屏 | 模拟器冷启动慢；等 `UIScene: content mounted` 日志再操作 |
