<h1 align="center"><img src="docs/images/cover.png" alt="Grok 模板库：将 Grok Bot 模板导入 Orca"></h1>

<p align="center"><a href="README.md" lang="en">English</a> · <strong>简体中文</strong></p>

在 Orca 侧栏浏览 Grok Bot 官方市场，把公开模板转换为可编辑的本地 Markdown 文件。你可以从单个模板创建 Bot，也可以把多个模板保存成一份团队成员清单。

<p align="center">
  <a href="#快速开始">快速开始</a> ·
  <a href="#界面截图">界面截图</a> ·
  <a href="#批量导入">批量导入</a> ·
  <a href="#导出格式">导出格式</a> ·
  <a href="https://grok.com/marketplace">Grok 官方市场</a> ·
  <a href="LICENSE">MIT 许可证</a>
</p>

## 快速开始

需要 **Orca 桌面版 1.4.280 或更高版本**。插件以当前系统账户运行本地进程，用于读取公开模板并写入本地模板库。安装时请核对 Orca 显示的权限。

```sh
orca plugin install DeaglePC/orca-grok-template-importer
```

1. 在右侧栏打开 **Grok 模板库**。进入 **官方市场**，按名称、作者或简介搜索，也可以按分类筛选。
2. 在 Windows 上点击 **导入并创建**。插件会保存模板，然后操作 Orca 前台窗口，自动选择文件夹并填写 Bot 名称。
3. 核对表单后点 **创建**。新 Bot 会在聊天中列出导入计划，由你确认要应用的内容。

也可以手动创建。在 **我的模板** 展开已保存的条目，复制模板文件夹路径。点击 Orca 左侧 **Bots → +**，将鼠标停在 **新建 bot** 上，在子菜单中选择 **从其他应用导入**，然后选择该文件夹。

## 界面截图

市场截图中，「工程」分类列出了 *Projects Manager* 和 *Researchy*。批量导入截图中，*Recruiting Coordinator* 和 *Talent Discovery* 已被选为招聘团队的成员。点击图片可查看原图。

<p align="center">
  <a href="docs/images/marketplace.png"><img src="docs/images/marketplace.png" width="385" align="top" alt="官方市场按工程分类筛选，列出 Projects Manager、Researchy 及各自的导入按钮"></a>
  <a href="docs/images/batch-import.png"><img src="docs/images/batch-import.png" width="385" align="top" alt="批量导入中已勾选两个招聘模板，团队名称为 Hiring team"></a>
</p>

## 批量导入

点击 **批量导入**，勾选模板后点 **导入所选**。填写团队名称，即可在 **我的模板** 找到成员清单。需要原生群聊时，在 Orca 中创建所需的成员 Bot，再将它们加入群组。

**手动导入** 支持每行粘贴一个模板链接，也支持导入 UTF-8 JSON 文件，每个文件最多 200 KiB。新版市场详情链接、旧版 `x.ai/bot/…` 链接和 `grokbot://` 模板链接都可以使用。

<details>
<summary>查看截图中招聘团队的 JSON 示例</summary>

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

模板位于用户主目录下的 `Orca Templates/Grok`。每个模板有自己的 `*-export` 文件夹，文件取决于来源公开了哪些内容。

| 文件 | 内容 |
| --- | --- |
| `SOUL.md` | Bot 名称、简介和指令 |
| `MEMORY.md` | 模板记忆 |
| `skills/<名称>/SKILL.md` | 每项技能一份文件，保存公开描述或指令 |
| `ROUTINES.md` · `INTEGRATIONS.md` | 例行任务和连接器说明，供 Orca 导入时核对 |
| `SOURCE.md` | 来源提供的链接或作者信息 |

部分市场条目只公开摘要。如果你有更完整的指令，可在 **手动导入** 中粘贴包含 `name` 和 `instructions` 的 JSON 对象。

## 开发

在仓库根目录运行以下命令即可校验插件并执行测试，无需构建。

```sh
orca plugin validate .
orca plugin test .
```

插件源代码采用 [MIT 许可证](LICENSE)。
