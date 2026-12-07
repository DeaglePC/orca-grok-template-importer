<h1 align="center">
  <picture>
    <source media="(max-width: 640px)" srcset="docs/images/cover-mobile.png">
    <img src="docs/images/cover.png" alt="Grok Template Importer for Orca. The marketplace panel shows the Researchy template.">
  </picture>
</h1>

<p align="center"><strong>English</strong> &nbsp;·&nbsp; <a href="README.zh-CN.md" lang="zh-CN">简体中文</a></p>
<p align="center">
  <a href="#quick-start">Install</a> &nbsp;·&nbsp;
  <a href="#screenshots">Product tour</a> &nbsp;·&nbsp;
  <a href="#batch-import">Team templates</a> &nbsp;·&nbsp;
  <a href="#export-format">Inside an export</a>
</p>

Pick a bot from the Grok Marketplace and bring its instructions, memory and skills into Orca. The plugin saves an editable Markdown copy on your computer. Your bot shows you the import plan before applying it.

## Quick start

```sh
orca plugin install DeaglePC/orca-grok-template-importer
```

Requires **Orca Desktop 1.4.280 or later**. Review Orca’s trusted-worker prompt during installation. The worker uses your system account to read public template pages and save files in your home folder.

1. **Find a bot.** Open **Grok 模板库** in Orca’s right sidebar. In **官方市场** (Marketplace), search by name, author or description, or filter by category.
2. **Prepare the import.** On Windows, click **导入并创建** (Import and create). The plugin saves the template, opens Orca’s foreground import form, and fills in the folder and bot name.
3. **Make it yours.** Review the form and click **创建** (Create). In the new bot’s chat, choose which items to apply.

<details>
<summary>Import a saved folder manually</summary>

Under **我的模板** (My templates), expand an entry and copy its folder path. In the left sidebar, open **Bots → +**, hover over **New bot**, and choose **Import from another app**. Select the export folder and review the bot name.

</details>

## Screenshots

See a hiring team go from two public marketplace entries to a saved roster. The tour follows *Recruiting Coordinator* and *Talent Discovery* through filtering, selection and import.

<p align="center">
  <a href="docs/images/batch-tour.gif"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/batch-import.png">
    <img src="docs/images/batch-tour.gif" width="540" alt="Four-step panel demo. Filter recruiting templates, select two members, name the Hiring team, then view both members in My templates.">
  </picture></a>
</p>
<p align="center"><a href="docs/images/marketplace.png">Marketplace screenshot</a> &nbsp;·&nbsp; <a href="docs/images/batch-import.png">Batch selection screenshot</a></p>

## Batch import

Turn on **批量导入** (Batch import), check the templates you want, and select **导入所选** (Import selected). Leave the team name blank to save individual templates, or enter a name to keep the roster in **我的模板**. To start a group chat, create the member bots and add them to a group in Orca.

You can also use **手动导入** (Manual import) with one link per line or UTF-8 JSON files up to 200 KiB each. It accepts marketplace detail pages, legacy `x.ai/bot/…` links and `grokbot://` template links. [Browse the Grok Marketplace](https://grok.com/marketplace)

<details>
<summary>Copy the hiring team from the tour</summary>

Paste this JSON into **手动导入** to save the same two-member team.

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

## Export format

Open `Orca Templates/Grok` in your home folder to inspect or back up your templates. Here’s what you’ll find in a [Researchy export](https://grok.com/marketplace/bots/researchy).

```text
Researchy-export/
├── SOUL.md
├── MEMORY.md
├── skills/
│   └── grok-cli-research-pass/
│       └── SKILL.md
└── SOURCE.md
```

`SOUL.md` holds the bot’s description and instructions. Memory and skills have their own files. Templates that include routines or connectors also get `ROUTINES.md` or `INTEGRATIONS.md` for review. If a public page contains only a summary, you can import your own JSON with `name` and `instructions` for a fuller version.

## Development

Run the checks from the repository root. No build step is required.

```sh
orca plugin validate .
orca plugin test .
```

[MIT license](LICENSE) · [Report an issue](https://github.com/DeaglePC/orca-grok-template-importer/issues)
