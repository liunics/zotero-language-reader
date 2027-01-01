# Language Reader for Zotero 2.1.0

根据文献语言与用户熟悉的语言自动切换内置、外部 PDF 阅读器，也可选择手动 Alt + 双击模式。无第三方依赖，不设置独立 GUI。

## 安装与使用

1. 从 [Releases](https://github.com/liunics/zotero-language-reader/releases/latest) 下载对应版本的 XPI 文件，在 Zotero → 工具 → 插件中选择从文件安装插件。
2. 在 Zotero → 设置 → 常规 → 语言中设置界面语言，也可以维持“自动”。
3. 在 Zotero → 设置 → 常规 → 打开 PDF 使用中选择外部应用（如 Microsoft Edge、Acrobat 或 SumatraPDF）。
4. 双击文献或 PDF 附件。

| 文献 Language 字段 | 打开方式 |
| --- | --- |
| 与熟悉的语言匹配 | Zotero 内置阅读器 |
| 可识别且与熟悉语言不匹配 | Zotero 自身设置中配置的 PDF 阅读器 |
| 空白、不识别、多语言含义不明确、独立 PDF 无父条目 | Zotero 内置阅读器 |

如果 Zotero 的 PDF 阅读器仍选为 Zotero 内置，则所有 PDF 均在内部打开。不会修改 Windows 全局 PDF 默认应用；显式选择系统默认阅读器或 Zotero 原生打开机制回退时，可使用系统阅读器。

## 可选：Alt + 双击手动分流模式

在 Zotero → 设置 → 高级 → 配置编辑器中搜索布尔配置：

```text
extensions.zotero.language-reader.altToExternal
```

| 配置值 | 普通打开 PDF | Alt + 左键双击文献或 PDF 附件 |
| --- | --- | --- |
| false（默认） | 自动语言分流 | 自动语言分流 |
| true | Zotero 内置 | Zotero 中配置的外部 PDF 阅读器 |

启用手动模式后，不再读取文献语言或 nativeLanguages 来判断打开方式。请先在 Zotero 常规设置中选好外部阅读器；若仍设置为 Zotero 内置，Alt + 双击也会在内部打开。配置实时生效，无需重启。仅作用于 PDF，不重设原生 PDF 阅读器配置或系统文件关联，不影响其他组合修饰键或键盘操作。

## 可选：手动指定熟悉的语言

默认跟随当前实际 Zotero 界面语言（Zotero.locale），包括“自动”模式。界面语言可能需要重启 Zotero 才真正变更。

特殊情况下（例如用英文软件界面但母语是中文），打开 Zotero → 设置 → 高级 → 配置编辑器，搜索字符串配置：

```text
extensions.zotero.language-reader.nativeLanguages
```

| 配置 | 内置阅读器对应语言 |
| --- | --- |
| 空字符串 | 自动跟随实际界面语言（默认） |
| zh | 中文 |
| en | 英语 |
| zh,en | 中文和英语 |
| ja,en | 日语和英语 |

手动指定的语言集合会替代而不是叠加界面语言。支持逗号或分号分隔，忽略无效值；如果全部无效，则恢复自动跟随界面语言。配置值修改后下一次打开 PDF 即使用新值，无需重新启动插件。清空配置可以恢复默认行为。

语言代码使用 Intl.Locale 标准化后比较基本语言，例如 en-US、en-GB、eng 同为 en，zh-CN、zh-TW、chi、zho 同为 zh；中文常见方言代码也归入 zh。内置小型语言名称映射表处理常见非标准写法，并通过 Intl.DisplayNames 排除运行环境无法识别的语言代码。并非所有语言名称拼写都可识别；此时安全地使用内置阅读器。不扫描 PDF、不进行 OCR、不猜测标题语言、不修改文献元数据。

## 构建、测试与兼容性

```sh
node --check bootstrap.js
node --check prefs.js
node .github/tests/test.js
python3 .github/scripts/build.py
# 可选：使用 Zotero 11.0.0 原生源码做模拟平台集成测试
# node .github/tests/test-native.js /path/to/fileHandlers.js /path/to/zoteroPane.js
```

## 自动发布

GitHub Actions 会在 `main` 分支更新时执行测试并打包 XPI。发布新版本时，更新 `manifest.json`，在 `.github/release-notes/vMAJOR.MINOR.PATCH.md` 中填写面向用户的改动说明，提交修改并推送对应的 `vMAJOR.MINOR.PATCH` 标签。也可以将提交消息精确设置为 `Release vMAJOR.MINOR.PATCH` 并推送到 `main`，工作流会在通过测试的提交上创建对应标签并发布；普通提交不会触发发布。Release 正文读取该版本的改动说明文件，而不是自动生成比较链接。如果要更正已发布版本的说明，可修改相应文件并以精确提交消息 `Update release notes vMAJOR.MINOR.PATCH` 推送到 `main`；该操作只修改正文，不移动标签或覆盖附件。工作流验证标签与清单版本一致，发布 XPI 和 SHA-256 校验文件；正常发布不会覆盖已有 Release。也可以手动运行工作流，选择已存在的版本标签。

## 兼容性与限制

目标 Zotero 7–11。2.0.0 和 2.1.0 均已由项目维护者在 Zotero 11 桌面端测试通过，包括 2.1.0 新增的 Alt + 双击模式。2.1.0 同时通过单元测试及 Zotero 11.0.0 原生文献和附件打开函数、模拟 Windows 启动接口的集成测试。其他目标主版本尚未进行桌面端实测。

禁用后恢复插件自身的原生函数包装；其他改写 FileHandlers.open 或 ZoteroPane.viewAttachment 的插件可能发生冲突。插件不会重设原生 PDF 阅读器配置。XPI 清单包含 Zotero 安装器要求的更新地址，使用保留 .invalid 域名占位，不提供在线自动更新；请手动安装新版本。无需删除 Zotero 数据或关闭安全检查。

参考资料、英文说明见 [README.md](README.md)。
