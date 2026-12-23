import { App, SuggestModal, type TFile } from "obsidian";

/** A vault path offered by the picker: a file or a folder. */
export interface PathSuggestion {
	path: string;
	isFolder: boolean;
}

/** Options for {@link PathSuggestModal}. */
export interface PathPickerOptions {
	/** Suggest folders in addition to files. */
	allowFolders: boolean;
	/** Only suggest files for which this returns truthy. */
	fileFilter?: (file: TFile) => boolean;
}

// Upper bound on the suggestions shown while browsing a large vault.
const MAX_SUGGESTIONS = 30;

/**
 * A vault path picker: type to narrow the suggestions, choose one to pick it.
 * Backs the Browse buttons in the settings tab (index file path, exclusion
 * list rows).
 */
export class PathSuggestModal extends SuggestModal<PathSuggestion> {
	options: PathPickerOptions;

	onPick: (path: string) => void;

	constructor(app: App, options: PathPickerOptions, onPick: (path: string) => void) {
		super(app);
		this.options = options;
		this.onPick = onPick;
		this.limit = MAX_SUGGESTIONS;
		this.setTitle(options.allowFolders ? "Select a file or folder" : "Select a file");
		this.setPlaceholder(options.allowFolders ? "Search files and folders" : "Search files");
		this.emptyStateText = "No matching paths.";
	}

	getSuggestions(query: string): PathSuggestion[] {
		const q = query.trim().toLowerCase();
		const matches = (path: string) => q === "" || path.toLowerCase().includes(q);
		const suggestions: PathSuggestion[] = [];
		// Folders first: they are the coarser targets, and a folder-heavy vault
		// would otherwise bury them behind files on an empty query
		if (this.options.allowFolders) {
			for (const folder of this.app.vault.getAllFolders(false)) {
				if (matches(folder.path)) {
					suggestions.push({ path: folder.path, isFolder: true });
				}
			}
		}
		for (const file of this.app.vault.getFiles()) {
			if (this.options.fileFilter && !this.options.fileFilter(file)) {
				continue;
			}
			if (matches(file.path)) {
				suggestions.push({ path: file.path, isFolder: false });
			}
		}
		return suggestions.slice(0, MAX_SUGGESTIONS);
	}

	renderSuggestion(value: PathSuggestion, el: HTMLElement): void {
		el.setText(value.path);
	}

	onChooseSuggestion(value: PathSuggestion): void {
		this.onPick(value.path);
		this.close();
	}
}
