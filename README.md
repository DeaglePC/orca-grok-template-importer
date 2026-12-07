# Grok 模板库

在 Orca 桌面版浏览、搜索和导入 [Grok 官方市场](https://grok.com/marketplace)的 Bot 模板。指令、记忆和技能会保存为本地 Markdown 文件，可重复用于创建 Bot。

## 安装

需要 Orca 桌面版 1.4.280 或更高版本。用以下命令安装插件。

```sh
orca plugin install DeaglePC/orca-grok-template-importer
```

按 Orca 的提示确认「受信任的本地进程」权限。插件以当前系统账户读取 Grok 公开页面，并将模板保存到用户主目录下的 `Orca Templates/Grok`。安装后从右侧栏打开 **Grok 模板库**。

## 使用

- 在**官方市场**搜索模板，点击「导入并创建」。Windows 版会在前台打开 Orca 的原生创建表单，自动选择文件夹并填写名称。核对后点「创建」，再到新 Bot 的聊天中确认导入内容。
- 在**手动导入**中粘贴市场详情链接、旧版 `x.ai/bot/…` 分享链接或 `grokbot://` 链接，也可导入 UTF-8 JSON 文件（每个最多 200 KiB）。「我的模板」里可复制已保存的文件夹路径。
- 点**批量导入**可一次勾选多个模板。填写团队名称会同时保存成员清单。需要原生群聊时，在 Orca 中将创建好的 Bot 加入群组。

插件按市场公开内容转换模板。页面只提供摘要时会保留摘要，例行任务和连接器列在导入计划中供你确认。

## 开发

在仓库根目录运行以下命令即可校验插件并执行测试。

```sh
orca plugin validate .
orca plugin test .
```

## 许可

插件源代码采用 [MIT 许可证](LICENSE)。
