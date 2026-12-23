import { App, Modal, normalizePath, PluginSettingTab, Setting, type SettingDefinitionItem, type SettingGroupItem } from "obsidian";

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

// Control-key prefix for exclusion-list rows; the suffix is the row's index
// in settings.exclusionList
const EXCLUSION_KEY_PREFIX = "exclusion-";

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
				desc: "Where the index file will be located.",
				control: { type: "text", key: "indexFilePath" },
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
				name: "Automatic indexing delay",
				desc: "How long to wait after editing a file before indexing (only used when automatic indexing is enabled)",
				control: {
					type: "dropdown",
					key: "autoIndexDelay",
					// Grey the dropdown out while automatic indexing is off. The
					// framework re-evaluates this predicate after every control
					// change (setControlValue -> refreshDomState -> re-render), so
					// toggling "Enable automatic indexing" updates the state with
					// no handler changes.
					disabled: () => !this.plugin.settings.enableAutoIndex,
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
					searchable: false,
					control: { type: "text", key: `${EXCLUSION_KEY_PREFIX}${index}` },
				})),
			},
		];
	}

	getControlValue(key: string): unknown {
		if (key.startsWith(EXCLUSION_KEY_PREFIX)) {
			const index = Number(key.slice(EXCLUSION_KEY_PREFIX.length));
			return this.plugin.settings.exclusionList[index] ?? "";
		}
		if (key === "autoIndexDelay") {
			// Dropdown option keys are strings; the setting stores milliseconds as a number
			return String(this.plugin.settings.autoIndexDelay);
		}
		return super.getControlValue(key);
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (key.startsWith(EXCLUSION_KEY_PREFIX)) {
			const index = Number(key.slice(EXCLUSION_KEY_PREFIX.length));
			this.plugin.settings.exclusionList[index] = String(value);
			await this.plugin.saveSettings();
			return;
		}
		switch (key) {
			case "indexFilePath":
				this.plugin.settings.indexFilePath = normalizePath(String(value));
				break;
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
