# Relevancy Academy on Replit

## Run

- Use the **Start application** workflow (the Run button).
- Command: `PORT=5000 node server.js`.
- The existing dependency-free Node.js app serves the public website and `/admin` on `0.0.0.0:5000`.
- No package installation or build step is required. Node.js 18+ is required.

## Admin access

On first start, the workflow console prints a setup code. Open `/admin`, enter that code, and choose your own username and password (at least 10 characters). Do not commit setup codes or credentials. Until an account is created, restarting the server generates a new setup code.

## Storage and optional AI

The existing app chooses its storage backend automatically: Replit Key-Value storage if available, otherwise JSON files and uploads in `data/` (ignored by Git). The startup console reports the selected backend. Do not change the storage backend without explicitly arranging data migration.

The preview can run without external services or additional secrets. Without a Gemini API key, chat uses the existing built-in site search. To enable Gemini, add `GEMINI_API_KEY` in Replit Secrets and restart the workflow. The default model is `gemini-4-hydrogen`; set `GEMINI_MODEL` only if you want another supported model. Chat questions and matching academy content are sent to Google for AI answers. Existing Claude support remains available when only `ANTHROPIC_API_KEY` is configured.

Running the preview is not publishing. Before publishing, confirm durable production storage and verify that content, leads, accounts, and uploads survive a redeploy. Do not rely on local `data/` files for a published deployment.

## Verify

Run `npm test`. The existing suite starts a separate server on port 3199 with temporary file storage and removes its test data afterward. It does not modify preview content.

Keep the imported plain Node.js, HTML, CSS, and JavaScript structure; no framework migration is needed to run this project.
