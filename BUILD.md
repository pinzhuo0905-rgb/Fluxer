# 从源码准备 Windows x64 便携运行环境

Fluxer 的 Electron 主进程、预加载脚本、渲染器和下载规则均保存在 `resources/app/` 目录。发布安装包中的同名目录就是应用程序执行的源码，无需通过打包器编译 JavaScript。

## 准备依赖

使用 [notices/SOURCES.txt](notices/SOURCES.txt) 中列出的精确发行版本及 SHA-256 值下载以下 Windows x64 组件，并对下载文件进行校验。

| 组件 | 版本或用途 |
| --- | --- |
| Electron | 45.7.0，桌面应用运行环境 |
| yt-dlp | 2026.12.12，链接解析及下载 |
| FFmpeg / FFprobe | 8.1 LGPL shared，音视频处理 |
| N_m3u8DL-RE | v0.6.0-beta，分片媒体处理 |
| BBDown | 1.6.3，B 站适配 |
| Deno | 2.9.9，yt-dlp 使用的 JavaScript 运行环境 |

在 PowerShell 中校验下载文件时可运行 `Get-FileHash -Algorithm SHA256 -LiteralPath <文件路径>`，并将结果与上述清单比对。

## 目录布局与运行

1. 将 Electron 的 Windows x64 ZIP 解压至一个空目录，例如 `Fluxer-dev`。
2. 将本仓库的 `resources/app/` 完整复制到运行目录下的 `resources/app/`。将 `resources/flux.ico` 复制至运行目录根目录。
3. 在运行目录新建 `bin/`。把 yt-dlp、Deno、N_m3u8DL-RE、BBDown 的 Windows 可执行文件放入其中。
4. 将 FFmpeg 发行包中 `bin/` 的 `ffmpeg.exe`、`ffprobe.exe` 和共享 DLL 文件复制到同一个 `bin/`。
5. 在运行目录执行 `electron.exe`。程序读取与 Electron 同级的 `bin/` 和 `resources/app/`。首次运行可在界面中选择存储目录。

完成后的结构如下。

```text
Fluxer-dev/
├── electron.exe
├── bin/
│   ├── yt-dlp.exe
│   ├── ffmpeg.exe
│   ├── ffprobe.exe
│   ├── FFmpeg 共享 DLL 文件
│   ├── N_m3u8DL-RE.exe
│   ├── BBDown.exe
│   └── deno.exe
└── resources/
    └── app/
        ├── package.json
        ├── main.cjs
        ├── preload.cjs
        ├── renderer.js
        └── 其他应用源码
```

发布的 Windows 安装包使用 NSIS 3.11 制作。原始 NSIS 构建工作区在安装包制作时已清理，当前仓库保存可检查和执行的应用源码、安装包所用的文件校验清单，以及依赖的准确来源。上述步骤可用于准备便携运行环境。原安装包的逐字节构建尚未复现。

第三方许可证与源码来源详见 [notices](notices)。
