import { App, ButtonComponent, debounce, Debouncer, Modal, normalizePath, Plugin, PluginSettingTab, Setting, TextComponent, TFile } from "obsidian";

import { addRef, removeReferences, type ScriptureIndexMap } from "./index";
import { renderIndex } from "./renderer";
import { scrapeReferences } from "./scraper";

export interface ScriptureIndexerSettings {
	indexFilePath: string;
	indexMap: ScriptureIndexMap;
	enableAutoIndex: boolean;
	autoIndexDelay: number;
	chapVerseDelimter: string;
	exclusionList: Array<string>;
}

const DEFAULT_SETTINGS: ScriptureIndexerSettings = {
	indexFilePath: "Index.md",
	indexMap: [],
	enableAutoIndex: true,
	autoIndexDelay: 3000,
	chapVerseDelimter: ":",
	exclusionList: []
};

export default class ScriptureIndexer extends Plugin {
	settings!: ScriptureIndexerSettings;

	indexQueue = new Map<string, Debouncer<[], void>>();

	derefQueue = new Map<string, Debouncer<[], void>>();

	async onload() {
		await this.loadSettings();

		// This adds a simple command that can be triggered anywhere
		this.addCommand({
			id: "index-all-scriptures",
			name: "Index all files",
			callback: () => {
				void this.IndexAllFiles();
			}
		});

		this.addCommand({
			id: "index-scriptures",
			name: "Index this file",
			callback: () => {
				const curFile = this.app.workspace.getActiveFile();
				if (curFile != null) {
					this.AddToIndexQueue(curFile.path);
				}
			}
		});

		this.addCommand({
			id: "reset-index",
			name: "Reset index",
			callback: () => {
				this.settings.indexMap = [];
				// Don't debounce because user wants us to write immediately
				void this.WriteIndex();
			}
		});

		// This adds a settings tab so the user can configure various aspects of the plugin
		this.addSettingTab(new ScriptureIndexerSettingTab(this.app, this));

		// Update index on file saving if enabled by user
		this.registerEvent(this.app.vault.on("modify", (file) => {
			if (this.settings.enableAutoIndex) {
				this.AddToIndexQueue(file.path);
			}
		}));

		// Automatically cleans up index of dead references on deletion
		this.registerEvent(this.app.vault.on("delete", (file) => {
			if (this.settings.enableAutoIndex) {
				// Remove from queue since deleted
				if (this.indexQueue.has(file.path)) {
					this.indexQueue.get(file.path)!.cancel();
					this.indexQueue.delete(file.path);
				}
				this.AddToDerefQueue(file.path);
			}
		}));

		// Automatically cleans up index of dead references and indexes new ones on rename
		this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
			if (this.settings.enableAutoIndex) {
				// Remove old file path from queue
				if (this.indexQueue.has(oldPath)) {
					this.indexQueue.get(oldPath)!.cancel();
					this.indexQueue.delete(oldPath);
				}
				this.AddToDerefQueue(oldPath);
				this.AddToIndexQueue(file.path);
			}
		}));

		// On quitting try to index on files on queue and save the index and write out to indexfile
		this.registerEvent(this.app.workspace.on("quit", () => {
			this.indexQueue.forEach((queueItem) => {
				queueItem().run();
			});
			void this.WriteIndex();
			void this.saveSettings();
		}));
	}

	onunload() {

	}

	onExternalSettingsChange() {
		// Reload settings to grab the latest saved index
		// Could be different than the previously loaded one if data was synced after plugin was loaded
		// Not doing so could result in the output index file being outdated/desynced
		// Ex: Index loaded from local store
		//     Files are synced including changed notes(foo.md)
		//     Updated index file is synced as well containing references to foo.md
		// 	   Updated index data is synced, but not loaded
		//     A note (bar.md) is saved and indexed
		//     Loaded index data now contains bar.md but not foo.md
		//     Output index file is now missing references to foo.md that should be there
		void this.loadSettings();
	}

	async loadSettings() {
		const loadedSettings = (await this.loadData()) as Partial<ScriptureIndexerSettings> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, loadedSettings);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	// Have a debounced saveSettings to buffer saving the internal index
	// Has a delay timer of 1 second
	// Keeps delaying until no request to save has been received in the past second
	saveSettingsDebounce = debounce(() => this.saveSettings(), 1000, true);

	async IndexAllFiles() {
		let files = this.app.vault.getMarkdownFiles();
		for (let file of files) {
			this.AddToIndexQueue(file.path);
		}
	}

	AddToIndexQueue(filePath: string) {
		// Check if already in queue
		if (this.indexQueue.has(filePath) == false) {
			// Add to queue
			// Contains debounced function to delete the file from the queue and then index the file with the user set timer
			this.indexQueue.set(filePath, debounce(() => {
				this.indexQueue.delete(filePath);
				void this.IndexFile(filePath);
			}, this.settings.autoIndexDelay, true));
		}

		// Call debounced function to (re)queue the indexing
		this.indexQueue.get(filePath)!();
	}

	async IndexFile(filePath: string) {
		// Don't index the index
		if (filePath === this.settings.indexFilePath) { return; }

		// Check if file/directory is in the exclusion list
		// Get path components
		let splitPath = filePath.split("/");
		// Do a top down check if excluded
		for (let i = 0; i < splitPath.length; i++) {
			// Rejoin the path through the current segment
			// Use i+1 since slice is exclusive of the end index, not inclusive
			let testPath = splitPath.slice(0, i + 1).join("/");
			// If path is excluded return without indexing
			if (this.settings.exclusionList.includes(testPath)) { return; }
		}

		let file = this.app.vault.getFileByPath(filePath);
		if (file == null) { return; }
		await this.ScrapeFile(file);
		this.saveSettingsDebounce();
		this.WriteIndexDebounce();
	}

	AddToDerefQueue(filePath: string) {
		// Check if already in queue
		if (this.derefQueue.has(filePath) == false) {
			// Add to queue
			// Contains debounced function to delete the file from the queue and then index the file with 1 second queue timer
			this.derefQueue.set(filePath, debounce(() => {
				this.derefQueue.delete(filePath);
				this.RemoveReferences(filePath);
			}, 1000, true));
		}

		// Call debounced function to (re)queue the indexing
		this.derefQueue.get(filePath)!();
	}

	// Remove references to a file from the index
	// Useful to run when a file is saved in case a references is removed
	// Keeps the index from having dead references
	RemoveReferences(file: string) {
		removeReferences(this.settings.indexMap, file);
		this.saveSettingsDebounce();
		this.WriteIndexDebounce();
	}

	async ScrapeFile(file: TFile) {
		if (file.path === this.settings.indexFilePath) { return; }
		this.RemoveReferences(file.path);
		let contents = await this.app.vault.cachedRead(file);
		const references = scrapeReferences(contents, this.settings.chapVerseDelimter);
		for (const reference of references) {
			addRef(this.settings.indexMap, reference.book, reference.chapter, reference.verse, file.path);
		}
	}

	async WriteIndex() {
		// Get vault for quick access
		let vault = this.app.vault;
		// Check if indexFile and any folders on the path exist; If not create them
		if (vault.getFileByPath(this.settings.indexFilePath) == null) {
			let splitPath = this.settings.indexFilePath.split("/");
			let curPath = "";
			for (let i = 0; i < splitPath.length - 1; i++) {
				curPath += splitPath[i] ?? "";
				if (vault.getFolderByPath(curPath) == null) {
					await vault.createFolder(curPath);
				}
				curPath += "/";
			}
			await vault.create(this.settings.indexFilePath, "");
		}

		// Get indexFile for quick access
		let indexFile = vault.getFileByPath(this.settings.indexFilePath)!;

		// Overwrite indexFile with new contents
		await vault.process(indexFile, () => { return renderIndex(this.settings.indexMap); });
	}

	// Debounce the writeIndex function to batch saving the index
	// Buffers for 1 second until no more write calls are made
	WriteIndexDebounce = debounce(() => this.WriteIndex(), 1000, true);
}

class ScriptureIndexerSettingTab extends PluginSettingTab {
	plugin: ScriptureIndexer;

	constructor(app: App, plugin: ScriptureIndexer) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;

		containerEl.empty();

		new Setting(containerEl)
			.setName("Index file path")
			.setDesc("The where the index file will be located.")
			.addText((text) => text
				.setValue(this.plugin.settings.indexFilePath)
				.onChange(async (value) => {
					this.plugin.settings.indexFilePath = normalizePath(value);
					await this.plugin.saveSettings();
				}));

		class ResetIndexModal extends Modal {
			constructor(app: App, plugin: ScriptureIndexer) {
				super(app);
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
								plugin.settings.indexMap = [];
								await plugin.WriteIndex();
								await plugin.saveSettings();
								if (plugin.settings.enableAutoIndex) void plugin.IndexAllFiles();
								this.close();
							})
					);
			}
		}

		new Setting(containerEl)
			.setName("Chapter and verse delimiter")
			.setDesc("The character that you use to seperate chapters and verses")
			.addDropdown((dropdown) => dropdown
				.addOption(":", ":")
				.addOption("#", "#")
				.addOption(".", ".")
				.setValue(this.plugin.settings.chapVerseDelimter)
				.onChange(async (val) => {
					this.plugin.settings.chapVerseDelimter = val;
					await this.plugin.saveSettings();
					new ResetIndexModal(this.app, this.plugin).open();
				}));

		new Setting(containerEl)
			.setName("Enable automatic indexing")
			.setDesc("Update the index when files are saved, renamed, moved, or deleted")
			.addToggle((toggle) => toggle
				.setValue(this.plugin.settings.enableAutoIndex)
				.onChange(async (val) => {
					this.plugin.settings.enableAutoIndex = val;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Automatic indexing delay")
			.setDesc("How long to wait after editing a file before indexing")
			.addDropdown((dropdown) => dropdown
				.addOption("0", "0 Seconds")
				.addOption("1000", "1 Second")
				.addOption("2000", "2 Seconds")
				.addOption("3000", "3 Seconds")
				.addOption("4000", "4 Seconds")
				.addOption("5000", "5 Seconds")
				.setValue(this.plugin.settings.autoIndexDelay.toString())
				.onChange(async (val) => {
					this.plugin.settings.autoIndexDelay = Number(val);
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Paths to exclude from indexing")
			.setDesc("Files and/or folders to exclude from automatic indexing")
			.addButton((btn) => btn
				.setButtonText("Add item")
				.onClick(async () => {
					this.plugin.settings.exclusionList.push("");
					await this.plugin.saveSettings();
					this.display();
				})
			);

		// Could probably do a for loop with an index instead
		let i = 0;
		// For each item on the ExclusionList create a settings entry for it
		this.plugin.settings.exclusionList.forEach((listItem) => {
			// Save the index as a const for use in the callbacks
			const listIndex = i;
			// Create a div for the text entry and delete button
			const listDiv = containerEl.createDiv({ cls: "scripture-indexer-exclusion-row" });

			// Add the text entry
			const filepathinput = new TextComponent(listDiv)
				.setValue(listItem)
				.onChange(async (val) => {
					this.plugin.settings.exclusionList[listIndex] = val;
					await this.plugin.saveSettings();
				});
			filepathinput.inputEl.addClass("scripture-indexer-exclusion-input");

			// Add the delete button
			const removeButton = new ButtonComponent(listDiv)
				.setButtonText("X")
				.onClick(async () => {
					// Splice by index rather than by value so duplicate entries
					// don't cause the wrong row to be removed
					this.plugin.settings.exclusionList.splice(listIndex, 1);
					await this.plugin.saveSettings();
					this.display();
				});
			removeButton.buttonEl.addClass("scripture-indexer-exclusion-delete");
			i++;
		});
	}
}