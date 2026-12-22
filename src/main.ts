import { App, debounce, Debouncer, MarkdownView, Modal, normalizePath, Plugin, PluginSettingTab, Setting, TFile, type SettingDefinitionItem, type SettingGroupItem } from "obsidian";

import { addRef, removeReferences, sanitizeIndexMap, type ScriptureIndexMap } from "./index";
import { renderIndex } from "./renderer";
import { scrapeReferences } from "./scraper";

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

const DEFAULT_SETTINGS: ScriptureIndexerSettings = {
	indexFilePath: "Index.md",
	indexMap: [],
	enableAutoIndex: true,
	autoIndexDelay: 3000,
	chapVerseDelimter: ":",
	exclusionList: [],
	indexReadingView: true,
	showFullPathInIndex: false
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

		// Keep the index file in reading view. "file-open" catches opening the
		// index; "active-leaf-change" also covers focusing the same file in
		// another tab, which fires no "file-open"; and "layout-change" fires
		// once an in-flight open or deferred-tab load has finished, catching
		// views that were not ready when the other events ran. Views may
		// still be loading when these fire, so enforcement is also re-run on
		// a short debounce.
		this.registerEvent(this.app.workspace.on("file-open", (file) => {
			if (file?.path === this.settings.indexFilePath) {
				this.RequestIndexReadingViewEnforcement();
			}
		}));
		this.registerEvent(this.app.workspace.on("active-leaf-change", () => {
			this.RequestIndexReadingViewEnforcement();
		}));
		this.registerEvent(this.app.workspace.on("layout-change", () => {
			this.RequestIndexReadingViewEnforcement();
		}));

		// On quitting, flush the queued indexing/dereferencing and write the
		// index and settings. Registering the writes as quit tasks lets
		// Obsidian wait for them before the app exits.
		this.registerEvent(this.app.workspace.on("quit", (tasks) => {
			this.indexQueue.forEach((queueItem) => {
				queueItem().run();
			});
			this.derefQueue.forEach((queueItem) => {
				queueItem().run();
			});
			tasks.add(() => this.WriteIndex());
			tasks.add(() => this.saveSettings());
		}));

		// If the index file is already open when the plugin loads, keep it in reading view
		this.RequestIndexReadingViewEnforcement();
	}

	onunload() {
		// Flush pending debounced work instead of letting its timers fire after
		// unload: force queued indexing/dereferencing to run now, then flush
		// the pending settings/index writes. Indexing is async and may complete
		// after this hook returns - the vault stays alive, so the work finishes
		// on its own and no timer fires post-unload.
		for (const queueItem of this.indexQueue.values()) {
			queueItem.run();
		}
		for (const queueItem of this.derefQueue.values()) {
			queueItem.run();
		}
		void this.saveSettingsDebounce.run();
		void this.WriteIndexDebounce.run();
		void this.enforceIndexReadingViewDebounce.run();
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
		// Drop index entries the scraper could never produce (corrupt or outdated
		// persisted data) before anything walks the index; dirty levels are
		// rebuilt, so take the sanitized map back
		this.settings.indexMap = sanitizeIndexMap(this.settings.indexMap);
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
		await vault.process(indexFile, () => { return renderIndex(this.settings.indexMap, this.settings.showFullPathInIndex); });
		// Keep an already-open index view in reading view after the update
		this.RequestIndexReadingViewEnforcement();
	}

	// Debounce the writeIndex function to batch saving the index
	// Buffers for 1 second until no more write calls are made
	WriteIndexDebounce = debounce(() => this.WriteIndex(), 1000, true);

	// Keep the index file in reading view wherever it is open. Uses only
	// public API and mirrors Obsidian's own view-mode toggle: read the
	// leaf's view state, set the mode to "preview" (reading view), and
	// write it back with setViewState. Deferred background leaves are
	// skipped on purpose - setViewState would fully load them just to
	// switch the mode - they are handled when the user opens them.
	async ForceIndexReadingView(): Promise<void> {
		if (!this.settings.indexReadingView) { return; }
		const indexPath = this.settings.indexFilePath;
		const switches: Array<Promise<void>> = [];
		this.app.workspace.iterateAllLeaves((leaf) => {
			const view = leaf.view;
			if (!(view instanceof MarkdownView)) { return; }
			if (view.file?.path !== indexPath) { return; }
			// "preview" is Obsidian's reading view mode
			if (view.getMode() === "preview") { return; }
			const viewState = leaf.getViewState();
			if (viewState.state == null) { return; }
			viewState.state.mode = "preview";
			// No `active` flag - never steal focus from the user's current tab
			switches.push(leaf.setViewState(viewState).catch(() => {
				// Switch failed; leave the view in its current mode
			}));
		});
		await Promise.all(switches);
	}

	// Request reading-view enforcement: run it now, and re-run it shortly
	// after in case views were still loading when the request came in
	// (e.g., a file that is still opening)
	RequestIndexReadingViewEnforcement(): void {
		void this.ForceIndexReadingView();
		this.enforceIndexReadingViewDebounce();
	}

	// Debounced re-check of the reading-view enforcement; buffers for 250ms
	enforceIndexReadingViewDebounce = debounce(() => void this.ForceIndexReadingView(), 250, true);
}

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

class ScriptureIndexerSettingTab extends PluginSettingTab {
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
				// The new delimiter invalidates the stored index - offer to reset/reindex
				new ResetIndexModal(this.app, this.plugin).open();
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