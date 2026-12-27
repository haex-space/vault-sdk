import type { HaexVaultSdk } from "../client";
import { FILESYSTEM_COMMANDS } from "../commands";
import { arrayBufferToBase64, base64ToArrayBuffer } from "../crypto/vaultKey";

export interface SaveFileOptions {
  /**
   * The default filename to suggest
   */
  defaultPath?: string;

  /**
   * The title of the save dialog
   */
  title?: string;

  /**
   * File filters for the dialog
   */
  filters?: Array<{
    name: string;
    extensions: string[];
  }>;
}

export interface SaveFileResult {
  /**
   * The path where the file was saved
   */
  path: string;

  /**
   * Whether the operation was successful
   */
  success: boolean;
}

export interface SaveFilesItem {
  /** Name of the file; folders in it are dropped, a taken name gets " (2)" */
  fileName: string;
  data: Uint8Array;
}

export interface SaveFilesOptions {
  /** The title of the folder dialog */
  title?: string;
}

export interface SaveFilesResult {
  /** The folder the user chose */
  folder: string;
  saved: Array<{ fileName: string; path: string }>;
  /** Files that could not be written; the others were saved */
  failed: Array<{ fileName: string; error: string }>;
}

export interface OpenFileOptions {
  /**
   * The filename; its ending may be missing when `mimeType` names a type the host can show
   */
  fileName: string;

  /**
   * The type of the file; the host takes the ending from it when the name has none.
   * A `.pkpass` is offered to Wallet.
   */
  mimeType?: string;
}

export interface OpenFileResult {
  /**
   * Whether the operation was successful
   */
  success: boolean;
}

export interface ShowImageOptions {
  /**
   * The data URL of the image (base64 encoded)
   */
  dataUrl: string;
}

export interface ShowImageResult {
  /**
   * Whether the operation was successful
   */
  success: boolean;
}

// ============================================================================
// Generic Filesystem Types (Phase 2)
// ============================================================================

/**
 * File/directory metadata
 */
export interface FileStat {
  /** File size in bytes */
  size: number;
  /** True if this is a file */
  isFile: boolean;
  /** True if this is a directory */
  isDirectory: boolean;
  /** True if this is a symbolic link */
  isSymlink: boolean;
  /** Last modified time (Unix timestamp in milliseconds) */
  modified?: number;
  /** Created time (Unix timestamp in milliseconds) */
  created?: number;
  /** Whether the file is read-only */
  readonly: boolean;
}

/**
 * Directory entry
 */
export interface DirEntry {
  /** Entry name (not full path) */
  name: string;
  /** Full path */
  path: string;
  /** True if this is a file */
  isFile: boolean;
  /** True if this is a directory */
  isDirectory: boolean;
  /** File size in bytes (0 for directories) */
  size: number;
  /** Last modified time (Unix timestamp in milliseconds) */
  modified?: number;
}

/**
 * Options for selecting a folder
 */
export interface SelectFolderOptions {
  /** Dialog title */
  title?: string;
  /** Default path to open */
  defaultPath?: string;
}

/**
 * Options for selecting files
 */
export interface SelectFileOptions {
  /** Dialog title */
  title?: string;
  /** Default path to open */
  defaultPath?: string;
  /** File filters (name -> extensions) */
  filters?: Array<[string, string[]]>;
  /** Allow multiple file selection */
  multiple?: boolean;
}

/**
 * Well-known system directory identifiers.
 * Resolved to platform-specific paths by haex-vault via Tauri's PathResolver.
 */
export enum KnownPath {
  Home = "home",
  Pictures = "pictures",
  Downloads = "downloads",
  Documents = "documents",
  Desktop = "desktop",
  Videos = "videos",
}

/**
 * Map of known path names to their resolved absolute paths.
 * Not all paths may be available on every platform.
 */
export type KnownPaths = Partial<Record<KnownPath, string>>;

/** A file opened for reading in parts */
export interface FileStream {
  /** Names the stream to `closeStream` */
  streamId: string;
  /** For the frame's own `fetch` and media elements only */
  url: string;
  /** Size in bytes, read from the open file */
  size: number;
  mimeType: string;
}

export class FilesystemAPI {
  constructor(private client: HaexVaultSdk) {}

  /**
   * Opens a save file dialog and saves the provided data to the selected location.
   * Waits for the user without the request timeout.
   * @param data The file data as Uint8Array
   * @param options Options for the save dialog
   * @returns The path where the file was saved, or null if cancelled
   */
  async saveFileAsync(
    data: Uint8Array,
    options: SaveFileOptions = {}
  ): Promise<SaveFileResult | null> {
    const result = await this.client.request<SaveFileResult | null>(
      FILESYSTEM_COMMANDS.saveFile,
      {
        data: Array.from(data), // Convert Uint8Array to regular array for postMessage
        defaultPath: options.defaultPath,
        title: options.title,
        filters: options.filters,
      },
      { timeout: null },
    );

    return result;
  }

  /**
   * Lets the user choose one folder and saves every file into it under its own name (numbered
   * when the name is taken, existing files are never overwritten). Nothing is packed.
   * Waits for the user without the request timeout.
   * Not available where there is no folder dialog (Android, iOS).
   * @returns what was saved, or null if cancelled
   */
  async saveFilesAsync(
    files: SaveFilesItem[],
    options: SaveFilesOptions = {}
  ): Promise<SaveFilesResult | null> {
    return this.client.request<SaveFilesResult | null>(
      FILESYSTEM_COMMANDS.saveFiles,
      {
        files: files.map((file) => ({
          fileName: file.fileName,
          data: arrayBufferToBase64(file.data),
        })),
        title: options.title,
      },
      { timeout: null },
    );
  }

  /**
   * Opens a file with the system's default viewer
   * @param data The file data as Uint8Array
   * @param options Options for opening the file
   * @returns The result of the operation
   */
  async openFileAsync(
    data: Uint8Array,
    options: OpenFileOptions
  ): Promise<OpenFileResult> {
    const result = await this.client.request<OpenFileResult>(
      FILESYSTEM_COMMANDS.openFile,
      {
        data: Array.from(data), // Convert Uint8Array to regular array for postMessage
        fileName: options.fileName,
        mimeType: options.mimeType,
      }
    );

    return result;
  }

  /**
   * Shows an image using a data URL (safe, read-only viewing)
   * This is safe to use without special permissions as it only displays images
   * and doesn't execute any code or open files with external applications
   * @param options Options containing the data URL
   * @returns The result of the operation
   */
  async showImageAsync(
    options: ShowImageOptions
  ): Promise<ShowImageResult> {
    const result = await this.client.request<ShowImageResult>(
      FILESYSTEM_COMMANDS.showImage,
      {
        dataUrl: options.dataUrl,
      }
    );

    return result;
  }

  // ==========================================================================
  // Generic Filesystem Operations (Phase 2)
  // ==========================================================================

  /**
   * Read file contents
   * @param path Absolute path to the file
   * @returns File contents as Uint8Array
   */
  async readFile(path: string): Promise<Uint8Array> {
    const base64 = await this.client.request<string>(
      FILESYSTEM_COMMANDS.readFile,
      { path }
    );
    return base64ToArrayBuffer(base64);
  }

  /**
   * Write file contents
   * @param path Absolute path to the file
   * @param data File contents as Uint8Array
   */
  async writeFile(path: string, data: Uint8Array): Promise<void> {
    const base64 = arrayBufferToBase64(data);
    await this.client.request(
      FILESYSTEM_COMMANDS.writeFile,
      { path, data: base64 }
    );
  }

  /**
   * Read directory contents
   * @param path Absolute path to the directory
   * @returns Array of directory entries
   */
  async readDir(path: string): Promise<DirEntry[]> {
    return this.client.request<DirEntry[]>(
      FILESYSTEM_COMMANDS.readDir,
      { path }
    );
  }

  /**
   * Create a directory (and parent directories if needed)
   * @param path Absolute path to create
   */
  async mkdir(path: string): Promise<void> {
    await this.client.request(
      FILESYSTEM_COMMANDS.mkdir,
      { path }
    );
  }

  /**
   * Remove a file or directory
   * @param path Absolute path to remove
   * @param recursive If true, remove directories recursively
   */
  async remove(path: string, recursive = false): Promise<void> {
    await this.client.request(
      FILESYSTEM_COMMANDS.remove,
      { path, recursive }
    );
  }

  /**
   * Check if a path exists
   * @param path Absolute path to check
   * @returns True if the path exists
   */
  async exists(path: string): Promise<boolean> {
    return this.client.request<boolean>(
      FILESYSTEM_COMMANDS.exists,
      { path }
    );
  }

  /**
   * Get file/directory metadata
   * @param path Absolute path
   * @returns File metadata
   */
  async stat(path: string): Promise<FileStat> {
    return this.client.request<FileStat>(
      FILESYSTEM_COMMANDS.stat,
      { path }
    );
  }

  /**
   * Open a folder selection dialog; waits for the user without the request timeout
   * @param options Dialog options
   * @returns Selected folder path, or null if cancelled
   */
  async selectFolder(options: SelectFolderOptions = {}): Promise<string | null> {
    return this.client.request<string | null, SelectFolderOptions>(
      FILESYSTEM_COMMANDS.selectFolder,
      options,
      { timeout: null },
    );
  }

  /**
   * Open a file selection dialog; waits for the user without the request timeout
   * @param options Dialog options
   * @returns Selected file paths, or null if cancelled
   */
  async selectFile(options: SelectFileOptions = {}): Promise<string[] | null> {
    return this.client.request<string[] | null, SelectFileOptions>(
      FILESYSTEM_COMMANDS.selectFile,
      options,
      { timeout: null },
    );
  }

  /**
   * Rename/move a file or directory
   * @param from Source path
   * @param to Destination path
   */
  async rename(from: string, to: string): Promise<void> {
    await this.client.request(
      FILESYSTEM_COMMANDS.rename,
      { from, to }
    );
  }

  /**
   * Copy a file
   * @param from Source path
   * @param to Destination path
   */
  async copy(from: string, to: string): Promise<void> {
    await this.client.request(
      FILESYSTEM_COMMANDS.copy,
      { from, to }
    );
  }

  // ==========================================================================
  // Streams (files too big for readFile)
  // ==========================================================================

  /**
   * Open a file for reading in parts. Needs the same permission as `readFile`.
   * Read `url` with `fetch`, then end the stream with `closeStream`.
   * @param path Absolute path (a chosen document cannot be streamed yet)
   */
  async openStream(path: string): Promise<FileStream> {
    return this.client.request<FileStream>(FILESYSTEM_COMMANDS.openStream, { path });
  }

  /**
   * End a stream. A stream that already ended is reported as not found.
   * @param streamId From `openStream`
   */
  async closeStream(streamId: string): Promise<void> {
    await this.client.request(FILESYSTEM_COMMANDS.closeStream, { streamId });
  }

  // ==========================================================================
  // Known Paths (System Directories)
  // ==========================================================================

  /**
   * Get well-known system directory paths (home, pictures, downloads, etc.)
   * These paths are resolved via Tauri's PathResolver and are platform-aware.
   * @returns Map of known path names to their absolute paths
   */
  async knownPaths(): Promise<KnownPaths> {
    return this.client.request<KnownPaths>(
      FILESYSTEM_COMMANDS.knownPaths
    );
  }

  // ==========================================================================
  // File Watcher Operations
  // ==========================================================================

  /**
   * Start watching a directory for file changes
   * When files change, the "filesync:file-changed" event is emitted
   * @param ruleId Unique identifier for this watch (e.g., sync rule ID)
   * @param path Absolute path to the directory to watch
   */
  async watch(ruleId: string, path: string): Promise<void> {
    await this.client.request(
      FILESYSTEM_COMMANDS.watch,
      { ruleId, path }
    );
  }

  /**
   * Stop watching a directory
   * @param ruleId The rule ID that was used when starting the watch
   */
  async unwatch(ruleId: string): Promise<void> {
    await this.client.request(
      FILESYSTEM_COMMANDS.unwatch,
      { ruleId }
    );
  }

  /**
   * Check if a directory is currently being watched
   * @param ruleId The rule ID to check
   * @returns True if the directory is being watched
   */
  async isWatching(ruleId: string): Promise<boolean> {
    return this.client.request<boolean>(
      FILESYSTEM_COMMANDS.isWatching,
      { ruleId }
    );
  }
}
