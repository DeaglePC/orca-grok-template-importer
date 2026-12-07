<h1 align="center">
  <picture>
    <source media="(max-width: 640px)" srcset="docs/images/cover-zh-mobile.png">
    <img src="docs/images/cover-zh.png" alt="Grok 模板库。Orca 的市场面板中显示了 Researchy 模板。">
  </picture>
</h1>

<p align="center"><a href="README.md" lang="en">English</a> &nbsp;·&nbsp; <strong>简体中文</strong></p>
<p align="center">
  <a href="#快速开始">安装</a> &nbsp;·&nbsp;
  <a href="#界面截图">操作演示</a> &nbsp;·&nbsp;
  <a href="#批量导入">团队模板</a> &nbsp;·&nbsp;
  <a href="#导出格式">导出文件</a>
</p>

在 Grok 官方市场选中一个 Bot，把它的指令、记忆和技能带进 Orca。插件会在本机保存一份可编辑的 Markdown 副本。新 Bot 会在聊天中列出导入计划，由你决定应用哪些内容。

## 快速开始

```sh
orca plugin install DeaglePC/orca-grok-template-importer
```

需要 **Orca 桌面版 1.4.280 或更高版本**。安装时请核对 Orca 显示的「受信任的本地进程」权限。插件会以当前系统账户读取公开模板，并把文件保存到用户主目录。

1. **挑选模板。** 在 Orca 右侧栏打开 **Grok 模板库**，进入 **官方市场**。可以按名称、作者或简介搜索，也可以按分类筛选。
2. **填写表单。** 在 Windows 上点击 **导入并创建**。插件会保存模板，并在 Orca 前台打开创建表单，填好文件夹和 Bot 名称。
3. **确认创建。** 核对表单后点 **创建**，然后到新 Bot 的聊天里确认要应用的内容。

<details>
<summary>手动从已保存的文件夹导入</summary>

在 **我的模板** 中展开条目并复制文件夹路径。点击 Orca 左侧 **Bots → +**，将鼠标停在 **新建 bot** 上，选择 **从其他应用导入**。选中导出文件夹后即可核对 Bot 名称。

</details>

## 界面截图

这段演示使用市场上的 *Recruiting Coordinator* 和 *Talent Discovery*，展示如何筛选招聘模板、勾选两位成员，以及在「我的模板」中找到保存好的团队。

<p align="center">
  <a href="docs/images/batch-tour.gif"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/batch-import.png">
    <img src="docs/images/batch-tour.gif" width="540" alt="四步实机演示：按招聘分类筛选，勾选两个模板，填写 Hiring team，再在我的模板中查看两位成员。">
  </picture></a>
</p>
<p align="center"><a href="docs/images/marketplace.png">市场筛选原图</a> &nbsp;·&nbsp; <a href="docs/images/batch-import.png">批量勾选原图</a></p>

## 批量导入

点击 **批量导入**，勾选模板后点 **导入所选**。团队名称留空时分别保存各个模板，填写名称后还会在 **我的模板** 中保存成员清单。需要原生群聊时，在 Orca 中创建成员 Bot，再将它们加入群组。

在 **手动导入** 中，也可以每行粘贴一个链接，或导入 UTF-8 JSON 文件，每个文件最多 200 KiB。支持市场详情页、旧版 `x.ai/bot/…` 链接和 `grokbot://` 模板链接。[浏览 Grok 官方市场](https://grok.com/marketplace)

<details>
<summary>复制演示中的招聘团队</summary>

将这份 JSON 粘贴到 **手动导入**，即可保存相同的两人团队。

```json
{
  "name": "Hiring team",
  "members": [
    "https://grok.com/marketplace/bots/mr-toms",
    "https://grok.com/marketplace/bots/sherlock"
  ]
}
```

</details>

## 导出格式

在用户主目录的 `Orca Templates/Grok` 下可以查看或备份模板文件。以下是实际导出的 [Researchy 模板](https://grok.com/marketplace/bots/researchy)。

```text
Researchy-export/
├── SOUL.md
├── MEMORY.md
├── skills/
│   └── grok-cli-research-pass/
│       └── SKILL.md
└── SOURCE.md
```

`SOUL.md` 保存 Bot 的简介和指令，记忆与技能各有自己的文件。含例行任务或连接器的模板还会生成 `ROUTINES.md` 或 `INTEGRATIONS.md`，供导入时核对。如果市场只公开摘要，而你有更完整的指令，可以手动导入包含 `name` 和 `instructions` 的 JSON。

## 开发

在仓库根目录运行以下命令即可校验插件并执行测试，无需构建。

```sh
orca plugin validate .
orca plugin test .
```

[MIT 许可证](LICENSE) · [反馈问题](https://github.com/DeaglePC/orca-grok-template-importer/issues)
