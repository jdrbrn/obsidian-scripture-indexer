import { App, Modal, normalizePath, PluginSettingTab, Setting, type SettingDefinitionItem, type SettingGroupItem } from "obsidian";

import { PathSuggestModal } from "./path-picker";

import type { ScriptureIndexMap } from "./index";
import type ScriptureIndexer from "./main";

export interface ScriptureIndexerSettings {
	indexFilePath: string;
	indexMap: ScriptureIndexMap;
	enableAutoIndex: boolean;
	autoIndexDelay: number;
	chapVerseDelimter: string;
	exclusionList: Array<string>;
	indexReadingView: boolean;
	showFullPathInIndex: boolean;
}

export const DEFAULT_SETTINGS: ScriptureIndexerSettings = {
	indexFilePath: "Index.md",
	indexMap: [],
	enableAutoIndex: true,
	autoIndexDelay: 3000,
	chapVerseDelimter: ":",
	exclusionList: [],
	indexReadingView: true,
	showFullPathInIndex: false
};

// Prompt the user to reset (and optionally reindex) the stored index after
// the chapter/verse delimiter changes, which invalidates existing references.
class ResetIndexModal extends Modal {
	plugin: ScriptureIndexer;

	constructor(app: App, plugin: ScriptureIndexer) {
		super(app);
		this.plugin = plugin;
		this.setTitle("Reset index?");
		new Setting(this.contentEl)
			.setName("The delimiter has changed. " + (plugin.settings.enableAutoIndex ? "Reset and reindex?" : "Reset index?"));
		new Setting(this.contentEl)
			.addButton((btn) =>
				btn
					.setButtonText("No")
					.onClick(() => this.close())
			)
			.addButton((btn) =>
				btn
					.setButtonText("Yes")
					.setCta()
					.onClick(async () => {
						this.plugin.settings.indexMap = [];
						await this.plugin.WriteIndex();
						await this.plugin.saveSettings();
						if (this.plugin.settings.enableAutoIndex) void this.plugin.IndexAllFiles();
						this.close();
					})
			);
	}
}

export class ScriptureIndexerSettingTab extends PluginSettingTab {
	plugin: ScriptureIndexer;

	constructor(app: App, plugin: ScriptureIndexer) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: "Index file path",
				desc: "Where the index file will be located. Type a path, or use Browse to pick an existing file.",
				// Custom row instead of a control: the built-in file control is a
				// combobox that only persists on suggestion select, and the index
				// file may not exist yet (it is created on the first write). The
				// render row keeps free-text entry and adds a picker on top.
				render: (setting) => {
					setting
						.addText((text) =>
							text
								.setValue(this.plugin.settings.indexFilePath)
								.onChange((value) => {
									const path = normalizePath(value.trim());
									// Ignore empty input: an empty index path would
									// break WriteIndex
									if (!path) {
										return;
									}
									this.plugin.settings.indexFilePath = path;
									void this.plugin.saveSettings();
								})
						)
						.addButton((button) =>
							button
								.setButtonText("Browse")
								.onClick(() => {
									new PathSuggestModal(
										this.app,
										{ allowFolders: false, fileFilter: (file) => file.extension === "md" },
										(path) => {
											this.plugin.settings.indexFilePath = path;
											void this.plugin.saveSettings();
											// Re-render so the text input shows the picked path
											this.update();
										}
									).open();
								})
						);
				},
			},
			{
				name: "Show full file path in index",
				desc: "Show each reference's full path (minus the .md extension) as the link text in the index instead of just the file name.",
				control: { type: "toggle", key: "showFullPathInIndex" },
			},
			{
				name: "Show index in reading view",
				desc: "Open the index file in reading view when it is opened or updated.",
				control: { type: "toggle", key: "indexReadingView" },
			},
			{
				name: "Chapter and verse delimiter",
				desc: "The character that you use to separate chapters and verses",
				control: {
					type: "dropdown",
					key: "chapVerseDelimter",
					options: { ":": ":", "#": "#", ".": "." },
				},
			},
			{
				name: "Enable automatic indexing",
				desc: "Update the index when files are saved, renamed, moved, or deleted",
				control: { type: "toggle", key: "enableAutoIndex" },
			},
			{
				type: "page",
				name: "Automatic indexing settings",
				desc: "Delay and excluded paths for automatic indexing",
				// The entry is the only way into the sub-page, and it only
				// appears while automatic indexing is on - so nothing inside
				// needs gating of its own. The framework re-evaluates
				// `visible` after every control change (the toggle's onChange
				// calls refreshDomState), so flipping the toggle shows/hides
				// the entry in place with no handler changes.
				visible: () => this.plugin.settings.enableAutoIndex,
				items: [
					{
						name: "Automatic indexing delay",
						desc: "How long to wait after editing a file before indexing",
						control: {
							type: "dropdown",
							key: "autoIndexDelay",
							options: {
								"0": "0 Seconds",
								"1000": "1 Second",
								"2000": "2 Seconds",
								"3000": "3 Seconds",
								"4000": "4 Seconds",
								"5000": "5 Seconds",
							},
						},
					},
					{
						type: "list",
						heading: "Paths to exclude from indexing",
						// The exclusion list belongs to automatic indexing; the
						// entry's `visible` predicate already gates access to it
						// (the sub-page is unreachable while the feature is
						// off), so the list needs no predicate of its own. Page
						// items accept lists - unlike group/list items, which
						// only take rows and pages - so the list keeps its
						// native add/delete/empty-state affordances.
						emptyState: "No excluded paths.",
						addItem: {
							name: "Add item",
							action: () => {
								this.plugin.settings.exclusionList.push("");
								void this.plugin.saveSettings();
								this.update();
							},
						},
						onDelete: (index) => {
							// Splice by index rather than by value so duplicate entries
							// don't cause the wrong row to be removed
							this.plugin.settings.exclusionList.splice(index, 1);
							void this.plugin.saveSettings();
							this.update();
						},
						items: this.plugin.settings.exclusionList.map((_, index): SettingGroupItem => ({
							name: "Excluded path",
							// Siblings share a name, so each row needs a unique id:
							// the framework keys list items by id (falling back to
							// the name) and logs a duplicate-key error on collisions,
							// and its keyed diff mis-pairs rows when keys repeat.
							// The index is the only per-row discriminator available
							// (paths can repeat or be empty).
							id: "excluded-path-" + index,
							searchable: false,
							// Custom row for the same reason as the index file path, plus
							// one more: excluded paths can be files or folders, which no
							// built-in control covers on its own
							render: (setting) => {
								setting
									.addText((text) =>
										text
											.setValue(this.plugin.settings.exclusionList[index] ?? "")
											.onChange((value) => {
												this.plugin.settings.exclusionList[index] = value;
												void this.plugin.saveSettings();
											})
									)
									.addButton((button) =>
										button
											.setButtonText("Browse")
											.onClick(() => {
												new PathSuggestModal(
													this.app,
													{ allowFolders: true },
													(path) => {
														this.plugin.settings.exclusionList[index] = path;
														void this.plugin.saveSettings();
														// Re-render so the text input shows the picked path
														this.update();
													}
												).open();
											})
									);
							},
						})),
					},
				],
			},
		];
	}

	getControlValue(key: string): unknown {
		if (key === "autoIndexDelay") {
			// Dropdown option keys are strings; the setting stores milliseconds as a number
			return String(this.plugin.settings.autoIndexDelay);
		}
		return super.getControlValue(key);
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		switch (key) {
			// The index file path has no control key: its render row writes the
			// setting directly (normalize + empty-guard + save)
			case "chapVerseDelimter":
				this.plugin.settings.chapVerseDelimter = String(value);
				await this.plugin.saveSettings();
				// The new delimiter invalidates the stored references - offer to
				// reset/reindex. Skip the prompt when the index is empty: there is
				// nothing stored to invalidate.
				if (this.plugin.settings.indexMap.length > 0) {
					new ResetIndexModal(this.app, this.plugin).open();
				}
				return;
			case "autoIndexDelay":
				this.plugin.settings.autoIndexDelay = Number(value);
				break;
			case "indexReadingView":
				this.plugin.settings.indexReadingView = Boolean(value);
				await this.plugin.saveSettings();
				if (this.plugin.settings.indexReadingView) {
					// Apply right away instead of waiting for the next
					// file-open or layout-change event
					this.plugin.RequestIndexReadingViewEnforcement();
				}
				return;
			case "showFullPathInIndex":
				this.plugin.settings.showFullPathInIndex = Boolean(value);
				await this.plugin.saveSettings();
				// Re-render the index right away so the change is visible
				// without waiting for the next indexing event
				await this.plugin.WriteIndex();
				return;
			default:
				// Writes this.plugin.settings[key] and persists it
				await super.setControlValue(key, value);
				return;
		}
		await this.plugin.saveSettings();
	}
}
