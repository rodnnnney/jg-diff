import * as vscode from 'vscode';
import { GitContentProvider } from './gitContentProvider';
import { ChangedFilesTreeProvider } from './changedFilesTree';
import { pickPR, fetchPRBranch } from './prPicker';

export function activate(context: vscode.ExtensionContext) {
    const contentProvider = new GitContentProvider();
    context.subscriptions.push(
        vscode.workspace.registerTextDocumentContentProvider('jg-diff', contentProvider)
    );

    const treeProvider = new ChangedFilesTreeProvider(contentProvider);
    const treeView = vscode.window.createTreeView('jgDiffChangedFiles', {
        treeDataProvider: treeProvider,
        showCollapseAll: false,
    });
    context.subscriptions.push(treeView);

    context.subscriptions.push(
        vscode.commands.registerCommand('jgDiff.selectPR', async () => {
            try {
                const pr = await pickPR();
                if (!pr) {
                    return;
                }

                await vscode.window.withProgress(
                    {
                        location: vscode.ProgressLocation.Notification,
                        title: `Fetching branches for PR #${pr.number}...`,
                        cancellable: false,
                    },
                    () => fetchPRBranch(pr)
                );

                await treeProvider.setPR(pr);

                treeView.title = `PR #${pr.number}`;
                treeView.description = pr.title;

                vscode.window.showInformationMessage(
                    `Reviewing PR #${pr.number}: ${pr.title}`
                );
            } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : String(err);
                if (msg.includes('gh: command not found') || msg.includes('not found')) {
                    vscode.window.showErrorMessage(
                        'GitHub CLI (gh) is required. Install it from https://cli.github.com/'
                    );
                } else {
                    vscode.window.showErrorMessage(`Failed to load PR: ${msg}`);
                }
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('jgDiff.refreshPR', async () => {
            try {
                await treeProvider.refresh();
            } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : String(err);
                vscode.window.showErrorMessage(`Failed to refresh: ${msg}`);
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('jgDiff.closePR', () => {
            treeProvider.clear();
            treeView.title = 'Changed Files';
            treeView.description = undefined;
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('jgDiff.openFileDiff', (item) => {
            treeProvider.openDiff(item);
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('jgDiff.openFile', (item) => {
            treeProvider.openFile(item);
        })
    );

}

export function deactivate() {}
