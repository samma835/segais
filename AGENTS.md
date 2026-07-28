# AGENTS.md

Project-level instructions for coding agents working in this repository.

## Working Style

- Think before coding. State assumptions and ask when the requested behavior is ambiguous.
- Prefer the minimum code that solves the requested problem.
- Keep changes surgical. Touch only files that are needed for the current request.
- Match the repository's existing style and conventions as they emerge.
- Do not refactor, reformat, or clean up unrelated code without an explicit request.

## Verification

- Define a concrete success check before finishing a change.
- Run the narrowest useful verification for the change.
- For documentation-only changes, `git diff --check` is usually sufficient.
- If verification cannot be run, explain why in the final response.

## Git Workflow

- After completing and verifying requested code or documentation changes, commit the changes directly.
- Use a concise commit message that describes the requested change.
- Stage only files related to the current request.
- Do not include unrelated existing working-tree changes in the commit.
- If the user explicitly asks not to commit, follow that instruction for the current task.
- When shipping user-visible features or fixes, check whether CHANGELOG.md should be updated in the same commit.

## Product Direction

- This repository is intended to become a Node.js document hosting service.
- Keep the initial implementation focused on Git-backed document hosting, Markdown preview with Mermaid support, static HTML preview, and backend account/permission management.
- Avoid speculative features until the core service is working and verified.
