# Adding a deploy job

`em cicd init` stops at a published, scanned image. Deployment depends on where the app runs
(cluster, ECS, VM, PaaS), so the command does not invent one. Add it by hand, after the `docker` job
(GitHub) or the `docker:publish` job (GitLab), using the project's real targets, URLs and secrets.
Never leave `echo` placeholders, fixed `sleep` waits or `example.com` health checks in a committed
pipeline: a deploy job that cannot fail is worse than none.

## Strategy

| Strategy | Use when | Gate to write |
|---|---|---|
| Rolling | stateless service, backward-compatible releases | readiness probes + `rollout status` |
| Blue-green | needs instant rollback, can afford 2× capacity | smoke test on green before the traffic switch |
| Canary | high traffic, metrics you trust | error rate / p95 latency compared with baseline, auto-rollback |

Auto-rollback triggers worth encoding: error rate > 1%, p95 latency > 500 ms, restarts rising.

## GitHub Actions: Kubernetes rolling update

```yaml
  deploy-staging:
    needs: docker
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment:
      name: staging
      url: https://<real staging URL>
    steps:
      - uses: actions/checkout@v7
      - name: Configure kubectl
        run: |
          mkdir -p ~/.kube
          echo "${{ secrets.KUBE_CONFIG }}" | base64 -d > ~/.kube/config
      - name: Deploy
        run: |
          kubectl set image deployment/<name> <container>=ghcr.io/${GITHUB_REPOSITORY,,}:sha-${GITHUB_SHA::7}
          kubectl rollout status deployment/<name> --timeout=300s
      - name: Smoke test
        run: curl --fail --retry 10 --retry-delay 6 --retry-all-errors https://<real staging URL>/health

  deploy-prod:
    needs: deploy-staging
    runs-on: ubuntu-latest
    environment:
      name: production        # configure required reviewers on this environment
      url: https://<real production URL>
    steps:
      # same steps, production cluster; on failure: kubectl rollout undo deployment/<name>
```

`type=sha` in the generated metadata step tags images `sha-<7 chars>`. A protected `production`
environment with required reviewers is the manual gate.

## GitLab CI: Kubernetes rolling update

```yaml
deploy:staging:
  stage: deploy               # add `deploy` after `publish` in `stages`
  image: bitnami/kubectl:latest
  needs: ["docker:publish"]
  script:
    - kubectl set image deployment/<name> <container>="$CI_REGISTRY_IMAGE:$CI_COMMIT_SHA"
    - kubectl rollout status deployment/<name> --timeout=300s
    - curl --fail --retry 10 --retry-delay 6 --retry-all-errors https://<real staging URL>/health
  environment:
    name: staging
    url: https://<real staging URL>
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH

deploy:production:
  stage: deploy
  image: bitnami/kubectl:latest
  needs: ["deploy:staging"]
  script:
    - kubectl set image deployment/<name> <container>="$CI_REGISTRY_IMAGE:$CI_COMMIT_SHA"
    - kubectl rollout status deployment/<name> --timeout=300s
  environment:
    name: production
    url: https://<real production URL>
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual
```

The generated `docker:publish` job pushes `:latest` and release tags; the commit-SHA tag pushed by
`docker:push` is the immutable one to deploy.

## Rollback

Rolling: `kubectl rollout undo deployment/<name>`. Blue-green: switch the Service/ingress selector
back. Make rollback a `workflow_dispatch` / `when: manual` job that runs the same command, not a
disabled job.

## Affected-test gate on pull requests (optional)

Runs only the tests the diff can affect. Needs the `em` binary on the runner and a full-enough
fetch of the base branch; use the full suite on tags and nightly.

```yaml
      - name: Fetch base branch
        if: github.event_name == 'pull_request'
        run: git fetch --no-tags --depth=1 origin "${{ github.base_ref }}"
      - name: Affected tests
        if: github.event_name == 'pull_request'
        run: em test-impact run --base "origin/${{ github.base_ref }}" --tier unit,integration,regression
```

Exit code 2 means "run the whole suite". See the `test-impact` skill for the contract.
