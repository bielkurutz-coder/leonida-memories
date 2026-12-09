# Publishing Leonida Memories

The public `leonida-memories` repository uses GitHub Actions as its Pages publishing source. A push to `main` builds the site with Node 24 and the npm lockfile. The **Publish the album** workflow also supports a manual rerun after configuration changes.

## Public build configuration

| Repository Actions variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | The album project's public HTTPS API endpoint |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Its publishable browser key, or the legacy anonymous key |

These two values ship with the browser application. The database and storage policies enforce ownership. The GitHub OAuth client secret belongs in the Supabase GitHub provider settings. The provider's callback URL belongs in the GitHub OAuth application. Supabase's **Site URL** and allowed redirect URLs include the deployed album address with its repository subpath and trailing slash.

## Release behavior

The workflow reads the site's actual base path from Pages. A project hosted under `/leonida-memories/` receives that asset prefix. The hash routes for a folder or photograph return to the same HTML entry point when the page reloads.

Only the generated `dist/` directory is deployed. The design study, screenshots, original reference files and recordings remain available in the repository. Album photographs and metadata live in Supabase. The deployment job uses GitHub's short-lived workflow identity, and the environment records the published address.

[GitHub Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Supabase GitHub authentication](https://supabase.com/docs/guides/auth/social-login/auth-github)

The Playwright persistence suite in `tests/e2e/test_album.py` uses an isolated test album and a short-lived owner browser session. The Pages build runs independently of that session. The live smoke test verifies adding, moving and deleting temporary photos after deployment.
