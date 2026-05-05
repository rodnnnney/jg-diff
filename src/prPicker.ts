import * as vscode from 'vscode';
import { exec } from './utils';

/** PR metadata from `gh pr list`. */
export interface PullRequest {
    number: number;
    title: string;
    author: { login: string };
    headRefName: string;
    baseRefName: string;
    url: string;
    additions: number;
    deletions: number;
    changedFiles: number;
}

/** A file changed in a PR. */
export interface ChangedFile {
    path: string;
    additions: number;
    deletions: number;
}

/** Fetch open PRs via `gh pr list`. */
export async function fetchOpenPRs(): Promise<PullRequest[]> {
    const json = await exec(
        'gh pr list --state open --json number,title,author,headRefName,baseRefName,url,additions,deletions,changedFiles --limit 30'
    );
    return JSON.parse(json) as PullRequest[];
}

/** Fetch changed files for a PR via `gh pr view`. */
export async function fetchChangedFiles(prNumber: number): Promise<ChangedFile[]> {
    const json = await exec(
        `gh pr view ${prNumber} --json files`
    );
    const parsed = JSON.parse(json) as { files: ChangedFile[] };
    return parsed.files;
}

/** Present a QuickPick of open PRs and return the selection. */
export async function pickPR(): Promise<PullRequest | undefined> {
    const prs = await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: 'Fetching open pull requests...',
            cancellable: false,
        },
        () => fetchOpenPRs()
    );

    if (prs.length === 0) {
        vscode.window.showInformationMessage('No open pull requests found in this repository.');
        return undefined;
    }

    const items: (vscode.QuickPickItem & { pr: PullRequest })[] = prs.map((pr) => ({
        label: `#${pr.number} ${pr.title}`,
        description: `by ${pr.author.login}`,
        detail: `${pr.headRefName} → ${pr.baseRefName}  |  +${pr.additions} -${pr.deletions}  |  ${pr.changedFiles} files`,
        pr,
    }));

    const selected = await vscode.window.showQuickPick(items, {
        placeHolder: 'Select a pull request to review',
        matchOnDescription: true,
        matchOnDetail: true,
    });

    return selected?.pr;
}

/** Fetch the PR's head and base refs so `git show` can resolve them. */
export async function fetchPRBranch(pr: PullRequest): Promise<void> {
    try {
        await exec(`git fetch origin ${pr.headRefName}`);
    } catch {
        // Fallback for forks: fetch by PR number
        await exec(`git fetch origin pull/${pr.number}/head:pr-${pr.number}`);
    }
    try {
        await exec(`git fetch origin ${pr.baseRefName}`);
    } catch {
        // Non-fatal: base ref may already be available locally
    }
}
