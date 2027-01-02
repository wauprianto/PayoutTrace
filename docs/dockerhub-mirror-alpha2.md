# Docker Hub mirror candidate — PayoutTrace 0.3.0-alpha.2

Public source: ghcr.io/wauprianto/payouttrace@sha256:f5e508047cf434f3f5fb2e4eaae023568da353d306c79407fba67bf135174b31
Source release tag v0.3.0-alpha.2, commit b2c18431092bbc33703f14482aeb1aa3d640052f.

Independent anonymous OCI inspection confirmed the exact index SHA256, linux/amd64 and linux/arm64 child manifests and two attestation manifests. Both platform configs independently identify non-root node user, localhost healthcheck, and expected command. The HTML extracted from the two image layers exactly matches the CI release artifact SHA256 ebf15a8f8630c7f4a370e1b58aa2fcfee823be6f6bae30e650bc913bb960a539. The static server script and MIT license in both images also match the approved source bytes (six exact file comparisons). No physical ARM64 runtime tests are claimed. Docker Hub destination under wauprianto was not publicly found. That does not establish account ownership.

The proposed workflow copies the released OCI artifact without rebuilding or republishing npm, PyPI, GitHub Release or GHCR. It is manual, defaults to dry-run, checks the release tag and CI, verifies read-only local-serving behavior, refuses existing destination tags, and requires explicit namespace confirmation for publication. The pull-request event executes only the source/GHCR verification job, with contents/actions read permissions and no Docker Hub credentials. The publish job can run only from a manually dispatched workflow on main with an explicit publish switch and namespace confirmation. A successful PR check alone is not publication approval. No latest tag, no public service, no secret in source; use only the versioned image with a loopback port binding.

Before real publication: confirm owner's Docker Personal account and exact namespace and public repository, review fair-use limits (official 200 authenticated pulls/6h, 100 unauthenticated per IP/IPv6 /64; excessive usage may be throttled or incur charges), do not add paid services, configure repository-specific GitHub environment dockerhub variable DOCKERHUB_USERNAME and short-lived read/write Docker Hub token as DOCKERHUB_TOKEN via secure UI. Never send token in chat. Token scope may encompass other repositories; revoke after the authorized mirror. Require exclusive control during publication; preflight cannot eliminate a concurrent writer race. Test dry-run and only then authorize publish. Independently verify public destination digest and runtime. No automatic paid upgrade or retries.

Official references:
- https://docs.docker.com/docker-hub/usage/
- https://docs.docker.com/docker-hub/repos/create/
- https://docs.docker.com/security/access-tokens/reference/
- https://github.com/podman-container-tools/skopeo/blob/main/docs/skopeo-copy.1.md
