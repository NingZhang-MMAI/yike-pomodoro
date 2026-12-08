# 一刻番茄钟 · Windows 桌面版

启动后，蜡烛会停在主显示器工作区的右下角，不占任务栏。左键点蜡烛展开面板，点面板右上角的「×」或按 Esc 收起。收起后仍会计时和响铃。要退出程序，先收起面板，再右键点蜡烛，选择「退出一刻」。

计时面板的配置按钮可以修改工作和短休时长。「恢复默认设置」会一键恢复为工作 20 分钟、短休 5 分钟。配置保存在本地，重启程序后仍然有效。修改时长不会中断正在进行的计时。每完成 4 轮专注，长休 15 分钟。

## 开发和构建

需要 Windows x64 和 Node.js 22.12 或更新版本。在 `application` 目录运行：

```powershell
npm.cmd ci
npm.cmd start
npm.cmd run check
npm.cmd test
npm.cmd run dist
```

`npm.cmd` 是 Windows 上的 npm 命令，等同于 `npm`，也可在限制 PowerShell 脚本执行的环境使用。首次开发运行或打包时，Electron 和 electron-builder 会按需下载官方运行时与构建工具。

构建产物在 `application/dist`：

- `Yike-Pomodoro-1.0.0-portable.exe` 无需安装。
- `Yike-Pomodoro-1.0.0-setup.exe` 是当前用户的安装版。

这两个本地构建都未签名。原 Web 版仍在 `pomodoro/dist/index.html`，桌面版运行时不依赖这个 Web 文件，也不需要本地服务器或外部浏览器。
