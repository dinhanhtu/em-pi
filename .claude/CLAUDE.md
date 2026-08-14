# em-pi Claude Code configuration

## Skill trigger table

Phrases in the left column route to the skill in the right column.
Format: `| phrase | skill-name |`

| open dashboard | aiw-start |
| start workspace | aiw-start |
| launch ai workspace | aiw-start |
| run gitnexus | gitnexus-cli |
| analyze repo with gitnexus | gitnexus-cli |
| index codebase gitnexus | gitnexus-cli |
| debug this bug | gitnexus-debugging |
| trace this error | gitnexus-debugging |
| why is this failing | gitnexus-debugging |
| how does this work | gitnexus-exploring |
| explain this code | gitnexus-exploring |
| show me the architecture | gitnexus-exploring |
| how do I use gitnexus | gitnexus-guide |
| what gitnexus tools are available | gitnexus-guide |
| what will break if I change | gitnexus-impact-analysis |
| blast radius of this change | gitnexus-impact-analysis |
| safe to change this | gitnexus-impact-analysis |
| rename this function | gitnexus-refactoring |
| extract this into a module | gitnexus-refactoring |
| refactor this class | gitnexus-refactoring |
| generate architecture diagram | sdd-architecture |
| create c4 model | sdd-architecture |
| is this feature feasible | sdd-assess |
| estimate tech debt | sdd-assess |
| audit the dashboard | sdd-audit |
| find gaps in the api | sdd-audit |
| find untested behaviors | sdd-behavior-audit |
| check behavior coverage | sdd-behavior-audit |
| update behaviors ledger | sdd-behaviors |
| generate behaviors for feature | sdd-behaviors |
| add behavior to ledger | sdd-behaviors-update |
| deprecate behavior | sdd-behaviors-update |
| set up ci cd | sdd-cicd-setup |
| generate pipeline config | sdd-cicd-setup |
| clarify requirements | sdd-clarify |
| extract ambiguities | sdd-clarify |
| create project constitution | sdd-constitution |
| update core principles | sdd-constitution |
| generate documentation | sdd-document |
| update docs | sdd-document |
| generate e2e tests | sdd-e2e |
| run playwright tests | sdd-e2e |
| run pipeline for all features | sdd-epic |
| implement the whole epic | sdd-epic |
| estimate implementation effort | sdd-estimate |
| how long will this take | sdd-estimate |
| export test cases to csv | sdd-export-tests |
| export testcases for jira | sdd-export-tests |
| new feature | sdd-feature |
| implement this feature | sdd-feature |
| start sdd pipeline | sdd-feature |
| fix this bug | sdd-fix |
| diagnose and fix | sdd-fix |
| implement the tasks | sdd-implement |
| execute sdd tasks | sdd-implement |
| import tasks to board | sdd-import |
| load tasks.md into lifecycle | sdd-import |
| index project | sdd-index |
| re-index rag | sdd-index |
| check requirements readiness | sdd-intake |
| is the brief ready to spec | sdd-intake |
| migrate to sdd format | sdd-migrate |
| import from jira | sdd-migrate |
| create new plugin | sdd-new-plugin |
| scaffold ai workspace plugin | sdd-new-plugin |
| create implementation plan | sdd-plan |
| write technical plan | sdd-plan |
| generate feature backlog | sdd-project-plan |
| prioritize epics | sdd-project-plan |
| safe refactor | sdd-refactor |
| refactor with impact analysis | sdd-refactor |
| review changes | sdd-review |
| code review | sdd-review |
| solution architect review | sdd-sa-review |
| check architecture alignment | sdd-sa-review |
| security scan | sdd-security-scan |
| run security audit | sdd-security-scan |
| convert sketch to spec | sdd-sketch-to-spec |
| wireframe to spec | sdd-sketch-to-spec |
| set up sonarqube | sdd-sonarqube-setup |
| configure quality gates | sdd-sonarqube-setup |
| write the spec | sdd-specify |
| generate feature spec | sdd-specify |
| sync token metrics | sdd-sync-metrics |
| record real task times | sdd-sync-metrics |
| break down into tasks | sdd-tasks |
| decompose plan to tasks | sdd-tasks |
| run unit tests | sdd-test |
| generate tests for changed files | sdd-test |
| generate test cases | sdd-testcases |
| create manual test plan | sdd-testcases |
| reconcile task tracking | sdd-track |
| set real time on tasks | sdd-track |
| validate artifact | sdd-validate |
| check spec is ready | sdd-validate |
| full sdd from idea | sdd-workflow |
| idea to implementation | sdd-workflow |
| save memory | ws-ai-hub-memory |
| recall project facts | ws-ai-hub-memory |
| run autopilot | ws-autopilot |
| auto-implement backlog | ws-autopilot |
| parallel autopilot | ws-autopilot-parallel |
| run features in parallel | ws-autopilot-parallel |
| commit changes | ws-commit |
| make a commit | ws-commit |
| daily summary | ws-daily |
| what happened today | ws-daily |
| git commit | ws-git-commit |
| conventional commit message | ws-git-commit |
| run linter | ws-lint |
| check formatting | ws-lint |
| end of session reflection | ws-reflect |
| save session learnings | ws-reflect |
| create github release | ws-release |
| package and upload release | ws-release |
| review staged changes | ws-review |
| check my diff | ws-review |
| run security check | ws-security |
| owasp scan | ws-security |
| quick security check | ws-security-check |
| check for vulnerabilities | ws-security-check |
| improve this skill | ws-skill-improve |
| update skill description | ws-skill-improve |
| sync submodules | ws-submodule-sync |
| check submodule branches | ws-submodule-sync |
| reindex changed files | ws-sync |
| update rag | ws-sync |
| sync skills to agents | ws-sync-skills |
| propagate skills | ws-sync-skills |
| review screenshot | ws-ui-review |
| check ui layout | ws-ui-review |
| update help section | ws-update-help |
| refresh skill command table | ws-update-help |
| parallel feature work | ws-worktree-workflow |
| isolate feature to worktree | ws-worktree-workflow |
| review this pr | gitnexus-pr-review |
| is this pr safe to merge | gitnexus-pr-review |
| what does this pr change | gitnexus-pr-review |
