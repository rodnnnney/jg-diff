import * as vscode from 'vscode';
import * as cp from 'child_process';

/** Executes a shell command in the workspace root and returns stdout. */
export function exec(command: string, cwd?: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const workspaceFolder = cwd ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceFolder) {
            reject(new Error('No workspace folder open. Please open a Git repository.'));
            return;
        }
        cp.exec(command, { cwd: workspaceFolder, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
            if (err) {
                reject(new Error(`Command failed: ${command}\n${stderr || err.message}`));
                return;
            }
            resolve(stdout);
        });
    });
}

/** Returns the git repository root for the current workspace. */
export async function getGitRoot(): Promise<string> {
    const root = await exec('git rev-parse --show-toplevel');
    return root.trim();
}

/** Returns the currently checked-out branch name, or undefined if detached HEAD. */
export async function getCurrentBranch(): Promise<string | undefined> {
    try {
        const branch = await exec('git rev-parse --abbrev-ref HEAD');
        const name = branch.trim();
        return name === 'HEAD' ? undefined : name;
    } catch {
        return undefined;
    }
}
