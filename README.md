<h1 align="center"><img src="docs/images/cover.png" alt="Grok Template Importer for Orca"></h1>

<p align="center"><strong>English</strong> · <a href="README.zh-CN.md" lang="zh-CN">简体中文</a></p>

Browse the Grok Bot Marketplace from Orca’s sidebar and turn a public template into a folder of editable Markdown files. Start with a single bot, or save a roster of templates to use together.

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#batch-import">Batch import</a> ·
  <a href="#export-format">Export format</a> ·
  <a href="https://grok.com/marketplace">Grok Marketplace</a> ·
  <a href="LICENSE">MIT license</a>
</p>

## Quick start

Install in **Orca Desktop 1.4.280 or later**. The plugin runs as a trusted local worker under your system account to fetch public templates and write your library. Review the permissions Orca displays during installation.

```sh
orca plugin install DeaglePC/orca-grok-template-importer
```

1. Open **Grok 模板库** in the right sidebar. In **官方市场** (Marketplace), search by name, author or description, or choose a category.
2. On Windows, select **导入并创建** (Import and create). The plugin saves the template and operates Orca’s foreground window to fill in the folder and bot name.
3. Review the form and click **创建** (Create). In the new bot’s chat, review the import plan and confirm the items you want to apply.

The panel uses Chinese labels. For a manual import, open **我的模板** (My templates), expand the saved template and copy its folder path. In Orca’s **Bots** menu, open **+ → New bot → Import from another app** and choose that folder.

## Screenshots

The marketplace view shows *Projects Manager* and *Researchy* under Engineering. The batch view shows *Recruiting Coordinator* and *Talent Discovery* selected for a hiring team. Select either image for a full-size view.

<p align="center">
  <a href="docs/images/marketplace.png"><img src="docs/images/marketplace.png" width="385" align="top" alt="Marketplace filtered to Engineering, showing Projects Manager and Researchy with import buttons"></a>
  <a href="docs/images/batch-import.png"><img src="docs/images/batch-import.png" width="385" align="top" alt="Batch import with two recruiting templates selected and the team name Hiring team"></a>
</p>

## Batch import

Select **批量导入** (Batch import), check the templates you want, and click **导入所选** (Import selected). Enter a team name to save the member list in **我的模板**. To start a group chat, create the member bots you need and add them to a group in Orca.

You can also paste one template link per line in **手动导入** (Manual import), or import UTF-8 JSON files up to 200 KiB each. Marketplace links, legacy `x.ai/bot/…` links and `grokbot://` template links are supported.

<details>
<summary>Example team JSON for the hiring team above</summary>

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

Exports live under `Orca Templates/Grok` in your home folder. Each template gets a `*-export` folder. Its contents depend on what the source publishes.

| File | Contents |
| --- | --- |
| `SOUL.md` | Bot name, description and instructions |
| `MEMORY.md` | Memory notes |
| `skills/<name>/SKILL.md` | One file per skill, with its public description or instructions |
| `ROUTINES.md` · `INTEGRATIONS.md` | Routine and connector details for Orca’s import review |
| `SOURCE.md` | Source link or author, when available |

Some marketplace entries publish only a summary. To import fuller instructions you already have, paste a JSON object with `name` and `instructions` in **手动导入**.

## Development

Run these checks from the repository root. The plugin has no build step.

```sh
orca plugin validate .
orca plugin test .
```

Plugin source code is available under the [MIT license](LICENSE).
