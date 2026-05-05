import * as vscode from 'vscode';
import * as path from 'path';
import { PullRequest, ChangedFile, fetchChangedFiles } from './prPicker';
import { GitContentProvider } from './gitContentProvider';
import { getCurrentBranch, getGitRoot } from './utils';

/** Tree item for a single changed file. */
export class ChangedFileItem extends vscode.TreeItem {
    constructor(
        public readonly file: ChangedFile,
        public readonly pr: PullRequest
    ) {
        super(path.basename(file.path), vscode.TreeItemCollapsibleState.None);

        this.description = path.dirname(file.path) === '.' ? '' : path.dirname(file.path);
        this.tooltip = `${file.path}  (+${file.additions} -${file.deletions})`;
        this.resourceUri = vscode.Uri.file(file.path);
        this.iconPath = vscode.ThemeIcon.File;
        this.contextValue = 'changedFile';

        this.command = {
            command: 'jgDiff.openFileDiff',
            title: 'Open Diff',
            arguments: [this],
        };
    }
}

/** Sidebar tree listing all changed files in the active PR. */
export class ChangedFilesTreeProvider implements vscode.TreeDataProvider<ChangedFileItem> {
    private _onDidChangeTreeData = new vscode.EventEmitter<ChangedFileItem | undefined | void>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    private pr: PullRequest | undefined;
    private files: ChangedFile[] = [];

    constructor(private contentProvider: GitContentProvider) {}

    /** Set the active PR and refresh the tree. */
    async setPR(pr: PullRequest): Promise<void> {
        this.pr = pr;
        this.contentProvider.clearCache();

        this.files = await vscode.window.withProgress(
            {
                location: vscode.ProgressLocation.Notification,
                title: `Loading files for PR #${pr.number}...`,
                cancellable: false,
            },
            () => fetchChangedFiles(pr.number)
        );

        this.files.sort((a, b) => a.path.localeCompare(b.path));

        vscode.commands.executeCommand('setContext', 'jgDiff.prActive', true);
        this._onDidChangeTreeData.fire();
    }

    /** Re-fetch changed files for the current PR. */
    async refresh(): Promise<void> {
        if (this.pr) {
            await this.setPR(this.pr);
        }
    }

    /** Close the active PR review. */
    clear(): void {
        this.pr = undefined;
        this.files = [];
        this.contentProvider.clearCache();
        vscode.commands.executeCommand('setContext', 'jgDiff.prActive', false);
        this._onDidChangeTreeData.fire();
    }


    getTreeItem(element: ChangedFileItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: ChangedFileItem): ChangedFileItem[] {
        if (element || !this.pr) {
            return [];
        }
        return this.files.map((f) => new ChangedFileItem(f, this.pr!));
    }

    /**
     * Open a diff for the given file. If the PR branch is checked out,
     * the right side is the real workspace file (editable). Otherwise
     * it uses the virtual git ref content (read-only).
     */
    async openDiff(item: ChangedFileItem): Promise<void> {
        const pr = item.pr;
        const filePath = item.file.path;

        const baseRef = `origin/${pr.baseRefName}`;
        const headRef = `origin/${pr.headRefName}`;

        const baseUri = GitContentProvider.buildUri(baseRef, filePath);

        const currentBranch = await getCurrentBranch();
        let headUri: vscode.Uri;
        let titleSuffix: string;

        if (currentBranch === pr.headRefName) {
            const gitRoot = await getGitRoot();
            headUri = vscode.Uri.file(path.join(gitRoot, filePath));
            titleSuffix = 'editable';
        } else {
            headUri = GitContentProvider.buildUri(headRef, filePath);
            titleSuffix = 'read-only';
        }

        const title = `${filePath} (${pr.baseRefName} ↔ PR #${pr.number}) [${titleSuffix}]`;

        vscode.commands.executeCommand('vscode.diff', baseUri, headUri, title);
    }

    /** Open the file directly in the editor (outside of diff view). */
    async openFile(item: ChangedFileItem): Promise<void> {
        const gitRoot = await getGitRoot();
        const absolutePath = path.join(gitRoot, item.file.path);
        const uri = vscode.Uri.file(absolutePath);
        await vscode.commands.executeCommand('vscode.open', uri);
    }
}
