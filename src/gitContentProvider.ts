import * as vscode from 'vscode';
import { exec } from './utils';

/**
 * Serves file contents from arbitrary git refs via `git show`.
 * URI query encodes `{ ref, filePath }` as JSON.
 */
export class GitContentProvider implements vscode.TextDocumentContentProvider {
    private _onDidChange = new vscode.EventEmitter<vscode.Uri>();
    readonly onDidChange = this._onDidChange.event;

    private cache = new Map<string, string>();

    async provideTextDocumentContent(uri: vscode.Uri): Promise<string> {
        const key = uri.toString();
        const cached = this.cache.get(key);
        if (cached !== undefined) {
            return cached;
        }

        const { ref, filePath } = JSON.parse(uri.query) as { ref: string; filePath: string };

        try {
            const content = await exec(`git show "${ref}:${filePath}"`);
            this.cache.set(key, content);
            return content;
        } catch {
            // File doesn't exist at this ref (new or deleted file)
            this.cache.set(key, '');
            return '';
        }
    }

    /** Clear cached file contents. */
    clearCache(): void {
        this.cache.clear();
    }

    /** Build a URI for a file at a given git ref. */
    static buildUri(ref: string, filePath: string): vscode.Uri {
        return vscode.Uri.from({
            scheme: 'jg-diff',
            path: filePath,
            query: JSON.stringify({ ref, filePath }),
            fragment: ref,
        });
    }
}
