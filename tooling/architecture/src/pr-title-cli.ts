import { titleForCommitlint } from "./governance";

/**
 * Prints the pull request title that commitlint should check (see `titleForCommitlint`).
 * CI pipes it into commitlint; PR_TITLE and PR_AUTHOR arrive through env, never interpolated.
 */
process.stdout.write(`${titleForCommitlint(process.env.PR_TITLE ?? "", process.env.PR_AUTHOR)}\n`);
